import { beforeAll, describe, expect, it } from 'vitest';
import { resetDatabase } from '../common.ts';
import { exportCsv, importCsv, parseCsv } from '../../src/services/csv.service.ts';

beforeAll(resetDatabase);

describe('csv', () => {
    it('reads quotes, doubled quotes, semicolons and CRLF', () => {
        expect(parseCsv('a;b\r\n"x;y";"say ""hi"""\r\n')).toEqual([['a', 'b'], ['x;y', 'say "hi"']]);
        expect(parseCsv('a,b\n1,"two\nlines"')).toEqual([['a', 'b'], ['1', 'two\nlines']]);
    });
    it('imports new leads, skips duplicates and reports bad rows', async () => {
        const csv = 'name,city,email,street,postal_code\nBäckerei Eins,Villach,,Hauptplatz 1,9500\nbäckerei eins,villach,,,\nKaputt,Villach,not-an-email,,\n';
        const r = await importCsv({ csv }, 'x');
        expect(r.added).toBe(1); expect(r.duplicates).toBe(1); expect(r.invalid).toHaveLength(1);
        expect(r.invalid[0]!.row).toBe(4);
        const again = await importCsv({ csv }, 'x');
        expect(again.added).toBe(0); expect(again.duplicates).toBe(2);
    });
    it('rejects a file without a name column', async () => {
        await expect(importCsv({ csv: 'foo,bar\n1,2' }, 'x')).rejects.toMatchObject({ status: 422 });
    });
    it('neutralises spreadsheet formulas on export and round-trips on import', async () => {
        await importCsv({ csv: 'name,city\n=HYPERLINK("http://x"),Graz' }, 'x');
        const out = await exportCsv();
        expect(out).toContain("'=HYPERLINK");
        expect(out.split('\n')[0]).toBe('name,industry,street,postal_code,city,website,email,phone,stage,source,created');
        const again = await importCsv({ csv: out }, 'x');
        expect(again.added).toBe(0);
    });
});
