// Page behavior for the one-page landing site: smooth same-page scrolling
// (with a nav "scrollspy" that highlights the section you're in), and
// revealing a scanned community token in the #join section — replaces the old
// standalone join.html now that everything lives on this one page.
(function () {
  var HEADER_OFFSET = 128; // matches section[id] { scroll-margin-top } in style.css

  // Whether the phone apps are out on the App Store and Google Play (Seb, 4 Dec
  // 2026). Until they are (not before January 2027), the #join section sends
  // people to the web app, on their community when the QR code carried its
  // code, and the store badges stay hidden. Switch to true the day both stores
  // list the app, together with STORE_APPS_LIVE in the backend's
  // community-site/site-render.ts: see BACKLOG.md.
  var STORE_APPS_LIVE = false;
  var WEB_APP_URL = "https://web.infunion.app/";

  function initStoreApps(token) {
    document.querySelectorAll("[data-store-apps]").forEach(function (el) {
      el.hidden = !STORE_APPS_LIVE;
    });
    document.querySelectorAll("[data-web-app]").forEach(function (el) {
      el.hidden = STORE_APPS_LIVE;
    });
    var web = document.getElementById("join-web");
    if (web && token) web.href = WEB_APP_URL + "?token=" + encodeURIComponent(token);
  }

  // The "you're almost there" section is only for members arriving from a
  // QR flyer (?token=...) or the "I have a QR code" link; community teams
  // never see it otherwise.
  function revealJoin() {
    var join = document.getElementById("join");
    if (join) join.hidden = false;
  }

  function smoothScrollTo(target) {
    var top = target.getBoundingClientRect().top + window.pageYOffset - HEADER_OFFSET;
    window.scrollTo({ top: top, behavior: "smooth" });
  }

  function initSmoothScroll() {
    document.querySelectorAll('a[href^="#"]').forEach(function (link) {
      var hash = link.getAttribute("href");
      if (hash.length < 2) return; // bare "#"
      var target = document.querySelector(hash);
      if (!target) return;
      link.addEventListener("click", function (event) {
        event.preventDefault();
        if (hash === "#join") revealJoin();
        smoothScrollTo(target);
        history.pushState(null, "", hash);
      });
    });
  }

  function initScrollSpy() {
    var navLinks = Array.prototype.slice.call(document.querySelectorAll(".site-nav a[href^='#']"));
    if (!navLinks.length) return;
    var sections = navLinks
      .map(function (link) {
        return document.querySelector(link.getAttribute("href"));
      })
      .filter(Boolean);
    if (!sections.length) return;

    var observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          navLinks.forEach(function (link) {
            var isCurrent = link.getAttribute("href") === "#" + entry.target.id;
            link.classList.toggle("current", isCurrent);
          });
        });
      },
      { rootMargin: "-" + HEADER_OFFSET + "px 0px -70% 0px" }
    );
    sections.forEach(function (section) {
      observer.observe(section);
    });
  }

  function initJoinToken() {
    var token = new URLSearchParams(window.location.search).get("token");
    initStoreApps(token);
    if (!token) return;
    revealJoin();
    var wrap = document.getElementById("join-token-wrap");
    var box = document.getElementById("join-token-box");
    if (!wrap || !box) return;
    box.textContent = token;
    wrap.style.display = "block";
  }

  document.addEventListener("DOMContentLoaded", function () {
    initSmoothScroll();
    initScrollSpy();
    initJoinToken();

    // A link straight to a hash (e.g. from the QR flyer, ?token=...#join)
    // needs the same header-offset correction the click handler applies.
    if (window.location.hash === "#join") revealJoin();
    if (window.location.hash) {
      var initialTarget = document.querySelector(window.location.hash);
      if (initialTarget) {
        window.requestAnimationFrame(function () {
          smoothScrollTo(initialTarget);
        });
      }
    }
  });
})();
