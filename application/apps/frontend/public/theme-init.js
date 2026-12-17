/* Runs before first paint so the saved theme and scheme never flash the defaults.
   It is a file, not an inline script: the production Content-Security-Policy (script-src 'self') blocks inline code,
   which is why the first version of this never ran on the live site. */
(function () {
    try {
        var r = document.documentElement, t = localStorage.getItem('bos-theme'), s = localStorage.getItem('bos-scheme');
        if (!t) t = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
        r.dataset.theme = t;
        r.dataset.scheme = ['pine', 'ink', 'claret', 'bronze', 'graphite', 'aubergine'].indexOf(s) > -1 ? s : 'pine';
    } catch (e) { document.documentElement.dataset.scheme = 'pine'; }
})();
