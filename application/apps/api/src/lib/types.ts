import type { QueryResult, QueryResultRow } from 'pg';

export interface Queryable {
    query<R extends QueryResultRow = QueryResultRow>(text: string, values?: unknown[]): Promise<QueryResult<R>>;
}

export class ApiError extends Error {
    constructor(public status: number, message: string) {
        super(message);
    }
}
