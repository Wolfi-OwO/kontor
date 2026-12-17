import { describe, it, expect, vi } from 'vitest';
import { installTooltips } from './tooltip.ts';

describe('tooltip', () => {
    it('moves title into data-tip, keeps an accessible name, and shows one tip after the delay', () => {
        vi.useFakeTimers();
        installTooltips();
        document.body.innerHTML = '<button id="b" title="Switch theme"></button>';
        const b = document.getElementById('b')!;
        b.dispatchEvent(new Event('pointerover', { bubbles: true }));
        expect(b.hasAttribute('title')).toBe(false);
        expect(b.getAttribute('data-tip')).toBe('Switch theme');
        expect(b.getAttribute('aria-label')).toBe('Switch theme');
        expect(document.querySelector('.tip.on')).toBeNull();
        vi.advanceTimersByTime(500);
        expect(document.querySelectorAll('.tip')).toHaveLength(1);
        expect(document.querySelector('.tip.on')).toHaveTextContent('Switch theme');
        document.dispatchEvent(new Event('keydown'));
        expect(document.querySelector('.tip.on')).toBeNull();
        vi.useRealTimers();
    });
});
