// Google Analytics 4 for the public site (Seb, 2 Dec 2026): visits, search
// (SEO) traffic and conversions (register clicks, finished registrations,
// plan picks, contact emails, language switches).
//
// Spanish law (LSSI art. 22, AEPD guide) needs the visitor's consent before
// analytics cookies, so a small Accept / Reject banner asks first, in the
// page's language. With Google Consent Mode v2 the tag loads straight away in
// "denied" mode (no cookies, anonymous pings only) and switches to full
// measurement after Accept. Set CONSENT_MODE to false to load nothing at all
// until the visitor accepts.
//
// Nothing runs while GA_ID is empty, or away from infunion.app (staging and
// the PC never send data to the production property).
(function () {
  var GA_ID = "G-0XWSRRNXH4"; // GA4 web stream "INFUNION" (property infunion-e93ad)
  var CONSENT_MODE = true;
  var STORAGE_KEY = "infunion-analytics-consent"; // "granted" | "denied"
  var HOSTS = /(^|\.)infunion\.app$/;

  var TEXT = {
    es: { msg: "Usamos cookies de analítica (Google Analytics) para saber cómo se usa esta web y mejorarla. Solo si aceptas.", accept: "Aceptar", reject: "Rechazar", more: "Más información", settings: "Cookies" },
    en: { msg: "We use analytics cookies (Google Analytics) to see how this site is used and improve it. Only if you accept.", accept: "Accept", reject: "Reject", more: "Learn more", settings: "Cookies" },
    fr: { msg: "Nous utilisons des cookies de mesure d'audience (Google Analytics) pour comprendre l'usage de ce site et l'améliorer. Seulement si vous acceptez.", accept: "Accepter", reject: "Refuser", more: "En savoir plus", settings: "Cookies" },
    ca: { msg: "Fem servir galetes d'analítica (Google Analytics) per saber com s'utilitza aquest web i millorar-lo. Només si ho acceptes.", accept: "Acceptar", reject: "Rebutjar", more: "Més informació", settings: "Galetes" },
    va: { msg: "Utilitzem galetes d'analítica (Google Analytics) per a saber com s'usa esta web i millorar-la. Només si ho acceptes.", accept: "Acceptar", reject: "Rebutjar", more: "Més informació", settings: "Galetes" },
    gl: { msg: "Usamos cookies de analítica (Google Analytics) para saber como se usa esta web e mellorala. Só se aceptas.", accept: "Aceptar", reject: "Rexeitar", more: "Máis información", settings: "Cookies" },
    pt: { msg: "Usamos cookies de análise (Google Analytics) para saber como este site é usado e melhorá-lo. Só se aceitar.", accept: "Aceitar", reject: "Recusar", more: "Saber mais", settings: "Cookies" },
  };

  var enabled = !!GA_ID && HOSTS.test(window.location.hostname);
  var loaded = false;

  window.dataLayer = window.dataLayer || [];
  function gtag() {
    window.dataLayer.push(arguments);
  }

  // Other scripts report conversions through this, e.g.
  // infunionTrack("sign_up", { plan: "essentials" }). Safe to call always.
  window.infunionTrack = function (name, params) {
    if (enabled) gtag("event", name, params || {});
  };

  if (!enabled) return;

  function readConsent() {
    try {
      return localStorage.getItem(STORAGE_KEY);
    } catch (e) {
      return null;
    }
  }

  function saveConsent(value) {
    try {
      localStorage.setItem(STORAGE_KEY, value);
    } catch (e) {
      // Private browsing: the banner will ask again next visit.
    }
  }

  function lang() {
    var l = document.documentElement.lang;
    return TEXT[l] ? l : "es";
  }

  // Which page this is, for reports per audience: general, worship, ngo.
  function audience() {
    var forced = document.documentElement.getAttribute("data-for");
    if (forced) return forced;
    var param = new URLSearchParams(window.location.search).get("for");
    return param === "worship" || param === "ngo" ? param : "general";
  }

  function load() {
    if (loaded) return;
    loaded = true;
    var script = document.createElement("script");
    script.async = true;
    script.src = "https://www.googletagmanager.com/gtag/js?id=" + GA_ID;
    document.head.appendChild(script);
    gtag("js", new Date());
    gtag("config", GA_ID, {
      content_group: audience(),
      page_language: document.documentElement.lang || "es",
    });
  }

  function setConsent(value) {
    saveConsent(value);
    var state = value === "granted" ? "granted" : "denied";
    gtag("consent", "update", { analytics_storage: state });
    if (state === "granted" || CONSENT_MODE) load();
  }

  // Consent Mode v2 defaults: nothing stored, no ads use, until Accept.
  var saved = readConsent();
  gtag("consent", "default", {
    analytics_storage: saved === "granted" ? "granted" : "denied",
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
    wait_for_update: 500,
  });
  if (saved === "granted" || CONSENT_MODE) load();

  // ---- banner

  function hideBanner() {
    var box = document.getElementById("consent-banner");
    if (box) box.remove();
  }

  function showBanner() {
    if (document.getElementById("consent-banner")) return;
    var t = TEXT[lang()];
    var box = document.createElement("div");
    box.id = "consent-banner";
    box.className = "consent-banner";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-live", "polite");
    box.setAttribute("aria-label", t.settings);

    var msg = document.createElement("p");
    msg.textContent = t.msg + " ";
    var more = document.createElement("a");
    more.href = "/privacy.html#cookies" + (lang() === "en" ? "-en" : "");
    more.textContent = t.more;
    msg.appendChild(more);

    var actions = document.createElement("div");
    actions.className = "consent-actions";
    [["reject", "denied", "btn btn-outline"], ["accept", "granted", "btn btn-primary"]].forEach(function (b) {
      var button = document.createElement("button");
      button.type = "button";
      button.className = b[2];
      button.textContent = t[b[0]];
      button.addEventListener("click", function () {
        setConsent(b[1]);
        hideBanner();
      });
      actions.appendChild(button);
    });

    box.appendChild(msg);
    box.appendChild(actions);
    document.body.appendChild(box);
  }

  // A "Cookies" link in the footer reopens the choice at any time.
  function addFooterLink() {
    var links = document.querySelector(".footer-links");
    if (!links || links.querySelector("[data-consent-link]")) return;
    var a = document.createElement("a");
    a.href = "#";
    a.setAttribute("data-consent-link", "");
    a.textContent = TEXT[lang()].settings;
    a.addEventListener("click", function (event) {
      event.preventDefault();
      showBanner();
    });
    links.appendChild(a);
  }

  // ---- conversions and clicks

  function closestSection(el) {
    var section = el.closest("section[id], header, footer");
    if (!section) return "";
    return section.id || section.tagName.toLowerCase();
  }

  function onClick(event) {
    var link = event.target.closest && event.target.closest("a[href]");
    if (!link) return;
    var href = link.getAttribute("href") || "";
    var where = closestSection(link);
    if (/register\.html/.test(href)) {
      var plan = (href.match(/[?&]plan=(\w+)/) || [])[1] || "";
      gtag("event", "begin_registration", { plan: plan, link_location: where });
      if (plan) gtag("event", "select_plan", { plan: plan, link_location: where });
    } else if (/^mailto:/.test(href)) {
      var subject = (href.match(/[?&]subject=([^&]*)/) || [])[1] || "";
      gtag("event", "contact_click", { email: href.replace(/^mailto:|\?.*$/g, ""), subject: decodeURIComponent(subject), link_location: where });
    } else if (/^#/.test(href) && where === "header") {
      gtag("event", "nav_click", { target: href.slice(1) });
    }
  }

  function onChange(event) {
    var el = event.target;
    if (el && el.hasAttribute && el.hasAttribute("data-lang-select")) {
      gtag("event", "language_change", { from: document.documentElement.lang, to: el.value });
    }
  }

  function onToggle(event) {
    var el = event.target;
    if (el.tagName !== "DETAILS" || !el.open) return;
    var summary = el.querySelector("summary");
    gtag("event", "faq_open", { question: summary ? summary.textContent.trim().slice(0, 100) : "" });
  }

  document.addEventListener("DOMContentLoaded", function () {
    addFooterLink();
    if (!saved) showBanner();
    document.addEventListener("click", onClick, true);
    document.addEventListener("change", onChange, true);
    document.addEventListener("toggle", onToggle, true);
  });
})();
