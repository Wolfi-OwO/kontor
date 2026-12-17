/* Runs before first paint so the saved theme never flashes the default. It is a file, not an inline script:
   the production Content-Security-Policy (script-src 'self') blocks inline code. Dark is the default look. */
(function () {
    try {
        var t = localStorage.getItem('bos-theme');
        document.documentElement.dataset.theme = t === 'light' || t === 'dark' ? t : 'dark';
    } catch (e) { document.documentElement.dataset.theme = 'dark'; }
})();
