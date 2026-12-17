import { Component, type ReactNode } from 'react';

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
                <h1>This page could not be shown</h1>
                <p>Something went wrong while drawing it. Your data is not affected.</p>
                <p><button className="btn primary" type="button" onClick={() => location.reload()}>Reload the page</button></p>
            </div>
        );
    }
}
