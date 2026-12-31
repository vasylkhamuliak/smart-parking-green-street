/** Command line checker. This is the only module that may use node: imports. */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { importDraft } from './import-draft.ts';
import { ERROR_LIMIT, WARNING_LIMIT, type Issue } from './reader.ts';
import { parseYardDocument, summarize, type ParseResult } from './validate.ts';

const USAGE = 'Usage: node packages/yard/src/cli.ts [--draft] [--optional] <file or directory>...';

// Enough to locate a problem without flooding the terminal.
const MAX_ISSUES_PER_FILE = 50;

const reason = (error: unknown): string => (error instanceof Error ? error.message : String(error));

const issueLine = (issue: Issue): string =>
  `  ${issue.severity} ${issue.code} at ${issue.path || '(root)'}: ${issue.message}`;

function report(file: string, result: ParseResult): string {
  const lines = [file];
  if (result.ok) {
    const summary = summarize(result.document);
    const counts = Object.entries(summary.counts).map(([name, count]) => `${name} ${count}`);
    lines.push(
      `  area: ${summary.area.toFixed(2)} m²`,
      `  perimeter: ${summary.perimeter.toFixed(2)} m`,
      `  sides (m): ${summary.sideLengths.map((length, i) => `${i}: ${length.toFixed(2)}`).join(', ')}`,
      `  counts: ${counts.join(', ')}`,
      `  vehicles: ${summary.vehicles}, positions: ${summary.positions}`,
    );
  }
  const issues = [...(result.ok ? [] : result.errors), ...result.warnings];
  for (const issue of issues.slice(0, MAX_ISSUES_PER_FILE)) lines.push(issueLine(issue));
  const omitted = issues.length - MAX_ISSUES_PER_FILE;
  // The validator stops listing at the limit, so a full list may be incomplete.
  const amount = (list: Issue[], limit: number): string => `${list.length}${list.length >= limit ? ' or more' : ''}`;
  if (omitted > 0) lines.push(`  ... ${omitted} more issue(s) omitted`);
  lines.push(
    `  result: ${amount(result.ok ? [] : result.errors, ERROR_LIMIT)} error(s), ${amount(result.warnings, WARNING_LIMIT)} warning(s)`,
  );
  return lines.join('\n');
}

/** Returns the process exit code. */
function run(args: string[]): number {
  const flags = args.filter((arg) => arg.startsWith('-'));
  const targets = args.filter((arg) => !arg.startsWith('-'));
  if (targets.length === 0 || flags.some((flag) => flag !== '--draft' && flag !== '--optional')) {
    console.error(USAGE);
    return 2;
  }
  const parse = flags.includes('--draft') ? importDraft : parseYardDocument;
  let exitCode = 0;
  const fail = (message: string): void => {
    console.error(message);
    exitCode = 1;
  };

  for (const target of targets) {
    let files: string[];
    try {
      files = statSync(target).isDirectory()
        ? readdirSync(target)
            .filter((name) => name.endsWith('.json'))
            .sort()
            .map((name) => join(target, name))
        : [target];
    } catch (error) {
      if (flags.includes('--optional') && (error as NodeJS.ErrnoException).code === 'ENOENT') {
        console.log(`${target}: not found, skipped (optional)`);
      } else {
        fail(`${target}: cannot read: ${reason(error)}`);
      }
      continue;
    }
    if (files.length === 0) fail(`${target}: no JSON files found`);
    for (const file of files) {
      let text: string;
      try {
        text = readFileSync(file, 'utf8');
      } catch (error) {
        fail(`${file}: cannot read: ${reason(error)}`);
        continue;
      }
      let input: unknown;
      try {
        input = JSON.parse(text);
      } catch (error) {
        fail(`${file}: invalid JSON: ${reason(error)}`);
        continue;
      }
      const result = parse(input);
      console.log(report(file, result));
      if (!result.ok) exitCode = 1;
    }
  }
  return exitCode;
}

process.exitCode = run(process.argv.slice(2));
