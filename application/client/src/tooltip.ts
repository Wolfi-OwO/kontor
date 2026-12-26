/** One tooltip for the whole app. Native title attributes look different in every browser and cannot be styled,
 *  so the first hover or focus moves the text into data-tip and this single element shows it. */
let tip: HTMLDivElement | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let current: Element | null = null;

function ensure() {
    if (tip) return tip;
    tip = document.createElement('div');
    tip.className = 'tip'; tip.setAttribute('role', 'tooltip');
    document.body.appendChild(tip);
    return tip;
}

function hide() { clearTimeout(timer); current = null; tip?.classList.remove('on'); }

function show(el: Element) {
    const text = el.getAttribute('data-tip'); if (!text) return;
    const t = ensure(); t.textContent = text;
    const r = el.getBoundingClientRect(), w = t.offsetWidth, h = t.offsetHeight;
    const left = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), innerWidth - w - 8);
    const above = r.top - h - 8 >= 8;
    t.style.left = `${left}px`; t.style.top = `${above ? r.top - h - 8 : r.bottom + 8}px`;
    t.classList.add('on');
}

function arm(e: Event) {
    const el = (e.target as Element | null)?.closest?.('[title], [data-tip]');
    if (!el || el === current) return;
    const title = el.getAttribute('title');
    if (title) {
        el.setAttribute('data-tip', title); el.removeAttribute('title');
        // The title was also the accessible name of icon-only buttons; keep it as one.
        if (!el.getAttribute('aria-label') && !el.textContent?.trim()) el.setAttribute('aria-label', title);
    }
    hide(); current = el;
    timer = setTimeout(() => show(el), e.type === 'focusin' ? 0 : 450);
}

export function installTooltips() {
    document.addEventListener('pointerover', arm);
    document.addEventListener('focusin', arm);
    for (const ev of ['pointerout', 'focusout', 'pointerdown', 'scroll', 'keydown']) document.addEventListener(ev, hide, true);
}
