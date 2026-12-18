import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { t } from './i18n.ts';

const GO: [string, string, string][] = [
    ['d', '/', 'Dashboard'], ['l', '/discover', 'Discover leads'], ['p', '/pipeline', 'Pipeline'], ['o', '/proposals', 'Proposals'],
    ['j', '/projects', 'Projects and time'], ['i', '/invoices', 'Invoices'], ['f', '/followups', 'Follow-ups'], ['s', '/settings', 'Settings'],
];

/** "g" then a letter jumps to a page; "?" shows this list. Ignored while typing in a field. */
export function Shortcuts() {
    const nav = useNavigate();
    const dlg = useRef<HTMLDialogElement>(null);
    useEffect(() => {
        let armed = 0;
        const key = (e: KeyboardEvent) => {
            const t = e.target;
            if (e.ctrlKey || e.metaKey || e.altKey || (t instanceof Element && t.closest('input, textarea, select, [contenteditable], [role=combobox], dialog[open]'))) return;
            if (e.key === '?') { e.preventDefault(); dlg.current?.showModal(); return; }
            if (e.key === 'g') { armed = Date.now(); return; }
            if (armed && Date.now() - armed < 1200) {
                const hit = GO.find(([k]) => k === e.key);
                armed = 0;
                if (hit) nav(hit[1]);
            }
        };
        addEventListener('keydown', key); return () => removeEventListener('keydown', key);
    }, [nav]);
    return (
        <dialog ref={dlg} className="fb keys" aria-labelledby="keys-title">
            <h2 id="keys-title">{t('Keyboard shortcuts')}</h2>
            <dl>
                <div><dt><kbd>Ctrl</kbd> <kbd>K</kbd></dt><dd>{t('Command palette')}</dd></div>
                <div><dt><kbd>?</kbd></dt><dd>{t('This list')}</dd></div>
                {GO.map(([k, , label]) => <div key={k}><dt><kbd>g</kbd> {t('then')} <kbd>{k}</kbd></dt><dd>{t(label)}</dd></div>)}
            </dl>
            <div className="fb-actions"><button type="button" className="btn" onClick={() => dlg.current?.close()}>{t('Close')}</button></div>
        </dialog>
    );
}
