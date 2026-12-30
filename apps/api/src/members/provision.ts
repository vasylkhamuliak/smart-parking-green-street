import { Database } from '../database.ts';
import { readId } from '../envelope.ts';
import { credentials, hashPassword } from './credentials.ts';

// The password is read from stdin so it never appears in arguments or shell history.
const [, , username, ...yardIds] = process.argv;
const input: Buffer[] = [];
for await (const chunk of process.stdin) input.push(chunk);
const database = new Database();
try {
  const account = credentials(
    username,
    Buffer.concat(input)
      .toString('utf8')
      .replace(/\r?\n$/, ''),
  );
  const ids = [...new Set(yardIds.map(readId))];
  const passwordHash = await hashPassword(account.password);
  await database.client.$transaction(async (tx) => {
    const user = await tx.user.create({ data: { username: account.username, passwordHash } });
    for (const yardId of ids) {
      await tx.membership.create({ data: { yardId, userId: user.id, role: 'ADMIN' } });
    }
  });
  process.stdout.write('Account created.\n');
} catch {
  process.stderr.write('Provisioning failed. Check the account credentials, yard IDs and database connection.\n');
  process.exitCode = 1;
} finally {
  await database.onModuleDestroy();
}
