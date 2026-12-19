import { Link } from 'react-router-dom';
import { Footer } from '../Footer.tsx';
import { Mark } from '../ui.tsx';
import { t } from '../i18n.ts';

/** Public pages: reachable without signing in, as the Impressum must be. Drafts of facts about what the app does today, not legal advice. */
function Shell({ title, updated, children }: { title: string; updated: string; children: React.ReactNode }) {
    return (
        <div className="legal-wrap">
            <header className="legal-head"><Link to="/" className="brand"><Mark />Kontor</Link><Link to="/" className="btn">{t('Back to the app')}</Link></header>
            <main className="legal">
                <h1>{title}</h1>
                <p className="muted small">{t('Last reviewed {date}. Compliance draft, not legal advice, not reviewed by a Rechtsanwalt.', { date: updated })}</p>
                {children}
            </main>
            <Footer />
        </div>
    );
}

export function Impressum() {
    return (
        <Shell title="Impressum" updated="2026-12-16">
            <p className="muted">Information pursuant to § 5 ECG and § 25 MedienG.</p>
            <h2>Diensteanbieter</h2>
            <p>Phillip Kofler<br />Software Developer | Fullstack Developer<br />Oberrainer Straße 53b<br />9586 Fürnitz<br />Kärnten, Österreich</p>
            <p>E-Mail: <a href="mailto:KoflerPhillip@outlook.com">KoflerPhillip@outlook.com</a></p>
            <h2>Unternehmensangaben</h2>
            <ul>
                <li>Rechtsform: Einzelperson, keine eingetragene Gesellschaft. Keine Firmenbuchnummer.</li>
                <li>UID-Nummer: none.</li>
                <li>Tätigkeit: software development.</li>
            </ul>
            <h2>Zweck des Angebots</h2>
            <p>Kontor is a private back office for the operator: leads, proposals, projects and invoices. A read-only demo with fictional data is open to everyone; apart from that it is not offered to the public and has no public registration; sign-in is limited to the operator&rsquo;s own accounts.</p>
            <h2>Domain und Hosting</h2>
            <p><code>kontor.woofi-developments.at</code>, registrar GoDaddy. Hosted on a Contabo VPS.</p>
            <h2>Aufsichtsbehörde Datenschutz</h2>
            <p>Österreichische Datenschutzbehörde, Barichgasse 40–42, 1030 Wien, <a href="https://www.dsb.gv.at">www.dsb.gv.at</a></p>
            <h2>Streitbeilegung</h2>
            <p>Kontor concludes no consumer contract and sells nothing. The EU online dispute resolution platform (<a href="https://ec.europa.eu/consumers/odr/">ec.europa.eu/consumers/odr</a>) is named for completeness.</p>
        </Shell>
    );
}

export function Privacy() {
    return (
        <Shell title="Privacy Policy" updated="2026-12-16">
            <p className="muted">This page states what the system does today. If its shape changes, the page changes first.</p>
            <h2>1. Controller</h2>
            <p>Phillip Kofler, Oberrainer Straße 53b, 9586 Fürnitz, Austria, <a href="mailto:KoflerPhillip@outlook.com">KoflerPhillip@outlook.com</a>, operates Kontor and is the controller under Art 4(7) GDPR. Kontor has one user, the operator; nobody else can register.</p>
            <h2>2. Whose data, and why</h2>
            <h3>The operator (sign-in)</h3>
            <p>E-mail address, a password hash (Argon2id) or the stable account id and verified e-mail of the Google, Microsoft or GitHub account used to sign in, and session records (creation and expiry time, user agent). Basis: Art 6(1)(b) and (f), to run the sign-in the operator asked for.</p>
            <h3>Businesses and contact persons (leads, proposals, invoices)</h3>
            <p>Kontor stores business names, postal addresses, phone numbers, website addresses and, for customers, invoice data. For sole traders this is personal data. Where a business is not yet a customer, the basis is Art 6(1)(f) (legitimate interest in finding customers) with these safeguards:</p>
            <ul>
                <li>Only data the business itself published is stored, each record with its source and the date it was retrieved.</li>
                <li>Contact is by post first. E-mail or telephone advertising is not sent without prior consent (§ 174 TKG 2021).</li>
                <li>Anyone can ask for access, correction or deletion, or object at any time (Art 15 to 21), through the contact address above. A deleted lead is removed with its notes and findings.</li>
                <li>Customer records and invoices are kept for the period tax law requires (§ 132 BAO, seven years) and are not deleted earlier.</li>
            </ul>
            <h2>3. Cookies and local storage</h2>
            <p>Strictly necessary only, so no consent banner is needed: a session cookie, a CSRF token and a short-lived cookie that protects the Google, Microsoft or GitHub sign-in against forgery. The browser also keeps the chosen light or dark theme and colour scheme in local storage. There are no analytics, no advertising, no tracking and no third-party fonts or scripts; everything is served from this domain.</p>
            <h2>4. Recipients</h2>
            <ul>
                <li><strong>Hosting:</strong> Contabo VPS (Contabo GmbH) holds the database and the application.</li>
                <li><strong>Sign-in providers:</strong> if the operator signs in with Google, Microsoft or GitHub, that provider learns that a sign-in to Kontor happened and returns the account id and verified e-mail. Their own privacy policies apply to that step; each provider is the operator&rsquo;s own account, chosen by the operator.</li>
                <li><strong>Public data sources:</strong> lead research queries OpenStreetMap and public websites; no personal data of leads is sent anywhere.</li>
                <li>No data is sold or passed on, and no automated decision-making takes place.</li>
            </ul>
            <h2>5. Feedback</h2>
            <p>The Feedback link sends a yes or no and a free-text reason you type. Nothing else is stored: no e-mail, no name, no IP address and no account. The rate limit that stops abuse keeps the address in memory only. Please do not type personal data into the reason; if you do, write to the contact address above and it will be deleted.</p>
            <h2>6. Logs and storage</h2>
            <p>Server logs hold the request line, status and a correlation id; no request bodies and no passwords. They rotate automatically. Backups of the database stay under the operator&rsquo;s control.</p>
            <h2>7. Your rights</h2>
            <p>Access, rectification, erasure, restriction, portability and objection (Art 15 to 21 GDPR). Contact the address in section 1. You may complain to the Österreichische Datenschutzbehörde, Barichgasse 40–42, 1030 Wien, <a href="https://www.dsb.gv.at">www.dsb.gv.at</a>.</p>
        </Shell>
    );
}
