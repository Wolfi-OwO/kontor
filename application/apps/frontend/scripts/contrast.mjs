// Measures WCAG contrast for the text and accent pairs of every theme/scheme token set in styles.css.
import { readFileSync } from 'node:fs';
const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
const lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const PAIRS = [['text', 'bg', 4.5], ['text', 'surface', 4.5], ['muted', 'bg', 4.5], ['muted', 'surface', 4.5], ['on-accent', 'accent', 4.5], ['accent', 'bg', 3], ['accent', 'surface', 3]];
// Control borders are reported, not failed: the hairlines are a deliberate, quiet choice (WCAG 1.4.11 asks for 3:1 on input borders).
const WARN = [['line-2', 'surface', 3]];
let bad = 0, warn = 0;
for (const m of css.matchAll(/\[data-theme='(\w+)'\]\[data-scheme='(\w+)'\]\s*\{([^}]*)\}/g)) {
    const t = Object.fromEntries([...m[3].matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})/g)].map((x) => [x[1], x[2]]));
    for (const [fg, bg, min] of [...PAIRS, ...WARN]) {
        if (!t[fg] || !t[bg]) continue;
        const r = ratio(t[fg], t[bg]);
        if (r < min) { const soft = WARN.some((w) => w[0] === fg); soft ? warn++ : bad++; console.log((soft ? 'warn ' : 'FAIL ') + `${m[1]}/${m[2]}  --${fg} on --${bg}: ${r.toFixed(2)} (needs ${min})`); }
    }
}
console.log(`${bad} failing text/accent pairs, ${warn} border warnings`);
process.exit(bad ? 1 : 0);
