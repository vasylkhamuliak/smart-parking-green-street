// Local security scanners without a model. Writes a short summary and full SARIF files to security-report/.
// Usage: node scripts/security-scan.mjs [checkout]
import { execFile, execFileSync } from 'node:child_process';
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

// Pinned by digest, because a tag can be moved.
const SEMGREP = 'semgrep/semgrep:1.190.0@sha256:7addb2e70ff1a67e571b3b5ace219c6148b3cb0ba533008a6e1cf5d6ef164402';
const GITLEAKS = 'zricethezav/gitleaks:v8.30.1@sha256:c00b6bd0aeb3071cbcb79009cb16a60dd9e0a7c60e2be9ab65d25e6bc8abbb7f';
const RULES = ['p/typescript', 'p/react', 'p/nodejs', 'p/owasp-top-ten', 'p/dockerfile', 'p/github-actions'];

const root = resolve(process.argv[2] ?? '.');
const git = (...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' }).trim();
const report = resolve(import.meta.dirname, '../security-report');
const source = mkdtempSync(join(tmpdir(), 'spgs-scan-'));

/** Scanners use exit codes for findings, so success means a readable report. */
const run = (command, args) =>
  new Promise((done) =>
    execFile(command, args, { cwd: root, maxBuffer: 2 ** 28 }, (error, stdout, stderr) =>
      done({ stdout, stderr: stderr || String(error ?? '') }),
    ),
  );
const docker = (...args) => run('docker', ['run', '--rm', ...args]);

const fromSarif = (file) => {
  const [{ results, tool }] = JSON.parse(readFileSync(join(report, file), 'utf8')).runs;
  const rules = new Map((tool.driver.rules ?? []).map((rule) => [rule.id, rule]));
  return results.map(({ ruleId, level, message, locations }) => {
    const { artifactLocation, region } = locations[0].physicalLocation;
    return {
      level: level ?? rules.get(ruleId)?.defaultConfiguration?.level ?? 'warning',
      rule: ruleId.split('.').at(-1),
      place: `${artifactLocation.uri.replace(/^\/src\//, '')}:${region.startLine}`,
      text: message.text,
    };
  });
};

async function semgrep() {
  const { stderr } = await docker(
    ...['-v', `${source}:/src:ro`, '-v', `${report}:/report`, '-w', '/src', SEMGREP, 'semgrep', 'scan'],
    ...RULES.map((rule) => `--config=${rule}`),
    // Rules are downloaded, but nothing about the code is sent.
    ...[
      '--metrics=off',
      '--disable-version-check',
      '--no-git-ignore',
      '--quiet',
      '--sarif',
      '--output=/report/semgrep.sarif',
    ],
  );
  if (!existsSync(join(report, 'semgrep.sarif'))) throw new Error(stderr);
  return fromSarif('semgrep.sarif');
}

/** Reads the whole history, because a secret deleted later is still public. */
async function gitleaks() {
  const history = resolve(root, git('rev-parse', '--git-common-dir'));
  const { stderr } = await docker(
    ...['--network=none', '-v', `${history}:/repo/.git:ro`, '-v', `${report}:/report`],
    ...['-e', 'GIT_CONFIG_COUNT=1', '-e', 'GIT_CONFIG_KEY_0=safe.directory', '-e', 'GIT_CONFIG_VALUE_0=*'],
    ...[
      GITLEAKS,
      'git',
      '/repo',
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
  const { vulnerabilities } = JSON.parse(stdout || '{}');
  if (!vulnerabilities) throw new Error(stdout || stderr);
  return Object.values(vulnerabilities).map(({ name, severity, range }) => ({
    level: ['high', 'critical'].includes(severity) ? 'error' : 'warning',
    rule: `npm-${severity}`,
    place: join(folder, 'package-lock.json'),
    text: `${name} ${range}`,
  }));
};

const scanners = {
  'Semgrep, code': semgrep,
  'Gitleaks, all commits': gitleaks,
  'npm audit, application': audit('.'),
  'npm audit, tools/lint': audit('tools/lint'),
};

let failed = false;
try {
  rmSync(report, { recursive: true, force: true });
  mkdirSync(report);
  // Only files known to Git, so private-yard/, .env and other ignored files never reach a scanner.
  for (const file of git('ls-files', '-z').split('\0').filter(Boolean)) {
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
        const lines = found.map(({ level, rule, place, text }) => {
          const short = text.replace(/\s+/g, ' ').slice(0, 160);
          return `- ${level} \`${rule}\` ${place}: ${short}`;
        });
        return [`## ${name}: ${found.length}`, ...lines].join('\n');
      } catch (error) {
        failed = true;
        return `## ${name}: FAILED\n${String(error.message).trim().slice(-600)}`;
      }
    }),
  );
  const dirty = git('status', '--porcelain', '--untracked-files=no') ? ' with uncommitted changes' : '';
  const title = `# Local scanners, ${git('rev-parse', '--short', 'HEAD')}${dirty}`;
  const summary = [title, ...sections].join('\n\n') + '\n';
  writeFileSync(join(report, 'summary.md'), summary);
  console.log(summary);
} finally {
  rmSync(source, { recursive: true, force: true });
}
// Findings need a person or a model to confirm them, so only a broken scanner is an error.
process.exitCode = failed ? 1 : 0;
