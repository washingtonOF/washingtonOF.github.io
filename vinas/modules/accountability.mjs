const maxPdfBytes = 675000;
const pageSize = 25;

function add(parent, tag, text) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  parent.append(node);
  return node;
}

function button(parent, text, type = "button") {
  const node = add(parent, "button", text);
  node.type = type;
  node.className = "action";
  node.style.width = "auto";
  return node;
}

const activePdfPattern = /\/(?:JavaScript|JS|OpenAction|AA|Launch|EmbeddedFiles?|RichMedia|XFA|SubmitForm|ImportData|GoToR|GoToE)(?=[\s<>()\[\]{}/%])/;
export function assertSafePdfBytes(bytes) {
  const head = new TextDecoder().decode(bytes.slice(0, 8));
  const tail = new TextDecoder().decode(bytes.slice(-1024));
  if (!/^%PDF-\d\.\d/.test(head) || !tail.includes("%%EOF")) {
    throw new Error("Selecione um arquivo PDF válido.");
  }
  // Reject active content (scripts, auto-open actions, embedded files,
  // form submission) so a published PDF cannot act on a resident's device.
  // Compressed object streams can hide these names, so this is a barrier,
  // not a guarantee; the download path applies the same check.
  // PDF names may hex-escape letters (/J#61vaScript); normalize before
  // matching so an encoded active name cannot slip past the pattern.
  const decoded = new TextDecoder("latin1").decode(bytes)
    .replace(/#([0-9A-Fa-f]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
  if (activePdfPattern.test(decoded)) {
    throw new Error("PDF com conteúdo ativo (script, ação automática ou arquivo embutido) não é aceito. Gere uma cópia simples do PDF e tente de novo.");
  }
}

export async function encodeAccountabilityPdf(file) {
  if (file.size > maxPdfBytes) throw new Error("O PDF deve ter até 675 KB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  assertSafePdfBytes(bytes);
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 8192) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  }
  return btoa(binary);
}

function downloadPdf(encoded, title) {
  const bytes = Uint8Array.from(atob(encoded), part => part.charCodeAt(0));
  assertSafePdfBytes(bytes);
  const url = URL.createObjectURL(new Blob([bytes], {type:"application/pdf"}));
  const link = document.createElement("a");
  link.href = url;
  link.download = title.replace(/[\\/:*?"<>|]/g, "-").slice(0, 120) + ".pdf";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export function renderAccountability(container, ctx) {
  const {auth, db, collection, doc, getDocFromServer, getDocsFromServer,
    query, orderBy, startAfter, limit, writeBatch, serverTimestamp, active, canPublish, audit} = ctx;
  add(container, "h3", ctx.title || "Prestação de contas");
  const publications = collection(db, "accountability_publications");
  const contents = collection(db, "accountability_contents");
  const feedback = add(container, "p");
  feedback.setAttribute("role", "status");
  let after = null;
  let loading = false;
  let refreshQueued = false;
  let refresh;

  if (canPublish) {
    const form = add(container, "form");
    form.className = "dashboard-toolbar";
    const field = (title, tag) => {
      const label = add(form, "label", title + " ");
      return add(label, tag);
    };
    const title = field("Título", "input");
    title.required = true;
    title.maxLength = 150;
    const period = field("Competência", "input");
    period.type = "month";
    period.required = true;
    const kind = field("Tipo de publicação", "select");
    kind.add(new Option("Arquivo PDF", "pdf"));
    kind.add(new Option("Análise em texto", "analysis"));
    const file = field("Arquivo PDF (até 675 KB)", "input");
    file.type = "file";
    file.accept = "application/pdf,.pdf";
    const analysis = field("Análise", "textarea");
    analysis.rows = 5;
    analysis.maxLength = 16000;
    function updateType() {
      const pdf = kind.value === "pdf";
      file.required = pdf;
      file.parentElement.hidden = !pdf;
      analysis.required = !pdf;
      analysis.parentElement.hidden = pdf;
    }
    kind.onchange = updateType;
    updateType();
    const publish = button(form, "Publicar para os condôminos", "submit");
    form.onsubmit = async event => {
      event.preventDefault();
      if (!active() || publish.disabled) return;
      const actor = auth.currentUser?.uid;
      const label = title.value.trim();
      const month = period.value;
      const type = kind.value;
      const selectedFile = file.files?.[0];
      const text = analysis.value.trim();
      if (!actor || !label || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) ||
          (type === "pdf" ? !selectedFile : !text)) {
        feedback.textContent = "Preencha o título, a competência e o conteúdo.";
        return;
      }
      if (!confirm("Publicar este conteúdo para todos os condôminos? Confira se contém somente informações compartilháveis.")) return;
      publish.disabled = true;
      try {
        const content = type === "pdf" ? {pdf:await encodeAccountabilityPdf(selectedFile)} : {text};
        if (!active() || auth.currentUser?.uid !== actor) return;
        const ref = doc(publications);
        const batch = writeBatch(db);
        batch.set(ref, {title:label, month, type, publishedBy:actor, publishedAt:serverTimestamp()});
        batch.set(doc(contents, ref.id), content);
        await batch.commit();
        if (!active()) return;
        form.reset();
        updateType();
        feedback.textContent = "Publicação disponível na área dos condôminos.";
        await refresh(true);
      } catch (error) {
        if (active()) feedback.textContent = error.code ? "A publicação não pôde ser salva. Verifique as permissões no Firebase." : error.message;
      } finally {
        publish.disabled = false;
      }
    };
  }

  const reload = button(container, "Atualizar publicações");
  const listing = add(container, "div");
  const listStatus = add(container, "p");
  listStatus.setAttribute("role", "status");
  const more = button(container, "Carregar mais publicações");
  more.hidden = true;

  function showPublication(snapshot) {
    const data = snapshot.data();
    const card = add(listing, "article");
    card.className = "notice";
    add(card, "h4", data.title);
    add(card, "p", (data.type === "pdf" ? "PDF" : "Análise") + " · " + data.month.split("-").reverse().join("/"));
    const open = button(card, data.type === "pdf" ? "Baixar PDF" : "Ler análise");
    const detail = add(card, "div");
    open.onclick = async () => {
      if (!active() || open.disabled) return;
      if (data.type === "analysis" && detail.textContent) {
        detail.replaceChildren();
        open.textContent = "Ler análise";
        return;
      }
      open.disabled = true;
      try {
        const snap = await getDocFromServer(doc(contents, snapshot.id));
        if (!active() || !card.isConnected) return;
        if (!snap.exists()) throw new Error("Documento indisponível");
        if (data.type === "pdf") {
          downloadPdf(snap.data().pdf, data.title);
          audit("download", "Prestação de contas");
        } else {
          const body = add(detail, "p", snap.data().text);
          body.style.whiteSpace = "pre-wrap";
          open.textContent = "Ocultar análise";
        }
      } catch {
        if (active() && card.isConnected) listStatus.textContent = "Não foi possível abrir a publicação.";
      } finally {
        open.disabled = false;
      }
    };
  }

  refresh = async (reset = false) => {
    if (!active()) return;
    if (loading) {
      refreshQueued ||= reset;
      return;
    }
    if (reset) {
      listing.replaceChildren();
      after = null;
    }
    loading = true;
    more.disabled = true;
    listStatus.textContent = "Consultando publicações…";
    try {
      const filters = [orderBy("publishedAt","desc")];
      if (after) filters.push(startAfter(after));
      const page = await getDocsFromServer(query(publications, ...filters, limit(pageSize)));
      if (!active()) return;
      page.docs.forEach(showPublication);
      after = page.docs.at(-1) || after;
      more.hidden = page.size < pageSize;
      listStatus.textContent = listing.children.length ? "" : "Nenhuma publicação disponível.";
    } catch {
      if (active()) listStatus.textContent = "Não foi possível consultar as publicações. A liberação pode estar pendente no Firebase.";
    } finally {
      more.disabled = false;
      loading = false;
      if (refreshQueued) {
        refreshQueued = false;
        await refresh(true);
      }
    }
  };
  reload.onclick = () => refresh(true);
  more.onclick = () => refresh();
  refresh();
}
