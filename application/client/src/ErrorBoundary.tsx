import { Component, type ReactNode } from 'react';
import { t } from './i18n.ts';

/** A page that throws while rendering should not blank the whole app; the sidebar stays and the owner can go elsewhere or retry. */
export class ErrorBoundary extends Component<{ children: ReactNode; resetKey: string }, { failed: boolean }> {
    state = { failed: false };
    static getDerivedStateFromError() { return { failed: true }; }
    componentDidUpdate(prev: { resetKey: string }) { if (prev.resetKey !== this.props.resetKey && this.state.failed) this.setState({ failed: false }); }
    componentDidCatch(error: Error) { console.error('Page crashed:', error); }
    render() {
        if (!this.state.failed) return this.props.children;
        return (
            <div className="crash" role="alert">
                <h1>{t('This page could not be shown')}</h1>
                <p>{t('Something went wrong while drawing it. Your data is not affected.')}</p>
                <p><button className="btn primary" type="button" onClick={() => location.reload()}>{t('Reload the page')}</button></p>
            </div>
        );
    }
}
