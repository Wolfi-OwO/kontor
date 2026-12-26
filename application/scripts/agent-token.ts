/** Usage: agent-token.ts create <name> <scope,scope> | revoke <name>. The token is printed once and never stored. */
import { disconnectDatabase } from '../src/database/connection.ts';
import * as repo from '../src/repository/agent.repository.ts';
import { SCOPES } from '../src/services/agent.service.ts';

const [cmd, name, list = ''] = process.argv.slice(2);
const scopes = list.split(',').filter(Boolean);
if (cmd === 'create' && name && scopes.length && scopes.every((s) => (SCOPES as readonly string[]).includes(s))) {
    console.log(await repo.createToken(name, scopes));
} else if (cmd === 'revoke' && name) {
    console.log(`revoked ${await repo.revokeToken(name)}`);
} else {
    console.error(`usage: agent-token.ts create <name> <${SCOPES.join(',')}> | revoke <name>`);
    process.exitCode = 1;
}
await disconnectDatabase();
