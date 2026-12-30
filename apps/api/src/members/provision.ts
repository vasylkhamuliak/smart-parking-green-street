import { Database } from '../database.ts';
import { readId } from '../envelope.ts';
import { credentials, hashPassword } from './credentials.ts';

// The password is read from stdin so it never appears in arguments or shell history.
// With --admin the account becomes an application administrator. An existing one is promoted and keeps its password.
const args = process.argv.slice(2);
const appAdmin = args[0] === '--admin';
const [username, ...yardIds] = appAdmin ? args.slice(1) : args;
const rights = { yardAccess: 'APPROVED' as const, ...(appAdmin && { isAdmin: true }) };
const input: Buffer[] = [];
for await (const chunk of process.stdin) input.push(chunk);
const database = new Database();
try {
  if (appAdmin && !yardIds.length && (await promote())) {
    process.stdout.write('Account promoted.\n');
  } else {
    await create();
    process.stdout.write('Account created.\n');
  }
} catch {
  process.stderr.write('Provisioning failed. Check the account credentials, yard IDs and database connection.\n');
  process.exitCode = 1;
} finally {
  await database.onModuleDestroy();
}

async function promote(): Promise<boolean> {
  const { count } = await database.client.user.updateMany({ where: { username: username ?? '' }, data: rights });
  return count === 1;
}

async function create(): Promise<void> {
  const account = credentials(
    username,
    Buffer.concat(input)
      .toString('utf8')
      .replace(/\r?\n$/, ''),
  );
  const ids = [...new Set(yardIds.map(readId))];
  const passwordHash = await hashPassword(account.password);
  await database.client.$transaction(async (tx) => {
    const user = await tx.user.create({ data: { username: account.username, passwordHash, ...rights } });
    for (const yardId of ids) {
      await tx.membership.create({ data: { yardId, userId: user.id, role: 'ADMIN' } });
    }
  });
}
