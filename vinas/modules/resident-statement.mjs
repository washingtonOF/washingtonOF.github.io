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

function renderStatementGrid(container, month, counts) {
  const add = (tag, text, parent) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    parent.append(node);
    return node;
  };
  const table = add("table", "", container);
  table.className = "dashboard-table";
  const caption = add("caption", "Resumo de boletos de " + month.label, table);
  caption.style.cssText = "text-align:left;font-weight:600;padding:12px 0";
  const head = add("tr", "", add("thead", "", table));
  add("th", "Situação", head).scope = "col";
  add("th", "Quantidade", head).scope = "col";
  const body = add("tbody", "", table);
  for (const [key, label] of Object.entries({paid:"Pagos", pending:"A vencer", overdue:"Vencidos", cancelled:"Cancelados", total:"Total"})) {
    const row = add("tr", "", body);
    add("th", label, row).scope = "row";
    add("td", String(counts[key]), row);
  }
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
      const counts = snapshot.data()?.invoiceCounts;
      if (!["paid", "pending", "overdue", "cancelled", "total"].every(key => Number.isSafeInteger(counts?.[key]) && counts[key] >= 0)) {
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
      renderStatementGrid(result, month, counts);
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
