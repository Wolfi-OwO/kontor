/**
 * Which mail a report item is about. The link is no identity: two runs write different links for one mail
 * (an Outlook id changes when the mail is filed away), so the overview showed it once per run and forgot
 * that it had been ticked off.
 */
export interface MailItem { section: string; title: string; url?: string; externalId?: string }

const TITLE = /^(NEEDS YOU|DRAFT|ANSWERED) · (.+)$/;
/** `gmail:<threadId>@<ISO time of the newest received message>`, the same for `outlook:<conversationId>`. */
const THREAD = /^((?:gmail|outlook):[^@\s]+)@(\S+)$/;

/** Same sender and subject is the same matter. Remarks in brackets such as "(your Gmail)" vary between runs. */
const topic = (subject: string) => subject.replace(/\([^)]*\)/g, ' ').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export function mail(i: MailItem) {
    const found = i.section === 'email' ? TITLE.exec(i.title) : null;
    if (!found) return null;
    const thread = THREAD.exec(i.externalId ?? '');
    const received = thread ? Date.parse(thread[2]!) || 0 : 0;
    // Newest received message counts, so the names that identify the matter carry no time.
    const names = [`mail:${topic(found[2]!)}`, ...(thread ? [`mail:${thread[1]}`] : [])];
    // Marks saved before this rule used the link, the message id or the whole title.
    const aliases = [...names, ...[i.url, i.externalId, i.title].filter(Boolean).map((v) => `mail:${v}`)];
    return { answered: found[1] === 'ANSWERED', subject: found[2]!, names, aliases, received };
}

/**
 * Drops mail items the owner has already been told about or has ticked off, unless a newer message arrived.
 * The runs are asked not to send them, but a model that is asked is not a model that is prevented.
 */
export function withoutRepeats<T extends MailItem>(
    items: T[],
    earlier: { items: MailItem[]; created_at: Date | string }[],
    marks: { key: string; handled_at: Date | string }[],
): T[] {
    // One entry per name, separately for open and answered: "answered" must still be able to close an open one.
    const told = new Map<string, number>();
    const tell = (m: NonNullable<ReturnType<typeof mail>>, when: number) => {
        for (const n of m.names) told.set(`${m.answered}|${n}`, Math.max(when, told.get(`${m.answered}|${n}`) ?? 0));
    };
    for (const r of earlier) {
        for (const i of r.items) {
            const m = mail(i);
            if (m) tell(m, m.received || new Date(r.created_at).getTime());
        }
    }
    const ticked = new Map(marks.map((m) => [m.key, new Date(m.handled_at).getTime()]));
    return items.filter((i) => {
        const m = mail(i);
        if (!m) return true;
        const known = [
            ...m.names.map((n) => told.get(`${m.answered}|${n}`)),
            ...(m.answered ? [] : m.aliases.map((a) => ticked.get(a))),
        ].filter((v) => v !== undefined);
        if (known.length && m.received <= Math.max(...known)) return false;
        tell(m, m.received || Date.now());
        return true;
    });
}
