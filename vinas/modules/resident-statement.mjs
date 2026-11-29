const timeZone = "America/Fortaleza";
const monthFormat = new Intl.DateTimeFormat("en-CA", {year:"numeric", month:"2-digit", timeZone});
const monthLabel = new Intl.DateTimeFormat("pt-BR", {year:"numeric", month:"long", timeZone:"UTC"});
const weekMs = 7 * 24 * 60 * 60 * 1000;
const limitMessage = "Você atingiu o limite de dois extratos a cada sete dias. Não é possível emitir um novo extrato agora. Caso necessário, solicite o extrato aos administradores.";

export function residentStatementMonths(now = new Date()) {
  const parts = monthFormat.formatToParts(now);
  const year = Number(parts.find(part => part.type === "year").value);
  const month = Number(parts.find(part => part.type === "month").value);
  return [month - 1, month - 2].map(index => {
    const date = new Date(Date.UTC(year, index, 1));
    return {key:date.toISOString().slice(0, 7), label:monthLabel.format(date)};
  });
}

export async function reserveStatement(db, ref, runTransaction, serverTimestamp, active) {
  return runTransaction(db, async transaction => {
    const snapshot = await transaction.get(ref);
    const quota = snapshot.data();
    if (!active()) return false;
    if (quota?.previous && quota.previous.toMillis() > Date.now() - weekMs) return false;
    transaction.set(ref, {latest:serverTimestamp(), previous:quota?.latest ?? null});
    return true;
  });
}

export function validStatement(statement, month) {
  const cents = value => Number.isSafeInteger(value) && value >= 0;
  const date = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && value.slice(0,7) === month;
  if (statement?.schema !== 1 || !Array.isArray(statement.days) || !date(statement.from) || !date(statement.to) || statement.from > statement.to) return false;
  const totals = {credit:0, debit:0};
  let previous = "";
  for (const row of statement.days) {
    if (!date(row.date) || row.date <= previous || row.date < statement.from || row.date > statement.to ||
        !cents(row.credit) || !cents(row.debit)) return false;
    previous = row.date;
    totals.credit += row.credit;
    totals.debit += row.debit;
  }
  return ["credit","debit"].every(kind =>
    cents(totals[kind]) && totals[kind] === statement.totalsCents?.[kind]);
}

function renderStatementGrid(container, month, statement) {
  const add = (tag, text, parent) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    parent.append(node);
    return node;
  };
  const money = cents => (cents/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});
  const day = value => value.split("-").reverse().join("/");
  const updatedAt = statement.sourceUpdatedAt?.toDate?.();
  const totals = add("div","",container);
  totals.className = "dashboard-kpis";
  for (const [label,cents] of [["Entradas",statement.totalsCents.credit],["Saídas",statement.totalsCents.debit],["Resultado",statement.totalsCents.credit-statement.totalsCents.debit]]) {
    const card = add("div",label,totals);
    add("strong",money(cents),card);
  }
  add("p","Cobertura: "+day(statement.from)+" a "+day(statement.to)
    +(updatedAt ? " · Atualizado em "+updatedAt.toLocaleString("pt-BR",{timeZone}) : ""),container);
  const table = add("table","",container);
  table.className = "dashboard-table";
  const caption = add("caption","Movimentações consolidadas de "+month.label,table);
  caption.style.cssText = "text-align:left;font-weight:600;padding:12px 0";
  const head = add("tr","",add("thead","",table));
  for (const label of ["Data","Entradas","Saídas","Resultado do dia"]) add("th",label,head).scope="col";
  const body = add("tbody","",table);
  for (const entry of statement.days) {
    const row = add("tr","",body);
    add("th",day(entry.date),row).scope="row";
    for (const amount of [entry.credit,entry.debit,entry.credit-entry.debit]) add("td",money(amount),row);
  }
  if (!statement.days.length) add("p","Sem movimentações na cobertura informada.",container);
}

export function renderResidentStatement(container, ctx) {
  const {auth, db, doc, getDocFromServer, runTransaction, serverTimestamp, active, audit} = ctx;
  const title = document.createElement("h2");
  title.textContent = "Extrato do condomínio";
  const help = document.createElement("p");
  help.textContent = "Selecione o mês.";
  const label = document.createElement("label");
  label.textContent = "Competência ";
  const select = document.createElement("select");
  for (const month of residentStatementMonths()) {
    select.add(new Option(month.label, month.key));
  }
  label.append(select);
  const button = document.createElement("button");
  button.type = "button";
  button.className = "action";
  button.textContent = "Solicitar extrato";
  const status = document.createElement("p");
  status.setAttribute("role", "status");
  const result = document.createElement("div");
  result.className = "dashboard-scroll";
  result.setAttribute("aria-label", "Planilha do extrato");
  select.onchange = () => {
    result.replaceChildren();
    status.textContent = "";
  };
  container.append(title, help, label, button, status, result);

  button.onclick = async () => {
    if (button.disabled || !active()) return;
    const month = residentStatementMonths().find(item => item.key === select.value);
    if (!month) {
      status.textContent = "Atualize a página e selecione o mês.";
      return;
    }
    button.disabled = select.disabled = true;
    status.textContent = "Consultando extrato…";
    try {
      const snapshot = await getDocFromServer(doc(db, "finance_public", month.key));
      if (!active()) return;
      const statement = snapshot.data()?.bankStatement;
      if (!validStatement(statement, month.key)) {
        status.textContent = "O extrato dessa competência ainda está indisponível. Caso necessário, solicite o extrato aos administradores.";
        return;
      }
      const allowed = await reserveStatement(
        db, doc(db, "resident_statement_quota", auth.currentUser.uid),
        runTransaction, serverTimestamp, active
      );
      if (!active()) return;
      if (!allowed) {
        status.textContent = limitMessage;
        return;
      }
      result.replaceChildren();
      renderStatementGrid(result, month, statement);
      status.textContent = "";
      audit("navigation", "Consulta de extrato do condomínio");
    } catch (error) {
      if (active()) {
        status.textContent = error.code === "permission-denied"
          ? "A consulta ainda não está habilitada para este acesso. Solicite o extrato aos administradores."
          : "Não foi possível consultar o extrato. Tente novamente ou solicite aos administradores.";
      }
    } finally {
      button.disabled = select.disabled = false;
    }
  };
}
