import { Language } from '../common/enums/language.enum.js';
import type { EmailMessage } from '../auth/email/email-sender.js';
import {
  EMAIL_SUPPORT,
  type EmailLink,
  emailButton,
  emailDate,
  emailDetails,
  emailHeading,
  emailLayout,
  emailParagraph,
  emailQuote,
  emailRichParagraph,
  emailText,
} from '../common/email/email-layout.js';

/**
 * The emails a registration request sends, in the seven languages, written
 * to the person who registered their place. `{{name}}` style fields are
 * filled by `fill`. Plain text first; the HTML is the same text in
 * paragraphs, so both always say the same thing.
 */
type Texts = {
  receivedHeading: string;
  readyHeading: string;
  readyLogin: string;
  emailLabel: string;
  passwordLabel: string;
  readyChange: string;
  questionHeading: string;
  declinedHeading: string;
  withdrawnHeading: string;
  withdrawLink: string;
  termsLabel: string;
  dpaLabel: string;
  receivedSubject: string;
  received: string[];
  readySubject: string;
  ready: string[];
  readyExisting: string;
  readyButton: string;
  questionSubject: string;
  questionIntro: string;
  questionOutro: string;
  declinedSubject: string;
  declinedIntro: string;
  declinedOutro: string;
  withdrawInfo: string;
  withdrawnSubject: string;
  withdrawn: string;
  withdrawnOpen: string;
  hello: string;
  signature: string;
  welcomeSubject: string;
  welcomeHeading: string;
  welcome: string[];
  reminderSubject: string;
  reminderHeading: string;
  reminder: string;
  reminderButton: string;
  live: string;
};

const TEXTS: Record<Language, Texts> = {
  [Language.EN]: {
    receivedHeading: 'Request received',
    readyHeading: 'Your community is ready',
    readyLogin: 'Sign in to your dashboard with:',
    emailLabel: 'Email',
    passwordLabel: 'Temporary password',
    readyChange: 'Change the password in your profile after signing in.',
    questionHeading: 'One more thing',
    declinedHeading: 'About your request',
    withdrawnHeading: 'Withdrawal confirmed',
    withdrawLink: 'Withdraw from the contract',
    termsLabel: 'Terms of service for communities',
    dpaLabel: 'Data processing agreement',
    receivedSubject: 'We have received the request for {{place}}',
    received: [
      'Thank you for registering {{place}} on infunion.',
      'We check every community before opening it, usually within 2 working days. We may call or email you.',
      'You signed the {{termsLink}} ({{terms}}) and the {{dpaLink}} ({{dpa}}) as {{signed}} on {{date}}.',
    ],
    readySubject: '{{place}} is ready on infunion',
    ready: ['We checked your community and your dashboard is open.'],
    readyExisting:
      'Sign in with {{email}} as usual: {{place}} is now in your list of communities.',
    readyButton: 'Open my dashboard',
    questionSubject: 'A question about {{place}}',
    questionIntro: 'Before we open {{place}}, we need one more thing from you:',
    questionOutro: 'Just write to {{contact}}.',
    declinedSubject: 'Your request for {{place}}',
    declinedIntro: 'We are sorry, we cannot open {{place}} on infunion:',
    declinedOutro: 'If you think this is a mistake, write to {{contact}}.',
    withdrawInfo:
      'You can withdraw from this contract within 14 days of our approval, or at any time before it, without giving a reason.',
    withdrawnSubject: 'You have withdrawn the request for {{place}}',
    withdrawn:
      'We have received your withdrawal from the contract for {{place}} on {{date}}. Nothing is due.',
    withdrawnOpen:
      "Your dashboard for {{place}} is closed and its plan is stopped within 2 working days. Members' data is deleted as the Data processing agreement says.",
    hello: 'Hello {{first}},',
    signature: 'The infunion team',
    welcomeSubject: "{{place}} is created on infunion",
    welcomeHeading: "Welcome to infunion",
    welcome: ["Your community {{place}} is created and your dashboard is open. Set it up at your own pace: colour, opening hours, modules.", "It stays hidden until we check it. When you are ready, Go live in your dashboard asks for the legal name, the tax ID and a document showing you can act for it.", "You accepted the {{termsLink}} ({{terms}}) and the {{dpaLink}} ({{dpa}}) on {{date}}."],
    reminderSubject: "{{place}} is almost ready",
    reminderHeading: "One step left",
    reminder: "{{place}} is set up but nobody can see it yet. Send us its legal name, tax ID and a document so members can find it and join. It takes two minutes.",
    reminderButton: "Finish my sign-up",
    live: "{{place}} is live: members can now find it and join.",
  },
  [Language.ES]: {
    receivedHeading: 'Solicitud recibida',
    readyHeading: 'Tu comunidad está lista',
    readyLogin: 'Entra en tu panel con:',
    emailLabel: 'Correo',
    passwordLabel: 'Contraseña provisional',
    readyChange: 'Cambia la contraseña en tu perfil después de entrar.',
    questionHeading: 'Una cosa más',
    declinedHeading: 'Sobre tu solicitud',
    withdrawnHeading: 'Desistimiento confirmado',
    withdrawLink: 'Desistir del contrato',
    termsLabel: 'Condiciones del servicio para comunidades',
    dpaLabel: 'Acuerdo de tratamiento de datos',
    receivedSubject: 'Hemos recibido la solicitud de {{place}}',
    received: [
      'Gracias por registrar {{place}} en infunion.',
      'Revisamos cada comunidad antes de abrirla, normalmente en 2 días laborables. Puede que te llamemos o te escribamos.',
      'Firmaste las {{termsLink}} ({{terms}}) y el {{dpaLink}} ({{dpa}}) como {{signed}} el {{date}}.',
    ],
    readySubject: '{{place}} ya está en infunion',
    ready: ['Hemos revisado tu comunidad y tu panel ya está abierto.'],
    readyExisting:
      'Entra con {{email}} como siempre: {{place}} ya aparece en tu lista de comunidades.',
    readyButton: 'Abrir mi panel',
    questionSubject: 'Una pregunta sobre {{place}}',
    questionIntro: 'Antes de abrir {{place}}, necesitamos algo más:',
    questionOutro: 'Basta con escribir a {{contact}}.',
    declinedSubject: 'Tu solicitud para {{place}}',
    declinedIntro: 'Lo sentimos, no podemos abrir {{place}} en infunion:',
    declinedOutro: 'Si crees que es un error, escribe a {{contact}}.',
    withdrawInfo:
      'Puedes desistir de este contrato en los 14 días siguientes a nuestra aprobación, o en cualquier momento antes, sin dar ningún motivo.',
    withdrawnSubject: 'Has desistido de la solicitud de {{place}}',
    withdrawn:
      'Hemos recibido tu desistimiento del contrato de {{place}} el {{date}}. No tienes nada que pagar.',
    withdrawnOpen:
      'Cerramos el panel de {{place}} y paramos su plan en 2 días laborables. Los datos de los miembros se borran como dice el Acuerdo de tratamiento de datos.',
    hello: 'Hola, {{first}}:',
    signature: 'El equipo de infunion',
    welcomeSubject: "{{place}} ya está creada en infunion",
    welcomeHeading: "Bienvenido a infunion",
    welcome: ["Tu comunidad {{place}} está creada y tu panel está abierto. Configúrala a tu ritmo: color, horario, módulos.", "Sigue oculta hasta que la revisemos. Cuando quieras, «Publicar» en tu panel te pide la razón social, el NIF y un documento que acredite que puedes representarla.", "Aceptaste las {{termsLink}} ({{terms}}) y el {{dpaLink}} ({{dpa}}) el {{date}}."],
    reminderSubject: "{{place}} está casi lista",
    reminderHeading: "Solo falta un paso",
    reminder: "{{place}} está configurada pero todavía nadie puede verla. Envíanos su razón social, su NIF y un documento para que los miembros puedan encontrarla y unirse. Son dos minutos.",
    reminderButton: "Terminar mi registro",
    live: "{{place}} ya está publicada: los miembros pueden encontrarla y unirse.",
  },
  [Language.FR]: {
    receivedHeading: 'Demande reçue',
    readyHeading: 'Votre communauté est prête',
    readyLogin: 'Connectez-vous à votre tableau de bord avec :',
    emailLabel: 'E-mail',
    passwordLabel: 'Mot de passe provisoire',
    readyChange: 'Changez le mot de passe dans votre profil une fois connecté.',
    questionHeading: 'Une dernière chose',
    declinedHeading: 'À propos de votre demande',
    withdrawnHeading: 'Rétractation confirmée',
    withdrawLink: 'Se rétracter du contrat',
    termsLabel: 'Conditions de service pour les communautés',
    dpaLabel: 'Accord de traitement des données',
    receivedSubject: 'Nous avons bien reçu la demande pour {{place}}',
    received: [
      'Merci d’avoir inscrit {{place}} sur infunion.',
      'Nous vérifions chaque communauté avant de l’ouvrir, en général sous 2 jours ouvrés. Nous pourrons vous appeler ou vous écrire.',
      'Vous avez signé les {{termsLink}} ({{terms}}) et l’{{dpaLink}} ({{dpa}}) au nom de {{signed}} le {{date}}.',
    ],
    readySubject: '{{place}} est prêt sur infunion',
    ready: [
      'Nous avons vérifié votre communauté : votre tableau de bord est ouvert.',
    ],
    readyExisting:
      'Connectez-vous avec {{email}} comme d’habitude : {{place}} est maintenant dans votre liste de communautés.',
    readyButton: 'Ouvrir mon tableau de bord',
    questionSubject: 'Une question sur {{place}}',
    questionIntro: 'Avant d’ouvrir {{place}}, il nous manque une chose :',
    questionOutro: 'Il suffit d’écrire à {{contact}}.',
    declinedSubject: 'Votre demande pour {{place}}',
    declinedIntro:
      'Nous sommes désolés, nous ne pouvons pas ouvrir {{place}} sur infunion :',
    declinedOutro:
      'Si vous pensez qu’il s’agit d’une erreur, écrivez à {{contact}}.',
    withdrawInfo:
      'Vous pouvez vous rétracter de ce contrat dans les 14 jours suivant notre validation, ou à tout moment avant, sans donner de motif.',
    withdrawnSubject: 'Vous avez retiré la demande pour {{place}}',
    withdrawn:
      'Nous avons bien reçu votre rétractation du contrat pour {{place}} le {{date}}. Vous n’avez rien à payer.',
    withdrawnOpen:
      'Nous fermons le tableau de bord de {{place}} et arrêtons son offre sous 2 jours ouvrés. Les données des membres sont supprimées comme le prévoit l’Accord de traitement des données.',
    hello: 'Bonjour {{first}},',
    signature: 'L’équipe infunion',
    welcomeSubject: "{{place}} est créée sur infunion",
    welcomeHeading: "Bienvenue sur infunion",
    welcome: ["Votre communauté {{place}} est créée et votre tableau de bord est ouvert. Configurez-la à votre rythme : couleur, horaires, modules.", "Elle reste invisible jusqu’à notre vérification. Quand vous êtes prêt, « Mettre en ligne » dans votre tableau de bord demande la raison sociale, le numéro d’identification fiscale et un document montrant que vous pouvez la représenter.", "Vous avez accepté les {{termsLink}} ({{terms}}) et l’{{dpaLink}} ({{dpa}}) le {{date}}."],
    reminderSubject: "{{place}} est presque prête",
    reminderHeading: "Plus qu’une étape",
    reminder: "{{place}} est configurée mais personne ne peut encore la voir. Envoyez-nous sa raison sociale, son identifiant fiscal et un document pour que les membres puissent la trouver et la rejoindre. Cela prend deux minutes.",
    reminderButton: "Terminer mon inscription",
    live: "{{place}} est en ligne : les membres peuvent maintenant la trouver et la rejoindre.",
  },
  [Language.VA]: {
    receivedHeading: 'Sol·licitud rebuda',
    readyHeading: 'La teua comunitat està llesta',
    readyLogin: 'Entra al teu panell amb:',
    emailLabel: 'Correu',
    passwordLabel: 'Contrasenya provisional',
    readyChange: 'Canvia la contrasenya en el teu perfil després d’entrar.',
    questionHeading: 'Una cosa més',
    declinedHeading: 'Sobre la teua sol·licitud',
    withdrawnHeading: 'Desistiment confirmat',
    withdrawLink: 'Desistir del contracte',
    termsLabel: 'Condicions del servici per a comunitats',
    dpaLabel: 'Acord de tractament de dades',
    receivedSubject: 'Hem rebut la sol·licitud de {{place}}',
    received: [
      'Gràcies per registrar {{place}} en infunion.',
      'Revisem cada comunitat abans d’obrir-la, normalment en 2 dies laborables. És possible que et cridem o t’escrivim.',
      'Vas signar les {{termsLink}} ({{terms}}) i l’{{dpaLink}} ({{dpa}}) com a {{signed}} el {{date}}.',
    ],
    readySubject: '{{place}} ja està en infunion',
    ready: ['Hem revisat la teua comunitat i el teu panell ja està obert.'],
    readyExisting:
      'Entra amb {{email}} com sempre: {{place}} ja apareix en la teua llista de comunitats.',
    readyButton: 'Obrir el meu panell',
    questionSubject: 'Una pregunta sobre {{place}}',
    questionIntro: 'Abans d’obrir {{place}}, necessitem una cosa més:',
    questionOutro: 'Només cal que escrigues a {{contact}}.',
    declinedSubject: 'La teua sol·licitud per a {{place}}',
    declinedIntro: 'Ho sentim, no podem obrir {{place}} en infunion:',
    declinedOutro: 'Si creus que és un error, escriu a {{contact}}.',
    withdrawInfo:
      'Pots desistir d’este contracte en els 14 dies següents a la nostra aprovació, o en qualsevol moment abans, sense donar cap motiu.',
    withdrawnSubject: 'Has desistit de la sol·licitud de {{place}}',
    withdrawn:
      'Hem rebut el teu desistiment del contracte de {{place}} el {{date}}. No has de pagar res.',
    withdrawnOpen:
      'Tanquem el panell de {{place}} i parem el seu pla en 2 dies laborables. Les dades dels membres s’esborren com diu l’Acord de tractament de dades.',
    hello: 'Hola, {{first}}:',
    signature: 'L’equip d’infunion',
    welcomeSubject: "{{place}} ja està creada a infunion",
    welcomeHeading: "Benvingut a infunion",
    welcome: ["La teua comunitat {{place}} està creada i el teu panell està obert. Configura-la al teu ritme: color, horari, mòduls.", "Continua oculta fins que la revisem. Quan vulgues, «Publicar» al teu panell et demana la raó social, el NIF i un document que acredite que pots representar-la.", "Vas acceptar les {{termsLink}} ({{terms}}) i l’{{dpaLink}} ({{dpa}}) el {{date}}."],
    reminderSubject: "{{place}} està quasi a punt",
    reminderHeading: "Només falta un pas",
    reminder: "{{place}} està configurada però encara ningú no pot veure-la. Envia’ns la raó social, el NIF i un document perquè els membres puguen trobar-la i unir-se. Són dos minuts.",
    reminderButton: "Acabar el meu registre",
    live: "{{place}} ja està publicada: els membres poden trobar-la i unir-se.",
  },
  [Language.CA]: {
    receivedHeading: 'Sol·licitud rebuda',
    readyHeading: 'La teva comunitat està llesta',
    readyLogin: 'Entra al teu panell amb:',
    emailLabel: 'Correu',
    passwordLabel: 'Contrasenya provisional',
    readyChange: 'Canvia la contrasenya al teu perfil després d’entrar.',
    questionHeading: 'Una cosa més',
    declinedHeading: 'Sobre la teva sol·licitud',
    withdrawnHeading: 'Desistiment confirmat',
    withdrawLink: 'Desistir del contracte',
    termsLabel: 'Condicions del servei per a comunitats',
    dpaLabel: 'Acord de tractament de dades',
    receivedSubject: 'Hem rebut la sol·licitud de {{place}}',
    received: [
      'Gràcies per registrar {{place}} en infunion.',
      'Revisem cada comunitat abans d’obrir-la, normalment en 2 dies laborables. És possible que et cridem o t’escrivim.',
      'Vas signar les {{termsLink}} ({{terms}}) i l’{{dpaLink}} ({{dpa}}) com a {{signed}} el {{date}}.',
    ],
    readySubject: '{{place}} ja està en infunion',
    ready: ['Hem revisat la teva comunitat i el teu panell ja està obert.'],
    readyExisting:
      'Entra amb {{email}} com sempre: {{place}} ja apareix a la teva llista de comunitats.',
    readyButton: 'Obrir el meu panell',
    questionSubject: 'Una pregunta sobre {{place}}',
    questionIntro: 'Abans d’obrir {{place}}, necessitem una cosa més:',
    questionOutro: 'Només cal que escriguis a {{contact}}.',
    declinedSubject: 'La teva sol·licitud per a {{place}}',
    declinedIntro: 'Ho sentim, no podem obrir {{place}} en infunion:',
    declinedOutro: 'Si creus que és un error, escriu a {{contact}}.',
    withdrawInfo:
      'Pots desistir d’aquest contracte durant els 14 dies següents a la nostra aprovació, o en qualsevol moment abans, sense donar cap motiu.',
    withdrawnSubject: 'Has desistit de la sol·licitud de {{place}}',
    withdrawn:
      'Hem rebut el teu desistiment del contracte de {{place}} el {{date}}. No has de pagar res.',
    withdrawnOpen:
      'Tanquem el panell de {{place}} i parem el seu pla en 2 dies laborables. Les dades dels membres s’esborren com diu l’Acord de tractament de dades.',
    hello: 'Hola, {{first}}:',
    signature: 'L’equip d’infunion',
    welcomeSubject: "{{place}} ja està creada a infunion",
    welcomeHeading: "Benvingut a infunion",
    welcome: ["La teva comunitat {{place}} està creada i el teu panell està obert. Configura-la al teu ritme: color, horari, mòduls.", "Continua oculta fins que la revisem. Quan vulguis, «Publicar» al teu panell et demana la raó social, el NIF i un document que acrediti que pots representar-la.", "Vas acceptar les {{termsLink}} ({{terms}}) i l’{{dpaLink}} ({{dpa}}) el {{date}}."],
    reminderSubject: "{{place}} està gairebé a punt",
    reminderHeading: "Només falta un pas",
    reminder: "{{place}} està configurada però encara ningú no la pot veure. Envia’ns la raó social, el NIF i un document perquè els membres la puguin trobar i unir-s’hi. Són dos minuts.",
    reminderButton: "Acabar el meu registre",
    live: "{{place}} ja està publicada: els membres la poden trobar i unir-s’hi.",
  },
  [Language.GL]: {
    receivedHeading: 'Solicitude recibida',
    readyHeading: 'A túa comunidade está lista',
    readyLogin: 'Entra no teu panel con:',
    emailLabel: 'Correo',
    passwordLabel: 'Contrasinal provisional',
    readyChange: 'Cambia o contrasinal no teu perfil despois de entrar.',
    questionHeading: 'Unha cousa máis',
    declinedHeading: 'Sobre a túa solicitude',
    withdrawnHeading: 'Desistimento confirmado',
    withdrawLink: 'Desistir do contrato',
    termsLabel: 'Condicións do servizo para comunidades',
    dpaLabel: 'Acordo de tratamento de datos',
    receivedSubject: 'Recibimos a solicitude de {{place}}',
    received: [
      'Grazas por rexistrar {{place}} en infunion.',
      'Revisamos cada comunidade antes de abrila, normalmente en 2 días laborables. Pode que te chamemos ou te escribamos.',
      'Asinaches as {{termsLink}} ({{terms}}) e o {{dpaLink}} ({{dpa}}) como {{signed}} o {{date}}.',
    ],
    readySubject: '{{place}} xa está en infunion',
    ready: ['Revisamos a túa comunidade e o teu panel xa está aberto.'],
    readyExisting:
      'Entra con {{email}} coma sempre: {{place}} xa aparece na túa lista de comunidades.',
    readyButton: 'Abrir o meu panel',
    questionSubject: 'Unha pregunta sobre {{place}}',
    questionIntro: 'Antes de abrir {{place}}, necesitamos unha cousa máis:',
    questionOutro: 'Abonda con escribir a {{contact}}.',
    declinedSubject: 'A túa solicitude para {{place}}',
    declinedIntro: 'Sentímolo, non podemos abrir {{place}} en infunion:',
    declinedOutro: 'Se cres que é un erro, escribe a {{contact}}.',
    withdrawInfo:
      'Podes desistir deste contrato nos 14 días seguintes á nosa aprobación, ou en calquera momento antes, sen dar ningún motivo.',
    withdrawnSubject: 'Desististe da solicitude de {{place}}',
    withdrawn:
      'Recibimos o teu desistimento do contrato de {{place}} o {{date}}. Non tes nada que pagar.',
    withdrawnOpen:
      'Pechamos o panel de {{place}} e paramos o seu plan en 2 días laborables. Os datos dos membros bórranse como di o Acordo de tratamento de datos.',
    hello: 'Ola, {{first}}:',
    signature: 'O equipo de infunion',
    welcomeSubject: "{{place}} xa está creada en infunion",
    welcomeHeading: "Benvido a infunion",
    welcome: ["A túa comunidade {{place}} está creada e o teu panel está aberto. Configúraa ao teu ritmo: cor, horario, módulos.", "Segue oculta ata que a revisemos. Cando queiras, «Publicar» no teu panel pídeche a razón social, o NIF e un documento que acredite que podes representala.", "Aceptaches as {{termsLink}} ({{terms}}) e o {{dpaLink}} ({{dpa}}) o {{date}}."],
    reminderSubject: "{{place}} está case lista",
    reminderHeading: "Só falta un paso",
    reminder: "{{place}} está configurada pero aínda ninguén a pode ver. Envíanos a súa razón social, o NIF e un documento para que os membros a poidan atopar e unirse. Son dous minutos.",
    reminderButton: "Rematar o meu rexistro",
    live: "{{place}} xa está publicada: os membros poden atopala e unirse.",
  },
  [Language.PT]: {
    receivedHeading: 'Pedido recebido',
    readyHeading: 'A sua comunidade está pronta',
    readyLogin: 'Entre no seu painel com:',
    emailLabel: 'Email',
    passwordLabel: 'Palavra-passe provisória',
    readyChange: 'Altere a palavra-passe no seu perfil depois de entrar.',
    questionHeading: 'Só mais uma coisa',
    declinedHeading: 'Sobre o seu pedido',
    withdrawnHeading: 'Desistência confirmada',
    withdrawLink: 'Desistir do contrato',
    termsLabel: 'Termos de serviço para comunidades',
    dpaLabel: 'Acordo de tratamento de dados',
    receivedSubject: 'Recebemos o pedido de {{place}}',
    received: [
      'Obrigado por registar {{place}} no infunion.',
      'Verificamos cada comunidade antes de a abrir, normalmente em 2 dias úteis. Podemos telefonar-lhe ou escrever-lhe.',
      'Assinou os {{termsLink}} ({{terms}}) e o {{dpaLink}} ({{dpa}}) como {{signed}} em {{date}}.',
    ],
    readySubject: '{{place}} já está no infunion',
    ready: ['Verificámos a sua comunidade e o seu painel já está aberto.'],
    readyExisting:
      'Entre com {{email}} como de costume: {{place}} já aparece na sua lista de comunidades.',
    readyButton: 'Abrir o meu painel',
    questionSubject: 'Uma pergunta sobre {{place}}',
    questionIntro: 'Antes de abrir {{place}}, precisamos de mais uma coisa:',
    questionOutro: 'Basta escrever para {{contact}}.',
    declinedSubject: 'O seu pedido para {{place}}',
    declinedIntro: 'Lamentamos, não podemos abrir {{place}} no infunion:',
    declinedOutro: 'Se acha que é um erro, escreva para {{contact}}.',
    withdrawInfo:
      'Pode desistir deste contrato nos 14 dias seguintes à nossa aprovação, ou a qualquer momento antes, sem indicar motivo.',
    withdrawnSubject: 'Desistiu do pedido de {{place}}',
    withdrawn:
      'Recebemos a sua desistência do contrato de {{place}} em {{date}}. Não tem nada a pagar.',
    withdrawnOpen:
      'Fechamos o painel de {{place}} e paramos o seu plano em 2 dias úteis. Os dados dos membros são apagados como diz o Acordo de tratamento de dados.',
    hello: 'Olá, {{first}}:',
    signature: 'A equipa infunion',
    welcomeSubject: "{{place}} já está criada no infunion",
    welcomeHeading: "Bem-vindo ao infunion",
    welcome: ["A sua comunidade {{place}} está criada e o seu painel está aberto. Configure-a ao seu ritmo: cor, horário, módulos.", "Continua oculta até a verificarmos. Quando quiser, «Publicar» no seu painel pede a denominação legal, o NIF e um documento que comprove que a pode representar.", "Aceitou os {{termsLink}} ({{terms}}) e o {{dpaLink}} ({{dpa}}) em {{date}}."],
    reminderSubject: "{{place}} está quase pronta",
    reminderHeading: "Falta só um passo",
    reminder: "{{place}} está configurada mas ainda ninguém a pode ver. Envie-nos a denominação legal, o NIF e um documento para que os membros a possam encontrar e aderir. São dois minutos.",
    reminderButton: "Terminar o meu registo",
    live: "{{place}} já está publicada: os membros podem encontrá-la e aderir.",
  },
};

type Fields = Record<string, string>;

// Where people answer: the sending address is not read.
const CONTACT = EMAIL_SUPPORT;

function fill(text: string, fields: Fields): string {
  return text.replace(
    /\{\{(\w+)\}\}/g,
    (match, key: string) => fields[key] ?? match,
  );
}

type Block = { html: string; text: string };

function para(
  text: string,
  options: { muted?: boolean; small?: boolean } = {},
): Block {
  return { html: emailParagraph(text, options), text };
}

function rich(
  template: string,
  fields: Fields,
  links: Record<string, EmailLink> = {},
  options: { muted?: boolean; small?: boolean } = {},
): Block {
  return emailRichParagraph(template, fields, links, options);
}

function button(link: EmailLink): Block {
  return {
    html: emailButton(link.label, link.url),
    text: `${link.label}: ${link.url}`,
  };
}

function quote(text: string): Block {
  return { html: emailQuote(text), text };
}

function details(rows: { label: string; value: string }[]): Block {
  return {
    html: emailDetails(rows),
    text: rows.map((r) => `${r.label}: ${r.value}`).join('\n'),
  };
}

function build(
  to: string,
  subject: string,
  heading: string | null,
  blocks: Block[],
  language: Language = Language.EN,
): EmailMessage {
  return {
    to,
    subject,
    text: emailText(
      [...(heading ? [heading] : []), ...blocks.map((b) => b.text)].join('\n\n'),
      language,
    ),
    html: emailLayout(
      [
        ...(heading ? [emailHeading(heading)] : []),
        ...blocks.map((b) => b.html),
      ].join(''),
      language,
    ),
  };
}

function texts(language: Language): Texts {
  return TEXTS[language] ?? TEXTS[Language.EN];
}

const contactLink: EmailLink = { label: CONTACT, url: `mailto:${CONTACT}` };

/** The 14-day withdrawal notice: a quieter line with a link (the URL itself in the text version). */
function withdrawBlock(t: Texts, withdrawUrl: string): Block {
  const block = rich(
    `${t.withdrawInfo} {{withdraw}}`,
    {},
    { withdraw: { label: t.withdrawLink, url: withdrawUrl } },
    { muted: true, small: true },
  );
  return { html: block.html, text: `${t.withdrawInfo} ${withdrawUrl}` };
}

/** The landing page next to the withdrawal page (terms.html, dpa.html). */
function landingPage(withdrawUrl: string, page: string): string {
  return withdrawUrl.replace(/withdraw\.html.*$/, page);
}

export type RegistrationMailFields = {
  email: string;
  firstName: string;
  placeName: string;
  language: Language;
};

export function receivedEmail(
  r: RegistrationMailFields & {
    signedName: string;
    date: string;
    terms: string;
    dpa: string;
    withdrawUrl: string;
  },
): EmailMessage {
  const t = texts(r.language);
  const f = {
    place: r.placeName,
    first: r.firstName,
    signed: r.signedName,
    date: emailDate(r.date, r.language),
    terms: r.terms,
    dpa: r.dpa,
  };
  const links = {
    termsLink: {
      label: t.termsLabel,
      url: landingPage(r.withdrawUrl, 'terms.html#places'),
    },
    dpaLink: { label: t.dpaLabel, url: landingPage(r.withdrawUrl, 'dpa.html') },
  };
  return build(
    r.email,
    fill(t.receivedSubject, f),
    t.receivedHeading,
    [
      para(fill(t.hello, f)),
      ...t.received.map((p) => rich(p, f, links)),
      para(t.signature),
      withdrawBlock(t, r.withdrawUrl),
    ],
    r.language,
  );
}

export function readyEmail(
  r: RegistrationMailFields & {
    dashboardUrl: string;
    temporaryPassword: string | null;
    withdrawUrl: string;
    // Express sign-up: the team has been in the dashboard for a while;
    // what is new is that members can now see it.
    express?: boolean;
  },
): EmailMessage {
  const t = texts(r.language);
  const f = { place: r.placeName, first: r.firstName, email: r.email };
  if (r.express) {
    return build(
      r.email,
      fill(t.readySubject, f),
      t.readyHeading,
      [para(fill(t.hello, f)), para(fill(t.live, f)), button({ label: t.readyButton, url: r.dashboardUrl }), para(t.signature), withdrawBlock(t, r.withdrawUrl)],
      r.language,
    );
  }
  const login: Block[] = r.temporaryPassword
    ? [
        para(t.readyLogin),
        details([
          { label: t.emailLabel, value: r.email },
          { label: t.passwordLabel, value: r.temporaryPassword },
        ]),
        para(t.readyChange, { muted: true, small: true }),
      ]
    : [para(fill(t.readyExisting, f))];
  return build(
    r.email,
    fill(t.readySubject, f),
    t.readyHeading,
    [
      para(fill(t.hello, f)),
      ...t.ready.map((p) => para(fill(p, f))),
      ...login,
      button({ label: t.readyButton, url: r.dashboardUrl }),
      para(t.signature),
      withdrawBlock(t, r.withdrawUrl),
    ],
    r.language,
  );
}

export function questionEmail(
  r: RegistrationMailFields & { message: string },
): EmailMessage {
  const t = texts(r.language);
  const f = { place: r.placeName, first: r.firstName };
  return build(
    r.email,
    fill(t.questionSubject, f),
    t.questionHeading,
    [
      para(fill(t.hello, f)),
      para(fill(t.questionIntro, f)),
      quote(r.message),
      rich(t.questionOutro, f, { contact: contactLink }),
      para(t.signature),
    ],
    r.language,
  );
}

export function declinedEmail(
  r: RegistrationMailFields & { reason: string },
): EmailMessage {
  const t = texts(r.language);
  const f = { place: r.placeName, first: r.firstName };
  return build(
    r.email,
    fill(t.declinedSubject, f),
    t.declinedHeading,
    [
      para(fill(t.hello, f)),
      para(fill(t.declinedIntro, f)),
      quote(r.reason),
      rich(t.declinedOutro, f, { contact: contactLink }),
      para(t.signature),
    ],
    r.language,
  );
}

/** The acknowledgement of a withdrawal, on a durable medium (Directive 2023/2673). */
export function withdrawnEmail(
  r: RegistrationMailFields & { date: string; wasOpen: boolean },
): EmailMessage {
  const t = texts(r.language);
  const f = {
    place: r.placeName,
    first: r.firstName,
    date: emailDate(r.date, r.language),
  };
  return build(
    r.email,
    fill(t.withdrawnSubject, f),
    t.withdrawnHeading,
    [
      para(fill(t.hello, f)),
      para(fill(t.withdrawn, f)),
      ...(r.wasOpen ? [para(fill(t.withdrawnOpen, f))] : []),
      para(t.signature),
    ],
    r.language,
  );
}

function planName(plan: string): string {
  return plan ? plan.charAt(0).toUpperCase() + plan.slice(1) : plan;
}

/** To the superadmin, in English: a place withdrew; an opened place must be closed by hand. */
export function withdrawalNoticeEmail(
  to: string,
  r: {
    placeName: string;
    email: string;
    reason: string | null;
    opened: boolean;
    reviewUrl: string;
  },
): EmailMessage {
  return build(to, `Withdrawal: ${r.placeName}`, 'A community withdrew', [
    details([
      { label: 'Community', value: r.placeName },
      { label: 'Email', value: r.email },
      {
        label: 'Status',
        value: r.opened ? 'Already open' : 'Not approved yet',
      },
    ]),
    ...(r.reason ? [para('Reason given:'), quote(r.reason)] : []),
    para(
      r.opened
        ? 'The community was already open: close it and stop its plan within 2 working days.'
        : 'The request had not been approved yet: nothing else to do.',
    ),
    button({ label: 'Open the request', url: r.reviewUrl }),
  ]);
}

/** To the superadmin, in English: a new request is waiting. */
export function newRequestEmail(
  to: string,
  r: {
    placeName: string;
    city: string;
    plan: string;
    email: string;
    document?: string | null;
    reviewUrl: string;
  },
): EmailMessage {
  return build(to, `New community request: ${r.placeName}`, 'New community request', [
    para(`${r.placeName} asks to join infunion.`),
    details([
      { label: 'Community', value: r.placeName },
      { label: 'City', value: r.city },
      { label: 'Plan', value: planName(r.plan) },
      { label: 'Email', value: r.email },
      { label: 'Proof document', value: r.document ? r.document : 'None' },
    ]),
    button({ label: 'Review the request', url: r.reviewUrl }),
  ]);
}

/** Express sign-up (Seb, 5 Dec 2026): the community exists, its dashboard is open. */
export function welcomeEmail(
  r: RegistrationMailFields & { date: string; terms: string; dpa: string; dashboardUrl: string; withdrawUrl: string },
): EmailMessage {
  const t = texts(r.language);
  const f = { place: r.placeName, first: r.firstName, date: emailDate(r.date, r.language), terms: r.terms, dpa: r.dpa };
  const links = {
    termsLink: { label: t.termsLabel, url: landingPage(r.withdrawUrl, 'terms.html#places') },
    dpaLink: { label: t.dpaLabel, url: landingPage(r.withdrawUrl, 'dpa.html') },
  };
  return build(
    r.email,
    fill(t.welcomeSubject, f),
    t.welcomeHeading,
    [
      para(fill(t.hello, f)),
      ...t.welcome.map((p) => rich(p, f, links)),
      button({ label: t.readyButton, url: r.dashboardUrl }),
      para(t.signature),
      withdrawBlock(t, r.withdrawUrl),
    ],
    r.language,
  );
}

/** The documents are still missing: after a day, then after a week. */
export function reminderEmail(r: RegistrationMailFields & { dashboardUrl: string }): EmailMessage {
  const t = texts(r.language);
  const f = { place: r.placeName, first: r.firstName };
  return build(
    r.email,
    fill(t.reminderSubject, f),
    t.reminderHeading,
    [para(fill(t.hello, f)), para(fill(t.reminder, f)), button({ label: t.reminderButton, url: r.dashboardUrl }), para(t.signature)],
    r.language,
  );
}

/** To the superadmin, in English: someone signed up; the documents come later. */
export function newSignUpEmail(
  to: string,
  r: { placeName: string; city: string; type: string; plan: string; email: string; reviewUrl: string },
): EmailMessage {
  return build(to, `New sign-up: ${r.placeName}`, 'New sign-up (not finished)', [
    para(`${r.placeName} signed up. Its documents are not sent yet: it stays hidden until you approve it.`),
    details([
      { label: 'Community', value: r.placeName },
      { label: 'Kind', value: r.type },
      { label: 'City', value: r.city },
      { label: 'Plan', value: planName(r.plan) },
      { label: 'Email', value: r.email },
    ]),
    button({ label: 'Open the sign-up', url: r.reviewUrl }),
  ]);
}
