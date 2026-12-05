// "Create your community" (Seb, 5 Dec 2026): one screen, then the emailed
// code, then straight into the dashboard. The legal name, tax ID and
// document come later, from the dashboard's "Go live"; until the
// superadmin approves, the community is invisible to everyone else.
// Plain script like the rest of this folder.
(function () {
  var STORAGE_KEY = "infunion-landing-language"; // shared with i18n.js
  var KINDS = [
    ["church", "#B8502E"],
    ["mosque", "#2E7D5B"],
    ["synagogue", "#3557A8"],
    ["other_worship", "#7A4FA0"],
    ["association", "#9A6A08"],
    ["culture", "#1F7A86"],
  ];
  var WORSHIP = ["church", "mosque", "synagogue", "other_worship"];

  var T = {
    "en": {
      "eyebrow": "Create your community",
      "title": "Bring your community to infunion",
      "lede": "Free, in one minute, no card. Your dashboard opens straight away; we check your community before it becomes visible.",
      "kindLabel": "Kind of community",
      "k_church": "Church",
      "k_mosque": "Mosque",
      "k_synagogue": "Synagogue",
      "k_other_worship": "Other place of worship",
      "k_association": "Association",
      "k_culture": "Culture, clubs, sports",
      "placeName": "Name of your community",
      "city": "Town or city",
      "firstName": "Your first name",
      "email": "Your email",
      "password": "Choose a password",
      "passwordHint": "At least 8 characters",
      "acceptAll": "I accept the <a href=\"terms.html#places\" target=\"_blank\" rel=\"noopener\">Terms for communities</a>, the <a href=\"dpa.html\" target=\"_blank\" rel=\"noopener\">Data processing agreement</a> and the <a href=\"privacy.html\" target=\"_blank\" rel=\"noopener\">Privacy policy</a>, and I am allowed to register this community.",
      "acceptReligious": "I understand that members' religious affiliation is sensitive data, used only to run our community in the app.",
      "privacyNote": "infunion uses these details to create your community and contact you about it. Your rights: <a href=\"privacy.html\" target=\"_blank\" rel=\"noopener\">Privacy</a>.",
      "haveAccount": "Already on infunion? Sign in",
      "create": "Create my community",
      "sending": "One moment…",
      "codeTitle": "Check your email",
      "codeText": "We sent a 6-digit code to {email}. Type it here to open your dashboard.",
      "codeLabel": "Code",
      "confirm": "Confirm",
      "resend": "Send a new code",
      "changeEmail": "Change my details",
      "devCode": "Test server, no email sent: the code is {code}",
      "opening": "Opening your dashboard…",
      "backHome": "Back to infunion",
      "privacy": "Privacy",
      "terms": "Terms of use",
      "withdrawLink": "Withdraw from contract",
      "e_required": "Fill in the highlighted fields.",
      "e_kind": "Choose the kind of community.",
      "e_accept": "Tick the box to accept the terms.",
      "e_codeWrong": "That code is not right, or it has expired. Ask for a new one.",
      "e_email_disposable": "Use a permanent email address: temporary inboxes are not accepted.",
      "e_blocked": "We cannot accept a sign-up from this email. Write to support@infunion.app.",
      "e_too_many_requests": "Too many sign-ups from here today. Try again tomorrow.",
      "e_email_not_confirmed": "Your code has expired. Ask for a new one.",
      "e_password_required": "Choose a password of at least 8 characters.",
      "e_superadmin_cannot_be_admin": "This email belongs to an infunion staff account. Use another one.",
      "e_wait": "Wait a moment before asking for another code.",
      "e_network": "We could not reach infunion. Check your connection and try again.",
      "e_generic": "Something went wrong. Try again, or write to support@infunion.app."
    },
    "es": {
      "eyebrow": "Crea tu comunidad",
      "title": "Trae tu comunidad a infunion",
      "lede": "Gratis, en un minuto, sin tarjeta. Tu panel se abre al momento; revisamos tu comunidad antes de que sea visible.",
      "kindLabel": "Tipo de comunidad",
      "k_church": "Iglesia",
      "k_mosque": "Mezquita",
      "k_synagogue": "Sinagoga",
      "k_other_worship": "Otro lugar de culto",
      "k_association": "Asociación",
      "k_culture": "Cultura, clubes, deporte",
      "placeName": "Nombre de tu comunidad",
      "city": "Localidad",
      "firstName": "Tu nombre",
      "email": "Tu email",
      "password": "Elige una contraseña",
      "passwordHint": "Mínimo 8 caracteres",
      "acceptAll": "Acepto las <a href=\"terms.html#places\" target=\"_blank\" rel=\"noopener\">Condiciones para comunidades</a>, el <a href=\"dpa.html\" target=\"_blank\" rel=\"noopener\">Acuerdo de tratamiento de datos</a> y la <a href=\"privacy.html\" target=\"_blank\" rel=\"noopener\">Política de privacidad</a>, y estoy autorizado a registrar esta comunidad.",
      "acceptReligious": "Entiendo que la confesión religiosa de los miembros es un dato sensible, usado solo para llevar nuestra comunidad en la app.",
      "privacyNote": "infunion usa estos datos para crear tu comunidad y contactarte sobre ella. Tus derechos: <a href=\"privacy.html\" target=\"_blank\" rel=\"noopener\">Privacidad</a>.",
      "haveAccount": "¿Ya estás en infunion? Entra",
      "create": "Crear mi comunidad",
      "sending": "Un momento…",
      "codeTitle": "Mira tu correo",
      "codeText": "Hemos enviado un código de 6 cifras a {email}. Escríbelo aquí para abrir tu panel.",
      "codeLabel": "Código",
      "confirm": "Confirmar",
      "resend": "Enviar un código nuevo",
      "changeEmail": "Cambiar mis datos",
      "devCode": "Servidor de pruebas, no se envía email: el código es {code}",
      "opening": "Abriendo tu panel…",
      "backHome": "Volver a infunion",
      "privacy": "Privacidad",
      "terms": "Condiciones de uso",
      "withdrawLink": "Desistir del contrato",
      "e_required": "Rellena los campos marcados.",
      "e_kind": "Elige el tipo de comunidad.",
      "e_accept": "Marca la casilla para aceptar las condiciones.",
      "e_codeWrong": "Ese código no es correcto o ha caducado. Pide uno nuevo.",
      "e_email_disposable": "Usa un email permanente: no se aceptan buzones temporales.",
      "e_blocked": "No podemos aceptar un registro con este email. Escribe a support@infunion.app.",
      "e_too_many_requests": "Demasiados registros desde aquí hoy. Inténtalo mañana.",
      "e_email_not_confirmed": "Tu código ha caducado. Pide uno nuevo.",
      "e_password_required": "Elige una contraseña de al menos 8 caracteres.",
      "e_superadmin_cannot_be_admin": "Este email es de una cuenta del equipo de infunion. Usa otro.",
      "e_wait": "Espera un momento antes de pedir otro código.",
      "e_network": "No hemos podido contactar con infunion. Revisa tu conexión e inténtalo de nuevo.",
      "e_generic": "Algo ha fallado. Inténtalo de nuevo o escribe a support@infunion.app."
    },
    "fr": {
      "eyebrow": "Créez votre communauté",
      "title": "Amenez votre communauté sur infunion",
      "lede": "Gratuit, en une minute, sans carte. Votre tableau de bord s’ouvre tout de suite ; nous vérifions votre communauté avant qu’elle soit visible.",
      "kindLabel": "Type de communauté",
      "k_church": "Église",
      "k_mosque": "Mosquée",
      "k_synagogue": "Synagogue",
      "k_other_worship": "Autre lieu de culte",
      "k_association": "Association",
      "k_culture": "Culture, clubs, sport",
      "placeName": "Nom de votre communauté",
      "city": "Ville",
      "firstName": "Votre prénom",
      "email": "Votre email",
      "password": "Choisissez un mot de passe",
      "passwordHint": "8 caractères minimum",
      "acceptAll": "J’accepte les <a href=\"terms.html#places\" target=\"_blank\" rel=\"noopener\">Conditions pour les communautés</a>, l’<a href=\"dpa.html\" target=\"_blank\" rel=\"noopener\">Accord de traitement des données</a> et la <a href=\"privacy.html\" target=\"_blank\" rel=\"noopener\">Politique de confidentialité</a>, et je suis autorisé à inscrire cette communauté.",
      "acceptReligious": "Je comprends que l’appartenance religieuse des membres est une donnée sensible, utilisée seulement pour faire vivre notre communauté dans l’app.",
      "privacyNote": "infunion utilise ces informations pour créer votre communauté et vous contacter à son sujet. Vos droits : <a href=\"privacy.html\" target=\"_blank\" rel=\"noopener\">Confidentialité</a>.",
      "haveAccount": "Déjà sur infunion ? Se connecter",
      "create": "Créer ma communauté",
      "sending": "Un instant…",
      "codeTitle": "Regardez vos emails",
      "codeText": "Nous avons envoyé un code à 6 chiffres à {email}. Saisissez-le ici pour ouvrir votre tableau de bord.",
      "codeLabel": "Code",
      "confirm": "Confirmer",
      "resend": "Envoyer un nouveau code",
      "changeEmail": "Modifier mes informations",
      "devCode": "Serveur de test, aucun email envoyé : le code est {code}",
      "opening": "Ouverture de votre tableau de bord…",
      "backHome": "Retour à infunion",
      "privacy": "Confidentialité",
      "terms": "Conditions d’utilisation",
      "withdrawLink": "Se rétracter du contrat",
      "e_required": "Remplissez les champs signalés.",
      "e_kind": "Choisissez le type de communauté.",
      "e_accept": "Cochez la case pour accepter les conditions.",
      "e_codeWrong": "Ce code n’est pas bon, ou il a expiré. Demandez-en un nouveau.",
      "e_email_disposable": "Utilisez une adresse email permanente : les boîtes temporaires ne sont pas acceptées.",
      "e_blocked": "Nous ne pouvons pas accepter d’inscription avec cet email. Écrivez à support@infunion.app.",
      "e_too_many_requests": "Trop d’inscriptions depuis ici aujourd’hui. Réessayez demain.",
      "e_email_not_confirmed": "Votre code a expiré. Demandez-en un nouveau.",
      "e_password_required": "Choisissez un mot de passe d’au moins 8 caractères.",
      "e_superadmin_cannot_be_admin": "Cet email appartient à un compte de l’équipe infunion. Utilisez-en un autre.",
      "e_wait": "Patientez un instant avant de demander un autre code.",
      "e_network": "Impossible de joindre infunion. Vérifiez votre connexion et réessayez.",
      "e_generic": "Une erreur est survenue. Réessayez, ou écrivez à support@infunion.app."
    },
    "va": {
      "eyebrow": "Crea la teua comunitat",
      "title": "Porta la teua comunitat a infunion",
      "lede": "Gratis, en un minut, sense targeta. El teu panell s’obri de seguida; revisem la teua comunitat abans que siga visible.",
      "kindLabel": "Tipus de comunitat",
      "k_church": "Església",
      "k_mosque": "Mesquita",
      "k_synagogue": "Sinagoga",
      "k_other_worship": "Altre lloc de culte",
      "k_association": "Associació",
      "k_culture": "Cultura, clubs, esport",
      "placeName": "Nom de la teua comunitat",
      "city": "Localitat",
      "firstName": "El teu nom",
      "email": "El teu email",
      "password": "Tria una contrasenya",
      "passwordHint": "Mínim 8 caràcters",
      "acceptAll": "Accepte les <a href=\"terms.html#places\" target=\"_blank\" rel=\"noopener\">Condicions per a comunitats</a>, l’<a href=\"dpa.html\" target=\"_blank\" rel=\"noopener\">Acord de tractament de dades</a> i la <a href=\"privacy.html\" target=\"_blank\" rel=\"noopener\">Política de privacitat</a>, i estic autoritzat a registrar esta comunitat.",
      "acceptReligious": "Entenc que la confessió religiosa dels membres és una dada sensible, usada només per a portar la nostra comunitat en l’app.",
      "privacyNote": "infunion usa estes dades per a crear la teua comunitat i contactar-te sobre ella. Els teus drets: <a href=\"privacy.html\" target=\"_blank\" rel=\"noopener\">Privacitat</a>.",
      "haveAccount": "Ja estàs a infunion? Entra",
      "create": "Crear la meua comunitat",
      "sending": "Un moment…",
      "codeTitle": "Mira el teu correu",
      "codeText": "Hem enviat un codi de 6 xifres a {email}. Escriu-lo ací per a obrir el teu panell.",
      "codeLabel": "Codi",
      "confirm": "Confirmar",
      "resend": "Enviar un codi nou",
      "changeEmail": "Canviar les meues dades",
      "devCode": "Servidor de proves, no s’envia email: el codi és {code}",
      "opening": "Obrint el teu panell…",
      "backHome": "Tornar a infunion",
      "privacy": "Privacitat",
      "terms": "Condicions d’ús",
      "withdrawLink": "Desistir del contracte",
      "e_required": "Ompli els camps marcats.",
      "e_kind": "Tria el tipus de comunitat.",
      "e_accept": "Marca la casella per a acceptar les condicions.",
      "e_codeWrong": "Eixe codi no és correcte o ha caducat. Demana’n un de nou.",
      "e_email_disposable": "Usa un email permanent: no s’accepten bústies temporals.",
      "e_blocked": "No podem acceptar un registre amb este email. Escriu a support@infunion.app.",
      "e_too_many_requests": "Massa registres des d’ací hui. Torna-ho a provar demà.",
      "e_email_not_confirmed": "El teu codi ha caducat. Demana’n un de nou.",
      "e_password_required": "Tria una contrasenya d’almenys 8 caràcters.",
      "e_superadmin_cannot_be_admin": "Este email és d’un compte de l’equip d’infunion. Usa’n un altre.",
      "e_wait": "Espera un moment abans de demanar un altre codi.",
      "e_network": "No hem pogut contactar amb infunion. Revisa la connexió i torna-ho a provar.",
      "e_generic": "Alguna cosa ha fallat. Torna-ho a provar o escriu a support@infunion.app."
    },
    "ca": {
      "eyebrow": "Crea la teva comunitat",
      "title": "Porta la teva comunitat a infunion",
      "lede": "Gratis, en un minut, sense targeta. El teu panell s’obre de seguida; revisem la teva comunitat abans que sigui visible.",
      "kindLabel": "Tipus de comunitat",
      "k_church": "Església",
      "k_mosque": "Mesquita",
      "k_synagogue": "Sinagoga",
      "k_other_worship": "Un altre lloc de culte",
      "k_association": "Associació",
      "k_culture": "Cultura, clubs, esport",
      "placeName": "Nom de la teva comunitat",
      "city": "Localitat",
      "firstName": "El teu nom",
      "email": "El teu email",
      "password": "Tria una contrasenya",
      "passwordHint": "Mínim 8 caràcters",
      "acceptAll": "Accepto les <a href=\"terms.html#places\" target=\"_blank\" rel=\"noopener\">Condicions per a comunitats</a>, l’<a href=\"dpa.html\" target=\"_blank\" rel=\"noopener\">Acord de tractament de dades</a> i la <a href=\"privacy.html\" target=\"_blank\" rel=\"noopener\">Política de privacitat</a>, i estic autoritzat a registrar aquesta comunitat.",
      "acceptReligious": "Entenc que la confessió religiosa dels membres és una dada sensible, utilitzada només per portar la nostra comunitat a l’app.",
      "privacyNote": "infunion utilitza aquestes dades per crear la teva comunitat i contactar-te sobre ella. Els teus drets: <a href=\"privacy.html\" target=\"_blank\" rel=\"noopener\">Privacitat</a>.",
      "haveAccount": "Ja ets a infunion? Entra",
      "create": "Crear la meva comunitat",
      "sending": "Un moment…",
      "codeTitle": "Mira el teu correu",
      "codeText": "Hem enviat un codi de 6 xifres a {email}. Escriu-lo aquí per obrir el teu panell.",
      "codeLabel": "Codi",
      "confirm": "Confirmar",
      "resend": "Enviar un codi nou",
      "changeEmail": "Canviar les meves dades",
      "devCode": "Servidor de proves, no s’envia email: el codi és {code}",
      "opening": "Obrint el teu panell…",
      "backHome": "Tornar a infunion",
      "privacy": "Privacitat",
      "terms": "Condicions d’ús",
      "withdrawLink": "Desistir del contracte",
      "e_required": "Omple els camps marcats.",
      "e_kind": "Tria el tipus de comunitat.",
      "e_accept": "Marca la casella per acceptar les condicions.",
      "e_codeWrong": "Aquest codi no és correcte o ha caducat. Demana’n un de nou.",
      "e_email_disposable": "Fes servir un email permanent: no s’accepten bústies temporals.",
      "e_blocked": "No podem acceptar un registre amb aquest email. Escriu a support@infunion.app.",
      "e_too_many_requests": "Massa registres des d’aquí avui. Torna-ho a provar demà.",
      "e_email_not_confirmed": "El teu codi ha caducat. Demana’n un de nou.",
      "e_password_required": "Tria una contrasenya d’almenys 8 caràcters.",
      "e_superadmin_cannot_be_admin": "Aquest email és d’un compte de l’equip d’infunion. Fes-ne servir un altre.",
      "e_wait": "Espera un moment abans de demanar un altre codi.",
      "e_network": "No hem pogut contactar amb infunion. Revisa la connexió i torna-ho a provar.",
      "e_generic": "Alguna cosa ha fallat. Torna-ho a provar o escriu a support@infunion.app."
    },
    "gl": {
      "eyebrow": "Crea a túa comunidade",
      "title": "Trae a túa comunidade a infunion",
      "lede": "Gratis, nun minuto, sen tarxeta. O teu panel ábrese ao momento; revisamos a túa comunidade antes de que sexa visible.",
      "kindLabel": "Tipo de comunidade",
      "k_church": "Igrexa",
      "k_mosque": "Mesquita",
      "k_synagogue": "Sinagoga",
      "k_other_worship": "Outro lugar de culto",
      "k_association": "Asociación",
      "k_culture": "Cultura, clubs, deporte",
      "placeName": "Nome da túa comunidade",
      "city": "Localidade",
      "firstName": "O teu nome",
      "email": "O teu email",
      "password": "Escolle un contrasinal",
      "passwordHint": "Mínimo 8 caracteres",
      "acceptAll": "Acepto as <a href=\"terms.html#places\" target=\"_blank\" rel=\"noopener\">Condicións para comunidades</a>, o <a href=\"dpa.html\" target=\"_blank\" rel=\"noopener\">Acordo de tratamento de datos</a> e a <a href=\"privacy.html\" target=\"_blank\" rel=\"noopener\">Política de privacidade</a>, e estou autorizado a rexistrar esta comunidade.",
      "acceptReligious": "Entendo que a confesión relixiosa dos membros é un dato sensible, usado só para levar a nosa comunidade na app.",
      "privacyNote": "infunion usa estes datos para crear a túa comunidade e contactarte sobre ela. Os teus dereitos: <a href=\"privacy.html\" target=\"_blank\" rel=\"noopener\">Privacidade</a>.",
      "haveAccount": "Xa estás en infunion? Entra",
      "create": "Crear a miña comunidade",
      "sending": "Un momento…",
      "codeTitle": "Mira o teu correo",
      "codeText": "Enviamos un código de 6 cifras a {email}. Escríbeo aquí para abrir o teu panel.",
      "codeLabel": "Código",
      "confirm": "Confirmar",
      "resend": "Enviar un código novo",
      "changeEmail": "Cambiar os meus datos",
      "devCode": "Servidor de probas, non se envía email: o código é {code}",
      "opening": "Abrindo o teu panel…",
      "backHome": "Volver a infunion",
      "privacy": "Privacidade",
      "terms": "Condicións de uso",
      "withdrawLink": "Desistir do contrato",
      "e_required": "Enche os campos marcados.",
      "e_kind": "Escolle o tipo de comunidade.",
      "e_accept": "Marca a caixa para aceptar as condicións.",
      "e_codeWrong": "Ese código non é correcto ou caducou. Pide un novo.",
      "e_email_disposable": "Usa un email permanente: non se aceptan caixas temporais.",
      "e_blocked": "Non podemos aceptar un rexistro con este email. Escribe a support@infunion.app.",
      "e_too_many_requests": "Demasiados rexistros desde aquí hoxe. Proba mañá.",
      "e_email_not_confirmed": "O teu código caducou. Pide un novo.",
      "e_password_required": "Escolle un contrasinal de polo menos 8 caracteres.",
      "e_superadmin_cannot_be_admin": "Este email é dunha conta do equipo de infunion. Usa outro.",
      "e_wait": "Agarda un momento antes de pedir outro código.",
      "e_network": "Non puidemos contactar con infunion. Revisa a conexión e proba de novo.",
      "e_generic": "Algo fallou. Proba de novo ou escribe a support@infunion.app."
    },
    "pt": {
      "eyebrow": "Crie a sua comunidade",
      "title": "Traga a sua comunidade para o infunion",
      "lede": "Grátis, num minuto, sem cartão. O seu painel abre de imediato; verificamos a sua comunidade antes de ficar visível.",
      "kindLabel": "Tipo de comunidade",
      "k_church": "Igreja",
      "k_mosque": "Mesquita",
      "k_synagogue": "Sinagoga",
      "k_other_worship": "Outro local de culto",
      "k_association": "Associação",
      "k_culture": "Cultura, clubes, desporto",
      "placeName": "Nome da sua comunidade",
      "city": "Localidade",
      "firstName": "O seu nome",
      "email": "O seu email",
      "password": "Escolha uma palavra-passe",
      "passwordHint": "Mínimo 8 caracteres",
      "acceptAll": "Aceito os <a href=\"terms.html#places\" target=\"_blank\" rel=\"noopener\">Termos para comunidades</a>, o <a href=\"dpa.html\" target=\"_blank\" rel=\"noopener\">Acordo de tratamento de dados</a> e a <a href=\"privacy.html\" target=\"_blank\" rel=\"noopener\">Política de privacidade</a>, e estou autorizado a registar esta comunidade.",
      "acceptReligious": "Compreendo que a confissão religiosa dos membros é um dado sensível, usado apenas para gerir a nossa comunidade na app.",
      "privacyNote": "O infunion usa estes dados para criar a sua comunidade e contactá-lo sobre ela. Os seus direitos: <a href=\"privacy.html\" target=\"_blank\" rel=\"noopener\">Privacidade</a>.",
      "haveAccount": "Já está no infunion? Entrar",
      "create": "Criar a minha comunidade",
      "sending": "Um momento…",
      "codeTitle": "Veja o seu email",
      "codeText": "Enviámos um código de 6 dígitos para {email}. Escreva-o aqui para abrir o seu painel.",
      "codeLabel": "Código",
      "confirm": "Confirmar",
      "resend": "Enviar um novo código",
      "changeEmail": "Alterar os meus dados",
      "devCode": "Servidor de testes, nenhum email enviado: o código é {code}",
      "opening": "A abrir o seu painel…",
      "backHome": "Voltar ao infunion",
      "privacy": "Privacidade",
      "terms": "Termos de utilização",
      "withdrawLink": "Livre resolução do contrato",
      "e_required": "Preencha os campos assinalados.",
      "e_kind": "Escolha o tipo de comunidade.",
      "e_accept": "Marque a caixa para aceitar os termos.",
      "e_codeWrong": "Esse código não está certo ou expirou. Peça um novo.",
      "e_email_disposable": "Use um email permanente: caixas temporárias não são aceites.",
      "e_blocked": "Não podemos aceitar um registo com este email. Escreva para support@infunion.app.",
      "e_too_many_requests": "Demasiados registos a partir daqui hoje. Tente amanhã.",
      "e_email_not_confirmed": "O seu código expirou. Peça um novo.",
      "e_password_required": "Escolha uma palavra-passe com pelo menos 8 caracteres.",
      "e_superadmin_cannot_be_admin": "Este email pertence a uma conta da equipa infunion. Use outro.",
      "e_wait": "Aguarde um momento antes de pedir outro código.",
      "e_network": "Não foi possível contactar o infunion. Verifique a ligação e tente de novo.",
      "e_generic": "Algo correu mal. Tente de novo ou escreva para support@infunion.app."
    }
  };

  var lang = "es";
  var step = 1;
  var pendingEmail = null;
  var busy = false;

  function t(key, fields) {
    var text = (T[lang] && T[lang][key]) || T.en[key] || key;
    if (fields) {
      Object.keys(fields).forEach(function (name) {
        text = text.split("{" + name + "}").join(fields[name]);
      });
    }
    return text;
  }

  function host() {
    return window.location.hostname;
  }

  function isLocal() {
    var h = host();
    return !h || h === "localhost" || h === "127.0.0.1" || /^192\.168\./.test(h);
  }

  // The API next to this landing: production, staging, or the PC's own.
  function apiBase() {
    var override = new URLSearchParams(window.location.search).get("api");
    if (override && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(override)) return override;
    if (isLocal()) return "http://" + (host() || "localhost") + ":3000";
    if (host().indexOf("-staging") !== -1) return "https://infunion-api-staging.up.railway.app";
    return "https://api.infunion.app";
  }

  // The dashboard, for "Already on infunion? Sign in".
  function adminBase() {
    if (isLocal()) return "http://" + (host() || "localhost") + ":5173";
    if (host().indexOf("-staging") !== -1) return "https://infunion-admin-staging.up.railway.app";
    return "https://admin.infunion.app";
  }

  function $(id) {
    return document.getElementById(id);
  }

  function value(id) {
    var el = $(id);
    return el ? el.value.trim() : "";
  }

  function chosen(name) {
    var el = document.querySelector('input[name="' + name + '"]:checked');
    return el ? el.value : "";
  }

  // ---- words

  function applyLang(next) {
    lang = T[next] ? next : "es";
    document.documentElement.lang = lang;
    document.querySelectorAll("[data-r]").forEach(function (el) {
      el.textContent = t(el.getAttribute("data-r"));
    });
    document.querySelectorAll("[data-r-html]").forEach(function (el) {
      el.innerHTML = t(el.getAttribute("data-r-html"));
    });
    document.querySelectorAll("[data-lang-select]").forEach(function (el) {
      el.value = lang;
    });
    renderKinds();
    if (pendingEmail) $("reg-code-text").textContent = t("codeText", { email: pendingEmail });
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch (e) {
      // Private browsing: the language just won't be remembered.
    }
  }

  function initialLang() {
    var saved = null;
    try {
      saved = localStorage.getItem(STORAGE_KEY);
    } catch (e) {
      // Fall back below.
    }
    return T[saved] ? saved : "es";
  }

  function renderKinds() {
    var box = $("reg-kinds");
    var current = chosen("type");
    box.innerHTML = "";
    KINDS.forEach(function (kind) {
      var label = document.createElement("label");
      label.className = "reg-choice";
      var input = document.createElement("input");
      input.type = "radio";
      input.name = "type";
      input.value = kind[0];
      input.checked = current === kind[0];
      input.addEventListener("change", renderReligious);
      var dot = document.createElement("span");
      dot.className = "reg-dot";
      dot.style.background = kind[1];
      var text = document.createElement("span");
      text.textContent = t("k_" + kind[0]);
      label.appendChild(input);
      label.appendChild(dot);
      label.appendChild(text);
      box.appendChild(label);
    });
    renderReligious();
  }

  // A place of worship's box also covers the religious data consent.
  function renderReligious() {
    $("reg-religious").hidden = WORSHIP.indexOf(chosen("type")) === -1;
  }

  // ---- steps

  function showError(stepEl, text) {
    var el = stepEl.querySelector("[data-error]");
    el.textContent = text;
    el.hidden = !text;
  }

  function stepEl(n) {
    return document.querySelector('[data-step="' + n + '"]');
  }

  function validForm() {
    var el = stepEl(1);
    if (!chosen("type")) {
      showError(el, t("e_kind"));
      return false;
    }
    var ok = true;
    el.querySelectorAll(".reg-box input:not(#reg-homepage)").forEach(function (input) {
      var field = input.closest(".reg-field");
      var bad = !input.checkValidity();
      if (field) field.classList.toggle("invalid", bad);
      if (bad && ok) {
        ok = false;
        input.focus();
      }
    });
    if (!ok) {
      showError(el, value("reg-password").length && value("reg-password").length < 8 ? t("e_password_required") : t("e_required"));
      return false;
    }
    if (!$("reg-acceptAll").checked) {
      $("reg-acceptAll").closest(".reg-check").classList.add("invalid");
      showError(el, t("e_accept"));
      return false;
    }
    showError(el, "");
    return true;
  }

  function go(n) {
    step = n;
    document.querySelectorAll("[data-step]").forEach(function (el) {
      el.hidden = Number(el.getAttribute("data-step")) !== n;
    });
    if (window.infunionTrack) window.infunionTrack("register_step", { step: n });
    if (n === 2) $("reg-code").focus();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  // ---- talking to the API

  function ApiError(status, message) {
    this.status = status;
    this.message = message;
  }

  function handle(response) {
    return response
      .json()
      .catch(function () {
        return {};
      })
      .then(function (body) {
        if (!response.ok) {
          var message = Array.isArray(body.message) ? body.message[0] : body.message;
          throw new ApiError(response.status, message || "");
        }
        return body;
      });
  }

  function post(path, body) {
    return fetch(apiBase() + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })
      .catch(function () {
        throw new ApiError(0, "network");
      })
      .then(handle);
  }

  function describe(error) {
    if (!error || error.status === 0) return t("e_network");
    var code = error.message;
    if (code && T.en["e_" + code]) return t("e_" + code);
    if (error.status === 429) return /seconds/.test(code) ? t("e_wait") : t("e_too_many_requests");
    return t("e_generic");
  }

  // "Create my community": the code goes to the email first.
  function sendCode(event) {
    if (event) event.preventDefault();
    if (busy || !validForm()) return;
    var el = step === 1 ? stepEl(1) : stepEl(2);
    var button = step === 1 ? $("reg-create") : $("reg-resend");
    busy = true;
    button.disabled = true;
    post("/registrations/email/code", { email: value("reg-email"), language: lang })
      .then(function (result) {
        pendingEmail = value("reg-email").toLowerCase();
        $("reg-code-text").textContent = t("codeText", { email: pendingEmail });
        var dev = $("reg-dev-code");
        dev.hidden = !result.devCode;
        if (result.devCode) dev.textContent = t("devCode", { code: result.devCode });
        showError(stepEl(2), "");
        go(2);
      })
      .catch(function (error) {
        showError(el, describe(error));
      })
      .then(function () {
        busy = false;
        button.disabled = false;
      });
  }

  // The code is right: the community is created and the dashboard opens.
  function confirmCode() {
    var el = stepEl(2);
    var code = value("reg-code");
    if (!/^\d{6}$/.test(code)) {
      showError(el, t("e_codeWrong"));
      return;
    }
    if (busy) return;
    busy = true;
    var button = $("reg-check-code");
    button.disabled = true;
    var params = new URLSearchParams(window.location.search);
    var plan = params.get("plan");
    var billing = params.get("billing");
    post("/registrations/email/verify", { email: pendingEmail, code: code })
      .catch(function (error) {
        throw error.status === 401 ? new ApiError(401, "codeWrong") : error;
      })
      .then(function (verified) {
        return post("/registrations/express", {
          emailToken: verified.emailToken,
          homepage: value("reg-homepage"),
          placeName: value("reg-placeName"),
          type: chosen("type"),
          city: value("reg-city"),
          language: lang,
          firstName: value("reg-firstName"),
          password: $("reg-password").value,
          plan: ["basic", "essentials", "complete"].indexOf(plan) !== -1 ? plan : undefined,
          billingInterval: billing === "monthly" ? "monthly" : "yearly",
          acceptAll: true,
        });
      })
      .then(function (created) {
        // The main conversion: a community signed up.
        if (window.infunionTrack) {
          window.infunionTrack("sign_up", { method: "express_form", plan: plan || "essentials", community_type: chosen("type") });
          window.infunionTrack("generate_lead", { plan: plan || "essentials", community_type: chosen("type") });
        }
        $("reg-opening").hidden = false;
        if (!created.accessToken) return;
        var dashboard = (created.dashboardUrl || adminBase()).replace(/\/$/, "");
        window.location.href = dashboard + "/welcome#token=" + encodeURIComponent(created.accessToken) + "&poi=" + encodeURIComponent(created.poiId);
      })
      .catch(function (error) {
        showError(el, error.message === "codeWrong" ? t("e_codeWrong") : describe(error));
        busy = false;
        button.disabled = false;
      });
  }

  document.addEventListener("DOMContentLoaded", function () {
    applyLang(initialLang());
    $("reg-signin").href = adminBase() + "/login";
    document.querySelectorAll("[data-lang-select]").forEach(function (el) {
      el.addEventListener("change", function () {
        applyLang(el.value);
      });
    });
    $("reg-form").addEventListener("submit", sendCode);
    $("reg-check-code").addEventListener("click", confirmCode);
    $("reg-resend").addEventListener("click", function () {
      sendCode();
    });
    $("reg-code").addEventListener("keydown", function (event) {
      if (event.key === "Enter") {
        event.preventDefault();
        confirmCode();
      }
    });
    $("reg-acceptAll").addEventListener("change", function () {
      if ($("reg-acceptAll").checked) $("reg-acceptAll").closest(".reg-check").classList.remove("invalid");
    });
    document.querySelectorAll("[data-back]").forEach(function (button) {
      button.addEventListener("click", function () {
        go(1);
      });
    });
    go(1);
  });
})();
