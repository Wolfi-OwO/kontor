import { pool } from '../database/connection.ts';

export async function listInvoices(status?: string) {
    // "overdue" is derived from the due date, never stored, so it cannot go stale.
    return (await pool.query(`
      SELECT i.id, i.kind, i.status, i.number, i.issue_date, i.due_date, i.gross_cents, c.name AS company_name, i.company_id,
             COALESCE(p.paid,0)::bigint AS paid_cents,
             (i.kind='invoice' AND i.status IN ('issued','sent','partially_paid') AND i.due_date < current_date) AS overdue
        FROM invoices i JOIN companies c ON c.id = i.company_id
        LEFT JOIN (SELECT invoice_id, sum(amount_cents) paid FROM payments GROUP BY 1) p ON p.invoice_id = i.id
       ${status ? 'WHERE i.status = $1' : ''} ORDER BY i.created_at DESC LIMIT 300`, status ? [status] : [])).rows;
}

export async function getInvoice(id: string) {
    const inv = (await pool.query(`SELECT i.*, c.name AS company_name, o.number AS corrects_number FROM invoices i
        JOIN companies c ON c.id = i.company_id LEFT JOIN invoices o ON o.id = i.corrects_id WHERE i.id = $1`, [id])).rows[0];
    if (!inv) return undefined;
    const [lines, payments] = await Promise.all([
        pool.query('SELECT * FROM invoice_lines WHERE invoice_id = $1 ORDER BY position', [id]),
        pool.query(`SELECT p.*, r.number AS receipt_number FROM payments p LEFT JOIN receipts r ON r.payment_id = p.id WHERE p.invoice_id = $1 ORDER BY p.paid_on`, [id]),
    ]);
    return { ...inv, lines: lines.rows, payments: payments.rows };
}

export async function getReceiptData(paymentId: string) {
    return (await pool.query(`SELECT r.number, r.issued_at, p.paid_on, p.amount_cents, p.method, p.reference,
        i.number AS invoice_number, i.seller, i.recipient, i.gross_cents AS invoice_gross_cents
        FROM payments p JOIN receipts r ON r.payment_id = p.id JOIN invoices i ON i.id = p.invoice_id WHERE p.id = $1`, [paymentId])).rows[0];
}

export async function listPayments() {
    return (await pool.query(`SELECT p.*, i.number AS invoice_number, c.name AS company_name, r.number AS receipt_number
        FROM payments p JOIN invoices i ON i.id = p.invoice_id JOIN companies c ON c.id = i.company_id
        LEFT JOIN receipts r ON r.payment_id = p.id ORDER BY p.paid_on DESC LIMIT 300`)).rows;
}

export async function markSent(id: string) {
    const r = await pool.query("UPDATE invoices SET status='sent' WHERE id=$1 AND status='issued' RETURNING id", [id]);
    return r.rowCount === 1;
}
