import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const js=fs.readFileSync('vinas/portal-security-v1.js','utf8');
const html=fs.readFileSync('vinas/index.html','utf8');
const start=js.indexOf('function inspectStatement(');
const end=js.indexOf('function renderIntelligence(',start);
assert.ok(start>=0&&end>start);
const inspect=vm.runInNewContext(js.slice(start,end)+';inspectStatement');
const row={type:'credit',amountCents:100,date:'2026-11-01',id:'a'};
const make=(entries,totals)=>({statementSchema:2,statementEntries:entries,statementTotalsCents:totals});
const cases=[
['valid',make([row],{credit:100,debit:0}),true],
['missing',null,false],
['negative',make([{...row,amountCents:-1}]),false],
['fraction',make([{...row,amountCents:1.5}]),false],
['invalid date',make([{...row,date:'2026-02-30'}]),false],
['invalid type',make([{...row,type:'unknown'}]),false],
['mismatch',make([row],{credit:99,debit:0}),false],
['empty',make([],{credit:0,debit:0}),true],
['unsafe sum',make([{...row,amountCents:Number.MAX_SAFE_INTEGER},row]),false],
['leap date',make([{...row,date:'2024-02-29'}]),true]];
for(const [name,data,expected] of cases){assert.equal(inspect(data).ok,expected,name);console.log('PASS',name);}
assert.equal(inspect(make([row,row])).repeated,1);
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
assert.equal(new Set(ids).size,ids.length,'duplicate HTML IDs');
for(const menu of ['audit','backup','documents','intelligence'])assert.equal([...html.matchAll(/data-master="([^"]+)"/g)].filter(m=>m[1]===menu).length,1,menu);
console.log('PASS HTML IDs, menus and repeated identifiers');

const {encryptPortalBackup:encrypt}=await import('../modules/export-tools.mjs');
const password='test-only-long-password';
const payload={records:[{path:'demo/one',data:{value:123}}]};
const encrypted=await encrypt(payload,password);
const decode=v=>Buffer.from(v,'base64');
const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey']);
const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt:decode(encrypted.salt),iterations:encrypted.iterations,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['decrypt']);
const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(encrypted.iv)},key,decode(encrypted.ciphertext));
assert.deepEqual(JSON.parse(new TextDecoder().decode(clear)),payload);
const damaged=decode(encrypted.ciphertext);damaged[0]^=1;
await assert.rejects(crypto.subtle.decrypt({name:'AES-GCM',iv:decode(encrypted.iv)},key,damaged));
const second=await encrypt(payload,password);
assert.notEqual(second.iv,encrypted.iv);
assert.notEqual(second.salt,encrypted.salt);
console.log('PASS backup encryption roundtrip, tamper rejection and randomized parameters');
assert.ok(html.includes('isamig-app-check-site-key'));
assert.ok(html.includes('https://content-firebaseappcheck.googleapis.com'),'CSP must allow App Check token exchange');
assert.ok(html.includes('frame-src https://www.google.com https://apis.google.com https://vinnas-del-mar-finance.firebaseapp.com'),'CSP must allow Firebase Auth iframe');
assert.ok(js.includes('setPersistence(auth,browserLocalPersistence)'),'Auth persistence must be local');
assert.ok(js.includes('await authReady;const result=await signInWithPopup'),'Google popup waits persistence');
assert.ok(js.includes('ReCaptchaEnterpriseProvider'));
assert.ok(js.indexOf('initializeAppCheck(app') < js.indexOf('const db=getFirestore(app)'),'App Check before Firestore');
assert.ok(js.indexOf('initializeAppCheck(app') < js.indexOf('const auth=getAuth(app)'),'App Check before Auth');
assert.ok(js.includes('getToken(appCheck,false)'),'request token on landing');
console.log('PASS App Check configuration markers');

const {parseQuestion, analyzePayments} = await import("../modules/financial-assistant.mjs");

const {broadQuerySpec,broadMatchScore,fullNameMatches} = await import("../modules/financial-assistant.mjs");
assert.equal(fullNameMatches("Maria da Silva","Maria da Silva"),true);
assert.equal(fullNameMatches("Maria Silva","MARIA SILVA"),true);
assert.equal(fullNameMatches("Maria","Maria da Silva"),false,"full-name mode rejects partial names");
const partialName = broadQuerySpec("mari");
assert.equal(broadMatchScore(partialName,"Maria da Silva"),1,"partial name is not labeled exact");
const exactName = broadQuerySpec("Maria Silva");
assert.equal(broadMatchScore(exactName,"Maria Silva · AP 104"),3,"complete name phrase is exact");
const broadDay = broadQuerySpec("pagamentos efetuados em 15/11/2026 no valor de R$ 150,00");
assert.throws(() => broadQuerySpec("pagamentos em 31/02/2026"),/data válida/);
assert.deepEqual(broadDay.dates,[{year:"2026",month:"11",day:"15"}]);
assert.equal(broadDay.amountCents,15000);
assert.equal(broadMatchScore(broadDay,"Pagamento efetuado · PIX","2026-11-15",15000),2);
assert.equal(broadMatchScore(broadDay,"Pagamento efetuado · PIX","2026-11-16",15000),0,"date filter excludes other days");
assert.equal(broadMatchScore(broadDay,"Pagamento efetuado · PIX","2026-11-15",14999),0,"amount filter excludes other values");
assert.equal(broadMatchScore(broadQuerySpec("R$ 150,00"),"Movimentação PIX","2026-11-15",15000),2);
console.log("PASS broad search partial names, exact names, date and amount filters");


const units = ["104","601"];
const all = parseQuestion("Quero uma análise dos pagamentos do AP 104", units);
assert.deepEqual(all, {unit:"104", from:"", to:""});
assert.deepEqual(parseQuestion("E em outubro de 2025?", units, all), {unit:"104",from:"2025-10-01",to:"2025-10-31"});
assert.deepEqual(parseQuestion("AP 601 de 01/01/2019 a 30/11/2026", units), {unit:"601",from:"2019-01-01",to:"2026-11-30"});
assert.throws(() => parseQuestion("AP 104 em 31/02/2026", units));
const titles = [
  {id:"older",status:"PAID",paid_at:"2019-01-01",created_at:"2018-12-20",total_paid:23000},
  {id:"unpaid",status:"OPEN",due_date:"2026-10-01",created_at:"2026-09-15",total_amount:25000},
];
const statements = [{id:"2026-06",data:{
  statementSchema:2,statementCoverageStart:"2026-06-01",statementCoverageEnd:"2026-06-30",
  statementEntries:[
    {type:"credit",date:"2026-06-08",amountCents:25000,candidateUnits:["104"],invoiceMatched:true},
    {type:"credit",date:"2026-06-11",amountCents:30000,candidateUnits:["104","601"],invoiceMatched:true},
  ],
}}];
const result = analyzePayments(all,titles,statements,["104"],"2026-11-28","2018-01-01");
assert.equal(result.paid[0].ref,"older");
assert.equal(result.open[0].overdue,true);
assert.equal(result.bank.length,1);
assert.equal(result.review[0].type,"Crédito com atribuição pendente");
assert.equal(analyzePayments(all,titles,[],units,"2026-11-28").paid.length,0);
assert.equal(analyzePayments({...all,from:"2025-01-01"},titles,[],["104"],"2026-11-28","2018-01-01").paid.length,0);
console.log("PASS financial assistant dates, unlimited history and shared agreement attribution");

const {statusDistribution,summarizeValues} = await import("../modules/financial-assistant.mjs");
assert.deepEqual(summarizeValues([{value:23000},{value:null}]),{total:23000,missing:1});
assert.deepEqual(summarizeValues([{value:0}]),{total:0,missing:0});
assert.deepEqual(
  statusDistribution(result.paid,[],result.open,[{}]).map(({count,share})=>[count,share]),
  [[1,1/3],[0,0],[1,1/3],[1,1/3]]
);
assert.equal(statusDistribution([{}],[],[],[])[0].share,1);
assert.ok(statusDistribution([],[],[],[]).every(item=>item.share===0));
console.log("PASS financial chat chart and partial totals");

for (const question of ["apartir do 28/11/2025", "a partir de 28/11/2025", "desde 2025-11-28", "de 28/11/2025 até hoje"]) {
  assert.deepEqual(parseQuestion(question,units,all,"2026-11-28"),{unit:"104",from:"2025-11-28",to:"2026-11-28"});
}
assert.deepEqual(parseQuestion("AP 104 em 28/11/2025",units,all,"2026-11-28"),{unit:"104",from:"2025-11-28",to:"2025-11-28"});
assert.deepEqual(parseQuestion("até 28/11/2025",units,all,"2026-11-28"),{unit:"104",from:"",to:"2025-11-28"});
assert.throws(() => parseQuestion("desde 30/11/2026",units,all,"2026-11-28"));
assert.throws(() => parseQuestion("de 28/11/2025 a 30/02/2026",units,all,"2026-11-28"));
console.log("PASS financial assistant open-ended date queries");

const reassigned = analyzePayments(all,titles,[],["104"],"2026-11-28","2026-01-01");
assert.equal(reassigned.paid.length,0);
assert.equal(reassigned.review[0].type,"Vínculo da unidade sem vigência comprovada na emissão");
assert.equal(analyzePayments(all,titles,[],["104"],"2026-11-28").review.length,2);
console.log("PASS invoices without historical attribution stay in review");

const guard = js.slice(js.indexOf("if (window.self !== window.top"), js.indexOf("const app=initializeApp"));
const runGuard = (framed,isSecureContext) => {
  const self = {};
  let content;
  vm.runInNewContext(guard,{
    URL,
    window:{self,top:framed ? {} : self,isSecureContext,location:{href:"http://example.test/vinas/"}},
    document:{createElement:()=>({append(){}}),body:{replaceChildren(node){content=node;}}},
  });
  return content;
};
assert.equal(runGuard(false,true),undefined);
assert.throws(()=>runGuard(true,true),/secure top-level/);
assert.throws(()=>runGuard(false,false),/secure top-level/);
console.log("PASS portal blocks insecure and embedded initialization");

const {maskCpf,cpfPayerKey} = await import("../modules/financial-assistant.mjs");
const {createHash} = await import("node:crypto");
const sampleCpf = "52998224725";
const cpfQuery = parseQuestion("Relatório do CPF 529.982.247-25 em 2026",units,null,"2026-11-29");
assert.deepEqual(cpfQuery,{cpf:sampleCpf,from:"2026-01-01",to:"2026-12-31"});
assert.deepEqual(parseQuestion("E em 2025?",units,cpfQuery,"2026-11-29"),{cpf:sampleCpf,from:"2025-01-01",to:"2025-12-31"});
assert.deepEqual(parseQuestion("CPF " + sampleCpf,units,all),{cpf:sampleCpf,from:"",to:""});
assert.equal(maskCpf("CPF 529.982.247-25 e " + sampleCpf),"CPF ***.***.***-25 e ***.***.***-25");
assert.equal(await cpfPayerKey(sampleCpf),createHash("sha256").update(sampleCpf).digest("hex"));
assert.throws(()=>parseQuestion("CPF 11111111111 em 2026",units));
assert.throws(()=>parseQuestion("CPF "+sampleCpf+" e AP 104",units));
const cpfResult = analyzePayments({...cpfQuery,from:""},titles,[],[],"2026-11-29");
assert.equal(cpfResult.paid.length,1);
assert.equal(cpfResult.open.length,1);
assert.equal(cpfResult.review.length,0);
assert.equal(cpfResult.bank.length,0);
console.log("PASS CPF queries, payer key, mask and independent invoice totals");

const mentioned = parseQuestion("Quanto movimentou @Maria?",units,{cpf:sampleCpf},"2026-11-29");
assert.deepEqual(mentioned,{cpf:sampleCpf});
const payerKey = await cpfPayerKey(sampleCpf);
const cpfMovements = analyzePayments(
  {...mentioned,payerKey},[],[{
    id:"2026-11",data:{statementSchema:2,statementCoverageStart:"2026-11-01",statementCoverageEnd:"2026-11-30",
      statementEntries:[
        {entryId:"pix-in",date:"2026-11-03",type:"credit",transactionType:"PIX",amountCents:15000,counterPartyKey:payerKey},
        {entryId:"pix-out",date:"2026-11-04",type:"debit",transactionType:"PIX",amountCents:7000,counterPartyKey:payerKey},
        {entryId:"other",date:"2026-11-05",type:"credit",transactionType:"PIX",amountCents:9000,counterPartyKey:"another-payer"},
      ]}
  }],[],"2026-11-29");
assert.equal(cpfMovements.bank.length,2);
assert.deepEqual(cpfMovements.bank.map(item=>item.type),["Saída · PIX","Entrada · PIX"]);
console.log("PASS @ resident selection context and CPF-linked incoming/outgoing PIX filtering");


const {officialBoletoLink} = await import("../modules/invoices.mjs");
const boletoUrl = "https://storage.googleapis.com/demo/boleto.pdf";
assert.equal(officialBoletoLink({boletoUrl}),boletoUrl);
assert.equal(officialBoletoLink({boletoUrl,boletoExpiresAt:{toMillis:()=>2000}},1000),boletoUrl);
assert.equal(officialBoletoLink({boletoUrl,boletoExpiresAt:{toMillis:()=>1000}},1000),null);
assert.equal(officialBoletoLink({boletoUrl:"https://cora.com.br.example.org/boleto.pdf"}),null);
assert.equal(officialBoletoLink({boletoUrl:"http://cora.com.br/boleto.pdf"}),null);
console.log("PASS official boleto links and expiration");

const {residentStatementMonths, reserveStatement} = await import("../modules/resident-statement.mjs");
assert.deepEqual(
  residentStatementMonths(new Date("2027-01-01T01:00:00Z")).map(month => month.key),
  ["2026-12", "2026-11"]
);
assert.deepEqual(
  residentStatementMonths(new Date("2027-01-01T03:00:00Z")).map(month => month.key),
  ["2027-01", "2026-12"]
);
let quota;
const reserve = (active = () => true) => reserveStatement({}, {}, (_, update) => update({
  get: async () => ({data: () => quota}),
  set: (_, value) => {quota = value;},
}), () => ({toMillis: () => Date.now()}), active);
assert.equal(await reserve(), true);
assert.equal(await reserve(), true);
assert.equal(await reserve(), false);
quota.previous = {toMillis: () => Date.now() - 8 * 24 * 60 * 60 * 1000};
assert.equal(await reserve(() => false), false);
assert.equal(await reserve(), true);
console.log("PASS resident statement month boundaries and rolling quota");

const {encodeAccountabilityPdf} = await import("../modules/accountability.mjs");
const sample = new Blob(["%PDF-1.4\n%%EOF\n"]);
assert.equal(await encodeAccountabilityPdf(sample),btoa("%PDF-1.4\n%%EOF\n"));
await assert.rejects(encodeAccountabilityPdf(new Blob(["%PDF-1.4\n<script>"])),/PDF válido/);
await assert.rejects(encodeAccountabilityPdf(new Blob(["not a PDF"])),/PDF válido/);
await assert.rejects(encodeAccountabilityPdf({size:675001}),/675 KB/);
console.log("PASS accountability PDF limit and signature");
for(const active of ["/JavaScript","/JS ","/OpenAction","/AA ","/Launch","/EmbeddedFiles","/RichMedia","/XFA","/SubmitForm","/ImportData","/GoToR"]){
  await assert.rejects(
    encodeAccountabilityPdf(new Blob(["%PDF-1.7\n1 0 obj <<"+active+" >> endobj\n%%EOF\n"])),
    /conteúdo ativo/, active);
}
assert.equal(await encodeAccountabilityPdf(new Blob(["%PDF-1.7\n/URI (https://example.org)\n%%EOF\n"])),
  btoa("%PDF-1.7\n/URI (https://example.org)\n%%EOF\n"),"plain link annotation stays allowed");
console.log("PASS accountability PDF active-content rejection");

const communications = fs.readFileSync("vinas/modules/communications.mjs","utf8");
assert.ok(communications.includes('import("./document-editor.mjs?v=2")'),
  "editor import resolves inside modules/, not modules/modules/");
assert.ok(!communications.includes("./modules/document-editor.mjs"));
assert.equal((communications.match(/JavaScript\|JS\|OpenAction/g)||[]).length,2,
  "regimento upload and download both reject active PDF content");
console.log("PASS communications editor path and regimento PDF checks");

const assistant = fs.readFileSync("vinas/modules/financial-assistant.mjs","utf8");
assert.ok(assistant.includes("report.opener = null;"),"PDF report window drops opener");
assert.ok(html.includes("worker-src 'self'")&&html.includes("manifest-src 'self'")&&
  html.includes("media-src 'none'")&&html.includes("upgrade-insecure-requests"),"CSP hardening directives");
assert.ok(html.includes("portal-security-v1.js?v=20261231-pix404-boletos-v7"),"portal cache version");
for(const marker of ["./modules/communications.mjs?v=5","./modules/accountability.mjs?v=4",
  "./modules/financial-assistant.mjs?v=10","./modules/balance-history.mjs?v=3","./modules/export-tools.mjs?v=2","./modules/invoices.mjs?v=7"])
  assert.ok(js.includes(marker),marker);
console.log("PASS report opener, CSP directives and cache versions");

const termsStart = js.indexOf("function termsCacheKey(");
const termsEnd = js.indexOf("function termsRecordAccepted(", termsStart);
assert.ok(termsStart>=0&&termsEnd>termsStart);
const store = new Map();
const localStorageStub = {
  getItem:k=>store.has(k)?store.get(k):null,
  setItem:(k,v)=>store.set(k,String(v)),
  removeItem:k=>store.delete(k),
};
const terms = vm.runInNewContext(
  "const TERMS_VERSION='1.0-2026-12-31';"+
  js.slice(termsStart,termsEnd)+
  ";({termsCacheKey,rememberTermsAccepted,termsAcceptedOnDevice,termsLegacyCacheKey})",
  {localStorage:localStorageStub}, {filename:"terms-cache.js"});

const demoUser = {email:"Pessoa@Example.org",uid:"demo-uid"};
assert.ok(!terms.termsCacheKey(demoUser).includes("example.org"),"cache key hides the e-mail");
assert.equal(terms.termsAcceptedOnDevice(demoUser),false);
store.set(terms.termsLegacyCacheKey(demoUser),"1.0-2026-12-31");
assert.equal(terms.termsAcceptedOnDevice(demoUser),true,"legacy acceptance migrates without re-asking");
assert.equal(store.has(terms.termsLegacyCacheKey(demoUser)),false,"plaintext e-mail key removed");
assert.equal(store.get(terms.termsCacheKey(demoUser)),"1.0-2026-12-31");
console.log("PASS terms cache hashes e-mail and migrates legacy key");


const {validStatement} = await import("../modules/resident-statement.mjs");
const statement = {schema:1,from:"2026-11-01",to:"2026-11-28",days:[
  {date:"2026-11-15",credit:12000,debit:5000},
],totalsCents:{credit:12000,debit:5000}};
assert.equal(validStatement(statement,"2026-11"), true);
assert.equal(validStatement(statement,"2026-10"), false);
assert.equal(validStatement({...statement,totalsCents:{credit:12001,debit:5000}},"2026-11"), false);
console.log("PASS resident statement matches its period and daily totals");
assert.ok(js.includes('terms_acceptances')&&js.includes('terms_acceptance_events'));
assert.ok(js.indexOf('ensureTermsAcceptance(user,current)')<js.indexOf('washington.s.souza@gmail.com"&&token.signInProvider'), 'terms gate before master branch');
assert.ok(html.includes('20261231-pix404-boletos-v7'));
assert.ok(js.includes('SESSION_IDLE_MS=15*60000'),'idle limit is 15 minutes');
assert.ok(js.includes('sessionIsMaster||auditIdentity?.role==="master"?Infinity:SESSION_IDLE_MS'),'master exempt from idle expiry');
assert.ok(js.includes('Sua sessão vai expirar')&&js.includes('Continuar conectado'),'idle warning before logout');
assert.ok(js.includes('Sessão encerrada após 15 minutos sem uso'),'idle logout asks credentials again');
assert.ok(js.includes('termsAcceptedOnDevice')&&js.includes('saveTermsDecision(user,"accepted")'),'terms acceptance does not repeat on device');
console.log('PASS idle session 15min (master exempt) and terms no-repeat markers');
console.log('PASS terms acceptance gate markers');
assert.ok(js.includes('withTimeout(user.getIdTokenResult(),10000'),'auth token read cannot hang opening');
assert.ok(js.includes('terms-read-timeout')&&js.includes('terms-backfill-timeout'),'terms reads cannot hang opening');
assert.ok(js.includes('Master aberto. Contadores de usuários indisponíveis'),'users snapshot denial does not hide master');
console.log('PASS Google login opening resilience markers');

// Pix 404: settlements de todos os meses do intervalo exibido (ano/rolling/dia),
// aplicados por invoiceId+valor+mês de vencimento, não só no mês selecionado.
const {directPix404Months,applyDirectPix404Settlements}=await import("../modules/invoices.mjs");
assert.deepEqual(directPix404Months("2026-12-01","2027-01-01"),["2026-12"]);
assert.deepEqual(directPix404Months("2026-01-01","2027-01-01"),
 ["2026-01","2026-02","2026-03","2026-04","2026-05","2026-06","2026-07","2026-08","2026-09","2026-10","2026-11","2026-12"]);
assert.deepEqual(directPix404Months("2026-01-01","2027-01-01").filter(m=>m>="2026-06").length,7);
assert.deepEqual(directPix404Months("2025-12-01","2026-12-01"),
 ["2025-12","2026-01","2026-02","2026-03","2026-04","2026-05","2026-06","2026-07","2026-08","2026-09","2026-10","2026-11"]);
assert.deepEqual(directPix404Months("2026-06-10","2026-06-11"),["2026-06"]);
assert.deepEqual(directPix404Months("2026-06-30","2026-07-01"),["2026-06"]);
assert.deepEqual(directPix404Months("bad","2026-07-01"),[]);
assert.deepEqual(directPix404Months("2026-07-01","2026-07-01"),[]);
const pixRows=()=>[
 {id:"inv-jun",total_amount:25000,due_date:"2026-06-01",category:"overdue"},
 {id:"inv-dez",total_amount:25000,due_date:"2026-12-01",category:"overdue"},
 {id:"inv-outra",total_amount:25000,due_date:"2026-12-01",category:"pending"},
 {id:"inv-cancelada",total_amount:25000,due_date:"2026-07-01",category:"cancelled"},
];
const settlement=(period,invoiceId,extra={})=>({schema:1,status:"paid",unit:"404",period,invoiceId,amountCents:25000,paidDate:period+"-05",...extra});
const rowsYear=pixRows();
assert.equal(applyDirectPix404Settlements(rowsYear,[
 settlement("2026-06","inv-jun"),settlement("2026-12","inv-dez"),
 settlement("2026-07","inv-cancelada"),settlement("2026-11","inv-outra"),
 settlement("2026-12","inv-outra",{amountCents:1}),
 settlement("2026-12","inv-outra",{status:"open"}),
 settlement("2026-12","inv-outra",{unit:"204"}),
]),2);
assert.equal(rowsYear[0].category,"paid");assert.equal(rowsYear[0].directPixPaidCents,25000);
assert.equal(rowsYear[0].directPixPaidDate,"2026-06-05");
assert.equal(rowsYear[1].category,"paid");assert.equal(rowsYear[1].directPixPaidDate,"2026-12-05");
assert.equal(rowsYear[2].category,"pending","mês/valor/status/unidade divergentes não baixam");
assert.equal(rowsYear[3].category,"cancelled","cancelado não vira pago");
assert.equal(applyDirectPix404Settlements(rowsYear,[settlement("2026-06","inv-jun")]),1,"idempotente no mesmo boleto");
console.log("PASS pix404 settlements applied across displayed range months");
