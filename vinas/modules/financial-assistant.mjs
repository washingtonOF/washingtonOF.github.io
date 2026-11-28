import {judicialAgreement} from "./statement-agreements.mjs";

const monthNames = "janeiro fevereiro marco abril maio junho julho agosto setembro outubro novembro dezembro".split(" ");
const money = new Intl.NumberFormat("pt-BR", {style:"currency", currency:"BRL"});
const normalize = value => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const monthPattern = monthNames.join("|");
const cents = value => Number.isSafeInteger(value) && value >= 0;
const amount = value => cents(value) ? money.format(value / 100) : "Valor indisponível";
const localDate = new Intl.DateTimeFormat("sv-SE", {timeZone:"America/Fortaleza",year:"numeric",month:"2-digit",day:"2-digit"});
function day(value) {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const date = new Date(value);
    return Number.isFinite(+date) && date.toISOString().slice(0,10) === value ? value : "";
  }
  if (typeof value === "string" && /(?:Z|[+-]\d{2}:\d{2})$/.test(value) && Number.isFinite(Date.parse(value))) {
    return localDate.format(new Date(value));
  }
  return "";
}
const displayDay = value => value ? value.split("-").reverse().join("/") : "—";

export function parseQuestion(question, units, previous, today = localDate.format(new Date())) {
  const text = normalize(question);
  const references = [...text.matchAll(/\b(?:ap(?:to)?\.?|apartamento|unidade)\s*[:#-]?\s*(\d{3})\b/g)].map(match => match[1]);
  const unit = references[0] || previous?.unit;
  if (!units.includes(unit) || new Set(references).size > 1) {
    throw new Error("Informe um apartamento válido. Exemplo: analise os pagamentos do AP 104.");
  }
  const dates = [...text.matchAll(/\b(?:\d{4}-\d{2}-\d{2}|\d{2}\/\d{2}\/\d{4})\b/g)];
  if (dates.length) {
    const [first, last] = dates.map(match =>
      day(match[0].includes("/") ? match[0].split("/").reverse().join("-") : match[0]));
    const prefix = text.slice(0, dates[0].index);
    const since = /\b(?:a\s*partir\s+d[aeo]|desde|de)\s*$/.test(prefix);
    const through = /\bate(?:\s+[oa])?\s*$/.test(prefix);
    const from = dates.length === 1 && through ? "" : first;
    const to = last || (since && !through ? today : first);
    if (dates.length > 2 || !first || (dates.length === 2 && !last) || from > to) {
      throw new Error("Informe um intervalo válido, com a data inicial antes da final.");
    }
    return {unit, from, to};
  }
  const periods = [...text.matchAll(new RegExp(`\\b(${monthPattern})(?:\\s+(?:de\\s+)?(\\d{4}))?\\b|\\b(\\d{4})-(\\d{2})\\b`, "g"))];
  if (periods.length === 1) {
    const [, name, namedYear, isoYear, isoMonth] = periods[0];
    const year = isoYear || namedYear || today.slice(0, 4);
    const month = isoMonth || String(monthNames.indexOf(name) + 1).padStart(2, "0");
    if (+month < 1 || +month > 12) throw new Error("Informe um mês válido.");
    const key = year + "-" + month;
    return {unit, from:key + "-01", to:key + "-" + new Date(Date.UTC(+year, +month, 0)).getUTCDate()};
  }
  const years = [...new Set(text.match(/\b(?:19|20)\d{2}\b/g))];
  if (!periods.length && years.length === 1) return {unit, from:years[0] + "-01-01", to:years[0] + "-12-31"};
  if (periods.length || years.length || /\b(ultim[oa]s?|passad[oa]s?|semana|semestre|trimestre|mes|desde|ontem|hoje)\b/.test(text)) {
    throw new Error("Informe o mês e o ano, ou um intervalo com datas no formato DD/MM/AAAA.");
  }
  if (!references.length && !/\b(todo|historico|completo)\b/.test(text)) return {...previous, unit};
  return {unit, from:"", to:""};
}

async function readPages(ctx, ref, filters, active) {
  const {query, orderBy, documentId, startAfter, limit, getDocsFromServer} = ctx;
  const docs = [];
  let last;
  while (active()) {
    const snap = await getDocsFromServer(query(ref, ...filters, orderBy(documentId()), ...(last ? [startAfter(last)] : []), limit(100)));
    docs.push(...snap.docs);
    if (snap.size < 100) return docs;
    last = snap.docs.at(-1);
  }
  return [];
}

export function analyzePayments(input, invoices, statements, linkedUnits, today) {
  const inRange = value => value && (!input.from || value >= input.from) && (!input.to || value <= input.to);
  const paid = [], open = [], cancelled = [], review = [];
  let unavailable = 0;
  const seen = new Set();
  for (const invoice of invoices) {
    const status = String(invoice.status ?? "").trim().toUpperCase();
    const due = day(invoice.due_date), paidAt = day(invoice.paid_at);
    if (!inRange(status === "PAID" ? paidAt : due)) {
      if (!(status === "PAID" ? paidAt : due)) unavailable++;
      continue;
    }
    if (seen.has(invoice.id)) continue;
    seen.add(invoice.id);
    const record = {ref:invoice.id, due, date:paidAt, value:status === "PAID" ? invoice.total_paid : invoice.total_amount, nominal:invoice.total_amount, status};
    if (linkedUnits.length !== 1 || linkedUnits[0] !== input.unit) review.push({...record, type:"Boleto com pagador vinculado a várias unidades"});
    else if (status === "PAID") paid.push(record);
    else if (["OPEN","PENDING","LATE","OVERDUE"].includes(status)) open.push({...record, overdue:due < today});
    else if (["CANCELLED","CANCELED"].includes(status)) cancelled.push({...record, type:"Cancelado"});
    else review.push({...record, type:"Situação de boleto a conferir"});
  }
  const bank = [];
  const coverage = [];
  for (const statement of statements) {
    const data = statement.data;
    if (data.statementSchema !== 2 || !Array.isArray(data.statementEntries)) continue;
    const start = day(data.statementCoverageStart), end = day(data.statementCoverageEnd);
    if (start && end && start <= end) coverage.push({start, end});
    data.statementEntries.forEach((row, index) => {
      const date = day(row.date);
      if (!inRange(date) || row.type !== "credit") return;
      const agreement = judicialAgreement(row);
      const units = agreement ? ["104","601"] : [...new Set(Array.isArray(row.candidateUnits) ? row.candidateUnits : [])];
      if (!units.includes(input.unit)) return;
      const matched = !agreement && units.length === 1 && row.invoiceMatched === true &&
        (!row.matchStatus || row.matchStatus === "matched");
      (matched ? bank : review).push({
        ref:row.entryId || statement.id + " · linha " + (index + 1),
        date, value:row.amountCents,
        type:agreement ? "Acordo compartilhado (" + units.join(" e ") + ")"
          : matched ? "Crédito associado no extrato" : "Crédito com atribuição pendente",
      });
    });
  }
  for (const records of [paid, open, cancelled, review, bank]) {
    records.sort((a,b) => (b.date || b.due || "").localeCompare(a.date || a.due || ""));
  }
  return {paid, open, cancelled, review, bank, coverage, unavailable};
}

export function summarizeValues(records) {
  const total = records.reduce((sum, record) => sum + (cents(record.value) ? record.value : 0), 0);
  return {total:cents(total) ? total : null, missing:records.filter(record => !cents(record.value)).length};
}

export function monthlyActivity(paid, open) {
  const months = new Map();
  for (const [source, records] of [["paid",paid],["open",open]]) {
    for (const record of records) {
      const month = (source === "paid" ? record.date : record.due)?.slice(0,7);
      if (!month) continue;
      if (!months.has(month)) months.set(month,{month,paid:0,open:0});
      months.get(month)[source]++;
    }
  }
  return [...months.values()].sort((a,b) => a.month.localeCompare(b.month));
}

function add(parent, tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  parent.append(node);
  return node;
}

function renderChart(parent, paid, open) {
  const months = monthlyActivity(paid,open);
  if (!months.length) return;
  const chart = add(parent,"section","","fa-chart");
  add(chart,"h5","Boletos por mês");
  add(chart,"p","Pagos pela data de pagamento. Em aberto pelo vencimento.","fa-muted");
  const legend = add(chart,"div","","fa-legend");
  add(legend,"span","Pagos","fa-paid");
  add(legend,"span","Em aberto","fa-open");
  const scroll = add(chart,"div","","fa-chart-scroll");
  scroll.tabIndex = 0;
  scroll.setAttribute("aria-label","Gráfico de barras com totais mensais");
  scroll.setAttribute("role","region");
  const bars = add(scroll,"div","","fa-chart-bars");
  const maximum = months.reduce((max, row) => Math.max(max,row.paid,row.open),1);
  for (const row of months) {
    const group = add(bars,"div","","fa-month");
    const [year, month] = row.month.split("-");
    const label = month + "/" + year;
    group.setAttribute("role","img");
    group.setAttribute("aria-label",label + ": " + row.paid + " pagos e " + row.open + " em aberto");
    const pair = add(group,"div","","fa-bar-pair");
    for (const key of ["paid","open"]) {
      const bar = add(pair,"div",row[key] ? String(row[key]) : "","fa-bar fa-" + key);
      bar.style.setProperty("--value",String(row[key] / maximum));
    }
    add(group,"span",label);
  }
  scroll.scrollLeft = scroll.scrollWidth;
}

function renderRecords(parent, title, records) {
  if (!records.length) return;
  const details = add(parent,"details","","fa-records");
  add(details,"summary",title + " (" + records.length + ")");
  const scroll = add(details,"div","","fa-table-scroll");
  scroll.tabIndex = 0;
  scroll.setAttribute("role","region");
  scroll.setAttribute("aria-label",title);
  const table = add(scroll,"table","");
  const header = add(table.createTHead(),"tr","");
  for (const label of ["Vencimento","Pagamento ou crédito","Situação","Valor","Referência"]) {
    add(header,"th",label).scope = "col";
  }
  const body = table.createTBody();
  for (const item of records) {
    const row = add(body,"tr","");
    add(row,"td",displayDay(item.due));
    add(row,"td",displayDay(item.date));
    add(row,"td",item.type || (item.status === "PAID" ? "Pago" : item.overdue ? "Vencido" : "A vencer"));
    const value = add(row,"td",amount(item.value));
    if (cents(item.nominal) && item.status === "PAID" && item.value !== item.nominal) {
      add(value,"small","Nominal: " + amount(item.nominal));
    }
    add(row,"td",String(item.ref ?? "—"));
  }
}

export function renderFinancialAssistant(container, ctx) {
  const {active, units, db, doc, collection, getDocFromServer, where, documentId} = ctx;
  container.classList.add("fa-chat");
  add(container,"h3","Assistente Financeiro","fa-heading");
  const conversation = add(container,"div","","fa-transcript");
  conversation.setAttribute("aria-label","Conversa");
  conversation.setAttribute("role","region");
  conversation.tabIndex = 0;
  const welcome = add(conversation,"div","","fa-welcome");
  add(welcome,"strong","Qual apartamento você quer analisar?");
  add(welcome,"p","O assistente consulta todo o histórico importado quando você não indica um período.");
  const form = add(container,"form","","fa-composer");
  const field = add(form,"textarea","");
  field.rows = 1;
  field.required = true;
  field.maxLength = 300;
  field.setAttribute("aria-label","Mensagem ao Assistente Financeiro");
  field.placeholder = "Ex.: analise os pagamentos do AP 104";
  const submit = add(form,"button","Enviar");
  submit.type = "submit";
  const status = add(container,"p","","fa-status");
  status.setAttribute("role","status");
  field.onkeydown = event => {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
      event.preventDefault();
      form.requestSubmit();
    }
  };
  let previous;
  form.onsubmit = async event => {
    event.preventDefault();
    if (submit.disabled || !active()) return;
    const question = field.value.trim();
    if (!question) return;
    welcome.remove();
    const turn = add(conversation,"article","","fa-turn");
    add(turn,"p",question,"fa-question");
    const answer = add(turn,"div","","fa-answer");
    const progress = add(answer,"p","Consultando o histórico…","fa-muted");
    field.value = "";
    turn.scrollIntoView({block:"start"});
    let input;
    try {
      input = parseQuestion(question, units, previous);
    } catch (error) {
      progress.textContent = error.message;
      status.textContent = error.message;
      return;
    }
    status.textContent = progress.textContent;
    submit.disabled = true;
    try {
      const link = (await getDocFromServer(doc(db,"unit_payer_links",input.unit))).data();
      if (!active()) return;
      const payer = link?.payer || link?.payerKey || link?.payerId;
      const [invoiceDocs, links, statements] = await Promise.all([
        payer ? readPages(ctx,collection(db,"cora_invoice_private"),[where("payer","==",payer)],active) : [],
        payer ? ctx.getDocsFromServer(collection(db,"unit_payer_links")) : {docs:[]},
        readPages(ctx,collection(db,"finance_admin"),[
          where(documentId(),">=",input.from ? input.from.slice(0,7) : "0000-00"),
          where(documentId(),"<=",input.to ? input.to.slice(0,7) : "9999-99"),
        ],active),
      ]);
      if (!active()) return;
      const linkedUnits = links.docs.filter(item => {
        const link = item.data();
        return (link.payer || link.payerKey || link.payerId) === payer;
      }).map(item => item.id);
      const invoices = invoiceDocs.map(item => ({id:item.id, ...item.data()}));
      const monthly = statements.filter(item => /^\d{4}-\d{2}$/.test(item.id)).map(item => ({id:item.id,data:item.data()}));
      const result = analyzePayments(input,invoices,monthly,linkedUnits,localDate.format(new Date()));
      previous = input;
      progress.remove();
      const {paid,open,cancelled,review,bank,coverage,unavailable} = result;
      const overdue = open.filter(item => item.overdue);
      const pending = open.filter(item => !item.overdue);
      add(answer,"h4","Apartamento " + input.unit);
      add(answer,"p",input.from ? displayDay(input.from) + " a " + displayDay(input.to) : input.to ? "Até " + displayDay(input.to) : "Todo o histórico importado","fa-muted");
      const cards = add(answer,"div","","fa-kpis");
      const linked = linkedUnits.length === 1 && linkedUnits[0] === input.unit;
      for (const [title, records, tone] of [["Pagos",paid,"paid"],["A vencer",pending,"open"],["Vencidos",overdue,"overdue"],["Para conferir",review,"review"]]) {
        const card = add(cards,"div","","fa-kpi fa-" + tone);
        add(card,"span",title);
        const {total,missing} = summarizeValues(records);
        const known = records.length - missing;
        const usable = linked || tone === "review";
        add(card,"strong",tone === "review" ? String(records.length) : !usable || !known && missing ? "—" : amount(total));
        if (tone !== "review") {
          add(card,"small",!usable ? "Vínculo a conferir" : records.length + " boleto(s)" +
            (missing ? " · " + missing + " sem valor registrado" : ""));
          if (known && missing) add(card,"small","Subtotal dos valores disponíveis");
        }
      }
      if (![paid,open,cancelled,review,bank].some(records => records.length)) {
        add(answer,"p","Nenhum lançamento localizado para a unidade no período.","fa-muted");
      }
      renderChart(answer,paid,open);
      for (const [title, records] of [["Boletos pagos",paid],["Boletos a vencer",pending],["Boletos vencidos",overdue],
          ["Boletos cancelados",cancelled],["Créditos associados no extrato",bank],["Pendências para conferência",review]]) {
        renderRecords(answer,title,records);
      }
      const sources = add(answer,"details","","fa-sources");
      add(sources,"summary","Cobertura e origem dos dados");
      const activity = [...paid,...open,...cancelled,...review,...bank].map(item => item.date || item.due).filter(Boolean).sort();
      if (activity.length) add(sources,"p","Registros localizados: " + displayDay(activity[0]) + " a " + displayDay(activity.at(-1)) + ".");
      const updated = values => {
        const latest = values.reduce((max, value) => {
          const stamp = typeof value?.toMillis === "function" ? value.toMillis() : NaN;
          return Number.isFinite(stamp) ? Math.max(max, stamp) : max;
        }, -Infinity);
        return Number.isFinite(latest)
          ? new Date(latest).toLocaleString("pt-BR",{timeZone:"America/Fortaleza"}) : "sem data registrada";
      };
      add(sources,"p","Boletos · atualização mais recente entre os registros do pagador: " + updated(invoices.map(item => item.updatedAt)));
      add(sources,"p","Extrato · atualização mais recente entre os meses consultados: " + updated(monthly.map(item => item.data.statementUpdatedAt)));
      if (coverage.length) {
        coverage.sort((a,b) => a.start.localeCompare(b.start));
        const intervals = [];
        for (const interval of coverage) {
          const last = intervals.at(-1);
          const nextDay = last && new Date(Date.parse(last.end) + 86400000).toISOString().slice(0,10);
          if (!last || interval.start > nextDay) intervals.push({...interval});
          else if (interval.end > last.end) last.end = interval.end;
        }
        add(sources,"p","Cobertura registrada do extrato: " + intervals.map(({start,end}) => displayDay(start) + " a " + displayDay(end)).join(" · "));
        if (input.from && !intervals.some(({start,end}) => start <= input.from && end >= input.to)) {
          add(sources,"p","Há datas do período solicitado sem cobertura confirmada do extrato.");
        }
      } else add(sources,"p","Extrato indisponível no período consultado.");
      if (!payer || !linkedUnits.includes(input.unit)) add(sources,"p","O AP está sem vínculo cadastral confirmado com um pagador da Cora.");
      if (payer && linkedUnits.length > 1) add(sources,"p","Pagador compartilhado: revise a atribuição dos boletos antes de somar valores ao apartamento.");
      if (payer && linkedUnits.length === 1 && linkedUnits[0] === input.unit) add(sources,"p","Boletos localizados pelo vínculo cadastral atual. Pagos são filtrados pela data de pagamento; em aberto, pelo vencimento.");
      if (unavailable) add(sources,"p",unavailable + " boleto(s) sem data válida para análise.");
      status.textContent = "Consulta concluída.";
    } catch {
      if (active()) {
        answer.replaceChildren();
        add(answer,"p","Não foi possível consultar os registros financeiros. Verifique seu acesso e tente novamente.");
        status.textContent = "Consulta interrompida.";
      }
    } finally {
      if (active()) submit.disabled = false;
    }
  };
}
