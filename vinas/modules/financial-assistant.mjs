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
  const dates = [...text.matchAll(/\b(?:\d{4}-\d{2}-\d{2}|\d{2}\/\d{2}\/\d{4})\b/g)].map(match =>
    day(match[0].includes("/") ? match[0].split("/").reverse().join("-") : match[0]));
  if (dates.length) {
    const [from, to = from] = dates;
    if (dates.length > 2 || !from || !to || from > to) throw new Error("Informe um intervalo válido, com a data inicial antes da final.");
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
  const paid = [], open = [], review = [];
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
    const record = {ref:invoice.id, due, date:paidAt, value:status === "PAID" ? invoice.total_paid : invoice.total_amount, status};
    if (linkedUnits.length !== 1 || linkedUnits[0] !== input.unit) review.push({...record, type:"Boleto com pagador vinculado a várias unidades"});
    else if (status === "PAID") paid.push(record);
    else if (["OPEN","PENDING","LATE","OVERDUE"].includes(status)) open.push({...record, overdue:due < today});
    else if (!["CANCELLED","CANCELED"].includes(status)) review.push({...record, type:"Situação de boleto a conferir"});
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
  for (const records of [paid, open, review, bank]) {
    records.sort((a,b) => (b.date || b.due || "").localeCompare(a.date || a.due || ""));
  }
  return {paid, open, review, bank, coverage, unavailable};
}

export function renderFinancialAssistant(container, ctx) {
  const {active, units, db, doc, collection, getDocFromServer, where, documentId} = ctx;
  const add = (parent, tag, text) => {
    const node = document.createElement(tag);
    node.textContent = text;
    parent.append(node);
    return node;
  };
  add(container, "h3", "Assistente Financeiro");
  add(container, "p", "Pergunte por uma unidade. Sem datas, a consulta usa todo o histórico importado.");
  const form = add(container, "form", "");
  form.className = "dashboard-toolbar";
  const label = add(form, "label", "Pergunta ");
  const field = add(label, "input", "");
  field.type = "text";
  field.required = true;
  field.maxLength = 300;
  field.placeholder = "Quero uma análise dos pagamentos do AP 104";
  field.style.width = "min(32rem, 100%)";
  const submit = add(form, "button", "Consultar");
  submit.className = "action";
  const status = add(container, "p", "");
  status.setAttribute("role", "status");
  const conversation = add(container, "div", "");
  conversation.setAttribute("aria-label", "Conversa");
  let previous;
  form.onsubmit = async event => {
    event.preventDefault();
    if (submit.disabled || !active()) return;
    const question = field.value.trim();
    if (!question) return;
    const turn = document.createElement("section");
    conversation.prepend(turn);
    add(turn, "h4", question);
    let input;
    try {
      input = parseQuestion(question, units, previous);
    } catch (error) {
      add(turn,"p",error.message);
      status.textContent = "Aguardando uma pergunta válida.";
      return;
    }
    submit.disabled = true;
    status.textContent = "Consultando o histórico…";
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
      field.value = "";
      const {paid,open,review,bank,coverage,unavailable} = result;
      const sum = records => records.every(item => cents(item.value))
        ? amount(records.reduce((total,item) => total + item.value,0)) : "Valor indisponível";
      add(turn,"p","AP " + input.unit + " · " + (input.from ? displayDay(input.from) + " a " + displayDay(input.to) : "Todo o histórico importado"));
      const overdue = open.filter(item => item.overdue);
      add(turn,"p",paid.length + " boletos pagos: " + sum(paid) + " · " + open.length + " em aberto: " + sum(open) + " · " + overdue.length + " vencidos: " + sum(overdue));
      const activity = [...paid,...open,...review,...bank].map(item => item.date || item.due).filter(Boolean).sort();
      if (activity.length) add(turn,"p","Registros localizados: " + displayDay(activity[0]) + " a " + displayDay(activity.at(-1)) + ".");
      const stamps = [...invoices.map(item => item.updatedAt),...monthly.map(item => item.data.statementUpdatedAt)]
        .flatMap(value => typeof value?.toMillis === "function" ? [value.toMillis()] : []);
      if (stamps.length) add(turn,"p","Atualização mais recente entre as fontes: " + new Date(stamps.reduce((latest, stamp) => Math.max(latest, stamp))).toLocaleString("pt-BR",{timeZone:"America/Fortaleza"}));
      if (coverage.length) {
        coverage.sort((a,b) => a.start.localeCompare(b.start));
        const intervals = [];
        for (const interval of coverage) {
          const last = intervals.at(-1);
          const nextDay = last && new Date(Date.parse(last.end) + 86400000).toISOString().slice(0,10);
          if (!last || interval.start > nextDay) intervals.push({...interval});
          else if (interval.end > last.end) last.end = interval.end;
        }
        add(turn,"p","Cobertura registrada do extrato: " + intervals.map(({start,end}) => displayDay(start) + " a " + displayDay(end)).join(" · "));
        if (input.from && !intervals.some(({start,end}) => start <= input.from && end >= input.to)) {
          add(turn,"p","Há datas do período solicitado sem cobertura confirmada do extrato.");
        }
      } else add(turn,"p","Extrato indisponível no período consultado.");
      if (!payer || !linkedUnits.includes(input.unit)) add(turn,"p","O AP está sem vínculo cadastral confirmado com um pagador da Cora.");
      if (payer && linkedUnits.length > 1) add(turn,"p","Pagador compartilhado: revise a atribuição dos boletos antes de somar valores ao apartamento.");
      if (payer && linkedUnits.length === 1 && linkedUnits[0] === input.unit) add(turn,"p","Boletos localizados pelo vínculo cadastral atual. Pagos são filtrados pela data de pagamento; em aberto, pelo vencimento.");
      if (unavailable) add(turn,"p",unavailable + " boleto(s) sem data válida para análise.");
      for (const [title, records] of [["Pagos",paid],["Em aberto",open],["Créditos associados no extrato",bank],["Pendências para conferência",review]]) {
        if (!records.length) continue;
        const details = add(turn,"details","");
        add(details,"summary",title + " (" + records.length + ")");
        const rows = add(details,"ul","");
        for (const item of records) {
          add(rows,"li",[displayDay(item.date || item.due),item.type || (item.overdue ? "Vencido" : ""),amount(item.value),"Ref. " + item.ref].filter(Boolean).join(" · "));
        }
      }
      status.textContent = "Consulta concluída.";
    } catch {
      if (active()) {
        add(turn,"p","Não foi possível consultar os registros financeiros. Verifique seu acesso e tente novamente.");
        status.textContent = "Consulta interrompida.";
      }
    } finally {
      if (active()) submit.disabled = false;
    }
  };
}
