# App Check / reCAPTCHA — Vinas

## Estado no código

- O portal já inicializa Firebase App Check com `ReCaptchaEnterpriseProvider`
  em `vinas/portal-security-v1.js`, antes de `getFirestore`/`getAuth`, com
  renovação automática de token.
- A chave pública do site fica na meta `isamig-app-check-site-key` em
  `vinas/index.html`. Chave de site reCAPTCHA é pública por desenho; a
  proteção vem do registro no console + enforcement, não de esconder a chave.
- A CSP já libera `google.com/recaptcha` e `gstatic.com/recaptcha`.
- Se a inicialização falhar, o portal apenas registra aviso no console e
  segue: ninguém fica travado no login enquanto a configuração do console
  estiver pendente. Isso é proposital para não bloquear idosos/condôminos.
- reCAPTCHA Enterprise por pontuação é invisível: sem checkbox, sem desenho,
  sem escolher imagem. Um captcha/desenho feito só no navegador não é
  segurança real, porque robô pode chamar a API direto ignorando a tela.

## Passo que falta no console (não ativar enforcement sem teste)

1. Google Cloud Console, projeto `vinnas-del-mar-finance`, página
   reCAPTCHA Enterprise (Fraud Defense): confirmar que a API está ativa e
   que a chave Web existente lista o domínio `grupoisamig.com.br`
   (sem `https://`, sem caminho). Não adicionar `localhost` na chave de
   produção; para teste local usar debug token do App Check.
2. Firebase Console > Security > App Check > Apps: registrar/conferir o app
   Web com o provedor reCAPTCHA Enterprise usando a mesma chave de site que
   já está no código. Não gerar chave nova sem trocar a meta no portal no
   mesmo PR.
3. Ainda sem enforcement: abrir o portal em produção, entrar como Master e
   como condômino, e conferir em App Check > APIs (Firestore e Auth) as
   métricas de requisições verificadas x não verificadas por alguns dias.
4. Só com métricas saudáveis (quase tudo verificado), ativar enforcement
   primeiro no Firestore, testar login/aprovação/boletos, depois avaliar
   Auth. Se algo quebrar, desligar o enforcement volta ao estado anterior
   sem mudar código.
5. Manter o limite de risco padrão (0,5) no início; apertar só com dados.

## Limites honestos

- App Check prova que a requisição veio do app legítimo, não quem é a
  pessoa. Login, aprovação e regras do Firestore continuam sendo a barreira
  de identidade e permissão.
- Sem enforcement, token inválido não bloqueia nada: é monitoramento.
- Enforcement ligado com domínio/chave errados bloqueia todo mundo,
  inclusive Master. Por isso: domínio, registro, métricas, depois enforce.
