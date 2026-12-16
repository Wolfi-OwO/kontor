import { config } from '../config/index.ts';
import { pool } from '../database/connection.ts';
import { gfetch, status, type Fetcher } from '../lib/google.ts';
import { ApiError } from '../lib/types.ts';

type Block<T> = { ok: true; data: T } | { ok: false; error: string };
const wrap = async <T>(fn: () => Promise<T>): Promise<Block<T>> => { try { return { ok: true, data: await fn() }; } catch (e) { return { ok: false, error: (e as Error).message }; } };
const day = (d: Date) => d.toISOString().slice(0, 10);
const ago = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d; };

interface Ga4Row { dimensionValues: { value: string }[]; metricValues: { value: string }[] }

export async function ga4(propertyId: string, f: Fetcher = fetch) {
    const url = `https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(propertyId)}:runReport`;
    const range = [{ startDate: '28daysAgo', endDate: 'today' }];
    const [daily, pages, channels] = await Promise.all([
        gfetch<{ rows?: Ga4Row[] }>(url, { method: 'POST', body: { dateRanges: range, dimensions: [{ name: 'date' }], metrics: [{ name: 'sessions' }, { name: 'totalUsers' }, { name: 'keyEvents' }], orderBys: [{ dimension: { dimensionName: 'date' } }] } }, f),
        gfetch<{ rows?: Ga4Row[] }>(url, { method: 'POST', body: { dateRanges: range, dimensions: [{ name: 'pagePath' }], metrics: [{ name: 'screenPageViews' }], orderBys: [{ metric: { metricName: 'screenPageViews' }, desc: true }], limit: 8 } }, f),
        gfetch<{ rows?: Ga4Row[] }>(url, { method: 'POST', body: { dateRanges: range, dimensions: [{ name: 'sessionDefaultChannelGroup' }], metrics: [{ name: 'sessions' }], orderBys: [{ metric: { metricName: 'sessions' }, desc: true }], limit: 6 } }, f),
    ]);
    const series = (daily.rows ?? []).map((r) => ({ date: r.dimensionValues[0]!.value, sessions: Number(r.metricValues[0]!.value), users: Number(r.metricValues[1]!.value), keyEvents: Number(r.metricValues[2]!.value) }));
    return {
        series, totals: { sessions: series.reduce((s, x) => s + x.sessions, 0), users: series.reduce((s, x) => s + x.users, 0), keyEvents: series.reduce((s, x) => s + x.keyEvents, 0) },
        pages: (pages.rows ?? []).map((r) => ({ path: r.dimensionValues[0]!.value, views: Number(r.metricValues[0]!.value) })),
        channels: (channels.rows ?? []).map((r) => ({ channel: r.dimensionValues[0]!.value, sessions: Number(r.metricValues[0]!.value) })),
    };
}

interface ScRow { keys: string[]; clicks: number; impressions: number; ctr: number; position: number }

/** Search Console data lags two to three days, so the window ends three days ago. */
export async function searchConsole(site: string, f: Fetcher = fetch) {
    const url = `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}/searchAnalytics/query`;
    const win = { startDate: day(ago(31)), endDate: day(ago(3)) };
    const q = (dimensions: string[], rowLimit: number) => gfetch<{ rows?: ScRow[] }>(url, { method: 'POST', body: { ...win, dimensions, rowLimit } }, f);
    const [daily, queries, pages] = await Promise.all([q(['date'], 60), q(['query'], 10), q(['page'], 8)]);
    const d = daily.rows ?? [];
    const clicks = d.reduce((s, r) => s + r.clicks, 0), impressions = d.reduce((s, r) => s + r.impressions, 0);
    return {
        window: win, series: d.map((r) => ({ date: r.keys[0]!, clicks: r.clicks, impressions: r.impressions })),
        totals: { clicks, impressions, ctr: impressions ? clicks / impressions : 0, position: d.length ? d.reduce((s, r) => s + r.position, 0) / d.length : 0 },
        queries: (queries.rows ?? []).map((r) => ({ query: r.keys[0]!, clicks: r.clicks, impressions: r.impressions, position: r.position })),
        pages: (pages.rows ?? []).map((r) => ({ page: r.keys[0]!, clicks: r.clicks, impressions: r.impressions })),
    };
}

interface AdsRow { campaign: { name: string; status: string }; metrics: { impressions?: string; clicks?: string; costMicros?: string; conversions?: number } }

/** Read-only GAQL over the last 30 days. This app never creates or edits campaigns. */
export async function ads(customerId: string, f: Fetcher = fetch) {
    if (!config.googleAdsDeveloperToken) throw new ApiError(503, 'GOOGLE_ADS_DEVELOPER_TOKEN is not set. The Ads API needs a developer token from your Google Ads manager account.');
    const id = customerId.replace(/\D/g, '');
    if (!id) throw new ApiError(400, 'Enter the Google Ads customer id');
    const out = await gfetch<{ results?: AdsRow[] }[]>(`https://googleads.googleapis.com/${config.googleAdsApiVersion}/customers/${id}/googleAds:searchStream`, {
        method: 'POST', headers: { 'developer-token': config.googleAdsDeveloperToken },
        body: { query: 'SELECT campaign.name, campaign.status, metrics.impressions, metrics.clicks, metrics.cost_micros, metrics.conversions FROM campaign WHERE segments.date DURING LAST_30_DAYS AND campaign.status != \'REMOVED\' ORDER BY metrics.cost_micros DESC' },
    }, f);
    const campaigns = out.flatMap((c) => c.results ?? []).map((r) => {
        const cost = Number(r.metrics.costMicros ?? 0) / 1e6, clicks = Number(r.metrics.clicks ?? 0), conv = r.metrics.conversions ?? 0;
        return { name: r.campaign.name, status: r.campaign.status, impressions: Number(r.metrics.impressions ?? 0), clicks, cost, conversions: conv, cpc: clicks ? cost / clicks : 0, cpa: conv ? cost / conv : null };
    });
    return { campaigns, totals: { cost: campaigns.reduce((s, c) => s + c.cost, 0), clicks: campaigns.reduce((s, c) => s + c.clicks, 0), conversions: campaigns.reduce((s, c) => s + c.conversions, 0) } };
}

/** What can be shown without Google (lead sources, SEO score trend) plus each connected Google block, failing independently. */
export async function overview() {
    const s = await status();
    const [sources, seo] = await Promise.all([
        pool.query("SELECT source, count(*)::int AS n FROM leads GROUP BY source ORDER BY n DESC"),
        pool.query('SELECT url, score, measured_at FROM seo_audits ORDER BY measured_at DESC LIMIT 12'),
    ]);
    const cfg = s.config;
    return {
        status: s,
        local: { sources: sources.rows, seo: seo.rows.reverse() },
        ga4: s.connected && cfg.ga4PropertyId ? await wrap(() => ga4(cfg.ga4PropertyId!)) : null,
        search: s.connected && cfg.searchConsoleSite ? await wrap(() => searchConsole(cfg.searchConsoleSite!)) : null,
    };
}

export async function adsOverview() {
    const s = await status();
    return { status: s, ads: s.connected && s.config.adsCustomerId ? await wrap(() => ads(s.config.adsCustomerId!)) : null };
}
