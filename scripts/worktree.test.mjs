import assert from 'node:assert/strict';
import { test } from 'node:test';
import { choosePort, envValue, mergeEnv, projectName } from './worktree.mjs';

test('a project name is valid for Compose, differs by path and never names the main stack', () => {
  const name = projectName('/work/Fix Map_2.0');
  assert.match(name, /^spgs-wt-fix-map-2-0-[0-9a-f]{6}$/);
  assert.notEqual(projectName('/a/task'), projectName('/b/task'));
  assert.notEqual(projectName('/work/spgs'), 'spgs');
});

test('the first port that is neither reserved nor busy is chosen', async () => {
  assert.equal(await choosePort(new Set([3082]), async (port) => port !== 3083), 3084);
  await assert.rejects(
    choosePort(new Set(), async () => false),
    /No free port/,
  );
});

test('writing the stack values keeps other settings and replaces old ones', () => {
  const text = mergeEnv('# note\nSPGS_PORT=3080\nPOSTGRES_DB=mine\n', { SPGS_PORT: '3082' });
  assert.equal(text, '# note\nPOSTGRES_DB=mine\nSPGS_PORT=3082\n');
  assert.equal(envValue(text, 'SPGS_PORT'), '3082');
  assert.equal(envValue('', 'SPGS_PORT'), undefined);
});
