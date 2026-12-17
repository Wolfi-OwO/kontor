/** Usage: OWNER_EMAIL=me@example.com OWNER_PASSWORD='...' npm run create-owner -w @kontor/api */
import { disconnectDatabase } from '../src/database/connection.ts';
import { hashPassword } from '../src/lib/password.ts';
import { createUser, findUserByEmail } from '../src/repository/auth.repository.ts';

const email = process.env.OWNER_EMAIL;
const password = process.env.OWNER_PASSWORD;
if (!email || !password || password.length < 12) throw new Error('Set OWNER_EMAIL and OWNER_PASSWORD (12+ characters)');
if (await findUserByEmail(email)) console.log('owner already exists');
else console.log('created owner', await createUser(email, await hashPassword(password)));
await disconnectDatabase();
