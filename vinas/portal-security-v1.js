
import {initializeApp} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import {initializeAppCheck,ReCaptchaEnterpriseProvider,getToken} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app-check.js";
import {getAuth,GoogleAuthProvider,signInWithPopup,signInWithEmailAndPassword,createUserWithEmailAndPassword,sendEmailVerification,sendPasswordResetEmail,onAuthStateChanged,signOut,setPersistence,browserLocalPersistence,verifyBeforeUpdateEmail,reauthenticateWithCredential,EmailAuthProvider} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
// Fail before initializing Firebase if the portal is embedded or served in an insecure context.
if (window.self !== window.top || !window.isSecureContext) {
 const notice = document.createElement("main");
 const heading = document.createElement("h1");
 heading.textContent = "Abra o portal diretamente por HTTPS";
 const link = document.createElement("a");
 const secureUrl = new URL(window.location.href);
 secureUrl.protocol = "https:";
 link.href = secureUrl.href;
 link.target = "_blank";
 link.rel = "noopener noreferrer";
 link.textContent = "Abrir o portal seguro";
 notice.append(heading, link);
 document.body.replaceChildren(notice);
 throw new Error("Portal requires a secure top-level browsing context");
}

const app=initializeApp({apiKey:"AIzaSyAr7nCnvp__1lDlYgo9SHW02k34Ba7SGg4",authDomain:"vinnas-del-mar-finance.firebaseapp.com",projectId:"vinnas-del-mar-finance",storageBucket:"vinnas-del-mar-finance.firebasestorage.app",messagingSenderId:"445302387339",appId:"1:445302387339:web:0ad6fb7ea0757e5c025a8e"});
import {getFirestore,doc,getDoc,setDoc,collection,onSnapshot,updateDoc,serverTimestamp,getDocFromServer,getDocsFromServer,query,where,writeBatch,orderBy,limit,addDoc,documentId,startAfter,runTransaction} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
// Initialize App Check before Auth/Firestore and request a token on landing so verified activity is generated before login. Failure never blocks access while enforcement is off.
const appCheckSiteKey=document.querySelector('meta[name="isamig-app-check-site-key"]')?.content.trim();
// App Check state is observable for support (never the token itself) and a
// failure never blocks sign-in while enforcement is off: legitimate users
// keep working, but the failure is no longer silent.
window.__vinasAppCheckState="pending";
if(!appCheckSiteKey){window.__vinasAppCheckState="missing-site-key";console.warn("App Check site key missing; continuing without App Check");}
else{try{const appCheck=initializeAppCheck(app,{provider:new ReCaptchaEnterpriseProvider(appCheckSiteKey),isTokenAutoRefreshEnabled:true});const requestAppCheckToken=attempt=>getToken(appCheck,false).then(()=>{window.__vinasAppCheckState="ready";console.info("App Check token ready");}).catch(error=>{window.__vinasAppCheckState="unavailable:"+(error?.code||"unknown");console.warn("App Check token unavailable",error?.code||"unknown");if(attempt<1)setTimeout(()=>requestAppCheckToken(attempt+1),15000);});requestAppCheckToken(0);}catch{window.__vinasAppCheckState="init-failed";console.warn("App Check initialization unavailable");}}
const db=getFirestore(app);
const auth=getAuth(app);auth.languageCode="pt-BR";
const authReady=setPersistence(auth,browserLocalPersistence).catch(error=>console.warn("Auth persistence unavailable",error?.code||"unknown"));
const el=id=>document.getElementById(id),status=(t,error=false)=>{const node=el("status");const invalid=t==="E-mail ou senha inválidos.";const alert=error||invalid;node.setAttribute("role",alert?"alert":"status");node.style.background=alert?"#fef2f2":"";node.style.color=alert?"#991b1b":"";node.style.border=alert?"2px solid #dc2626":"";node.style.fontSize=alert?"16px":"";node.style.fontWeight=alert?"700":"";node.style.padding=alert?"16px":"";node.textContent=invalid?"⚠ E-mail ou senha incorretos. Confira seus dados e tente novamente.":alert?"⚠ "+t:t;};
let register=false,busy=false,registrationDraft=null;
function formatPhone(value){const d=String(value||"").replace(/[^0-9]/g,"").slice(0,11);if(!d)return "";if(d.length<=2)return "("+d;const rest=d.slice(2),split=rest.length===9?5:4;return "("+d.slice(0,2)+") "+rest.slice(0,split)+(rest.length>split?"."+rest.slice(split):"");}function bindPhone(field){field.inputMode="numeric";field.maxLength=15;field.placeholder="(85) 99999.9999";field.addEventListener("input",()=>{field.value=formatPhone(field.value)});}bindPhone(el("newPhone"));
function syncPasswords(){const p=el("password"),q=el("confirmPassword"),msg=el("passwordMatch");const mismatch=p.value!==q.value;msg.hidden=!register||!q.value;msg.style.background=mismatch?"#b91c1c":"#15803d";msg.textContent=mismatch?"⚠ As senhas não coincidem. Confira e tente novamente.":"✓ As senhas coincidem!";q.setAttribute("aria-invalid",String(register&&!!q.value&&mismatch));q.style.border=register&&q.value?"2px solid "+(mismatch?"#dc2626":"#15803d"):"";el("submitAuth").disabled=register&&(mismatch||p.value.length<6);}
for(const id of ["password","confirmPassword"]){const field=el(id),button=el(id+"Eye");field.addEventListener("input",syncPasswords);button.onclick=()=>{const show=field.type==="password";field.type=show?"text":"password";button.setAttribute("aria-label",show?"Ocultar senha":"Mostrar senha");button.setAttribute("aria-pressed",String(show));const icon=new DOMParser().parseFromString(show?'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/><path d="M3 3l18 18" stroke-width="2.4"/></svg>':'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>',"image/svg+xml").documentElement;button.replaceChildren(document.importNode(icon,true));};}

function mode(r){register=r;el("registrationContacts").hidden=!r;el("newPhone").required=r;el("login").setAttribute("aria-selected",String(!r));el("register").setAttribute("aria-selected",String(r));el("heading").textContent=r?"Primeiro acesso":"Bem-vindo!";el("intro").textContent=r?"Solicite acesso ao portal financeiro.":"Acesse sua conta para continuar.";el("googleLabel").textContent=r?"Cadastrar com Google":"Entrar com Google";el("email").textContent=r?"Cadastrar com e-mail":"Entrar com e-mail e senha";el("password").autocomplete=r?"new-password":"current-password";el("submitAuth").textContent=r?"Criar conta":"Entrar";el("landing").hidden=true;el("loginControls").hidden=false;el("credentials").hidden=r;el("goRegister").hidden=r;el("reset").hidden=r;el("confirmPasswordWrap").hidden=!r;el("confirmPassword").required=r;el("confirmPassword").value="";el("google").hidden=r;el("email").hidden=r;el("google").style.display=r?"none":"";el("email").style.display=r?"none":"";el("cpfFirst").hidden=!r;el("firstCpf").value="";for(const id of ["password","confirmPassword"]){if(el(id).type==="text")el(id+"Eye").click();el(id).value="";}syncPasswords();clearCpfError();status(r?"Informe seu CPF para iniciar o cadastro.":"Acesso sujeito à validação de identidade.")}
const authCooldowns=new Map();
function authAllowed(action,seconds){const now=Date.now();let until=authCooldowns.get(action)||0;try{until=Math.max(until,Number(sessionStorage.getItem("authCooldown:"+action)||0));}catch{}if(now<until){status("Aguarde "+Math.ceil((until-now)/1000)+" segundos antes de tentar novamente.");return false;}const next=now+seconds*1000;authCooldowns.set(action,next);try{sessionStorage.setItem("authCooldown:"+action,String(next));}catch{}return true;}
async function run(fn){if(busy)return;busy=true;try{await fn();try{sessionStorage.removeItem("authFailures");}catch{}}catch(e){if(["auth/invalid-credential","auth/wrong-password","auth/user-not-found","auth/too-many-requests"].includes(e.code)){let n=1;try{n=Number(sessionStorage.getItem("authFailures")||0)+1;sessionStorage.setItem("authFailures",String(n));}catch{}authCooldowns.set("login",Date.now()+Math.min(300,5*2**Math.min(n,6))*1000);try{sessionStorage.setItem("authCooldown:login",String(authCooldowns.get("login")));}catch{}}const messages={"auth/unauthorized-domain":"Domínio ainda não autorizado no Firebase.","auth/popup-closed-by-user":"Janela de login fechada.","auth/operation-not-allowed":"Método de login não habilitado.","auth/invalid-credential":"E-mail ou senha inválidos.","auth/user-not-found":"E-mail ou senha inválidos.","auth/wrong-password":"E-mail ou senha inválidos.","auth/too-many-requests":"Muitas tentativas. Aguarde antes de tentar novamente.","auth/email-already-in-use":"Este e-mail já possui uma conta. Use Entrar com Google ou entre com sua senha.","auth/weak-password":"Use uma senha mais forte.","auth/popup-blocked":"Permita pop-ups neste navegador."};status(messages[e.code]||"Não foi possível concluir a operação. ("+(e.code||"erro")+")")}finally{busy=false}}
function clearCpfError(){el("cpfError").hidden=true;el("firstCpf").removeAttribute("aria-invalid");el("firstCpf").style.removeProperty("border");}el("firstCpf").addEventListener("input",e=>{clearCpfError();const input=e.target;const before=input.value;const pos=input.selectionStart??before.length;const count=before.slice(0,pos).replace(/[^0-9]/g,"").length;const d=before.replace(/[^0-9]/g,"").slice(0,11);const formatted=d.replace(/^(\d{3})(\d)/,"$1.$2").replace(/^(\d{3}\.\d{3})(\d)/,"$1.$2").replace(/(\.\d{3})(\d{1,2})$/,"$1-$2");input.value=formatted;let cursor=0,n=0;while(cursor<formatted.length&&n<count){if(/[0-9]/.test(formatted[cursor]))n++;cursor++;}input.setSelectionRange(cursor,cursor);});el("cpfFirst").onsubmit=e=>{e.preventDefault();const d=el("firstCpf").value.replace(/[^0-9]/g,"");let valid=d.length===11&&new Set(d).size>1;if(valid){for(const n of [9,10]){let sum=0;for(let i=0;i<n;i++)sum+=Number(d[i])*(n+1-i);const rem=sum%11;if(Number(d[n])!==(rem<2?0:11-rem))valid=false;}}if(!valid){el("cpfError").hidden=false;el("firstCpf").setAttribute("aria-invalid","true");el("firstCpf").style.border="2px solid #dc2626";el("firstCpf").focus();status("Corrija o CPF para continuar.");return;}clearCpfError();el("cpfFirst").hidden=true;el("credentials").hidden=false;el("heading").textContent="Crie sua conta";el("intro").textContent="Informe seu e-mail e escolha uma senha.";el("reset").hidden=true;el("address").focus();status("Após confirmar seu e-mail, envie seus dados para aprovação.");};el("login").onclick=()=>mode(false);el("register").onclick=()=>mode(true);el("chooseLogin").onclick=()=>{mode(false);el("address").focus()};el("chooseRegister").onclick=()=>{mode(true);el("firstCpf").focus()};el("goRegister").onclick=()=>{mode(true);el("firstCpf").focus()};el("backLanding").onclick=()=>{el("loginControls").hidden=true;el("landing").hidden=false;el("heading").textContent="Bem-vindo!";el("intro").textContent="Acesse sua conta para continuar.";status("Acesso sujeito à validação de identidade.");el("chooseLogin").focus()};
el("google").onclick=()=>run(async()=>{try{const provider=new GoogleAuthProvider();provider.setCustomParameters({prompt:"select_account"});await authReady;const result=await signInWithPopup(auth,provider);if(result?.user)status("Google confirmado. Abrindo o portal…");}catch(e){const raw=String(e.message||"");const codes=["API_KEY_HTTP_REFERRER_BLOCKED","API_KEY_SERVICE_BLOCKED","CONFIGURATION_NOT_FOUND","OPERATION_NOT_ALLOWED","UNAUTHORIZED_DOMAIN","INVALID_API_KEY","PROJECT_NOT_FOUND","NETWORK_REQUEST_FAILED","INVALID_OAUTH_CLIENT_ID"];const reason=codes.find(c=>raw.includes(c));console.warn("Google authentication diagnostic",{code:e.code||"unknown",reason:reason||"not identified"});if(reason){status("Falha na autenticação Google: "+reason,true);return;}throw e;}});
el("email").onclick=()=>{el("credentials").hidden=!el("credentials").hidden;if(!el("credentials").hidden)el("address").focus()};
el("credentials").onsubmit=e=>{e.preventDefault();run(async()=>{const email=el("address").value.trim(),password=el("password").value;try{if(register){const phone=el("newPhone").value.replace(/[^0-9]/g,"");if(phone.length<10||phone.length>11){status("Informe um telefone válido com DDD.");return;}registrationDraft={cpf:el("firstCpf").value.replace(/[^0-9]/g,""),phone,whatsapp:el("newWhatsapp").checked,email:email.toLowerCase()};if(password!==el("confirmPassword").value){status("As senhas não coincidem.");return;}if(!authAllowed("register",60))return;const result=await createUserWithEmailAndPassword(auth,email,password);await sendEmailVerification(result.user);status("Conta criada. Abra o link enviado ao seu e-mail e clique em Já confirmei meu e-mail.")}else if(authAllowed("login",3))await signInWithEmailAndPassword(auth,email,password)}finally{el("password").value="";el("confirmPassword").value="";syncPasswords()}})};
el("reset").onclick=()=>run(async()=>{if(!el("address").reportValidity())return;if(!authAllowed("reset",60))return;try{await sendPasswordResetEmail(auth,el("address").value.trim());}catch(e){if(e.code!=="auth/user-not-found")throw e;}status("Se a conta existir, você receberá instruções de recuperação.")});
el("logout").onclick=()=>run(()=>auditLogout());
let unsubscribe=null, generation=0;
el("adminLogout").onclick=()=>run(()=>auditLogout());
const units=Array.from({length:6},(_,i)=>Array.from({length:i===5?2:4},(_,j)=>String((i+1)*100+j+1))).flat();
function downloadStatementXlsx(rows,filename){const actor=auth.currentUser?.uid,epoch=generation;return import("./modules/export-tools.mjs?v=2").then(m=>{if(actor&&actor===auth.currentUser?.uid&&epoch===generation)m.downloadStatementXlsx(rows,filename);}).catch(()=>{if(actor===auth.currentUser?.uid&&epoch===generation)alert("Não foi possível carregar a exportação. Tente novamente.");});}

function inspectStatement(d){if(d?.statementSchema!==2||!Array.isArray(d.statementEntries))return {ok:false,reason:"Esquema ausente ou inválido"};let credit=0,debit=0;const ids=new Set();let repeated=0;for(const b of d.statementEntries){if(!b||!["credit","debit"].includes(b.type)||!Number.isSafeInteger(b.amountCents)||b.amountCents<0||typeof b.date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(b.date)||!Number.isFinite(Date.parse(b.date))||new Date(b.date).toISOString().slice(0,10)!==b.date)return {ok:false,reason:"Lançamento inválido"};if(b.type==="credit")credit+=b.amountCents;else debit+=b.amountCents;if(!Number.isSafeInteger(credit)||!Number.isSafeInteger(debit))return {ok:false,reason:"Total fora do limite seguro"};if(typeof b.id==="string"&&b.id){if(ids.has(b.id))repeated++;ids.add(b.id);}}const t=d.statementTotalsCents;const mismatch=!!t&&(t.credit!==credit||t.debit!==debit);return {ok:!mismatch,reason:mismatch?"Totais importados divergentes":null,credit,debit,repeated,totalsAvailable:!!t};}
function renderIntelligence(container,issuer){
 if(!["Master","Administrativo"].includes(issuer?.profile))return;
 const actor=auth.currentUser?.uid,epoch=generation,marker=document.createElement("p");marker.textContent="Carregando inteligência financeira…";container.replaceChildren(marker);
 const active=()=>actor&&actor===auth.currentUser?.uid&&epoch===generation&&marker.isConnected&&container.contains(marker);
 import("./modules/intelligence.mjs?v=1").then(m=>{if(active())m.renderIntelligence(container,issuer,{auth,db,getDocFromServer,doc,inspectStatement,downloadStatementXlsx,generation:()=>generation});}).catch(()=>{if(active())marker.textContent="Não foi possível carregar a inteligência financeira. Abra a opção novamente.";});
}
let noticeBadgeRefresh=null;
const noticeDrafts=new Map();
function loadCommunications(container,kind,value){const actor=auth.currentUser?.uid,epoch=generation;const marker=document.createElement("p");marker.textContent="Carregando documentos e comunicados…";container.replaceChildren(marker);const active=()=>actor&&actor===auth.currentUser?.uid&&epoch===generation&&marker.isConnected&&container.contains(marker);import("./modules/communications.mjs?v=6").then(m=>{if(!active())return;const api=m.createCommunications({auth,db,units,getDocFromServer,getDocsFromServer,doc,collection,setDoc,serverTimestamp,writeBatch,audit,noticeDrafts,generation:()=>generation,refreshBadge:()=>noticeBadgeRefresh?.(),loadAccountability});api[kind](container,value);}).catch(()=>{if(active())marker.textContent="Não foi possível carregar os comunicados. Abra a opção novamente.";});}
function renderNotices(container,unit){loadCommunications(container,"renderNotices",unit);}
function renderDocuments(container,issuer){loadCommunications(container,"renderDocuments",issuer);}
function loadAccountability(container,canPublish,title){
 const actor=auth.currentUser?.uid, epoch=generation;
 const view=document.createElement("section");
 container.append(view);
 view.textContent="Carregando prestação de contas…";
 const active=()=>actor&&actor===auth.currentUser?.uid&&epoch===generation&&view.isConnected;
 import("./modules/accountability.mjs?v=5").then(module=>{
  if(!active())return;
  view.replaceChildren();
  module.renderAccountability(view,{auth,db,collection,doc,getDocFromServer,getDocsFromServer,
   query,orderBy,startAfter,limit,writeBatch,serverTimestamp,active,canPublish,audit,title});
 }).catch(()=>{if(active())view.textContent="Não foi possível carregar a prestação de contas.";});
}
function renderFinancial(container,name,issuer=null){
 if(name==="Assistente Financeiro"){
  if(!["Master","Administrativo"].includes(issuer?.profile))return;
  const actor=auth.currentUser?.uid,epoch=generation,view=document.createElement("section");
  container.replaceChildren(view);
  view.textContent="Carregando assistente…";
  const active=()=>actor&&actor===auth.currentUser?.uid&&epoch===generation&&view.isConnected;
  import("./modules/financial-assistant.mjs?v=10").then(module=>{
   if(!active())return;
   view.replaceChildren();
   module.renderFinancialAssistant(view,{active,units,db,doc,collection,getDocFromServer,getDocsFromServer,query,where,orderBy,documentId,startAfter,limit});
  }).catch(()=>{if(active())view.textContent="Não foi possível carregar o assistente.";});
  return;
 }
 if(name==="Documentos e Comunicados"){renderDocuments(container,issuer);return;}
 if(name==="Inteligência Financeira"||(name==="Relatórios"&&["Master","Administrativo"].includes(issuer?.profile))){renderIntelligence(container,issuer);return;}

 container.replaceChildren();
 const toolbar=document.createElement("div");toolbar.className="dashboard-toolbar";const h=document.createElement("h3");h.textContent=name;toolbar.append(h);
 const period=document.createElement("input");period.type="month";const now=new Date();period.value=now.getFullYear()+"-"+String(now.getMonth()+1).padStart(2,"0");period.setAttribute("aria-label","Período de referência");toolbar.append(period);container.append(toolbar);
 let range=null;if(name==="Meus boletos"){range=document.createElement("select");range.setAttribute("aria-label","Período dos boletos");for(const [v,t] of [["month","Mês específico"],["rolling","Últimos 12 meses"],["year","Ano vigente"]]){const o=document.createElement("option");o.value=v;o.textContent=t;range.append(o);}toolbar.insertBefore(range,period);range.onchange=()=>{period.hidden=range.value!=="month";period.style.display=period.hidden?"none":"";period.onchange?.();};}
 const empty=document.createElement("div");empty.className="dashboard-empty";
 const update=()=>{empty.textContent="Período "+(period.value||"não selecionado")+" · Dados financeiros indisponíveis. Integração Cora suspensa.";};period.onchange=update;update();
 if(name==="Visão geral"){const kpis=document.createElement("div");kpis.className="dashboard-kpis";for(const label of ["Saldo disponível","Entradas efetivas em conta","Saídas efetivas da conta","Resultado de caixa"]){const card=document.createElement("div");card.append(label);const v=document.createElement("strong");v.textContent="R$ —";card.append(v);kpis.append(card)}container.append(kpis);const balanceCard=kpis.firstElementChild,balanceValue=balanceCard.querySelector("strong"),balanceNote=document.createElement("small"),balanceRefresh=document.createElement("button");balanceRefresh.type="button";balanceRefresh.className="action";balanceRefresh.textContent="Atualizar agora";balanceCard.append(balanceNote,balanceRefresh);let balanceSeq=0;const balanceLoad=async()=>{const n=++balanceSeq,actor=auth.currentUser?.uid,epoch=generation;const active=()=>n===balanceSeq&&balanceCard.isConnected&&actor===auth.currentUser?.uid&&epoch===generation;balanceRefresh.disabled=true;balanceValue.textContent="R$ —";balanceNote.textContent="Consultando saldo bancário…";try{const snap=await getDocFromServer(doc(db,"finance_admin","current_balance"));if(!active())return;const d=snap.data(),stamp=d?.updatedAt?.toMillis?.();if(d?.balanceSchema!==1||d.source!=="cora"||!Number.isSafeInteger(d.balanceCents)||!Number.isFinite(stamp)||stamp>Date.now()+60000){balanceNote.textContent="Saldo bancário ainda não confirmado.";return;}balanceValue.textContent=(d.balanceCents/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"});balanceNote.textContent=(Date.now()-stamp>8*60*60*1000?"Saldo desatualizado · ":"Banco Cora · ")+new Date(stamp).toLocaleString("pt-BR",{timeZone:"America/Fortaleza"});}catch{if(active())balanceNote.textContent="Consulta indisponível.";}finally{if(active())balanceRefresh.disabled=false;}};balanceRefresh.onclick=async()=>{if(!["Master","Administrativo"].includes(issuer?.profile))return;const uid=auth.currentUser?.uid;if(!uid||balanceRefresh.disabled)return;audit("navigation","Saldo bancário — atualização automática solicitada");balanceRefresh.disabled=true;balanceNote.textContent="Atualizando saldo…";let previousStamp=0;try{const before=await getDocFromServer(doc(db,"finance_admin","current_balance"));const stamp=before.data()?.updatedAt?.toMillis?.();if(Number.isFinite(stamp))previousStamp=stamp;}catch{}try{await setDoc(doc(db,"balance_refresh_requests","current"),{status:"pending",requestedAt:serverTimestamp(),requestedBy:uid},{merge:true});}catch{balanceNote.textContent="Não foi possível solicitar a atualização. Tente novamente.";balanceRefresh.disabled=false;return;}const deadline=Date.now()+6*60*1000;while(Date.now()<deadline){await new Promise(resolve=>setTimeout(resolve,15000));if(!balanceCard.isConnected){balanceRefresh.disabled=false;return;}try{const snap=await getDocFromServer(doc(db,"finance_admin","current_balance"));const stamp=snap.data()?.updatedAt?.toMillis?.();if(Number.isFinite(stamp)&&stamp>previousStamp){await balanceLoad();balanceNote.textContent="Saldo atualizado às "+new Date(stamp).toLocaleTimeString("pt-BR",{timeZone:"America/Fortaleza",hour:"2-digit",minute:"2-digit"});balanceRefresh.disabled=false;return;}}catch{}}balanceNote.textContent="Atualização em andamento. Recarregue a página em instantes.";balanceRefresh.disabled=false;};if(["Master","Administrativo"].includes(issuer?.profile)){balanceLoad();const historyHost=document.createElement("section");container.append(historyHost);const historyButton=document.createElement("button");historyButton.type="button";historyButton.className="action";historyButton.textContent="Abrir histórico e gráfico de saldo";historyHost.append(historyButton);historyButton.onclick=async()=>{const actor=auth.currentUser?.uid,epoch=generation;const active=()=>actor&&actor===auth.currentUser?.uid&&epoch===generation&&historyHost.isConnected;historyButton.disabled=true;try{const m=await import("./modules/balance-history.mjs?v=3");if(active()){historyHost.replaceChildren();m.renderBalanceHistory(historyHost,{auth,db,doc,getDocFromServer,audit,generation:()=>generation});historyHost.querySelector("details").open=true;}}catch{if(active()){historyButton.disabled=false;historyButton.textContent="Tentar carregar histórico novamente";}}};}else balanceRefresh.hidden=true;const inv=document.createElement("div");inv.className="dashboard-kpis";const keys=["total","paid","pending","overdue","cancelled"];for(const label of ["Boletos gerados","Pagos","Aguardando pagamento","Vencidos","Cancelados"]){const c=document.createElement("div");c.append(label);const v=document.createElement("strong");v.textContent="—";c.append(v);inv.append(c);}container.append(inv);const reconciliation=document.createElement("section");reconciliation.className="notice";reconciliation.hidden=!["Master","Administrativo"].includes(issuer?.profile);container.append(reconciliation);let seq=0;const load=async()=>{const n=++seq,actor=auth.currentUser?.uid,epoch=generation;const vals=[...inv.querySelectorAll("strong")];vals.forEach(v=>v.textContent="—");[...kpis.querySelectorAll("strong")].slice(1).forEach(v=>v.textContent="R$ —");reconciliation.textContent="Consultando conciliação…";empty.textContent="Consultando indicadores…";try{const snap=await getDocFromServer(doc(db,"finance_admin",period.value));if(n!==seq||!empty.isConnected||actor!==auth.currentUser?.uid||epoch!==generation)return;const d=snap.data();if(!d){reconciliation.textContent="Conciliação indisponível para o período.";empty.textContent="Período ainda não importado.";return;}keys.forEach((k,i)=>{const v=d.invoiceCounts?.[k];if(Number.isSafeInteger(v)&&v>=0)vals[i].textContent=String(v);});const amounts=[...kpis.querySelectorAll("strong")];const fmt=v=>Number.isSafeInteger(v)?(v/100).toLocaleString("pt-BR",{style:"currency",currency:"BRL"}):"R$ —";if(d.statementSchema===2){amounts[1].textContent=fmt(d.statementTotalsCents?.credit);amounts[2].textContent=fmt(d.statementTotalsCents?.debit);if(Number.isSafeInteger(d.statementTotalsCents?.credit)&&Number.isSafeInteger(d.statementTotalsCents?.debit))amounts[3].textContent=fmt(d.statementTotalsCents.credit-d.statementTotalsCents.debit);}if(!reconciliation.hidden){const q=d.reconciliation,t=d.statementTotalsCents;const safe=q?.schema===1&&["matched","difference"].includes(q.status)&&q.coverageStart===d.statementCoverageStart&&q.coverageEnd===d.statementCoverageEnd&&[q.openingCents,q.closingCents,q.calculatedCents,q.differenceCents,t?.credit,t?.debit].every(Number.isSafeInteger)&&q.openingCents+t.credit-t.debit===q.calculatedCents&&q.calculatedCents-q.closingCents===q.differenceCents&&(q.status==="matched")===(q.differenceCents===0);reconciliation.replaceChildren();const h=document.createElement("h3");h.textContent="Conciliação bancária do período";reconciliation.append(h);const p=document.createElement("p");p.textContent=safe?(q.differenceCents===0?"Conciliado — sem divergência":"Atenção — divergência identificada"):"Aguardando saldos inicial e final verificados.";reconciliation.append(p);if(safe){for(const [label,value] of [["Saldo inicial",q.openingCents],["Entradas",t.credit],["Saídas",t.debit],["Saldo final calculado",q.calculatedCents],["Saldo final Cora",q.closingCents],["Diferença (calculado − Cora)",q.differenceCents]]){const line=document.createElement("p");line.textContent=label+": "+fmt(value);reconciliation.append(line);}const note=document.createElement("small");note.textContent="Cobertura: "+q.coverageStart+" a "+q.coverageEnd+". Conciliação aritmética, não auditoria contábil.";reconciliation.append(note);}}empty.textContent=d.statementSchema===2?"Movimentações até "+d.statementCoverageEnd+". Entradas incluem créditos de boletos e demais créditos, sem somar boletos novamente. Conciliação por origem pendente.":"Extrato ainda não importado.";}catch{if(n===seq)empty.textContent="Não foi possível consultar os indicadores.";}};period.onchange=load;load();}
 if(name==="Boletos"||name==="Meus boletos"){const actor=auth.currentUser?.uid,epoch=generation;empty.textContent="Carregando boletos…";const active=()=>actor&&actor===auth.currentUser?.uid&&epoch===generation&&container.contains(empty)&&container.contains(toolbar);import("./modules/invoices.mjs?v=6").then(m=>{if(active())m.renderInvoices(container,name,issuer,{toolbar,period,empty,range,now,auth,db,units,getDocFromServer,getDocsFromServer,doc,collection,query,where,generation:()=>generation,active});}).catch(()=>{if(active())empty.textContent="Não foi possível carregar os boletos. Abra a opção novamente.";});}
 const columns={"Extratos":["Data","Descrição","Valor"],"Extratos do condomínio":["Data","Descrição","Valor"],"Receitas":["Data","Categoria","Valor"],"Despesas":["Data","Categoria","Valor"],"Receitas e despesas":["Data","Categoria","Valor"],"Boletos":(issuer?.unit==="204"||issuer?.profile==="Administrativo")?["Unidade","Pagador","Emissão","Vencimento","Valor","Pagamento","Situação","Segunda via"]:["Unidade","Emissão","Vencimento","Valor","Pagamento","Situação"],"Meus boletos":["Descrição","Emissão","Vencimento","Valor","Pagamento","Situação","Ação"],"Relatórios":["Relatório","Período","Disponibilidade"],"Prestação de contas":["Documento","Período","Disponibilidade"],"Cobranças":["Unidade","Vencimento","Situação"]}[name];
 if(columns){const scroll=document.createElement("div");scroll.className="dashboard-scroll";const table=document.createElement("table");table.className="dashboard-table";const tr=table.createTHead().insertRow();for(const label of columns){const th=document.createElement("th");th.scope="col";th.textContent=label;tr.append(th)}scroll.append(table);container.append(scroll)}
 if(name==="Extratos"&&["Master","Administrativo"].includes(issuer?.profile)){
 const actor=auth.currentUser?.uid,epoch=generation;empty.textContent="Carregando extratos…";
 const active=()=>actor&&actor===auth.currentUser?.uid&&epoch===generation&&container.contains(empty)&&container.contains(toolbar);
 import("./modules/statement.mjs?v=18").then(m=>{if(active())m.renderStatement(container,issuer,{toolbar,period,empty,auth,db,getDocFromServer,doc,inspectStatement,downloadStatementXlsx,generation:()=>generation});}).catch(()=>{if(active())empty.textContent="Não foi possível carregar os extratos. Abra a opção novamente.";});
 }
 if(name==="Integração"){period.hidden=true;empty.textContent="Banco Cora: autenticação pendente. Nenhuma sincronização ativa."}
 container.append(empty);
 if(issuer&&['Relatórios','Prestação de contas','Extratos','Extratos do condomínio','Receitas','Despesas','Receitas e despesas','Boletos','Meus boletos'].includes(name)){
 const controls=document.createElement('div');controls.style.cssText='display:flex;gap:10px;flex-wrap:wrap;margin-top:16px';
 if(name==='Relatórios'){const select=document.createElement('select');select.setAttribute('aria-label','Tipo de relatório');for(const label of ['Extrato financeiro','Receitas','Despesas','Boletos pagos','Boletos em aberto','Inadimplência','Balancete mensal','Prestação de contas']){const opt=document.createElement('option');opt.textContent=label;select.append(opt)}controls.append(select)}
 const formats=issuer.profile==='Condômino'?[]:['Exportar Excel (.xlsx)','Gerar PDF','Imprimir'];
 for(const label of formats){if(name==='Boletos'&&label==='Imprimir')continue;if(name==='Extratos'&&['Master','Administrativo'].includes(issuer.profile))continue;const b=document.createElement('button');b.className='action';b.style.cssText='width:auto;opacity:.55;cursor:not-allowed';b.textContent=label;b.disabled=true;b.title='Disponível após integração financeira e validação da auditoria';controls.append(b)}
 container.append(controls);
 }
 if(issuer&&issuer.unit!=='204'&&['Relatórios','Prestação de contas','Extratos','Extratos do condomínio','Meus boletos','Boletos'].includes(name)){const note=document.createElement('p');note.className='notice';note.textContent='Emitido pelo apartamento: '+issuer.unit+'. Emissão indisponível até a integração financeira e validação do registro de auditoria.';container.append(note);}
}
async function coraRegistry(container){
 const panel=document.createElement('section');container.append(panel);
 const heading=document.createElement('h2');heading.textContent='Cadastro Cora';panel.append(heading);
 const status=document.createElement('p');status.textContent='Consultando cadastros protegidos…';panel.append(status);
 const actor=auth.currentUser?.uid, epoch=generation;
 try{
 const snap=await getDocsFromServer(collection(db,'cora_import_private'));
 if(!panel.isConnected||actor!==auth.currentUser?.uid||epoch!==generation)return;
 const rows=snap.docs.map(d=>d.data()).sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'pt-BR'));
 status.textContent=rows.length+' pagadores importados.';
 const search=document.createElement('input');search.placeholder='Pesquisar CPF';search.setAttribute('aria-label','Pesquisar pagadores');search.style.width='100%';panel.append(search);
 const list=document.createElement('div');panel.append(list);
 function draw(){list.replaceChildren();const q=search.value.trim();const validCpf=/^(?:\d{11}|\d{3}\.\d{3}\.\d{3}-\d{2})$/.test(q);for(const d of rows){if(q&&(!validCpf||String(d.document||'').replace(/\D/g,'')!==q.replace(/\D/g,'')))continue;const item=document.createElement('div');item.style.cssText='padding:12px;border-bottom:1px solid #dce5ef';const title=document.createElement('strong');title.textContent=d.name||'Nome não informado';const meta=document.createElement('p');meta.textContent='Documento: '+String(d.document||'').replace(/.(?=.{4})/g,'•')+' · Sem vínculo';const contact=document.createElement('small');contact.textContent=[d.email,d.phone].filter(Boolean).join(' · ');item.append(title,meta,contact);list.append(item)}}
 search.oninput=draw;draw();
 }catch(e){if(panel.isConnected)status.textContent='Não foi possível consultar os cadastros. Verifique as regras do Firebase.';}
}

let saveFeedbackTimer=null;
function showSaveFeedback(ok,message){
 document.querySelector('.save-feedback-toast')?.remove();
 clearTimeout(saveFeedbackTimer);
 const toast=document.createElement('div');
 toast.className='save-feedback-toast '+(ok?'is-success':'is-error');
 toast.setAttribute('role',ok?'status':'alert');
 toast.setAttribute('aria-live',ok?'polite':'assertive');
 const text=document.createElement('span');text.textContent=(ok?'✅ ':'⚠️ ')+message;
 const close=document.createElement('button');close.type='button';close.textContent='×';close.setAttribute('aria-label','Fechar aviso');
 close.onclick=()=>{clearTimeout(saveFeedbackTimer);toast.remove();};
 toast.append(text,close);document.body.append(toast);
 requestAnimationFrame(()=>toast.classList.add('is-visible'));
 saveFeedbackTimer=setTimeout(()=>toast.remove(),ok?4000:6000);
}
async function unitCoraLink(panel,unit,onSaved){
 const actor=auth.currentUser?.uid,epoch=generation;
 const status=document.createElement('p');status.textContent='Consultando vínculos…';panel.append(status);
 try{
 const ref=doc(db,'unit_payer_links',unit);
 const [current,payers]=await Promise.all([getDocFromServer(ref),getDocsFromServer(collection(db,'cora_import_private'))]);
 if(!panel.isConnected||epoch!==generation||actor!==auth.currentUser?.uid)return;
 const select=document.createElement('select');select.style.width='100%';select.setAttribute('aria-label','Pagador Cora');
 const empty=document.createElement('option');empty.value='';empty.textContent='Sem vínculo';select.append(empty);
 for(const d of payers.docs.sort((a,b)=>String(a.data().name||'').localeCompare(String(b.data().name||''),'pt-BR'))){const o=document.createElement('option');o.value=d.id;const p=d.data();o.textContent=(p.name||'Sem nome')+' — documento final '+String(p.document||'').slice(-4);select.append(o)}
 select.value=current.data()?.payer||'';
 status.textContent='Selecione o pagador para AP '+unit+'. O vínculo não altera boletos anteriores nem acessos.';
 const save=document.createElement('button');save.className='action primary';save.textContent='Salvar vínculo';
 panel.append(select,save);
 save.onclick=async()=>{if(!panel.isConnected||epoch!==generation||actor!==auth.currentUser?.uid)return;if(!confirm('Confirmar alteração do vínculo cadastral do AP '+unit+'?'))return;save.disabled=true;try{await setDoc(ref,{payer:select.value,updatedBy:actor,updatedAt:serverTimestamp()});status.textContent='Vínculo cadastral salvo.';showSaveFeedback(true,'Vínculo salvo — AP '+unit);if(onSaved&&panel.isConnected)onSaved();}catch(e){status.textContent='Não foi possível salvar o vínculo.';showSaveFeedback(false,'Não foi possível salvar o vínculo do AP '+unit);}finally{save.disabled=false}};
 }catch(e){status.textContent='Vínculo indisponível. Verifique as regras do Firebase.';}
}
async function loadUnitAccess(panel,unit,actor,epoch){
 const active=()=>panel.isConnected&&generation===epoch&&auth.currentUser?.uid===actor;
 panel.textContent="Consultando acessos…";
 try{
 const accounts=await getDocsFromServer(collection(db,"users"));
 
 if(!active())return;
 panel.replaceChildren();const h=document.createElement("h3");h.textContent="Acessos vinculados ao apartamento";panel.append(h);
 const entries=accounts.docs.filter(d=>d.data().unit===unit&&["approved","revoked"].includes(d.data().status)).map(d=>({ref:d.ref,data:d.data(),email:d.data().email,test:false}));
 if(!entries.length)panel.append(document.createTextNode("Nenhuma conta vinculada."));
 for(const entry of entries){const row=document.createElement("div");row.style.cssText="padding:12px 0;border-bottom:1px solid #dbe5ef";const p=document.createElement("p");p.textContent=(entry.email||"Conta sem e-mail")+" · "+(entry.data.status==="approved"?"Autorizado":"Revogado");row.append(p);if(entry.data.status==="approved"){const b=document.createElement("button");b.type="button";b.className="action";b.style.cssText="width:auto;color:#b91c1c";b.textContent="Revogar acesso";row.append(b);b.onclick=async()=>{if(!active()||!confirm("Revogar acesso desta conta ao AP "+unit+"?"))return;b.disabled=true;try{const fresh=await getDocFromServer(entry.ref);if(!active())return;if(fresh.data()?.status!=="approved"||fresh.data()?.unit!==unit)throw Error("state");await updateDoc(entry.ref,{status:"revoked"});if(active())await loadUnitAccess(panel,unit,actor,epoch);}catch(e){if(active()){b.disabled=false;alert("Não foi possível revogar o acesso.");}}};}panel.append(row);}
 }catch(e){if(active())panel.textContent="Não foi possível consultar os acessos vinculados.";}
}
async function residentPreview(container,unit,role='master'){
 const old=container.querySelector('.resident-preview');if(old)old.remove();
 const panel=document.createElement('section');panel.className='resident-preview finance-content';panel.style.marginTop='18px';container.append(panel);
 const h=document.createElement('h3');h.textContent='Ficha cadastral — AP '+unit;panel.append(h);
 if(role!=='resident'){const financialStatus=document.createElement('p');financialStatus.className='notice';financialStatus.textContent='⚪ Situação financeira: não verificada — histórico por unidade ainda não consolidado.';panel.append(financialStatus);}
 if(role!=='resident'){
 const tabs=document.createElement('div');tabs.className='tabs';const a=document.createElement('button'),b=document.createElement('button');a.textContent='Dados cadastrais';b.textContent='Vínculo Cora';a.setAttribute('aria-selected','true');b.setAttribute('aria-selected','false');tabs.append(a,b);panel.append(tabs);
 const details=document.createElement('div'),link=document.createElement('div');link.hidden=true;panel.append(details,link);
 a.onclick=()=>{details.hidden=false;link.hidden=true;link.replaceChildren();a.setAttribute('aria-selected','true');b.setAttribute('aria-selected','false')};
 b.onclick=()=>{details.hidden=true;link.hidden=false;link.replaceChildren();a.setAttribute('aria-selected','false');b.setAttribute('aria-selected','true');unitCoraLink(link,unit,()=>residentPreview(container,unit,role))};
 panel.dataset.tabbed='true';
 }
 const body=panel.dataset.tabbed==='true'?panel.children[3]:panel;
 const notice=document.createElement('p');notice.className='notice';notice.textContent='Consultando cadastro protegido…';body.append(notice);
 const ref=doc(db,'residents',unit);const actor=auth.currentUser;const epoch=generation;
 try{
 const snapshot=await getDocFromServer(ref);if(!panel.isConnected||epoch!==generation)return;
 const data={...(snapshot.data()||{})};let imported=false;
 if(role!=='resident'){
 const binding=await getDocFromServer(doc(db,'unit_payer_links',unit));
 const payer=binding.data()?.payer;
 if(payer){const source=await getDocFromServer(doc(db,'cora_import_private',payer));const p=source.data()||{};for(const [key,value] of Object.entries({responsible:p.name,cpf:p.document,phone:p.phone,email:p.email})){if(!Object.prototype.hasOwnProperty.call(data,key)&&typeof value==='string'&&value.trim()){data[key]=value;imported=true}}}
 if(!panel.isConnected||epoch!==generation||auth.currentUser?.uid!==actor?.uid)return;
 }
 const form=document.createElement('form');const inputs={};
 const fields=[['owner','Nome do proprietário','text',150],['responsible','Responsável pela unidade','text',150],['cpf','CPF/CNPJ','text',14],['phone','Telefone / WhatsApp','tel',30],['email','E-mail de autenticação cadastral','email',254],['contactEmail','E-mail de contato','email',254],['count','Quantidade de moradores','number',3],['start','Início da ocupação','date',10]];
 for(const [key,label,type,max] of fields){const wrap=document.createElement('label');wrap.style.cssText='display:block;margin-top:12px';wrap.append(label);const input=document.createElement('input');input.type=type;input.maxLength=max;input.value=data[key]??(key==='contactEmail'?(data.email||''):key==='count'?0:'');if(key==='phone'){const formatPhone=v=>{const d=String(v).replace(/\D/g,'').slice(0,11);if(!d)return '';if(d.length<=2)return '('+d;const n=d.slice(2),split=n.length>8?5:4;return '('+d.slice(0,2)+') '+n.slice(0,split)+(n.length>split?'.'+n.slice(split):'');};input.value=formatPhone(input.value);input.placeholder='(85) 99999.9999';input.inputMode='tel';input.addEventListener('input',()=>{input.value=formatPhone(input.value)});}if(key==='cpf'){const formatDocument=value=>{const d=String(value||'').replace(/[^0-9]/g,'').slice(0,14);return d.length<=11?d.replace(/^(\d{3})(\d)/,'$1.$2').replace(/^(\d{3}\.\d{3})(\d)/,'$1.$2').replace(/(\.\d{3})(\d{1,2})$/,'$1-$2'):d.replace(/^(\d{2})(\d)/,'$1.$2').replace(/^(\d{2}\.\d{3})(\d)/,'$1.$2').replace(/^(\d{2}\.\d{3}\.\d{3})(\d)/,'$1/$2').replace(/(\/\d{4})(\d)/,'$1-$2')};input.maxLength=18;input.inputMode='numeric';input.placeholder='000.000.000-00';input.value=formatDocument(input.value);input.addEventListener('input',()=>{input.value=formatDocument(input.value)});}if(key==='count'){input.min=0;input.max=100;input.step=1;input.required=true}input.disabled=role==='resident'&&!['phone','contactEmail'].includes(key)||role==='administrative'&&['owner','responsible','cpf','email','contactEmail'].includes(key);input.style.cssText='display:block;width:100%;padding:10px;border:1px solid #cbd9e7;border-radius:8px;margin-top:4px';if(role==='resident'){input.style.background=input.disabled?'#eef2f6':'#fff';if(!input.disabled){input.style.borderColor='#3974b5';const hint=document.createElement('small');hint.textContent='Campo editável';wrap.append(hint);}}inputs[key]=input;wrap.append(input);form.append(wrap)}
 const whatsappInfo=document.createElement('p');whatsappInfo.className='notice';whatsappInfo.textContent='WhatsApp: consultando…';form.append(whatsappInfo);getDocFromServer(doc(db,'resident_contact_preferences',unit)).then(p=>{if(!panel.isConnected||epoch!==generation)return;const v=p.data()?.whatsapp;whatsappInfo.textContent='Telefone informado no cadastro é WhatsApp? '+(v===true?'Sim':v===false?'Não':'Não informado');}).catch(()=>{if(panel.isConnected)whatsappInfo.textContent='WhatsApp: informação indisponível.';});
 const label=document.createElement('label');label.textContent='Tipo de ocupação';label.style.display='block';const select=document.createElement('select');select.disabled=false;for(const name of ['Não informado','Proprietário residente','Inquilino','Cedido','Desocupado']){const option=document.createElement('option');option.textContent=name;select.append(option)}select.value=data.occupation||'Não informado';inputs.occupation=select;label.append(select);form.append(label);
 const save=document.createElement('button');save.className='action primary';save.type='submit';save.textContent='Salvar alterações';save.disabled=!snapshot.exists()&&role==='resident';form.append(save);body.append(form);if(role==="master"&&unit!=="204"){const access=document.createElement("section");access.style.cssText="margin-top:24px;border-top:1px solid #dbe5ef;padding-top:16px";body.append(access);loadUnitAccess(access,unit,actor.uid,epoch);}
 notice.textContent=save.disabled?'Cadastro inicial deve ser criado pela administração.':imported?'Dados sugeridos pelo vínculo Cora. Confira, edite e salve para registrar localmente.':'Dados protegidos. Confira antes de salvar.';
 form.onsubmit=async e=>{e.preventDefault();if(epoch!==generation||auth.currentUser?.uid!==actor?.uid||!panel.isConnected)return;if(role==='resident'){const digits=inputs.phone.value.replace(/\D/g,'');if(digits.length!==10&&digits.length!==11){notice.textContent='Informe um telefone com DDD e 8 ou 9 dígitos.';showSaveFeedback(false,'Informe um telefone com DDD e 8 ou 9 dígitos.');inputs.phone.focus();return;}if(!inputs.contactEmail.value.trim()||!inputs.contactEmail.checkValidity()){notice.textContent='Informe um e-mail de contato válido.';showSaveFeedback(false,'Informe um e-mail de contato válido.');inputs.contactEmail.focus();return;}}save.disabled=true;try{const payload={updatedBy:actor.uid,updatedAt:serverTimestamp()};for(const [key,input] of Object.entries(inputs)){if(!input.disabled)payload[key]=key==='count'?Number(input.value):key==='cpf'?input.value.replace(/[^0-9]/g,''):input.value.trim()}const latest=await getDocFromServer(ref);if(epoch!==generation||auth.currentUser?.uid!==actor?.uid)return;if(latest.exists())await updateDoc(ref,payload);else await setDoc(ref,payload);notice.textContent='Cadastro salvo com sucesso.';notice.setAttribute('role','status');showSaveFeedback(true,'Alterações salvas — AP '+unit); }catch(e){notice.textContent='Não foi possível salvar. Verifique as permissões e tente novamente.';showSaveFeedback(false,'Não foi possível salvar o AP '+unit+'. Verifique as permissões e tente novamente.');}finally{save.disabled=false}};
 }catch(e){notice.textContent='Cadastro indisponível. Regras de acesso ainda não publicadas ou acesso não autorizado.';}
}
let auditIdentity=null;let auditLast="";let auditLastAt=0;
function audit(action,area){const identity=auditIdentity;if(!identity||identity.uid!==auth.currentUser?.uid)return Promise.resolve();const key=action+":"+area;if(key===auditLast&&Date.now()-auditLastAt<1500)return Promise.resolve();auditLast=key;auditLastAt=Date.now();return addDoc(collection(db,"portal_audit"),{...identity,action,area:String(area).slice(0,100),at:serverTimestamp()}).catch(e=>console.warn("Portal audit",e.code));}
function auditStart(user,unit,role){if(auditIdentity?.uid===user.uid&&auditIdentity.unit===unit&&auditIdentity.role===role)return;if(auditIdentity?.uid===user.uid&&auditIdentity.role==="master")return;auditIdentity={uid:user.uid,unit,role};audit("login","Portal");}
async function auditLogout(){const actor=auth.currentUser?.uid,epoch=generation;await Promise.race([audit("logout","Portal"),new Promise(resolve=>setTimeout(resolve,1500))]);if(auth.currentUser?.uid===actor&&generation===epoch)return signOut(auth);}
document.addEventListener("click",e=>{const b=e.target.closest?.("button");if(!b||b.disabled||!auditIdentity)return;const label=b.textContent.trim().toLowerCase();const area=el("financePanel").hidden?("Master: "+(document.querySelector("[data-master][aria-selected=true]")?.textContent.trim()||"Área Master")):financeTab||"Área pessoal";if(label.includes("pdf")||label.includes("imprimir"))audit("pdf",area);else if(label.includes("excel")||label.includes("power bi"))audit("excel",area);else if(label.includes("baixar")||label.includes("download"))audit("download",area);},true);
async function encryptPortalBackup(payload,password){const m=await import("./modules/export-tools.mjs?v=2");return m.encryptPortalBackup(payload,password);}
function loadMasterUtility(container,kind){const actor=auth.currentUser?.uid,epoch=generation;const marker=document.createElement("p");marker.textContent="Carregando módulo…";container.replaceChildren(marker);const active=()=>actor&&actor===auth.currentUser?.uid&&epoch===generation&&marker.isConnected&&!el("masterPanel").hidden&&auditIdentity?.role==="master";const ctx={auth,db,units,getDocFromServer,getDocsFromServer,doc,collection,query,where,orderBy,limit,downloadStatementXlsx,encryptPortalBackup,el,generation:()=>generation};const pending=kind==="audit"?import("./modules/audit.mjs?v=1"):import("./modules/backup.mjs?v=1");pending.then(m=>{if(active())(kind==="audit"?m.renderAudit:m.renderBackup)(container,ctx);}).catch(()=>{if(active())marker.textContent="Não foi possível carregar o módulo. Abra a opção novamente.";});}
function masterTab(tab,selectedUnit){audit("navigation","Master: "+tab);
 const unitMenu=["units","unitApart","unitCadastro","unitCora"].includes(tab);const subnav=el("unitSubnav");subnav.hidden=!unitMenu;subnav.style.display=unitMenu?"grid":"none";if(tab==="unitApart")tab="units";
 const extra=el("masterExtra");extra.replaceChildren();extra.hidden=tab==="accounts";el("userList").hidden=tab!=="accounts";if(tab==="accounts")loadUserManagement();
 document.querySelectorAll("[data-master]").forEach(b=>b.setAttribute("aria-selected",String(b.dataset.master===tab||(tab==="units"&&b.dataset.master==="unitApart"))));
 if(tab==="backup"||tab==="audit"){loadMasterUtility(extra,tab);return;}const financial={overview:"Visão geral",statement:"Extratos",invoices:"Boletos",reports:"Relatórios",intelligence:"Inteligência Financeira",assistant:"Assistente Financeiro",documents:"Documentos e Comunicados",settings:"Integração"};if(financial[tab])renderFinancial(extra,financial[tab],{unit:'204',profile:'Master'});
 if(["units","unitCadastro","unitCora"].includes(tab)){const importedPanel=document.createElement("div");importedPanel.hidden=true;extra.append(importedPanel);const grid=document.createElement("div");grid.className="unit-grid";for(const unit of units){const card=document.createElement("div");const title=document.createElement("strong");title.textContent="AP "+unit;const sub=document.createElement("small");const profile=unit==="204"?"Master":(["101","201"].includes(unit)?"Administrativo":"Condômino");sub.textContent="Consultando cadastro…";getDocFromServer(doc(db,"residents",unit)).then(s=>{if(!card.isConnected)return;const d=s.data()||{};const name=String(d.responsible||d.owner||"").trim();sub.textContent=name||"Sem cadastro";}).catch(()=>{if(card.isConnected)sub.textContent="Cadastro indisponível";});card.style.borderTop="4px solid "+(unit==="204"?"#123d68":(["101","201"].includes(unit)?"#087b9d":"#528b70"));const open=document.createElement("button");open.className="action";open.textContent="Ver cadastro";open.style.marginTop="8px";open.onclick=()=>masterTab("unitCadastro",unit);card.append(title,sub,open);grid.append(card)}extra.append(grid);const cadastro=document.createElement("div");extra.append(cadastro);function choose(mode,unit){grid.hidden=mode!=="apartamento";grid.style.display=grid.hidden?"none":"";importedPanel.hidden=mode!=="cora";importedPanel.replaceChildren();cadastro.hidden=mode!=="cadastro";cadastro.replaceChildren();if(mode==="cora")coraRegistry(importedPanel);if(mode==="cadastro"){const registryUnits=[...units].sort();const picker=document.createElement("select");picker.setAttribute("aria-label","Apartamento");for(const u of registryUnits){const option=document.createElement("option");option.value=u;option.textContent="AP "+u;picker.append(option)}picker.value=unit||units[0];const create=document.createElement("button");create.className="action primary";create.style.width="auto";create.textContent="+ Novo cadastro";cadastro.append(picker,create);create.type="button";create.onclick=()=>{const actor=auth.currentUser?.uid;cadastro.querySelector(".new-registration")?.remove();const panel=document.createElement("section");panel.className="new-registration finance-content";panel.style.cssText="margin:16px 0;padding:16px;border:1px solid #ccd8e4;border-radius:12px";const h=document.createElement("h3");h.textContent="Novo cadastro de condômino";const msg=document.createElement("p");msg.textContent="Selecione o apartamento para preencher a ficha.";const select=document.createElement("select");select.setAttribute("aria-label","Apartamento");for(const u of registryUnits){const option=document.createElement("option");option.value=u;option.textContent="AP "+u;select.append(option);}select.value=picker.value;const next=document.createElement("button");next.type="button";next.className="action";next.textContent="Preencher cadastro";panel.append(h,msg,select,next);cadastro.querySelector(".resident-preview")?.remove();cadastro.append(panel);panel.scrollIntoView({block:"nearest"});next.onclick=async()=>{if(!panel.isConnected||actor!==auth.currentUser?.uid)return;next.disabled=true;msg.textContent="Verificando apartamento…";try{const fresh=await getDocFromServer(doc(db,"residents",select.value));if(!panel.isConnected||actor!==auth.currentUser?.uid)return;if(fresh.exists()){msg.textContent="Esta unidade já possui cadastro. Use o seletor principal para editar ou escolha outra unidade.";return;}picker.value=select.value;panel.remove();residentPreview(cadastro,picker.value);}catch(e){msg.textContent="Não foi possível verificar a unidade. Tente novamente."; }finally{next.disabled=false;}};};const overview=document.createElement("section");overview.className="finance-content";overview.style.marginTop="16px";cadastro.append(overview);const back=document.createElement("button");back.type="button";back.className="action";back.textContent="← Voltar à lista de cadastros";back.hidden=true;cadastro.insertBefore(back,overview);const openUnit=u=>{overview.hidden=true;back.hidden=false;picker.value=u;cadastro.querySelector(".new-registration")?.remove();residentPreview(cadastro,u);};const loadOverview=async()=>{overview.hidden=false;back.hidden=true;cadastro.querySelector(".resident-preview")?.remove();cadastro.querySelector(".new-registration")?.remove();picker.value="";overview.textContent="Consultando cadastros…";const actor=auth.currentUser?.uid;const results=await Promise.allSettled(units.map(u=>getDocFromServer(doc(db,"residents",u))));if(!overview.isConnected||actor!==auth.currentUser?.uid)return;overview.replaceChildren();const title=document.createElement("h3");const registered=results.filter(x=>x.status==="fulfilled"&&x.value.exists()).length;const unknown=results.filter(x=>x.status==="rejected").length;title.textContent="Cadastros dos apartamentos — "+registered+" cadastrados de "+units.length+(unknown?" · "+unknown+" não consultados":"");overview.append(title);const filter=document.createElement("select");for(const [v,t] of [["all","Todos os apartamentos"],["registered","Cadastrados"],["empty","Sem cadastro"]]){const o=document.createElement("option");o.value=v;o.textContent=t;filter.append(o);}overview.append(filter);const list=document.createElement("div");overview.append(list);const render=()=>{list.replaceChildren();units.forEach((u,i)=>{const result=results[i],known=result.status==="fulfilled",exists=known&&result.value.exists(),data=exists?result.value.data():{};if(filter.value==="registered"&&!exists||filter.value==="empty"&&(!known||exists))return;const row=document.createElement("div");row.style.cssText="display:flex;flex-wrap:wrap;align-items:center;gap:12px;padding:12px 0;border-bottom:1px solid #dbe5ef";const info=document.createElement("div");info.style.flex="1";const name=document.createElement("strong");name.textContent="AP "+u;const detail=document.createElement("p");detail.style.margin="4px 0";detail.textContent=exists?(data.responsible||data.owner||"Nome não informado"):known?"Sem cadastro":"Consulta indisponível";const status=document.createElement("span");status.style.color=exists?"#23734d":known?"#946200":"#64748b";status.textContent=exists?"● Cadastrado":known?"○ Sem cadastro":"? Não verificado";info.append(name,detail,status);const button=document.createElement("button");button.type="button";button.className="action";button.style.width="auto";button.textContent=exists?"Ver cadastro":known?"Cadastrar":"Consultar";button.onclick=()=>openUnit(u);row.append(info,button);list.append(row);});if(!list.children.length)list.textContent="Nenhum apartamento neste filtro.";};filter.onchange=render;render();};const placeholder=document.createElement("option");placeholder.value="";placeholder.textContent="Selecione um apartamento";picker.prepend(placeholder);picker.onchange=()=>{if(picker.value)openUnit(picker.value);else loadOverview();};back.onclick=loadOverview;const previousCreate=create.onclick;create.onclick=()=>{overview.hidden=true;back.hidden=false;previousCreate();};if(unit)openUnit(unit);else loadOverview()}}choose(tab==="unitCadastro"?"cadastro":tab==="unitCora"?"cora":"apartamento",selectedUnit)}
 if(tab==="roles"){for(const [name,description] of [["Master — AP 204","Administração completa e auditoria. Exclusivo da conta Google Master."],["Administrativo / Síndico — AP 101 e 201","Gestão financeira e relatórios, após autorização individual."],["Condômino — demais 19 unidades","Consulta de informações autorizadas, sem edição."]]){const p=document.createElement("p");const strong=document.createElement("strong");strong.textContent=name+": ";p.append(strong,description);extra.append(p)}const note=document.createElement("p");note.className="notice";note.textContent="Atribuição de perfis disponível. Permissões financeiras ainda não habilitadas.";extra.append(note)}
 if(tab==="audit"){extra.textContent="Auditoria ainda não habilitada. Nenhum histórico de atividades está sendo exibido."}
}
document.querySelectorAll("[data-master]").forEach(b=>b.onclick=()=>masterTab(b.dataset.master));
let latestUsersSnapshot=null,userManagementRequest=0;
function showUsers(snapshot){latestUsersSnapshot=snapshot;const counts={pending:0,approved:0,revoked:0};snapshot.forEach(item=>{const state=item.data().status;if(Object.hasOwn(counts,state))counts[state]++;});for(const state of Object.keys(counts))el(state+"Count").textContent=counts[state];if(!el("userList").hidden&&!el("masterPanel").hidden)loadUserManagement();}
function loadUserManagement(){const snapshot=latestUsersSnapshot,actor=auth.currentUser?.uid,epoch=generation,n=++userManagementRequest,list=el("userList");if(!snapshot||!actor||auditIdentity?.role!=="master")return;const active=()=>n===userManagementRequest&&actor===auth.currentUser?.uid&&epoch===generation&&!list.hidden&&!el("masterPanel").hidden;import("./modules/users.mjs?v=2").then(m=>{if(active())m.createUserManagement({auth,db,units,el,getDocFromServer,getDocsFromServer,doc,collection,setDoc,serverTimestamp,query,where,limit,isMaster:()=>auditIdentity?.role==="master"&&!el("masterPanel").hidden,generation:()=>generation}).showUsers(snapshot);}).catch(()=>{if(active())list.textContent="Não foi possível carregar a gestão de usuários. Abra a opção novamente.";});}
el("financeLogout").onclick=()=>run(()=>auditLogout());
let financeKey="",financeTab="";
let residentIdleTimer,lastSessionActivity=0,sessionClosing=false,sessionIsMaster=false,idleWarningTimer=null;
// Idle session: Administrativo and Condômino are signed out after 15 minutes
// without activity and must enter their credentials again. Master is exempt.
const SESSION_IDLE_MS=15*60000,SESSION_IDLE_WARN_MS=60000;
function sessionIdleLimit(){return sessionIsMaster||auditIdentity?.role==="master"?Infinity:SESSION_IDLE_MS;}
function hideIdleWarning(){clearInterval(idleWarningTimer);idleWarningTimer=null;document.getElementById("idleWarning")?.remove();}
function showIdleWarning(){
 if(document.getElementById("idleWarning"))return;
 const overlay=document.createElement("div");overlay.id="idleWarning";
 overlay.setAttribute("role","alertdialog");overlay.setAttribute("aria-modal","true");overlay.setAttribute("aria-labelledby","idleWarningTitle");
 overlay.style.cssText="position:fixed;inset:0;z-index:10001;background:rgba(9,35,68,.72);display:grid;place-items:center;padding:16px";
 const card=document.createElement("section");card.style.cssText="background:#fff;color:#122b48;border-radius:18px;max-width:480px;width:100%;padding:26px;box-shadow:0 24px 70px rgba(0,0,0,.35);text-align:center";
 const title=document.createElement("h2");title.id="idleWarningTitle";title.textContent="Sua sessão vai expirar";
 const text=document.createElement("p");text.style.cssText="font-size:18px;line-height:1.6";
 const stay=document.createElement("button");stay.type="button";stay.className="action primary";stay.textContent="Continuar conectado";
 const leave=document.createElement("button");leave.type="button";leave.className="action";leave.textContent="Sair agora";leave.style.marginTop="10px";
 const tick=()=>{const left=Math.max(0,Math.ceil((sessionIdleLimit()-(Date.now()-lastSessionActivity))/1000));text.textContent="Você está há um tempo sem usar o portal. Por segurança, a sessão será encerrada em "+left+" segundo"+(left===1?"":"s")+" e será preciso entrar novamente com suas credenciais.";};
 stay.onclick=()=>{hideIdleWarning();resetResidentIdle();};
 leave.onclick=()=>{hideIdleWarning();lastSessionActivity=Date.now()-sessionIdleLimit();checkSessionIdle();};
 card.append(title,text,stay,leave);overlay.append(card);document.body.append(overlay);tick();idleWarningTimer=setInterval(tick,1000);stay.focus();
}
function expireSessionIdle(){
 sessionClosing=true;hideIdleWarning();
 try{sessionStorage.setItem("vinasIdleLogout","1");}catch{}
 const actor=auth.currentUser.uid;const epoch=generation;
 auditLogout().catch(()=>{if(auth.currentUser?.uid===actor&&generation===epoch){sessionClosing=false;residentIdleTimer=setTimeout(checkSessionIdle,5000);}});
}
function checkSessionIdle(){
 clearTimeout(residentIdleTimer);
 if(!auth.currentUser||sessionClosing||!lastSessionActivity)return;
 const limit=sessionIdleLimit();
 if(!Number.isFinite(limit)){hideIdleWarning();return;}
 try{const shared=Number(localStorage.getItem("vinasLastActivity")||0);if(shared>lastSessionActivity)lastSessionActivity=shared;}catch{}
 const remaining=limit-(Date.now()-lastSessionActivity);
 if(remaining<=0){expireSessionIdle();return;}
 if(remaining<=SESSION_IDLE_WARN_MS)showIdleWarning();else hideIdleWarning();
 residentIdleTimer=setTimeout(checkSessionIdle,Math.min(remaining,remaining>SESSION_IDLE_WARN_MS?remaining-SESSION_IDLE_WARN_MS:1000));
}
function resetResidentIdle(){
 if(!auth.currentUser||sessionClosing)return;
 if(lastSessionActivity&&Date.now()-lastSessionActivity>=sessionIdleLimit()){checkSessionIdle();return;}
 lastSessionActivity=Date.now();
 try{localStorage.setItem("vinasLastActivity",String(lastSessionActivity));}catch{}
 hideIdleWarning();checkSessionIdle();
}
let lastPassiveActivity=0;
for(const event of ["pointerdown","keydown","touchstart"])document.addEventListener(event,e=>{if(e.isTrusted)resetResidentIdle();},{passive:true});
for(const event of ["wheel","touchmove","mousemove","scroll"])document.addEventListener(event,e=>{if(!e.isTrusted||document.getElementById("idleWarning"))return;const now=Date.now();if(now-lastPassiveActivity<5000)return;lastPassiveActivity=now;resetResidentIdle();},{passive:true,capture:true});
window.addEventListener("storage",e=>{if(e.key==="vinasLastActivity"&&auth.currentUser){const shared=Number(e.newValue||0);if(shared>lastSessionActivity){lastSessionActivity=shared;hideIdleWarning();checkSessionIdle();}}});
document.addEventListener("visibilitychange",()=>{if(!document.hidden)checkSessionIdle();});window.addEventListener("focus",checkSessionIdle);window.addEventListener("pageshow",checkSessionIdle);
function hideFinance(){noticeBadgeRefresh=null;document.body.classList.remove("resident-print-restricted");financeKey="";financeTab="";el("financePanel").hidden=true;el("financeMenu").replaceChildren();el("financeContent").replaceChildren();el("financeIdentity").textContent="";}
function showFinance(data,user){auditStart(user,data.unit,data.role);
 const administrative=data.role==="administrative",key=user.uid+":"+data.unit+":"+data.role;
 if(financeKey===key&&!el("financePanel").hidden)return;
 financeKey=key;el("financeProfile").textContent=administrative?"ÁREA ADMINISTRATIVA":"ÁREA DO CONDÔMINO";
 el("financeTitle").textContent=administrative?"Central administrativa":"Portal do condômino";
 el("financeIdentity").textContent="Apartamento "+data.unit+" · "+(user.email||"");
 const panel=el("financePanel"),title=el("financeTitle"),profile=el("financeProfile"),identity=el("financeIdentity");
 panel.querySelector(".master-stats").style.display=administrative?"":"none";
 panel.querySelector("#residentBrand")?.remove();
 title.style.fontSize=administrative?"":"20px";
 profile.style.display=administrative?"":"none";
 if(!administrative){
  title.textContent="Apartamento "+data.unit;
  identity.textContent=user.email||"";
  const brand=document.createElement("img");brand.id="residentBrand";brand.src="vinnas-logo.webp";brand.alt="Condomínio Vinnas Del Mar";brand.style.cssText="width:110px;height:auto;float:right;margin:0 0 12px 16px";brand.addEventListener("error",()=>{brand.src="vinnas-logo.jpg";},{once:true});panel.prepend(brand);
  getDocFromServer(doc(db,"residents",data.unit)).then(snapshot=>{if(financeKey!==key||auth.currentUser?.uid!==user.uid||el("financePanel").hidden)return;const record=snapshot.data()||{};const name=String(record.responsible||record.owner||"").replace(/^\s*\d+\s*[-–]\s*/,"").trim();if(name)title.textContent=name;identity.textContent="Apartamento "+data.unit+" · "+(user.email||"");}).catch(()=>{});
 }

 const adminMenus=["Visão geral","Extratos","Boletos","Inteligência Financeira","Assistente Financeiro","Relatórios","Documentos e Comunicados","Cobranças","Cadastros","Cadastros Cora"], personalMenus=["Meu cadastro","Meus boletos","Documentos","Extratos","Minhas notificações"];
 const menu=el("financeMenu");menu.replaceChildren();const privacy=document.createElement("p");privacy.style.cssText="font-size:12px;color:#526477;margin:8px 0";privacy.textContent="Para segurança e prestação de contas, o portal registra acessos, navegação e solicitações de exportação. Os registros são restritos ao Master.";menu.append(privacy);menu.style.cssText=administrative?"display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:20px;align-items:start":"";
 function select(name,personal){audit("navigation",name);const adminArea=administrative&&!personal;panel.querySelector(".master-stats").style.display=adminArea?"":"none";financeTab=name;document.body.classList.toggle("resident-print-restricted",personal&&name!=="Meu cadastro");for(const b of menu.querySelectorAll("button.action"))b.setAttribute("aria-selected",String((b.dataset.noticeMenu?"Minhas notificações":b.textContent)===name&&b.dataset.personal===String(personal)));const content=el("financeContent");content.replaceChildren();if(name==='Cadastros Cora'&&adminArea){coraRegistry(content);return;}if(name==='Meu cadastro'){residentPreview(content,data.unit,'resident');return;}if(name==="Minhas notificações"){renderNotices(content,data.unit);return;}if(name==='Cadastros'){const picker=document.createElement('select');picker.setAttribute('aria-label','Apartamento');for(const u of units){const o=document.createElement('option');o.value=u;o.textContent='AP '+u;picker.append(o)}content.append(picker);picker.onchange=()=>residentPreview(content,picker.value,'administrative');picker.onchange();return;}if(personal&&name==="Documentos"){renderDocuments(content,{profile:"Condômino",unit:data.unit});return;}
if(personal&&name==="Extratos"){
 const view=document.createElement("section");
 content.append(view);
 const active=()=>view.isConnected&&auth.currentUser?.uid===user.uid&&financeKey===key&&financeTab===name;
 view.textContent="Carregando extrato…";
 import("./modules/resident-statement.mjs?v=4").then(module=>{
  if(!active())return;
  view.replaceChildren();
  module.renderResidentStatement(view,{auth,db,doc,getDocFromServer,runTransaction,serverTimestamp,active,audit});
 }).catch(()=>{if(active())view.textContent="Não foi possível carregar o extrato. Abra a opção novamente.";});
 return;
}renderFinancial(content,name,{unit:data.unit,profile:adminArea?'Administrativo':'Condômino'});}
 function group(names,personal){const section=document.createElement("div");section.style.cssText=administrative?"display:flex;flex-direction:column;gap:8px;width:100%;box-sizing:border-box;padding:16px;border:1px solid "+(personal?"#b8cde4":"#b4d6c9")+";border-radius:14px;background:"+(personal?"#f0f6fc":"#eef8f3")+";box-shadow:0 2px 8px #12335412":"display:flex;flex-direction:column;gap:6px;width:100%;padding:8px 0";if(administrative){const heading=document.createElement("button");heading.type="button";heading.dataset.groupToggle="true";heading.setAttribute("aria-expanded","false");heading.textContent=(personal?"Área pessoal":"Área administrativa")+" ▸";heading.style.cssText="padding:10px;color:white;border-radius:8px;background:"+(personal?"#184a80":"#176b55");heading.onclick=()=>{const opening=heading.getAttribute("aria-expanded")!=="true";for(const other of menu.querySelectorAll("[data-group-toggle]")){other.setAttribute("aria-expanded","false");other.textContent=other.textContent.replace(/[▾▸]$/,"▸");for(const child of other.parentElement.querySelectorAll("button.action"))child.style.display="none";}if(opening){heading.setAttribute("aria-expanded","true");heading.textContent=heading.textContent.replace(/▸$/,"▾");for(const child of section.querySelectorAll("button.action"))child.style.display=child.hidden?"none":"";}};section.append(heading);}for(const name of names){const b=document.createElement("button");b.className="action";b.textContent=name;if(personal&&name==="Minhas notificações")b.dataset.noticeMenu="true";b.dataset.personal=String(personal);if(administrative)b.style.display="none";b.onclick=()=>select(name,personal);section.append(b);}menu.append(section);}
 group(personalMenus,true);if(administrative)group(adminMenus,false);const noticeButton=menu.querySelector("[data-notice-menu]");const noticeBadge=document.createElement("span");noticeBadge.style.cssText="background:#b91c1c;color:white;border-radius:12px;padding:2px 8px;margin-left:8px";noticeBadge.hidden=true;noticeButton.append(noticeBadge);const noticeEpoch=generation;let badgeSeq=0;let badgeSnapshot=null;const confirmedCache=new Set();noticeBadgeRefresh=async(snapshot)=>{const n=++badgeSeq;try{const snap=snapshot||badgeSnapshot||await getDocsFromServer(collection(db,"unit_notices",data.unit,"messages"));if(n!==badgeSeq||generation!==noticeEpoch||!noticeButton.isConnected)return;badgeSnapshot=snap;const pending=snap.docs.filter(d=>!confirmedCache.has(d.id));const reads=await Promise.all(pending.map(async d=>({id:d.id,receipt:await getDocFromServer(doc(d.ref,"receipts",user.uid))})));if(n!==badgeSeq||generation!==noticeEpoch||auth.currentUser?.uid!==user.uid||!noticeButton.isConnected)return;for(const d of reads)if(d.receipt.exists())confirmedCache.add(d.id);const count=snap.docs.filter(d=>!confirmedCache.has(d.id)).length;noticeBadge.textContent=String(count);noticeBadge.hidden=!count;const heading=noticeButton.parentElement.querySelector("[data-group-toggle]");if(heading){heading.dataset.pendingNotices=String(count);heading.style.boxShadow=count?"inset 0 0 0 3px #ef4444":"";heading.setAttribute("aria-label","Área pessoal — "+count+" notificações pendentes");}}catch{if(noticeButton.isConnected){noticeBadge.textContent="?";noticeBadge.hidden=false;}}};
 const noticeStream=collection(db,"unit_notices",data.unit,"messages");let knownNotices=null;let noticePopup=null;let pendingNew=0;const live=()=>generation===noticeEpoch&&auth.currentUser?.uid===user.uid&&noticeButton.isConnected&&!el("financePanel").hidden;const openNotices=()=>{const heading=noticeButton.parentElement.querySelector("[data-group-toggle]");if(heading&&heading.getAttribute("aria-expanded")!=="true")heading.click();select("Minhas notificações",true);};const showPopup=()=>{if(!live())return;if(noticePopup?.isConnected){noticePopup.querySelector("[data-notice-count]").textContent="Você recebeu "+pendingNew+" novo(s) comunicado(s) da administração.";return;}const popup=document.createElement("div");noticePopup=popup;popup.setAttribute("role","alertdialog");popup.setAttribute("aria-label","Novo comunicado recebido");popup.style.cssText="position:fixed;right:16px;bottom:16px;width:min(390px,calc(100vw - 32px));box-sizing:border-box;z-index:9999;background:white;color:#123453;border:1px solid #b8cde4;border-radius:14px;padding:20px;box-shadow:0 8px 32px #12345344";const title=document.createElement("h3");title.textContent="🔔 Novo comunicado recebido!";const message=document.createElement("p");message.dataset.noticeCount="true";message.textContent="Você recebeu "+pendingNew+" novo(s) comunicado(s) da administração.";const view=document.createElement("button"),later=document.createElement("button");view.type=later.type="button";view.className="action primary";later.className="action";view.textContent="Visualizar comunicado";later.textContent="Ler mais tarde";const close=()=>{popup.remove();pendingNew=0;};view.onclick=()=>{close();if(live())openNotices();};later.onclick=close;popup.append(title,message,view,later);document.body.append(popup);};const stop=onSnapshot(noticeStream,{includeMetadataChanges:true},snapshot=>{if(!live()){stop();noticePopup?.remove();return;}if(snapshot.metadata.fromCache||snapshot.metadata.hasPendingWrites)return;const ids=new Set(snapshot.docs.map(d=>d.id));if(knownNotices){const added=[...ids].filter(id=>!knownNotices.has(id));if(added.length){pendingNew+=added.length;showPopup();}}const changed=!knownNotices||ids.size!==knownNotices.size||[...ids].some(id=>!knownNotices.has(id));knownNotices=ids;if(changed)noticeBadgeRefresh?.(snapshot);},()=>{});const observer=new MutationObserver(()=>{if(!live()){stop();noticePopup?.remove();observer.disconnect();}});observer.observe(el("financePanel"),{attributes:true,attributeFilter:["hidden"],childList:true,subtree:true});
 document.querySelector(".shell").hidden=true;el("financePanel").hidden=false;openNotices();resetResidentIdle();
}
// Terms + Privacy acceptance gate (versioned). Required on first access for
// every profile, including Master. Acceptance/refusal is stored in Firestore
// (terms_acceptances/{uid} current state + terms_acceptance_events history).
// Rollout safety: if the rules for these collections are not published yet,
// the read is denied and access proceeds as before; once the rules are live
// the gate activates by itself. A refusal always blocks the content.
function withTimeout(promise,ms,code){return Promise.race([promise,new Promise((_,reject)=>setTimeout(()=>{const e=new Error(code);e.code=code;reject(e);},ms))]);}
const TERMS_VERSION="1.0-2026-12-31";
// Local proof of a previous acceptance on this device. It only avoids asking
// again when the server record cannot be read (transient error) or was saved
// under another uid for the same e-mail (e.g. Google vs e-mail/password).
// A server-side refusal for the current version always overrides this cache.
// The cache key holds a hash of the e-mail, never the address itself, so a
// shared device does not reveal who accepted. Legacy plaintext keys are
// migrated and removed on first read, keeping acceptance without re-asking.
function termsCacheKey(user){const seed=String(user.email||user.uid).toLowerCase();let h1=0xdeadbeef,h2=0x41c6ce57;for(let i=0;i<seed.length;i++){const c=seed.charCodeAt(i);h1=Math.imul(h1^c,2654435761);h2=Math.imul(h2^c,1597334677);}h1=Math.imul(h1^(h1>>>16),2246822507)^Math.imul(h2^(h2>>>13),3266489909);h2=Math.imul(h2^(h2>>>16),2246822507)^Math.imul(h1^(h1>>>13),3266489909);return "vinasTermsAccepted:"+(h2>>>0).toString(36)+(h1>>>0).toString(36);}
function termsLegacyCacheKey(user){return "vinasTermsAccepted:"+String(user.email||user.uid).toLowerCase();}
function rememberTermsAccepted(user){try{localStorage.setItem(termsCacheKey(user),TERMS_VERSION);localStorage.removeItem(termsLegacyCacheKey(user));}catch{}}
function termsAcceptedOnDevice(user){try{if(localStorage.getItem(termsCacheKey(user))===TERMS_VERSION)return true;if(localStorage.getItem(termsLegacyCacheKey(user))===TERMS_VERSION){rememberTermsAccepted(user);return true;}return false;}catch{return false;}}
function termsRecordAccepted(record){return record?.decision==="accepted"&&record.termsVersion===TERMS_VERSION&&(record.privacyVersion===undefined||record.privacyVersion===TERMS_VERSION);}
async function saveTermsDecision(user,decision){
 const record={uid:user.uid,email:user.email||"",termsVersion:TERMS_VERSION,privacyVersion:TERMS_VERSION,decision,decidedAt:serverTimestamp()};
 const batch=writeBatch(db);
 batch.set(doc(db,"terms_acceptances",user.uid),record);
 batch.set(doc(collection(db,"terms_acceptance_events")),record);
 await batch.commit();
 if(decision==="accepted")rememberTermsAccepted(user);
}
let termsCheckKey="",termsCheckPromise=null;
function ensureTermsAcceptance(user,current){
 const key=user.uid+":"+current;
 if(termsCheckKey===key&&termsCheckPromise)return termsCheckPromise;
 termsCheckKey=key;
 termsCheckPromise=(async()=>{
  let existing=null,readFailed=false;
  for(let attempt=0;attempt<3;attempt++){
   try{
    const snap=await withTimeout(getDocFromServer(doc(db,"terms_acceptances",user.uid)),8000,"terms-read-timeout");
    if(current!==generation)return false;
    existing=snap.exists()?snap.data():null;readFailed=false;break;
   }catch(e){
    if(e?.code==="permission-denied")return true;
    if(current!==generation)return false;
    readFailed=true;
    if(attempt<2)await new Promise(resolve=>setTimeout(resolve,600*(attempt+1)));
   }
  }
  if(termsRecordAccepted(existing)){rememberTermsAccepted(user);return true;}
  const refusedCurrent=existing?.decision==="declined"&&existing.termsVersion===TERMS_VERSION;
  if(!refusedCurrent&&termsAcceptedOnDevice(user)){
   // Accepted before on this device: backfill the server record for this uid
   // instead of asking again. Failure to backfill must not re-prompt either.
   try{await withTimeout(saveTermsDecision(user,"accepted"),8000,"terms-backfill-timeout");}catch(error){console.warn("Terms acceptance backfill",error?.code||"unknown");}
   return current===generation;
  }
  if(readFailed)console.warn("Terms acceptance read failed; showing gate");
  return await showTermsGate(user,current,existing);
 })();
 return termsCheckPromise;
}
function showTermsGate(user,current,existing){
 return new Promise(resolve=>{
  document.querySelector(".shell").hidden=true;
  el("masterPanel").hidden=true;hideFinance();
  document.getElementById("termsGate")?.remove();
  const overlay=document.createElement("div");overlay.id="termsGate";
  overlay.setAttribute("role","dialog");overlay.setAttribute("aria-modal","true");overlay.setAttribute("aria-labelledby","termsGateTitle");
  overlay.style.cssText="position:fixed;inset:0;z-index:10000;background:rgba(9,35,68,.72);display:grid;place-items:center;padding:16px;overflow:auto";
  const card=document.createElement("section");
  card.style.cssText="background:#fff;color:#122b48;border-radius:18px;max-width:560px;width:100%;padding:26px;box-shadow:0 24px 70px rgba(0,0,0,.35)";
  const title=document.createElement("h2");title.id="termsGateTitle";title.textContent="Termos de Uso e Privacidade";
  const intro=document.createElement("p");
  intro.textContent=existing?.decision==="declined"&&existing.termsVersion===TERMS_VERSION
   ?"Você recusou os Termos de Uso e a Política de Privacidade, por isso o conteúdo do portal está bloqueado. Você pode ler os documentos e reconsiderar, ou sair."
   :"Para acessar o portal pela primeira vez, leia e aceite os Termos de Uso e a Política de Privacidade (LGPD), versão 1.0 de 31/12/2026. O aceite fica registrado e não será pedido de novo, salvo nova versão.";
  const links=document.createElement("p");
  const a1=document.createElement("a");a1.href="termos.html";a1.target="_blank";a1.rel="noopener noreferrer";a1.textContent="Ler os Termos de Uso";
  const a2=document.createElement("a");a2.href="privacidade.html";a2.target="_blank";a2.rel="noopener noreferrer";a2.textContent="Ler a Política de Privacidade";
  links.append(a1,document.createTextNode(" · "),a2);
  const checkLabel=document.createElement("label");
  checkLabel.style.cssText="display:flex;align-items:flex-start;gap:10px;margin:16px 0;font-weight:600";
  const check=document.createElement("input");check.type="checkbox";check.id="termsAcceptCheck";
  check.style.cssText="width:20px;height:20px;flex:none;margin:2px 0 0";
  checkLabel.append(check,document.createTextNode("Li e aceito os Termos de Uso e a Política de Privacidade."));
  const msg=document.createElement("p");msg.setAttribute("aria-live","polite");msg.style.cssText="min-height:22px;color:#b91c1c;font-weight:600";
  const accept=document.createElement("button");accept.type="button";accept.className="action primary";accept.textContent="Aceitar e entrar";accept.disabled=true;
  const decline=document.createElement("button");decline.type="button";decline.className="action";decline.textContent="Não aceito";decline.style.marginTop="8px";
  const exit=document.createElement("button");exit.type="button";exit.className="action";exit.textContent="Sair";exit.style.marginTop="8px";
  check.onchange=()=>{accept.disabled=!check.checked;};
  const save=async decision=>{
   accept.disabled=decline.disabled=exit.disabled=true;msg.textContent="";
   try{
    await saveTermsDecision(user,decision);
   }catch(e){
    accept.disabled=!check.checked;decline.disabled=exit.disabled=false;
    msg.textContent="Não foi possível registrar sua decisão agora. Tente novamente ou saia e volte depois.";
    return false;
   }
   return true;
  };
  accept.onclick=async()=>{
   if(!check.checked)return;
   if(await save("accepted")){overlay.remove();resolve(true);}
  };
  decline.onclick=async()=>{
   if(await save("declined")){
    intro.textContent="Você recusou os Termos de Uso e a Política de Privacidade. Sua recusa ficou registrada e o conteúdo do portal está bloqueado. Você pode reconsiderar marcando a caixinha e aceitando, ou sair.";
    check.checked=false;accept.disabled=true;decline.disabled=exit.disabled=false;
   }
  };
  exit.onclick=async()=>{overlay.remove();try{await signOut(auth);}catch{}resolve(false);};
  card.append(title,intro,links,checkLabel,msg,accept,decline,exit);
  overlay.append(card);document.body.append(overlay);
  check.focus();
 });
}
onAuthStateChanged(auth,async user=>{
 const current=++generation;clearTimeout(residentIdleTimer);hideIdleWarning();sessionIsMaster=false;lastSessionActivity=user?Date.now():0;sessionClosing=false;if(user)checkSessionIdle();auditIdentity=null;auditLast="";auditLastAt=0;noticeDrafts.clear();latestUsersSnapshot=null;userManagementRequest++;document.getElementById("masterProfileSwitch")?.remove();document.getElementById("registrationClaimPanel")?.remove();document.getElementById("verificationPanel")?.remove();document.getElementById("termsGate")?.remove();hideFinance();if(unsubscribe){unsubscribe();unsubscribe=null;}
 el("masterPanel").hidden=true;masterTab("overview");for(const s of ["pending","approved","revoked"])el(s+"Count").textContent="—";el("userList").replaceChildren();document.querySelector(".shell").hidden=false;
 el("loginControls").hidden=true;el("landing").hidden=!!user;el("logout").hidden=!user;
 if(!user){mode(false);try{if(sessionStorage.getItem("vinasIdleLogout")){sessionStorage.removeItem("vinasIdleLogout");status("Sessão encerrada após 15 minutos sem uso. Entre novamente com suas credenciais.",true);}}catch{}return;}
 el("heading").textContent="Identidade autenticada";el("intro").textContent=user.email||"";status("Verificando permissões…");
 try{
 const token=await withTimeout(user.getIdTokenResult(),10000,"auth-token-timeout");if(current!==generation)return;sessionIsMaster=token.claims.email==="washington.s.souza@gmail.com"&&token.signInProvider==="google.com";checkSessionIdle();
 if(token.claims.email_verified!==true){el("heading").textContent="Meu cadastro";el("intro").textContent="Cadastro pendente de validação";status("Sua conta foi criada. Abra o link de confirmação enviado ao seu e-mail.");const panel=document.createElement("section");panel.id="verificationPanel";const check=document.createElement("button");check.className="action primary";check.textContent="Já confirmei meu e-mail";const resend=document.createElement("button");resend.className="action";resend.textContent="Reenviar e-mail de confirmação";const pendingBanner=document.createElement("div");pendingBanner.style.cssText="background:#fff4df;color:#92400e;border:1px solid #f2ce83;border-radius:10px;padding:14px;font-weight:600";pendingBanner.textContent="⚠ Cadastro pendente de validação. Falta confirmar seu e-mail.";const destination=document.createElement("p");destination.textContent="Enviamos a confirmação para: ";const address=document.createElement("strong");const [local,domain]=String(user.email||"").split("@");const maskPart=x=>x?x.slice(0,Math.min(2,x.length))+"••••":"";const domainParts=String(domain||"").split(".");address.textContent=registrationDraft&&registrationDraft.email===String(user.email).toLowerCase()?user.email:maskPart(local)+"@"+maskPart(domainParts.shift())+(domainParts.length?"."+domainParts.join("."):"");destination.append(address);const change=document.createElement("button");change.type="button";change.className="action";change.textContent="Não é esse seu e-mail? Alterar e-mail";const edit=document.createElement("form");edit.hidden=true;const newLabel=document.createElement("label");newLabel.textContent="Novo e-mail";const newEmail=document.createElement("input");newEmail.type="email";newEmail.required=true;newEmail.autocomplete="email";newLabel.append(newEmail);const passLabel=document.createElement("label");passLabel.textContent="Confirme sua senha atual";const pass=document.createElement("input");pass.type="password";pass.required=true;pass.autocomplete="current-password";passLabel.append(pass);const send=document.createElement("button");send.className="action primary";send.type="submit";send.textContent="Enviar confirmação ao novo e-mail";edit.append(newLabel,passLabel,send);change.onclick=()=>{edit.hidden=!edit.hidden;if(!edit.hidden)newEmail.focus();};edit.onsubmit=e=>{e.preventDefault();run(async()=>{try{const target=newEmail.value.trim();if(target.toLowerCase()===String(user.email).toLowerCase()){status("Informe um e-mail diferente.");return;}await reauthenticateWithCredential(user,EmailAuthProvider.credential(user.email,pass.value));await verifyBeforeUpdateEmail(user,target);status("Link enviado ao novo e-mail. Abra o link para concluir a alteração. O endereço atual permanece até a confirmação.");}finally{pass.value="";}});};const hint=document.createElement("p");hint.textContent="Não recebeu? Confira a caixa de spam ou corrija o endereço informado.";panel.style.cssText="display:grid;gap:10px";panel.append(pendingBanner,destination,change,edit,check,resend,hint);el("status").after(panel);check.onclick=()=>run(async()=>{await user.reload();await user.getIdToken(true);if(user.emailVerified){if(registrationDraft&&registrationDraft.email===String(user.email).toLowerCase()){const ref=doc(db,"registration_claims",user.uid);if(!(await getDocFromServer(ref)).exists())await setDoc(ref,{cpf:registrationDraft.cpf,phone:registrationDraft.phone,whatsapp:registrationDraft.whatsapp,email:user.email,createdAt:serverTimestamp()});registrationDraft=null;}location.reload();}else status("E-mail ainda não confirmado. Abra o link recebido e tente novamente.");});resend.onclick=()=>run(async()=>{if(!authAllowed("resend",60))return;await sendEmailVerification(user);status("Novo e-mail de confirmação enviado.");});return;}
 if(!(await ensureTermsAcceptance(user,current)))return;
 if(token.claims.email==="washington.s.souza@gmail.com"&&token.signInProvider==="google.com"){
 auditStart(user,"204","master");let personalMaster=false;const switcher=document.createElement("div");document.getElementById("masterProfileSwitch")?.remove();switcher.id="masterProfileSwitch";switcher.style.cssText="display:flex;gap:12px;flex-wrap:wrap;padding:12px;margin:12px auto;max-width:1100px";const masterButton=document.createElement("button"),personalButton=document.createElement("button");masterButton.type=personalButton.type="button";masterButton.className="action primary";personalButton.className="action";masterButton.textContent="Perfil Master";personalButton.textContent="Perfil Condômino — AP 204";switcher.append(masterButton,personalButton);el("masterPanel").before(switcher);masterButton.onclick=()=>{if(current!==generation)return;personalMaster=false;hideFinance();el("masterPanel").hidden=false;if(!el("userList").hidden)loadUserManagement();masterButton.className="action primary";personalButton.className="action";};personalButton.onclick=()=>{if(current!==generation)return;personalMaster=true;el("masterPanel").hidden=true;showFinance({unit:"204",role:"resident"},user);masterButton.className="action";personalButton.className="action primary";};document.querySelector(".shell").hidden=true;el("masterPanel").hidden=false;status("Master autenticado.");unsubscribe=onSnapshot(collection(db,"users"),snapshot=>{if(current!==generation)return;document.querySelector(".shell").hidden=true;el("masterPanel").hidden=personalMaster;showUsers(snapshot);},error=>{if(current!==generation)return;console.warn("Master users snapshot unavailable",error?.code||"unknown");document.querySelector(".shell").hidden=true;el("masterPanel").hidden=personalMaster;status("Master aberto. Contadores de usuários indisponíveis no momento ("+(error?.code||"erro")+").",true);});return;
 }
 const ref=doc(db,"users",user.uid);const existing=await getDoc(ref);if(current!==generation)return;
 if(!existing.exists()){try{await setDoc(ref,{email:token.claims.email,name:user.displayName||"",role:"user",status:"pending"});}catch(e){if(!(await getDoc(ref)).exists())throw e;}}
 if(current!==generation)return;
 const claimPanel=document.createElement("section");claimPanel.id="registrationClaimPanel";claimPanel.hidden=true;
 document.getElementById("registrationClaimPanel")?.remove();
 const form=document.createElement("form");const label=document.createElement("label");label.textContent="CPF para identificação cadastral";
 const cpf=document.createElement("input");cpf.inputMode="numeric";cpf.autocomplete="off";cpf.required=true;cpf.maxLength=14;label.append(cpf);
 const submit=document.createElement("button");submit.type="submit";submit.textContent="Enviar solicitação";
 const message=document.createElement("p");message.setAttribute("aria-live","polite");
 const phoneLabel=document.createElement("label");phoneLabel.textContent="Telefone atualizado";const phone=document.createElement("input");phone.type="tel";phone.required=true;phone.maxLength=15;bindPhone(phone);phoneLabel.append(phone);
 const waLabel=document.createElement("label");const wa=document.createElement("input");wa.type="checkbox";waLabel.style.cssText="display:flex;align-items:center;gap:8px;margin:12px 0";wa.style.cssText="width:18px;height:18px;margin:0;flex:none";waLabel.append(wa,document.createTextNode(" Esse número é WhatsApp?"));
 const emailNote=document.createElement("p");emailNote.textContent="E-mail confirmado: "+user.email;
 form.append(label,phoneLabel,waLabel,emailNote,submit);claimPanel.append(form,message);el("status").after(claimPanel);
 const claimRef=doc(db,"registration_claims",user.uid);
 async function loadClaim(){try{const s=await getDocFromServer(claimRef);if(current!==generation||!claimPanel.isConnected)return;if(s.exists()){form.hidden=true;message.textContent="Solicitação recebida. Aguardando validação automática dos dados.";}else if(registrationDraft&&registrationDraft.email===String(user.email).toLowerCase()){const draft=registrationDraft;await setDoc(claimRef,{cpf:draft.cpf,phone:draft.phone,whatsapp:draft.whatsapp,email:user.email,createdAt:serverTimestamp()});registrationDraft=null;form.hidden=true;message.textContent="Solicitação recebida. Aguardando validação automática dos dados.";}else{form.hidden=false;message.textContent="Informe seu CPF. A identidade será verificada antes da liberação."}}catch(e){if(current===generation){form.hidden=true;message.textContent="Cadastro por CPF ainda indisponível.";}}}
 form.onsubmit=async e=>{e.preventDefault();if(current!==generation||auth.currentUser?.uid!==user.uid)return;const digits=cpf.value.replace(/[^0-9]/g,"");if(digits.length!==11){message.textContent="Informe os 11 dígitos do CPF.";return;}const number=phone.value.replace(/[^0-9]/g,"");if(number.length<10||number.length>11){message.textContent="Informe um telefone válido com DDD.";return;}submit.disabled=true;try{await setDoc(claimRef,{cpf:digits,phone:number,whatsapp:wa.checked,email:user.email,createdAt:serverTimestamp()});cpf.value="";phone.value="";wa.checked=false;await loadClaim();}catch(e){if(current===generation)message.textContent="Não foi possível enviar. Consulte o Master ou tente novamente.";}finally{submit.disabled=false;}};
 const accountUnsub=onSnapshot(ref,{includeMetadataChanges:true},snapshot=>{if(current!==generation)return;const data=snapshot.data()||{},state=data.status;const valid=data.unit!=="204"&&units.includes(data.unit)&&(data.role==="resident"||(data.role==="administrative"&&["101","201"].includes(data.unit)));claimPanel.hidden=state!=="pending";if(state==="pending"&&!snapshot.metadata.fromCache&&!claimPanel.dataset.loaded){claimPanel.dataset.loaded="1";loadClaim();}if(state==="approved"&&valid&&!snapshot.metadata.fromCache){showFinance(data,user);return;}hideFinance();document.querySelector(".shell").hidden=false;status(state==="revoked"?"Seu acesso foi revogado.":state==="approved"&&valid?"Validando autorização com o servidor…":"Cadastro aguardando validação automática e vinculação ao apartamento.");},()=>{if(current===generation){hideFinance();document.querySelector(".shell").hidden=false;status("Não foi possível consultar suas permissões.");}});unsubscribe=()=>{accountUnsub();};
 }catch(e){if(current===generation)status("Não foi possível verificar o cadastro. ("+(e.code||"erro")+")");}
});

const identityLogo=document.querySelector(".identity img");
if(identityLogo){const fallback=()=>{if(!identityLogo.src.endsWith("/vinnas-logo.jpg"))identityLogo.src="vinnas-logo.jpg";};identityLogo.addEventListener("error",fallback,{once:true});if(identityLogo.complete&&!identityLogo.naturalWidth)fallback();}

document.addEventListener("keydown",event=>{if(document.body.classList.contains("resident-print-restricted")&&(event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==="p"){event.preventDefault();window.alert("A impressão e a exportação desta área não estão disponíveis para condôminos.");}});
