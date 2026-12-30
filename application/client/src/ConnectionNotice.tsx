import { useEffect, useState } from 'react';
import { api, DEMO } from './api.ts';
import { t } from './i18n.ts';

/** Says when the server cannot be reached, and when the running tab is older than the server's build. */
export function ConnectionNotice() {
    const [down, setDown] = useState(!navigator.onLine);
    const [stale, setStale] = useState(false);
    useEffect(() => {
        const lost = () => setDown(true);
        const back = () => setDown(false);
        let loaded = '';
        const check = () => {
            if (DEMO || document.visibilityState !== 'visible') return;
            api<{ version: string; revision: string }>('/version').then((v) => {
                const now = `${v.version} ${v.revision}`;
                if (loaded && loaded !== now) setStale(true);
                loaded ||= now;
            }, () => {});
        };
        const events = [['offline', lost], ['online', back], ['api-unreachable', lost], ['api-reachable', back]] as const;
        events.forEach(([name, fn]) => addEventListener(name, fn));
        document.addEventListener('visibilitychange', check);
        check();
        return () => { events.forEach(([name, fn]) => removeEventListener(name, fn)); document.removeEventListener('visibilitychange', check); };
    }, []);

    if (!down && !stale) return null;
    return (
        <div className="connection" role="status">
            <span>{down ? t('The server cannot be reached.') : t('A new version is ready.')}</span>
            <button type="button" className="btn" onClick={() => location.reload()}>{down ? t('Try again') : t('Reload')}</button>
        </div>
    );
}
