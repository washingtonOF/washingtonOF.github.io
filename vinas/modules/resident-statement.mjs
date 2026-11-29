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

function prepareDocument(popup, month, counts) {
  const doc = popup.document;
  doc.title = "Extrato consolidado – Vinnas Del Mar";
  doc.documentElement.lang = "pt-BR";
  const style = doc.createElement("style");
  style.textContent = "body{font:16px system-ui;color:#14243b;margin:2rem auto;padding:0 1rem;max-width:42rem}table{border-collapse:collapse}th,td{padding:.6rem;border:1px solid #9aa8b8;text-align:left}@media print{button{display:none}}";
  doc.head.append(style);
  const add = (tag, value, parent = doc.body) => {
    const node = doc.createElement(tag);
    node.textContent = value;
    parent.append(node);
    return node;
  };
  add("h1", "Condomínio Vinnas Del Mar");
  add("h2", "Extrato consolidado de boletos");
  add("p", "Competência: " + month.label);
  add("p", "Emissão: " + new Date().toLocaleString("pt-BR", {timeZone}));
  add("p", "Resumo de quantidades de boletos do condomínio.");
  const table = add("table", "");
  const head = add("tr", "", add("thead", "", table));
  add("th", "Situação", head).scope = "col";
  add("th", "Quantidade", head).scope = "col";
  const body = add("tbody", "", table);
  for (const [key, label] of Object.entries({paid:"Pagos", pending:"A vencer", overdue:"Vencidos", cancelled:"Cancelados", total:"Total"})) {
    const row = add("tr", "", body);
    add("th", label, row).scope = "row";
    add("td", String(counts[key]), row);
  }
  add("button", "Imprimir ou salvar PDF").onclick = () => popup.print();
}

export function renderResidentStatement(container, ctx) {
  const {auth, db, doc, getDocFromServer, runTransaction, serverTimestamp, active, audit} = ctx;
  const title = document.createElement("h2");
  title.textContent = "Extrato do condomínio";
  const help = document.createElement("p");
  help.textContent = "Selecione o mês atual ou o anterior. Cada conta pode emitir até dois extratos a cada sete dias.";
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
  container.append(title, help, label, button, status);

  button.onclick = async () => {
    if (button.disabled || !active()) return;
    const month = residentStatementMonths().find(item => item.key === select.value);
    if (!month) {
      status.textContent = "Só é possível emitir extratos do mês atual e do anterior. Para outro período, solicite aos administradores.";
      return;
    }
    const popup = window.open("", "_blank");
    if (!popup) {
      status.textContent = "Permita a abertura de janelas para emitir o extrato.";
      return;
    }
    popup.opener = null;
    popup.document.body.textContent = "Preparando extrato…";
    button.disabled = true;
    status.textContent = "Preparando extrato…";
    let issued = false;
    try {
      const snapshot = await getDocFromServer(doc(db, "finance_public", month.key));
      if (!active() || popup.closed) return;
      const counts = snapshot.data()?.invoiceCounts;
      if (!["paid", "pending", "overdue", "cancelled", "total"].every(key => Number.isSafeInteger(counts?.[key]) && counts[key] >= 0)) {
        status.textContent = "O extrato dessa competência ainda está indisponível. Caso necessário, solicite aos administradores.";
        return;
      }
      issued = await reserveStatement(
        db, doc(db, "resident_statement_quota", auth.currentUser.uid),
        runTransaction, serverTimestamp, () => active() && !popup.closed
      );
      if (!active() || popup.closed) return;
      if (!issued) {
        status.textContent = limitMessage;
        return;
      }
      popup.document.body.replaceChildren();
      prepareDocument(popup, month, counts);
      status.textContent = "Extrato emitido.";
      audit("pdf", "Extrato do condomínio");
    } catch (error) {
      issued = false;
      if (active()) {
        status.textContent = error.code === "permission-denied"
          ? "A emissão ainda não está habilitada para este acesso. Solicite o extrato aos administradores."
          : "Não foi possível emitir o extrato. Tente novamente ou solicite aos administradores.";
      }
    } finally {
      if (!issued || !active()) popup.close();
      button.disabled = false;
    }
  };
}
