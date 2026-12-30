#!/usr/bin/env node
// @ts-check
/**
 * **`pnpm claims:reverify <package> --to <version>` — re-read a package's registered claims after a
 * bump, and do the mechanical half of the update.**
 *
 * `check:claims` fails whenever a dependency named in `scripts/dependency-claims.json` moves, and it is
 * right to: every citation of that package was verified against the old version and is not verified
 * against the new one. Re-reading them by hand took most of a day for one Dependabot batch on
 * 2026-12-01 (better-auth alone has 66 claims), and nearly all of that time went on claims whose cited
 * code had not changed at all and had only moved.
 *
 * This script separates the two. It downloads the version each claim was verified against and the new
 * one from the npm registry, and for every claim of the package compares the cited region:
 *
 * - **IDENTICAL**: the same text at the same lines.
 * - **MOVED**: the same text, verbatim, at other lines. With `--write` the `lines` field is updated.
 * - **CHANGED**: the cited text is not in the new version. A person must read the old and new code
 *   (both printed), decide whether the claim and the prose that cites it still hold, and edit the
 *   register and the prose by hand.
 * - **FILE MISSING**: the cited file is not in one of the versions.
 *
 * **`--write` is all or nothing: it writes only when no claim is CHANGED or missing**, and then it
 * updates the moved claims' lines and `verifiedAgainst` together. So the gate cannot be turned green by
 * this script alone while a claim still needs reading, and the register is never left half-moved. That
 * second half is a correction: the first version wrote the moved lines even when it could not bump the
 * version, so a re-run compared the OLD package's text at the NEW lines and reported nonsense
 * (react-hook-form 7.91.0 to 7.93.0, 2026-12-09).
 *
 * Once a person has read a CHANGED claim, updated the prose that cites it, and re-pointed its `lines`
 * and `anchor` at the new code by hand, re-run with `--accept <ref>` for it: an accepted claim is
 * checked only for its anchor sitting inside its (edited) lines in the new version, since its old text
 * no longer exists to compare. Every other claim still holds its old lines, so it is compared as before.
 *
 * Usage:
 *   pnpm claims:reverify <package> --to <version> [--from <version>] [--write] [--accept <ref> ...]
 *   pnpm claims:reverify <package> --to-dir <dir> --from-dir <dir> ...   (unpacked packages, for tests)
 *
 * `--from` defaults to the package's `verifiedAgainst`. Downloads are DATA: unpacked into a fresh
 * temporary directory and read as text, never imported or run.
 *
 * What it deliberately does NOT do: decide whether prose still describes changed code (only a person
 * can), or edit anything but `lines` and `verifiedAgainst`.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const CONTEXT = 8;

/** @param {string} lines "12" or "12-18" */
function range(lines) {
  const [a, b] = lines.split('-').map(Number);
  return [a, b ?? a];
}

/** @param {number} a @param {number} b */
function fmt(a, b) {
  return a === b ? String(a) : `${a}-${b}`;
}

/** @param {string} dir @param {string} path @returns {string[] | null} */
function readLines(dir, path) {
  try {
    return readFileSync(join(dir, path), 'utf8').split('\n');
  } catch {
    return null;
  }
}

/** How many of the CONTEXT lines either side match, comparing the old position with a new one. */
function contextScore(oldLines, a, b, newLines, h) {
  let score = 0;
  for (let k = 1; k <= CONTEXT; k += 1) {
    if (a - 1 - k >= 0 && oldLines[a - 1 - k] === newLines[h - 1 - k]) score += 1;
    if (b - 1 + k < oldLines.length && oldLines[b - 1 + k] === newLines[h - 1 + (b - a) + k]) score += 1;
  }
  return score;
}

/**
 * Compare every claim of `pkg` between two unpacked versions.
 * @param {{claims: Array<{ref: string, package: string, path: string, lines: string, anchor: string}>}} register
 * @param {string} pkg @param {string} oldDir @param {string} newDir @param {Set<string>} [accepted]
 */
export function compare(register, pkg, oldDir, newDir, accepted = new Set()) {
  const results = [];
  for (const claim of register.claims.filter((c) => c.package === pkg)) {
    const [a, b] = range(claim.lines);
    const newLines = readLines(newDir, claim.path);
    if (accepted.has(claim.ref)) {
      const region = newLines?.slice(a - 1, b).join('\n') ?? '';
      results.push({
        claim,
        status: region.includes(claim.anchor) ? 'ACCEPTED' : 'ANCHOR NOT IN LINES',
        newLines: claim.lines,
      });
      continue;
    }
    const oldLines = readLines(oldDir, claim.path);
    if (oldLines === null || newLines === null) {
      results.push({ claim, status: 'FILE MISSING', side: oldLines === null ? 'old' : 'new' });
      continue;
    }
    const cited = oldLines.slice(a - 1, b);
    const anchorInOld = cited.join('\n').includes(claim.anchor);
    const hits = [];
    for (let h = 1; h + cited.length - 1 <= newLines.length; h += 1) {
      let same = true;
      for (let k = 0; k < cited.length && same; k += 1) same = newLines[h - 1 + k] === cited[k];
      if (same) hits.push(h);
    }
    if (hits.length === 0) {
      const near = newLines.findIndex((l) => l.includes(claim.anchor));
      const at = near === -1 ? a : near + 1;
      results.push({
        claim,
        status: 'CHANGED',
        anchorInOld,
        old: cited,
        anchorAt: near === -1 ? null : near + 1,
        new: newLines.slice(Math.max(0, at - 1 - 3), at - 1 + cited.length + 3),
        newFrom: Math.max(1, at - 3),
      });
      continue;
    }
    // Several places can hold the same text (a one-line `}` region, say): take the one whose
    // surroundings match best, then the one nearest the old position.
    hits.sort(
      (x, y) =>
        contextScore(oldLines, a, b, newLines, y) - contextScore(oldLines, a, b, newLines, x) ||
        Math.abs(x - a) - Math.abs(y - a),
    );
    const h = hits[0];
    const moved = fmt(h, h + (b - a));
    results.push({
      claim,
      status: moved === claim.lines ? 'IDENTICAL' : 'MOVED',
      anchorInOld,
      newLines: moved,
      candidates: hits.length,
    });
  }
  return results;
}

/**
 * Rewrite `lines` for MOVED claims and, when nothing needs a person, `verifiedAgainst`. A text edit,
 * so the file's layout and every other byte stay as they are.
 * @param {string} text the register file's text @param {string} pkg @param {string} version
 * @param {ReturnType<typeof compare>} results
 */
export function applyResults(text, pkg, version, results) {
  const open = results.filter((r) => !['IDENTICAL', 'MOVED', 'ACCEPTED'].includes(r.status));
  // All or nothing (see the docblock): with a claim still open, the register is not touched at all.
  if (open.length > 0) return { text, bumped: false, open: open.length };
  let out = text;
  for (const r of results.filter((x) => x.status === 'MOVED')) {
    const c = r.claim;
    const pattern = new RegExp(
      `("ref": ${esc(JSON.stringify(c.ref))},\\s*"package": ${esc(JSON.stringify(pkg))},\\s*"path": ${esc(JSON.stringify(c.path))},\\s*"lines": )${esc(JSON.stringify(c.lines))}`,
    );
    const before = out;
    out = out.replace(pattern, (_m, head) => head + JSON.stringify(r.newLines));
    if (out === before) throw new Error(`could not place the line update for ${c.ref}`);
  }
  const bumped = true;
  {
    const register = JSON.parse(out);
    const from = register.verifiedAgainst[pkg];
    const pattern = new RegExp(
      `("verifiedAgainst": \\{[^}]*?${esc(JSON.stringify(pkg))}: )${esc(JSON.stringify(from))}`,
      's',
    );
    const before = out;
    out = out.replace(pattern, (_m, head) => head + JSON.stringify(version));
    if (out === before && from !== version) throw new Error(`could not update verifiedAgainst for ${pkg}`);
  }
  JSON.parse(out);
  return { text: out, bumped, open: 0 };
}

/** @param {string} s */
function esc(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Download `pkg@version` from the npm registry and unpack it into a fresh directory, as data. */
async function fetchPackage(pkg, version) {
  const base = pkg.includes('/') ? pkg.split('/')[1] : pkg;
  const url = `https://registry.npmjs.org/${pkg}/-/${base}-${version}.tgz`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  const dir = mkdtempSync(join(tmpdir(), 'claims-reverify-'));
  const tgz = join(dir, 'package.tgz');
  writeFileSync(tgz, Buffer.from(await response.arrayBuffer()));
  execFileSync('tar', ['-xzf', tgz, '-C', dir, '--no-same-owner']);
  return join(dir, 'package');
}

function parseArgs(argv) {
  const args = { pkg: argv[0], accept: new Set(), write: false };
  for (let i = 1; i < argv.length; i += 1) {
    const flag = argv[i];
    if (flag === '--write') args.write = true;
    else if (flag === '--accept') args.accept.add(argv[++i]);
    else if (['--to', '--from', '--to-dir', '--from-dir', '--register'].includes(flag)) {
      args[flag.slice(2).replace('-d', 'D')] = argv[++i];
    } else throw new Error(`unknown argument ${flag}`);
  }
  if (!args.pkg || args.pkg.startsWith('--') || !(args.to || args.toDir)) {
    throw new Error('usage: claims:reverify <package> --to <version> [--from <version>] [--write] [--accept <ref>]');
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const registerPath = args.register ?? new URL('dependency-claims.json', import.meta.url).pathname;
  const text = readFileSync(registerPath, 'utf8');
  const register = JSON.parse(text);
  const from = args.from ?? register.verifiedAgainst[args.pkg];
  if (from === undefined && !args.fromDir) throw new Error(`${args.pkg} has no verifiedAgainst entry`);
  const oldDir = args.fromDir ?? (await fetchPackage(args.pkg, from));
  const newDir = args.toDir ?? (await fetchPackage(args.pkg, args.to));
  const to = args.to ?? JSON.parse(readFileSync(join(newDir, 'package.json'), 'utf8')).version;

  const results = compare(register, args.pkg, oldDir, newDir, args.accept);
  const count = (s) => results.filter((r) => r.status === s).length;
  process.stdout.write(`${args.pkg} ${from} -> ${to}: ${results.length} claims\n`);
  for (const r of results) {
    const c = r.claim;
    const where = `${c.path}:${c.lines}`;
    if (r.status === 'IDENTICAL') continue;
    if (r.status === 'MOVED') {
      process.stdout.write(`  MOVED      ${c.ref}  ${where} -> ${r.newLines}\n`);
    } else if (r.status === 'CHANGED') {
      process.stdout.write(`  CHANGED    ${c.ref}  ${where}  (cited by ${c.citedBy.join(', ')})\n`);
      process.stdout.write(`    was (${from}, lines ${c.lines}):\n`);
      for (const l of r.old) process.stdout.write(`      ${l}\n`);
      process.stdout.write(
        `    now (${to}, ${r.anchorAt === null ? 'anchor not found; lines near the old position' : `anchor at line ${r.anchorAt}`}, from line ${r.newFrom}):\n`,
      );
      for (const l of r.new) process.stdout.write(`      ${l}\n`);
    } else {
      process.stdout.write(`  ${r.status.padEnd(10)} ${c.ref}  ${where}${r.side ? ` (${r.side} version)` : ''}\n`);
    }
    if (r.anchorInOld === false) {
      process.stdout.write(`    note: the anchor was not inside the cited lines in ${from} either\n`);
    }
  }
  process.stdout.write(
    `  ${count('IDENTICAL')} identical, ${count('MOVED')} moved, ${count('ACCEPTED')} accepted, ` +
      `${results.length - count('IDENTICAL') - count('MOVED') - count('ACCEPTED')} need a person\n`,
  );
  if (!args.write) return results.every((r) => ['IDENTICAL', 'MOVED', 'ACCEPTED'].includes(r.status)) ? 0 : 2;
  const applied = applyResults(text, args.pkg, to, results);
  if (applied.bumped) writeFileSync(registerPath, applied.text);
  process.stdout.write(
    applied.bumped
      ? `  wrote: lines updated, verifiedAgainst ${from} -> ${to}\n`
      : `  wrote NOTHING: ${applied.open} claim(s) need a person. Read each, update the prose that cites it,\n` +
          '  re-point its lines/anchor at the new code by hand, then re-run with --write --accept <ref> for each.\n',
  );
  return applied.bumped ? 0 : 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().then(
    (code) => process.exit(code),
    (error) => {
      process.stderr.write(`claims:reverify: ${error.message}\n`);
      process.exit(1);
    },
  );
}
