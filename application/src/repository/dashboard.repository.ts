import { pool } from '../database/connection.ts';

/** All figures are aggregates over real rows; an empty database yields zeros, never demo numbers. */
export async function kpis() {
    const { rows } = await pool.query(`
      SELECT
        (SELECT COALESCE(sum(amount_cents),0) FROM payments)::bigint                                   AS revenue_cents,
        (SELECT COALESCE(sum(amount_cents),0) FROM payments WHERE paid_on >= date_trunc('month', current_date))::bigint AS revenue_month_cents,
        (SELECT COALESCE(sum(i.gross_cents - COALESCE(p.paid,0)),0)
           FROM invoices i LEFT JOIN (SELECT invoice_id, sum(amount_cents) paid FROM payments GROUP BY 1) p ON p.invoice_id = i.id
          WHERE i.kind = 'invoice' AND i.status IN ('issued','sent','partially_paid'))::bigint         AS outstanding_cents,
        (SELECT count(*) FROM invoices WHERE kind='invoice' AND status='paid')::int                    AS paid_invoices,
        (SELECT count(*) FROM invoices WHERE kind='invoice' AND status IN ('issued','sent','partially_paid') AND due_date < current_date)::int AS overdue_invoices,
        (SELECT count(*) FROM proposals WHERE status IN ('approved','sent'))::int                      AS open_proposals,
        (SELECT count(*) FROM leads WHERE created_at > now() - interval '30 days')::int                AS new_leads_30d,
        (SELECT count(*) FROM leads WHERE stage NOT IN ('discovered','lost') AND COALESCE(score_override, score, 0) >= 60)::int AS qualified_leads,
        (SELECT count(*) FROM projects WHERE status IN ('planned','in_progress','waiting_for_customer','review'))::int AS active_projects,
        (SELECT count(*) FROM projects WHERE status='completed')::int                                  AS completed_projects,
        (SELECT COALESCE(avg(agreed_net_cents),0) FROM projects WHERE status <> 'cancelled')::bigint    AS avg_project_cents,
        (SELECT count(*) FILTER (WHERE stage='won') FROM leads)::int                                    AS won,
        (SELECT count(*) FILTER (WHERE stage IN ('won','lost')) FROM leads)::int                        AS closed
    `);
    const k = rows[0];
    return {
        revenueCents: Number(k.revenue_cents),
        revenueMonthCents: Number(k.revenue_month_cents),
        outstandingCents: Number(k.outstanding_cents),
        paidInvoices: k.paid_invoices,
        overdueInvoices: k.overdue_invoices,
        openProposals: k.open_proposals,
        newLeads30d: k.new_leads_30d,
        qualifiedLeads: k.qualified_leads,
        activeProjects: k.active_projects,
        completedProjects: k.completed_projects,
        avgProjectCents: Math.round(Number(k.avg_project_cents)),
        conversionRate: k.closed ? k.won / k.closed : null, // null = nothing closed yet, not 0 %
        wonLeads: k.won,
        closedLeads: k.closed,
    };
}

export async function revenueByMonth() {
    return (await pool.query(`
      SELECT to_char(date_trunc('month', paid_on),'YYYY-MM') AS month, sum(amount_cents)::bigint AS cents
        FROM payments WHERE paid_on > current_date - interval '12 months' GROUP BY 1 ORDER BY 1`)).rows
        .map((r) => ({ month: r.month as string, cents: Number(r.cents) }));
}

export async function pipelineCounts() {
    return (await pool.query('SELECT stage, count(*)::int AS count FROM leads GROUP BY stage')).rows as { stage: string; count: number }[];
}

export async function leadSources() {
    return (await pool.query('SELECT source, count(*)::int AS count FROM leads GROUP BY source ORDER BY count DESC')).rows as { source: string; count: number }[];
}

export async function dueTasks() {
    return (await pool.query(`
      SELECT id, title, due_at, priority FROM tasks WHERE done_at IS NULL AND due_at IS NOT NULL
      ORDER BY due_at LIMIT 10`)).rows;
}
