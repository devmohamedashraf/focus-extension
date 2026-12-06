// Runs before the page paints: applies the saved theme and accent colour.
// Both live in localStorage, which every Focus page shares, so a change in
// one page (the storage event) repaints the others straight away.
(function () {
  function apply() {
    var root = document.documentElement;
    var t = localStorage.getItem('theme');
    var a = localStorage.getItem('accent');
    if (t === 'light' || t === 'dark') root.dataset.theme = t; else delete root.dataset.theme;
    if (a && a !== 'blue') root.dataset.accent = a; else delete root.dataset.accent;
  }
  apply();
  window.addEventListener('storage', apply);
})();
