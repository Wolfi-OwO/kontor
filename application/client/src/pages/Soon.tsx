import { t } from '../i18n.ts';
/** Every page in the menu exists, so this is only the fallback for an address that does not. */
export function Soon() {
    return (
        <>
            <div className="top"><div><h1>{t('Page not found')}</h1><p className="sub">{t('This page does not exist.')}</p></div></div>
            <p className="muted">{t('Use the menu, or press Ctrl K.')}</p>
        </>
    );
}
