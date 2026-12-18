/* Boulevard Self-Booking overlay.

   Loads the Boulevard injector once per page, then opens the overlay from any
   element carrying `data-blvd-book`. Two optional attributes narrow where the
   overlay lands, matching Boulevard's `urlParams`:

     data-blvd-path        deep link to a service or category, e.g.
                           "/cart/menu/Contrast Therapy/s_<service-id>"
     data-blvd-visit-type  "SELF_VISIT" or "GROUP_VISIT"

   Neither is set anywhere yet — the service ids come out of the Boulevard
   dashboard — so every button currently opens the overlay at its menu.

   `blvd.init` is held until the Google tag has handed over the visitor's GA4
   client_id and session_id (or 4 s pass). Boulevard asks gtag for them itself
   but only waits ~500 ms before building its widget iframe; if GTM is slower
   than that, the iframe is created without the ids and every booking from the
   page view reaches GA4 with no traffic source. Asking first means Boulevard's
   own request is answered instantly.

   Even after `blvd.init` returns, the overlay isn't built until Boulevard's
   `blvd.continueInit` runs, so a click that arrives before then is held and
   replayed from there (see start()).

   Pages load this file as `booking.js?v=YYYYMMDD` so browsers fetch a new copy
   when it changes (.htaccess caches .js for a day). Bump the version in every
   page's <script> tag whenever this file changes; the same goes for nav.js,
   ticker.js and styles.css. */
(function (document) {

  var config = {
    businessId: '605d9300-a1cb-49d9-9c9c-6cc301f908da',
    gaMeasurementId: 'G-2MWGVT21XM',
  };

  var GA_TIMEOUT = 4000;

  var loaded = false;
  var started = false;
  var queued = null;
  var injectorReady = false;
  var gaReady = false;

  function argsFor(el) {
    var urlParams = {};
    var path = el.getAttribute('data-blvd-path');
    var visitType = el.getAttribute('data-blvd-visit-type');

    if (path) urlParams.path = path;
    if (visitType) urlParams.visitType = visitType;

    return path || visitType ? { urlParams: urlParams } : undefined;
  }

  function open(args) {
    /* A click can land before the injector has finished loading. Hold it and
       replay it on load rather than dropping it. */
    if (!loaded) {
      queued = { args: args };
      return;
    }
    window.blvd.openBookingWidget(args);
  }

  document.addEventListener('click', function (event) {
    var el = event.target.closest && event.target.closest('[data-blvd-book]');
    if (!el) return;

    event.preventDefault();
    open(argsFor(el));
  });

  /* Init only once both the injector has loaded and GA has answered (or timed
     out). blvd.init returns before the overlay exists: Boulevard waits up to
     500 ms for its own gtag answer, then builds the overlay in
     blvd.continueInit. A click replayed before that is silently dropped, so
     replay it from continueInit (with a fallback in case Boulevard renames it). */
  function start() {
    if (started || !injectorReady || !gaReady) return;
    started = true;

    var continueInit = blvd.continueInit;
    var fallback = setTimeout(ready, 1500);

    function ready() {
      if (loaded) return;
      clearTimeout(fallback);
      loaded = true;
      if (queued) {
        open(queued.args);
        queued = null;
      }
    }

    if (typeof continueInit === 'function') {
      blvd.continueInit = function () {
        var result = continueInit.apply(this, arguments);
        ready();
        return result;
      };
    }

    blvd.init(config);
  }

  /* If GA never answers (ad blocker, GTM blocked, consent denied) the timeout
     still lets people book; only attribution is lost. */
  var gaClientId = false;
  var gaSessionId = false;
  var gaTimer = setTimeout(gaDone, GA_TIMEOUT);

  function gaDone() {
    if (gaReady) return;
    gaReady = true;
    clearTimeout(gaTimer);
    start();
  }

  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag !== 'function') {
    window.gtag = function () { window.dataLayer.push(arguments); };
  }

  try {
    window.gtag('get', config.gaMeasurementId, 'client_id', function () {
      gaClientId = true;
      if (gaSessionId) gaDone();
    });
    window.gtag('get', config.gaMeasurementId, 'session_id', function () {
      gaSessionId = true;
      if (gaClientId) gaDone();
    });
  } catch (e) {
    gaDone();
  }

  var script = document.createElement('script');
  var first = document.querySelector('script');

  script.src = 'https://static.joinboulevard.com/injector.min.js';
  script.async = true;
  script.onload = function () {
    injectorReady = true;
    start();
  };

  if (first && first.parentNode) {
    first.parentNode.insertBefore(script, first);
  } else {
    document.head.appendChild(script);
  }

})(document);
