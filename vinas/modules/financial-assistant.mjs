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

const cpfPattern = /\b(?:\d{3}\.\d{3}\.\d{3}-\d{2}|\d{11})\b/g;

function validCpf(cpf) {
  if (!cpf || new Set(cpf).size === 1) return false;
  const digits = Array.from(cpf, Number);
  return [9,10].every(size => {
    const sum = digits.slice(0,size).reduce((total,digit,index) => total + digit * (size + 1 - index),0);
    return ((sum * 10) % 11) % 10 === digits[size];
  });
}

export function maskCpf(text) {
  return text.replace(cpfPattern, value => "***.***.***-" + value.slice(-2));
}

export async function cpfPayerKey(cpf) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(cpf));
  return Array.from(new Uint8Array(digest),byte => byte.toString(16).padStart(2,"0")).join("");
}

export function parseQuestion(question, units, previous, today = localDate.format(new Date())) {
  const normalized = normalize(question);
  const cpfs = [...new Set((normalized.match(cpfPattern) || []).map(value => value.replace(/\D/g,"")))];
  const text = normalized.replace(cpfPattern," ");
  const references = [...text.matchAll(/\b(?:ap(?:to)?\.?|apartamento|unidade)\s*[:#-]?\s*(\d{3})\b/g)].map(match => match[1]);
  const explicitCpf = cpfs.length > 0 || /\bcpf\b/.test(normalized);
  if (cpfs.length > 1 || (explicitCpf && !validCpf(cpfs[0]))) {
    throw new Error("Informe um CPF válido com 11 dígitos.");
  }
  if (explicitCpf && references.length) {
    throw new Error("Escolha um CPF ou um apartamento para esta consulta.");
  }
  const cpf = cpfs[0] || (!references.length ? previous?.cpf : null);
  const unit = references[0] || previous?.unit;
  if ((!cpf && !units.includes(unit)) || new Set(references).size > 1) {
    throw new Error("Informe um CPF válido ou o número do apartamento que deseja consultar.");
  }
  const target = cpf ? {cpf} : {unit};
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
    return {...target, from, to};
  }
  const periods = [...text.matchAll(new RegExp(`\\b(${monthPattern})(?:\\s+(?:de\\s+)?(\\d{4}))?\\b|\\b(\\d{4})-(\\d{2})\\b`, "g"))];
  if (periods.length === 1) {
    const [, name, namedYear, isoYear, isoMonth] = periods[0];
    const year = isoYear || namedYear || today.slice(0, 4);
    const month = isoMonth || String(monthNames.indexOf(name) + 1).padStart(2, "0");
    if (+month < 1 || +month > 12) throw new Error("Informe um mês válido.");
    const key = year + "-" + month;
    return {...target, from:key + "-01", to:key + "-" + new Date(Date.UTC(+year, +month, 0)).getUTCDate()};
  }
  const years = [...new Set(text.match(/\b(?:19|20)\d{2}\b/g))];
  if (!periods.length && years.length === 1) return {...target, from:years[0] + "-01-01", to:years[0] + "-12-31"};
  if (periods.length || years.length || /\b(ultim[oa]s?|passad[oa]s?|semana|semestre|trimestre|mes|desde|ontem|hoje)\b/.test(text)) {
    throw new Error("Informe o mês e o ano, ou um intervalo com datas no formato DD/MM/AAAA.");
  }
  if (!explicitCpf && !references.length && !/\b(todo|historico|completo)\b/.test(text)) return {...previous, ...target};
  return {...target, from:"", to:""};
}



const broadStopWords = new Set(["a","ao","aos","as","com","da","das","de","do","dos","e","em","no","na","nos","nas","o","os","para","por","que","um","uma","uns","umas","nesse","neste","nessa","nesta","dia","valor","reais","qual","quais","me","mostre","mostrar","quero","pesquisa","pesquisar","buscar","busca"]);
export function broadQuerySpec(question) {
  const original = normalize(String(question || ""));
  const dates = [];
  const datePattern = /\b(\d{4})-(\d{2})-(\d{2})\b|\b(\d{2})\/(\d{2})(?:\/(\d{4}))?\b/g;
  let match;
  while ((match = datePattern.exec(original))) {
    const year = match[1] || match[6] || "";
    const month = match[2] || match[5];
    const dayOfMonth = match[3] || match[4];
    const checkYear = year ? Number(year) : 2000;
    const checkDate = new Date(Date.UTC(checkYear,Number(month)-1,Number(dayOfMonth)));
    if (+month < 1 || +month > 12 || +dayOfMonth < 1 || +dayOfMonth > 31 ||
        checkDate.getUTCFullYear() !== checkYear || checkDate.getUTCMonth() !== Number(month)-1 ||
        checkDate.getUTCDate() !== Number(dayOfMonth)) {
      throw new Error("Informe uma data válida para a pesquisa ampla.");
    }
    dates.push({year,month,day:dayOfMonth});
  }
  const amountMatch = original.match(/(?:r\$\s*|valor(?:\s+de)?\s*)(\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|\d+(?:,\d{1,2})?)/);
  let amountCents = null;
  if (amountMatch) {
    const numeric = Number(amountMatch[1].replace(/\./g,"").replace(",","."));
    if (!Number.isFinite(numeric) || numeric < 0 || numeric > Number.MAX_SAFE_INTEGER / 100) {
      throw new Error("Informe um valor válido para a pesquisa ampla.");
    }
    amountCents = Math.round(numeric * 100);
  }
  const withoutDates = original.replace(datePattern," ").replace(/(?:r\$\s*|valor(?:\s+de)?\s*)(\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?|\d+(?:,\d{1,2})?)/g," ");
  const tokens = [...new Set(withoutDates.split(/[^a-z0-9]+/).filter(token => token.length >= 2 && !broadStopWords.has(token)))];
  if (!tokens.length && !dates.length && amountCents === null) {
    throw new Error("Digite um nome, parte de uma descrição, data ou valor para pesquisar.");
  }
  return {query:String(question || "").trim(),tokens,dates,amountCents};
}

export function fullNameMatches(query, name) {
  const expected = normalize(String(query || "").trim().replace(/^@/,""));
  const actual = normalize(String(name || "").trim());
  return expected.length >= 3 && actual === expected;
}

function tokenFound(token, text) {
  if (text.includes(token)) return true;
  const singular = token.replace(/s$/,"");
  if (singular !== token && singular.length >= 3 && text.includes(singular)) return true;
  return false;
}

export function broadMatchScore(spec, searchable, dateValue = "", valueCents = null) {
  const text = normalize(String(searchable || ""));
  if (spec.dates?.length) {
    const dateText = typeof dateValue === "string" ? dateValue : "";
    const dateMatches = spec.dates.some(item => {
      const suffix = "-" + item.month.padStart(2,"0") + "-" + item.day.padStart(2,"0");
      return dateText.endsWith(suffix) && (!item.year || dateText.startsWith(item.year + "-"));
    });
    if (!dateMatches) return 0;
  }
  if (spec.amountCents !== null && spec.amountCents !== undefined && valueCents !== spec.amountCents) return 0;
  const tokens = spec.tokens || [];
  const hits = tokens.filter(token => tokenFound(token,text)).length;
  if (tokens.length && !hits) return 0;
  if (!tokens.length) return 2;
  const words = new Set(text.split(/[^a-z0-9]+/).filter(Boolean));
  const everyWholeToken = tokens.every(token => words.has(token) || words.has(token.replace(/s$/,"")));
  const phrase = tokens.join(" ");
  if (everyWholeToken && phrase.length >= 3 && text.includes(phrase)) return 3;
  return hits === tokens.length && everyWholeToken ? 2 : 1;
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

export function analyzePayments(input, invoices, statements, linkedUnits, today, linkedAt = null) {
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
    if (!input.cpf && (linkedUnits.length !== 1 || linkedUnits[0] !== input.unit)) review.push({...record, type:"Boleto com pagador vinculado a várias unidades"});
    else if (!input.cpf && (!linkedAt || !day(invoice.created_at) || day(invoice.created_at) <= linkedAt)) {
      review.push({...record, type:"Vínculo da unidade sem vigência comprovada na emissão"});
    }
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
      if (!inRange(date) || (row.type !== "credit" && !(input.cpf && row.type === "debit"))) return;
      const reference = row.entryId || statement.id + " · linha " + (index + 1);
      if (input.cpf && input.payerKey && row.counterPartyKey === input.payerKey) {
        bank.push({ref:reference,date,value:row.amountCents,
          type:(row.type === "debit" ? "Saída" : "Entrada") + (row.transactionType ? " · " + row.transactionType : " no extrato")});
        return;
      }
      if (input.cpf) return;
      const agreement = row.attributionKind === "shared_agreement";
      const units = [...new Set(Array.isArray(row.candidateUnits) ? row.candidateUnits : [])];
      if (!units.includes(input.unit)) return;
      const matched = !agreement && units.length === 1 && row.invoiceMatched === true &&
        (!row.matchStatus || row.matchStatus === "matched");
      (matched ? bank : review).push({
        ref:reference, date, value:row.amountCents,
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

export function statusDistribution(paid, pending, overdue, cancelled) {
  const total = paid.length + pending.length + overdue.length + cancelled.length;
  return [
    ["Pagos","paid",paid.length],
    ["A vencer","open",pending.length],
    ["Vencidos","overdue",overdue.length],
    ["Cancelados","cancelled",cancelled.length],
  ].map(([label,tone,count]) => ({label,tone,count,share:total ? count / total : 0}));
}

function add(parent, tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  parent.append(node);
  return node;
}

function renderChart(parent, distribution) {
  const slices = distribution.filter(item => item.count > 0);
  if (!slices.length) return;
  const chart = add(parent,"section","","fa-chart");
  add(chart,"h5","Boletos por situação");
  add(chart,"p","Distribuição por quantidade no período consultado.","fa-muted");
  const layout = add(chart,"div","","fa-pie-layout");
  const pie = add(layout,"div","","fa-pie");
  pie.setAttribute("aria-hidden","true");
  let angle = 0;
  const stops = slices.map(({tone,share}, index) => {
    const start = angle;
    angle = index === slices.length - 1 ? 100 : angle + share * 100;
    return "var(--fa-" + tone + "-color) " + start + "% " + angle + "%";
  });
  pie.style.background = slices.length === 1
    ? "var(--fa-" + slices[0].tone + "-color)"
    : "conic-gradient(" + stops.join(", ") + ")";
  const legend = add(layout,"ul","","fa-pie-legend");
  const percent = new Intl.NumberFormat("pt-BR",{style:"percent",maximumFractionDigits:1});
  for (const {label,tone,count,share} of distribution) {
    const item = add(legend,"li","","fa-" + tone);
    add(item,"span",label);
    add(item,"strong",count + " · " + percent.format(share));
  }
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
  for (const label of ["Vencimento","Pagamento ou movimentação","Situação","Valor","Referência"]) {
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


function addPdfButton(answer,status,reportTitle) {
  const pdfButton = add(answer,"button","Gerar PDF da consulta","fa-pdf-button");
  pdfButton.type = "button";
  pdfButton.addEventListener("click", () => {
    const report = window.open("", "_blank");
    if (!report) {
      status.textContent = "Permita pop-ups para gerar o PDF desta consulta.";
      return;
    }
    report.opener = null;
    report.document.title = reportTitle;
    const style = report.document.createElement("style");
    style.textContent = "@page{size:A4;margin:16mm}body{font:14px Arial,sans-serif;color:#17324d;line-height:1.45}h1{font-size:20px;margin:0 0 6px}h2,h3,h4{break-after:avoid}table{width:100%;border-collapse:collapse;font-size:11px}th,td{padding:6px;border-bottom:1px solid #d8e1ea;text-align:left;vertical-align:top}.fa-kpis{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}.fa-kpi,.fa-chart,.fa-records,.fa-sources,.fa-broad-results{border:1px solid #d8e1ea;border-radius:7px;padding:8px;margin:8px 0}.fa-records details{display:block}.fa-records summary,.fa-sources summary{font-weight:bold}.fa-table-scroll{overflow:visible}.fa-records table{min-width:0}.fa-pie{display:none}.fa-pie-legend{list-style:none;padding:0}.fa-pdf-button,.fa-broad-export{display:none!important}";
    report.document.head.append(style);
    const heading = report.document.createElement("h1");
    heading.textContent = reportTitle;
    const generated = report.document.createElement("p");
    generated.textContent = "Gerado em " + new Date().toLocaleString("pt-BR",{timeZone:"America/Fortaleza"}) + " · Portal Financeiro Vinnas Del Mar";
    const content = answer.cloneNode(true);
    const action = content.querySelector(".fa-pdf-button");
    if (action) action.remove();
    content.querySelectorAll("details").forEach(item => { item.open = true; });
    report.document.body.append(heading,generated,content);
    report.document.close();
    report.focus();
    report.print();
  });
}

async function performBroadSearch(question,answer,status,ctx,active) {
  const spec = broadQuerySpec(question);
  const fullNameOnly = arguments.length > 5 && arguments[5] === true;
  const nameQuery = normalize(String(question || "").trim().replace(/^@/,""));
  const {db,collection,getDocsFromServer,documentId,where} = ctx;
  const currentMonth = localDate.format(new Date()).slice(0,7);
  const [residentSnap,payerSnap,invoiceDocs,statementDocs] = await Promise.all([
    getDocsFromServer(collection(db,"residents")),
    getDocsFromServer(collection(db,"cora_import_private")),
    readPages(ctx,collection(db,"cora_invoice_private"),[],active),
    readPages(ctx,collection(db,"finance_admin"),[
      where(documentId(),">=","2019-01"),
      where(documentId(),"<=",currentMonth),
    ],active),
  ]);
  if (!active()) return;
  const payers = new Map();
  for (const item of payerSnap.docs) {
    const data = item.data();
    payers.set(item.id,{name:typeof data.name==="string"?data.name.trim():"",document:typeof data.document==="string"?data.document:""});
  }
  const residentsByPayer = new Map();
  const candidates = [];
  const push = (source,summary,searchable,dateValue,valueCents,reference,matchLabel,extra="",exactName=false) => {
    if (fullNameOnly && !exactName) return;
    const score = fullNameOnly ? (exactName ? 3 : 0) : broadMatchScore(spec,searchable,dateValue,valueCents);
    if (!score) return;
    candidates.push({score,source,summary,date:dateValue||"",value:valueCents,reference:reference||"—",match:score===3?"Correspondência exata":score===2?"Correspondência completa dos termos":"Correspondência parcial",extra});
  };
  for (const item of residentSnap.docs) {
    const data = item.data();
    const name = typeof data.responsible==="string"&&data.responsible.trim()?data.responsible.trim():typeof data.owner==="string"?data.owner.trim():"";
    const cpf = typeof data.cpf==="string"?data.cpf.replace(/\D/g,""):"";
    if (name && validCpf(cpf)) {
      const key = await cpfPayerKey(cpf);
      const list = residentsByPayer.get(key)||[];
      list.push({unit:item.id,name});
      residentsByPayer.set(key,list);
    }
    if (name) push("Cadastro",name+" · Apartamento "+item.id,[name,"apartamento "+item.id,"unidade "+item.id].join(" "), "",null,item.id,"","",fullNameMatches(nameQuery,name));
  }
  for (const [key,payer] of payers) {
    const unitsForPayer = residentsByPayer.get(key)||[];
    const residentNames = unitsForPayer.map(item=>item.name).join(" ");
    if (payer.name) push("Cadastro Cora",payer.name+" · Cadastro de pagador",[payer.name,residentNames].join(" "),"",null,key.slice(0,12),"","",fullNameMatches(nameQuery,payer.name)||unitsForPayer.some(value=>fullNameMatches(nameQuery,value.name)));
  }
  for (const item of invoiceDocs) {
    const data = item.data();
    const payer = payers.get(data.payer)||{};
    const residentMatches = residentsByPayer.get(data.payer)||[];
    const residentNames = residentMatches.map(value=>value.name).join(" ");
    const units = [...new Set(residentMatches.map(value=>value.unit))];
    const statusText = String(data.status||"").toUpperCase();
    const paid = statusText==="PAID";
    const dateValue = paid?day(data.paid_at):day(data.due_date);
    const value = paid?data.total_paid:data.total_amount;
    const statusLabel = paid ? "Pago · pagamento efetuado" : ["OPEN","PENDING"].includes(statusText) ? "Em aberto · a vencer" : ["LATE","OVERDUE"].includes(statusText) ? "Vencido" : ["CANCELLED","CANCELED"].includes(statusText) ? "Cancelado" : statusText || "Situação não informada";
    const name = payer.name||residentNames;
    const summary = (name?name+" · ":"")+"Boleto "+statusLabel+(units.length===1?" · AP "+units[0]:"");
    const searchable = [name,residentNames,statusLabel,statusText,data.id,item.id,data.due_date,data.paid_at,dateValue,amount(value),String(value??"")].join(" ");
    push("Boleto",summary,searchable,dateValue,value,data.id||item.id,"","",fullNameMatches(nameQuery,payer.name)||residentMatches.some(value=>fullNameMatches(nameQuery,value.name)));
  }
  for (const statement of statementDocs) {
    const data = statement.data();
    if (data.statementSchema!==2||!Array.isArray(data.statementEntries)) continue;
    for (const row of data.statementEntries) {
      const direction = row.type==="debit"?"Saída":"Entrada";
      const description = String(row.description||"").trim();
      const counterparty = String(row.counterPartyName||row.payerName||"").trim();
      const txType = String(row.transactionType||"").trim();
      const searchable = [description,counterparty,txType,direction,row.type==="credit"?"recebimento pagamento entrada":"pagamento saída débito",row.date,displayDay(row.date),amount(row.amountCents),String(row.entryId||""),...(Array.isArray(row.candidateUnits)?row.candidateUnits.map(unit=>"AP "+unit):[])].join(" ");
      const summary = [direction,txType,counterparty,description].filter(Boolean).join(" · ")||"Movimentação bancária";
      push("Extrato Cora",summary,searchable,day(row.date),row.amountCents,row.entryId||statement.id,"",counterparty?"Nome informado pelo banco; vínculo pessoal não confirmado":"",fullNameMatches(nameQuery,counterparty));
    }
  }
  if (!active()) return;
  candidates.sort((a,b)=>b.score-a.score||(b.date||"").localeCompare(a.date||""));
  const shown = candidates.slice(0,500);
  add(answer,"h4",fullNameOnly?"Resultados pelo nome completo":"Resultados da pesquisa ampla");
  add(answer,"p",(fullNameOnly?"Nome completo: ":"Pesquisa: ")+maskCpf(question),"fa-muted");
  add(answer,"p",candidates.length+" correspondência(s) encontrada(s) em "+residentSnap.size+" cadastro(s), "+payerSnap.size+" pagador(es) Cora, "+invoiceDocs.length+" boleto(s) e "+statementDocs.filter(item=>/^\\d{4}-\\d{2}$/.test(item.id)).length+" mês(es) de extrato.");
  add(answer,"p","Correspondências parciais são resultados textuais; não comprovam, por si só, que uma movimentação pertence a determinado condômino.","fa-muted");
  if (!shown.length) add(answer,"p","Nenhum registro correspondente foi localizado nas fontes disponíveis.","fa-muted");
  if (candidates.length>shown.length) add(answer,"p","Exibindo os 500 resultados mais relevantes. Refine os termos para reduzir a lista.","fa-muted");
  if (shown.length) {
    const section=add(answer,"section","","fa-broad-results");
    const table=add(section,"table","");
    const header=add(table.createTHead(),"tr","");
    for(const label of ["Data","Fonte","Correspondência","Informação localizada","Valor","Referência"]) add(header,"th",label).scope="col";
    const body=table.createTBody();
    for(const item of shown){
      const row=add(body,"tr","");
      add(row,"td",displayDay(item.date));
      add(row,"td",item.source);
      add(row,"td",item.match);
      const info=add(row,"td",item.summary);
      if(item.extra) add(info,"small",item.extra);
      add(row,"td",cents(item.value)?amount(item.value):"—");
      add(row,"td",String(item.reference));
    }
  }
  const sources=add(answer,"details","","fa-sources");
  add(sources,"summary","Fontes consultadas e critérios");
  add(sources,"p","Cadastros: residents e cora_import_private. Boletos: cora_invoice_private. Extratos: finance_admin, apenas meses com statementSchema 2.");
  add(sources,"p","A pesquisa compara partes dos nomes, descrições, situação, tipo de transação, data, valor e referência. Documentos pessoais não são exibidos integralmente.");
  add(sources,"p","Boletos são relacionados ao nome do pagador pelo identificador interno da Cora; nomes de contraparte em extratos são correspondências textuais e não estabelecem vínculo cadastral.");
  addPdfButton(answer,status,(fullNameOnly?"Relatório por nome completo — ":"Relatório de pesquisa ampla — ")+maskCpf(question));
}


export function renderFinancialAssistant(container, ctx) {
  const {active, units, db, doc, collection, getDocFromServer, getDocsFromServer, query, where, documentId, limit, orderBy} = ctx;
  container.classList.add("fa-chat");
  add(container,"h3","Assistente Financeiro","fa-heading");
  const conversation = add(container,"div","","fa-transcript");
  conversation.setAttribute("aria-label","Conversa");
  conversation.setAttribute("role","region");
  conversation.tabIndex = 0;
  const welcome = add(conversation,"div","","fa-welcome");
  add(welcome,"strong","Qual CPF ou apartamento você quer analisar?");
  add(welcome,"p","O assistente consulta todo o histórico importado quando você não indica um período.");
  const form = add(container,"form","","fa-composer");
  const modeBox = add(form,"label","","fa-search-mode");
  add(modeBox,"span","Modo de pesquisa");
  const mode = add(modeBox,"select","");
  for (const [value,label] of [["exact","Consulta direcionada · CPF / @ / AP"],["name","Nome completo"],["broad","Pesquisa ampla"]]) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = label;
    mode.append(option);
  }
  const field = add(form,"textarea","");
  field.rows = 1;
  field.required = true;
  field.maxLength = 300;
  field.setAttribute("aria-label","Mensagem ao Assistente Financeiro");
  field.placeholder = "Digite @ para localizar um condômino ou faça sua pergunta";
  field.autocomplete = "off";
  const mentions = add(form,"div","","fa-mentions");
  mentions.hidden = true;
  let mentionRequest = 0;
  let selectedMention = null;
  let mentionRecords = null;
  field.oninput = async () => {
    const match = field.value.match(/(?:^|\s)@([^\s@]*)$/);
    const request = ++mentionRequest;
    mentions.replaceChildren();
    mentions.hidden = true;
    if (!match || !active()) return;
    previous = null;
    selectedMention = null;
    const term = normalize(match[1].trim());
    try {
      if (!mentionRecords) {
        const [residentSnapshot, payerSnapshot] = await Promise.all([
          getDocsFromServer(collection(db,"residents")),
          getDocsFromServer(collection(db,"cora_import_private")),
        ]);
        if (request !== mentionRequest || !active() || !field.isConnected) return;
        const records = new Map();
        for (const item of residentSnapshot.docs) {
          const data = item.data();
          const cpf = typeof data.cpf === "string" ? data.cpf.replace(/\D/g,"") : "";
          const name = typeof data.responsible === "string" && data.responsible.trim()
            ? data.responsible.trim() : typeof data.owner === "string" ? data.owner.trim() : "";
          if (validCpf(cpf) && name) records.set(cpf,{cpf,name,unit:item.id,payer:null});
        }
        for (const item of payerSnapshot.docs) {
          const data = item.data();
          const cpf = typeof data.document === "string" ? data.document.replace(/\D/g,"") : "";
          if (!validCpf(cpf) || typeof data.name !== "string" || !data.name.trim()) continue;
          const previousRecord = records.get(cpf);
          records.set(cpf,{cpf,name:previousRecord?.name || data.name.trim(),unit:previousRecord?.unit || null,payer:item.id});
        }
        mentionRecords = [...records.values()].sort((a,b)=>a.name.localeCompare(b.name,"pt-BR"));
      }
      if (request !== mentionRequest || !active() || !field.isConnected) return;
      const candidates = mentionRecords.filter(item => !term || normalize(item.name).includes(term)).slice(0,10);
      if (!candidates.length) add(mentions,"p",term ? "Nenhum condômino encontrado." : "Nenhum cadastro localizado.","fa-muted");
      for (const record of candidates) {
        const button = add(mentions,"button","");
        button.type = "button";
        button.className = "fa-mention-option";
        button.textContent = record.name + (record.unit ? " · AP " + record.unit : " · Cadastro Cora");
        button.onclick = () => {
          if (!validCpf(record.cpf) || !active()) return;
          const token = field.value.match(/(?:^|\s)@([^\s@]*)$/);
          if (token) field.value = field.value.slice(0, token.index) + (token[0].startsWith(" ") ? " " : "") + "@" + record.name;
          selectedMention = record;
          previous = {cpf:record.cpf};
          mentions.replaceChildren();
          mentions.hidden = true;
          field.focus();
        };
      }
      mentions.hidden = false;
    } catch {
      if (request === mentionRequest && active()) {
        add(mentions,"p","Não foi possível carregar os condôminos. Verifique seu acesso.","fa-muted");
        mentions.hidden = false;
      }
    }
  };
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
    add(turn,"p",maskCpf(question),"fa-question");
    const answer = add(turn,"div","","fa-answer");
    const progress = add(answer,"p","Consultando o histórico…","fa-muted");
    field.value = "";
    turn.scrollIntoView({block:"start"});
    if (mode.value === "broad" || mode.value === "name") {
      submit.disabled = true;
      status.textContent = mode.value === "name" ? "Localizando o nome completo e os registros financeiros associados…" : "Pesquisando cadastros, boletos e extratos de todo o histórico importado…";
      try {
        await performBroadSearch(question,answer,status,ctx,active,mode.value === "name");
        status.textContent = mode.value === "name" ? "Pesquisa por nome completo concluída." : "Pesquisa ampla concluída.";
      } catch {
        if (active()) {
          answer.replaceChildren();
          add(answer,"p","Não foi possível concluir a pesquisa ampla. Verifique seu acesso e tente novamente.");
          status.textContent = "Pesquisa ampla interrompida.";
        }
      } finally {
        if (active()) submit.disabled = false;
      }
      return;
    }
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
      const link = input.cpf ? null : (await getDocFromServer(doc(db,"unit_payer_links",input.unit))).data();
      if (!active()) return;
      const payer = input.cpf ? await cpfPayerKey(input.cpf) : link?.payer || link?.payerKey || link?.payerId;
      input.payerKey = payer;
      const [invoiceDocs, links, statements] = await Promise.all([
        payer ? readPages(ctx,collection(db,"cora_invoice_private"),[where("payer","==",payer)],active) : [],
        payer && !input.cpf ? getDocsFromServer(collection(db,"unit_payer_links")) : {docs:[]},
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
      const confirmedLink = links.docs.find(item => item.id === input.unit)?.data();
      const stamp = confirmedLink?.updatedAt?.toMillis?.();
      const linkedAt = Number.isFinite(stamp) ? localDate.format(new Date(stamp)) : null;
      const result = analyzePayments(input,invoices,monthly,linkedUnits,localDate.format(new Date()),linkedAt);
      previous = input;
      progress.remove();
      const {paid,open,cancelled,review,bank,coverage,unavailable} = result;
      const overdue = open.filter(item => item.overdue);
      const pending = open.filter(item => !item.overdue);
      add(answer,"h4",input.cpf ? "Boletos do CPF " + maskCpf(input.cpf) : "Apartamento " + input.unit);
      add(answer,"p",input.from ? displayDay(input.from) + " a " + displayDay(input.to) : input.to ? "Até " + displayDay(input.to) : "Todo o histórico importado","fa-muted");
      const cards = add(answer,"div","","fa-kpis");
      const linked = linkedUnits.length === 1 && linkedUnits[0] === input.unit;
      for (const [title, records, tone] of [["Pagos",paid,"paid"],["A vencer",pending,"open"],["Vencidos",overdue,"overdue"],["Para conferir",review,"review"]]) {
        const card = add(cards,"div","","fa-kpi fa-" + tone);
        add(card,"span",title);
        const {total,missing} = summarizeValues(records);
        const known = records.length - missing;
        const usable = input.cpf || linked || tone === "review";
        add(card,"strong",tone === "review" ? String(records.length) : !usable || !known && missing ? "—" : amount(total));
        if (tone !== "review") {
          add(card,"small",!usable ? "Vínculo a conferir" : records.length + " boleto(s)" +
            (missing ? " · " + missing + " sem valor registrado" : ""));
          if (known && missing) add(card,"small","Subtotal dos valores disponíveis");
        }
      }
      if (![paid,open,cancelled,review,bank].some(records => records.length)) {
        add(answer,"p",input.cpf ? "Nenhum boleto com esse CPF foi localizado no período." : "Nenhum lançamento localizado para a unidade no período.","fa-muted");
      }
      renderChart(answer,statusDistribution(paid,pending,overdue,cancelled));
      for (const [title, records] of [["Boletos pagos",paid],["Boletos a vencer",pending],["Boletos vencidos",overdue],
          ["Boletos cancelados",cancelled],["Movimentações no extrato",bank],["Pendências para conferência",review]]) {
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
      if (input.cpf) {
        add(sources,"p","Boletos · consulta pelo identificador do pagador vinculado ao CPF na Cora. Pagos são filtrados pela data de pagamento; os demais, pelo vencimento.");
        add(sources,"p","Extratos Cora · entradas e saídas identificadas pelo CPF/CNPJ da contraparte quando esse documento é fornecido pelo banco. Movimentações sem documento identificável não são atribuídas apenas pelo nome.");
        add(sources,"p","Extrato · atualização mais recente entre os meses consultados: " + updated(monthly.map(item => item.data.statementUpdatedAt)));
      } else {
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
        if (linked) add(sources,"p","Boletos anteriores ou emitidos no dia da última confirmação do vínculo ficam em revisão. Pagos são filtrados pela data de pagamento; em aberto, pelo vencimento.");
        if (linked && linkedAt) add(sources,"p","Última confirmação do vínculo cadastral: " + displayDay(linkedAt) + ".");
        if (linked && !linkedAt) add(sources,"p","Vínculo sem data registrada. Os boletos ficam em revisão.");
      }
      if (unavailable) add(sources,"p",unavailable + " boleto(s) sem data válida para análise.");
      addPdfButton(answer,status,input.cpf ? "Relatório financeiro — CPF " + maskCpf(input.cpf) : "Relatório financeiro — Apartamento " + input.unit);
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
