// Small script injected into proxied official pages (before Milo).
// Opens /milo and /experience (Dyslexia In Their World) with a full page load
// so the live site's client-side router does not swallow routes hosted by this app.
export const SITE_PATCH = '<script>' + String.raw`
(function () {
  var OWN = ['/milo', '/experience'];
  var TEXT = {
    'experience what they feel': '/experience',
    'ask milo': '/milo'
  };

  function ownPath(href) {
    try {
      var u = new URL(href, location.href);
      if (u.origin !== location.origin) return null;
      if (u.pathname === '/experience-what-they-feel') return '/experience';
      for (var i = 0; i < OWN.length; i++) {
        if (u.pathname === OWN[i] || u.pathname.indexOf(OWN[i] + '/') === 0) return u.pathname + u.search;
      }
    } catch (e) {}
    return null;
  }

  document.addEventListener('click', function (e) {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var t = e.target;
    if (!t || !t.closest) return;
    var dest = null;
    var a = t.closest('a[href]');
    if (a) dest = ownPath(a.getAttribute('href'));
    if (!dest) {
      var el = t.closest('a,button,[role=button]');
      if (el) {
        var label = (el.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
        if (TEXT[label]) dest = TEXT[label];
      }
    }
    if (!dest) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    location.assign(dest);
  }, true);
})();
` + '</script>'
