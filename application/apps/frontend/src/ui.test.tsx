import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { Empty, Skeleton, Steps, Chips, ConfirmButton } from './ui.tsx';

describe('Empty', () => {
    it('is announced as a status and shows its next step', () => {
        render(<Empty>No leads yet. <a href="/discover">Search</a></Empty>);
        expect(screen.getByRole('status')).toHaveTextContent('No leads yet.');
        expect(screen.getByRole('link', { name: 'Search' })).toBeInTheDocument();
    });
});

describe('Skeleton', () => {
    it('marks itself busy and renders the requested rows', () => {
        const { container } = render(<Skeleton rows={3} />);
        expect(screen.getByLabelText('Loading')).toHaveAttribute('aria-busy', 'true');
        expect(container.querySelectorAll('i')).toHaveLength(3);
    });
});

describe('Steps', () => {
    it('marks earlier steps done and the current one as the current step', () => {
        render(<Steps label="Progress" current="b" steps={[['a', 'One'], ['b', 'Two'], ['c', 'Three']]} />);
        expect(screen.getByText('One')).toHaveClass('done');
        expect(screen.getByText('Two')).toHaveAttribute('aria-current', 'step');
        expect(screen.getByText('Three')).not.toHaveClass('done');
    });
    it('falls back to the first step for an unknown value', () => {
        render(<Steps label="Progress" current="zzz" steps={[['a', 'One'], ['b', 'Two']]} />);
        expect(screen.getByText('One')).toHaveAttribute('aria-current', 'step');
    });
});

describe('Chips', () => {
    it('shows counts, presses the active chip and reports clicks', async () => {
        const onChange = vi.fn();
        render(<Chips value="all" onChange={onChange} options={[['all', 'All', 5], ['won', 'Won', 2]]} />);
        expect(screen.getByRole('button', { name: /All/ })).toHaveAttribute('aria-pressed', 'true');
        await userEvent.click(screen.getByRole('button', { name: /Won/ }));
        expect(onChange).toHaveBeenCalledWith('won');
    });
});

describe('ConfirmButton', () => {
    it('asks first and only runs the action after confirming', async () => {
        const onConfirm = vi.fn().mockResolvedValue(undefined);
        render(<ConfirmButton label="Delete lead" title="Delete?" body="Cannot be undone." onConfirm={onConfirm} />);
        await userEvent.click(screen.getByRole('button', { name: 'Delete lead' }));
        expect(onConfirm).not.toHaveBeenCalled();
        await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
        expect(onConfirm).toHaveBeenCalledTimes(1);
    });
    it('cancel does nothing', async () => {
        const onConfirm = vi.fn();
        render(<ConfirmButton label="Delete lead" title="Delete?" body="x" onConfirm={onConfirm} />);
        await userEvent.click(screen.getByRole('button', { name: 'Delete lead' }));
        await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
        expect(onConfirm).not.toHaveBeenCalled();
    });
    it('shows the error inside the dialog when the action fails', async () => {
        render(<ConfirmButton label="Delete lead" title="Delete?" body="x" onConfirm={() => Promise.reject(new Error('Server said no'))} />);
        await userEvent.click(screen.getByRole('button', { name: 'Delete lead' }));
        await userEvent.click(screen.getByRole('button', { name: 'Delete' }));
        expect(await screen.findByRole('alert')).toHaveTextContent('Server said no');
    });
});
