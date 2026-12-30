// Local security scanners without a model. Writes a short summary and full SARIF files to security-report/.
// Usage: node scripts/security-scan.mjs [checkout]
import { execFile, execFileSync } from 'node:child_process';
import { cpSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

// Pinned by digest, because a tag can be moved.
const SEMGREP = 'semgrep/semgrep:1.190.0@sha256:7addb2e70ff1a67e571b3b5ace219c6148b3cb0ba533008a6e1cf5d6ef164402';
const GITLEAKS = 'zricethezav/gitleaks:v8.30.1@sha256:c00b6bd0aeb3071cbcb79009cb16a60dd9e0a7c60e2be9ab65d25e6bc8abbb7f';
const RULES = ['p/typescript', 'p/react', 'p/nodejs', 'p/owasp-top-ten', 'p/dockerfile', 'p/github-actions'];

const root = resolve(process.argv[2] ?? '.');
const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' }).trim();
const report = resolve(import.meta.dirname, '../security-report');
// Keep reports private even on machines with a permissive default umask.
process.umask(0o077);
const source = mkdtempSync(join(tmpdir(), 'spgs-scan-'));

/** Exit 1 may mean findings; every other failure invalidates even a readable report. */
const run = (command, args) =>
  new Promise((done, reject) =>
    execFile(command, args, { cwd: root, maxBuffer: 2 ** 28, timeout: 10 * 60 * 1000 }, (error, stdout, stderr) => {
      if (error && (error.code !== 1 || error.killed || error.signal)) {
        reject(new Error(stderr || error.message));
      } else {
        done({ stdout, stderr });
      }
    }),
  );
const docker = (...args) => run('docker', ['run', '--rm', ...args]);

const fromSarif = (file) => {
  const { runs } = JSON.parse(readFileSync(join(report, file), 'utf8'));
  if (!Array.isArray(runs) || !runs.length) throw new Error('Missing SARIF runs');
  return runs.flatMap(({ results, tool, invocations }) => {
    if (!Array.isArray(results) || invocations?.some((invocation) => invocation.executionSuccessful === false)) {
      throw new Error('Incomplete SARIF scan');
    }
    const rules = new Map((tool.driver.rules ?? []).map((rule) => [rule.id, rule]));
    const findings = results.map(({ ruleId, level, message, locations }) => {
      const location = locations?.[0]?.physicalLocation;
      return {
        level: level ?? rules.get(ruleId)?.defaultConfiguration?.level ?? 'warning',
        rule: ruleId,
        place: location
          ? `${location.artifactLocation.uri.replace(/^\/src\//, '')}:${location.region?.startLine ?? 1}`
          : '(repository)',
        text: message.text,
      };
    });
    const gaps = (invocations ?? []).flatMap((invocation) =>
      (invocation.toolExecutionNotifications ?? []).map(({ descriptor, level, message }) => ({
        level: level ?? 'warning',
        rule: `scan-coverage:${descriptor?.id ?? 'notification'}`,
        place: '(scan coverage)',
        text: message.text,
      })),
    );
    return [...findings, ...gaps];
  });
};

async function semgrep() {
  await docker(
    ...['-v', `${source}:/src:ro`, '-v', `${report}:/report`, '-w', '/src', SEMGREP, 'semgrep', 'scan'],
    ...RULES.map((rule) => `--config=${rule}`),
    // Rules are downloaded, but nothing about the code is sent.
    ...['--metrics=off', '--disable-version-check', '--no-git-ignore', '--sarif', '--output=/report/semgrep.sarif'],
  );
  return fromSarif('semgrep.sarif');
}

/** Reads this branch's history; a secret deleted later still needs review. */
async function gitleaks() {
  const history = resolve(root, git('rev-parse', '--git-common-dir'));
  const { stderr } = await docker(
    ...['--network=none', '-v', `${history}:/repo/.git:ro`, '-v', `${report}:/report`],
    ...['-e', 'GIT_CONFIG_COUNT=1', '-e', 'GIT_CONFIG_KEY_0=safe.directory', '-e', 'GIT_CONFIG_VALUE_0=*'],
    ...[
      GITLEAKS,
      'git',
      '/repo',
      `--log-opts=${git('rev-parse', 'HEAD')}`,
      '--redact',
      '--no-banner',
      '--report-format=sarif',
      '--report-path=/report/gitleaks.sarif',
    ],
  );
  // An unreadable repository also gives an empty report.
  if (!/[1-9]\d* commits scanned/.test(stderr)) throw new Error(stderr);
  return fromSarif('gitleaks.sarif');
}

const audit = (folder) => async () => {
  const { stdout, stderr } = await run('npm', ['audit', '--json', '--prefix', join(source, folder)]);
  writeFileSync(join(report, folder === '.' ? 'npm-application.json' : 'npm-lint.json'), stdout);
  const { vulnerabilities, error } = JSON.parse(stdout || '{}');
  if (error || !vulnerabilities) throw new Error(stdout || stderr);
  return Object.values(vulnerabilities).map(({ name, severity, range }) => ({
    level: ['high', 'critical'].includes(severity) ? 'error' : 'warning',
    rule: `npm-${severity}`,
    place: join(folder, 'package-lock.json'),
    text: `${name} ${range}`,
  }));
};

const scanners = {
  'Semgrep, code': semgrep,
  'Gitleaks, branch history': gitleaks,
  'npm audit, application': audit('.'),
  'npm audit, tools/lint': audit('tools/lint'),
};

let failed = false;
try {
  rmSync(report, { recursive: true, force: true });
  mkdirSync(report);
  // Only tracked files; deny private paths even if accidentally tracked. No symlink ancestors.
  const files = execFileSync('git', ['-C', root, 'ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean);
  for (const file of files) {
    const parts = file.split('/');
    if (parts.includes('private-yard') || parts.some((part) => part === '.env' || part.startsWith('.env.'))) continue;
    if (
      parts.some((_, index) =>
        lstatSync(join(root, ...parts.slice(0, index + 1)), { throwIfNoEntry: false })?.isSymbolicLink(),
      )
    )
      continue;
    // Links are skipped: they could lead outside the tracked files.
    if (!lstatSync(join(root, file), { throwIfNoEntry: false })?.isFile()) continue;
    mkdirSync(dirname(join(source, file)), { recursive: true });
    cpSync(join(root, file), join(source, file));
  }
  const sections = await Promise.all(
    Object.entries(scanners).map(async ([name, scan]) => {
      try {
        const order = ['error', 'warning', 'note'];
        const found = (await scan()).sort((a, b) => order.indexOf(a.level) - order.indexOf(b.level));
        console.log(`${name}: ${found.length} findings`);
        const lines = found.map(({ level, rule, place, text }) => {
          const short = text.replace(/\s+/g, ' ').slice(0, 160);
          return `- ${level} \`${rule}\` ${place}: ${short}`;
        });
        return [`## ${name}: ${found.length}`, ...lines].join('\n');
      } catch (error) {
        failed = true;
        console.log(`${name}: FAILED (details in local report)`);
        return `## ${name}: FAILED\n${String(error.message).trim().slice(-600)}`;
      }
    }),
  );
  const dirty = git('status', '--porcelain', '--untracked-files=no') ? ' with uncommitted changes' : '';
  const title = `# Local scanners, ${git('rev-parse', '--short', 'HEAD')}${dirty}`;
  const summary = [title, ...sections].join('\n\n') + '\n';
  writeFileSync(join(report, 'summary.md'), summary);
  console.log(`Private report: ${join(report, 'summary.md')}`);
} finally {
  rmSync(source, { recursive: true, force: true });
}
// Findings need a person or a model to confirm them, so only a broken scanner is an error.
process.exitCode = failed ? 1 : 0;
