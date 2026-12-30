// @ts-check
/**
 * `scripts/claims-reverify.mjs` against small unpacked "packages" written to a temporary directory.
 * No network: the script's download path is not exercised here, only the comparison and the register
 * edit, which are where a wrong answer would let `check:claims` go green on a claim nobody re-read.
 *
 * Run standalone: `node scripts/claims-reverify.test.mjs`
 */
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { applyResults, compare } from './claims-reverify.mjs';

let failed = 0;
let run = 0;
const it = (name, fn) => {
  run += 1;
  try {
    fn();
    process.stdout.write(`  ✓ ${name}\n`);
  } catch (error) {
    failed += 1;
    process.stdout.write(`  ✗ ${name}\n    ${String(error?.message ?? error).split('\n').join('\n    ')}\n`);
  }
};

/** @param {Record<string, string>} files */
function pkgDir(files) {
  const dir = mkdtempSync(join(tmpdir(), 'claims-reverify-test-'));
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(join(dir, path, '..'), { recursive: true });
    writeFileSync(join(dir, path), body);
  }
  return dir;
}

const OLD = pkgDir({
  'dist/a.txt': ['// a', 'function one() {', '  return 1;', '}', 'function two() {', '  return 2;', '}', ''].join('\n'),
  'dist/b.txt': ['const x = 1;', 'throw new Error("old");', ''].join('\n'),
  'dist/gone.txt': 'export const gone = true;\n',
  'dist/c.txt': ['}', 'function three() {', '  return 3;', '}', ''].join('\n'),
});
const NEW = pkgDir({
  // two lines added at the top: one() and two() move down by two
  'dist/a.txt': ['// a', '// licence', '// header', 'function one() {', '  return 1;', '}', 'function two() {', '  return 2;', '}', ''].join('\n'),
  'dist/b.txt': ['const x = 1;', 'throw withoutTrace(() => new Error("old"));', ''].join('\n'),
  // the cited "}" appears three times; the right one is the one whose surroundings match
  'dist/c.txt': ['}', '}', '// moved', '}', 'function three() {', '  return 3;', '}', ''].join('\n'),
});

const REGISTER_TEXT = `{
  "verifiedAgainst": {
    "pkg": "1.0.0",
    "other": "2.0.0"
  },
  "claims": [
    {
      "ref": "a.txt:2-4",
      "package": "pkg",
      "path": "dist/a.txt",
      "lines": "2-4",
      "anchor": "return 1;",
      "citedBy": ["x.ts"]
    },
    {
      "ref": "a.txt:5",
      "package": "pkg",
      "path": "dist/a.txt",
      "lines": "5",
      "anchor": "function two()",
      "citedBy": ["x.ts"]
    },
    {
      "ref": "b.txt:2",
      "package": "pkg",
      "path": "dist/b.txt",
      "lines": "2",
      "anchor": "new Error(\\"old\\")",
      "citedBy": ["y.md"]
    },
    {
      "ref": "gone.txt:1",
      "package": "pkg",
      "path": "dist/gone.txt",
      "lines": "1",
      "anchor": "gone",
      "citedBy": ["z.md"]
    },
    {
      "ref": "c.txt:4",
      "package": "pkg",
      "path": "dist/c.txt",
      "lines": "4",
      "anchor": "}",
      "citedBy": ["z.md"]
    },
    {
      "ref": "other.txt:1",
      "package": "other",
      "path": "dist/a.txt",
      "lines": "1",
      "anchor": "// a",
      "citedBy": ["z.md"]
    }
  ]
}
`;
const register = JSON.parse(REGISTER_TEXT);
const byRef = (results) => Object.fromEntries(results.map((r) => [r.claim.ref, r]));

it('reports a region whose text moved, with its new lines', () => {
  const r = byRef(compare(register, 'pkg', OLD, NEW));
  assert.equal(r['a.txt:2-4'].status, 'MOVED');
  assert.equal(r['a.txt:2-4'].newLines, '4-6');
  assert.equal(r['a.txt:5'].newLines, '7');
});

it('reports a region whose text changed as CHANGED, with the new code near the anchor', () => {
  const r = byRef(compare(register, 'pkg', OLD, NEW))['b.txt:2'];
  assert.equal(r.status, 'CHANGED');
  assert.deepEqual(r.old, ['throw new Error("old");']);
  assert.equal(r.anchorAt, 2, 'the anchor is still in the new file, inside the changed line');
  assert.ok(r.new.includes('throw withoutTrace(() => new Error("old"));'));
});

it('reports a cited file the new version no longer has', () => {
  const r = byRef(compare(register, 'pkg', OLD, NEW))['gone.txt:1'];
  assert.equal(r.status, 'FILE MISSING');
  assert.equal(r.side, 'new');
});

it('picks the matching place by its surroundings when the text occurs more than once', () => {
  // Old line 4 is the "}" closing three(); in the new file that is line 7, not lines 1, 2 or 4.
  const r = byRef(compare(register, 'pkg', OLD, NEW))['c.txt:4'];
  assert.equal(r.status, 'MOVED');
  assert.equal(r.newLines, '7');
  assert.ok(r.candidates > 1);
});

it('reads only the named package', () => {
  const refs = compare(register, 'pkg', OLD, NEW).map((r) => r.claim.ref);
  assert.ok(!refs.includes('other.txt:1'));
});

it('writes NOTHING while a claim needs a person: not the moved lines, not the version', () => {
  const results = compare(register, 'pkg', OLD, NEW);
  const out = applyResults(REGISTER_TEXT, 'pkg', '1.1.0', results);
  assert.equal(out.bumped, false);
  assert.equal(out.open, 2, 'the CHANGED claim and the missing file');
  assert.equal(out.text, REGISTER_TEXT, 'the register is untouched');
});

it('reads a re-run the same way after a refused write, so re-pointing by hand and accepting works', () => {
  // The defect this pins: writing moved lines without the version made the next run compare the OLD
  // text at the NEW lines. With nothing written, the re-run still sees every claim at its old lines.
  const first = applyResults(REGISTER_TEXT, 'pkg', '1.1.0', compare(register, 'pkg', OLD, NEW));
  const again = byRef(compare(JSON.parse(first.text), 'pkg', OLD, NEW));
  assert.equal(again['a.txt:2-4'].status, 'MOVED');
  assert.equal(again['a.txt:2-4'].newLines, '4-6');
});

it('bumps verifiedAgainst once every claim is unchanged, moved or accepted, and touches nothing else', () => {
  const edited = JSON.parse(REGISTER_TEXT);
  edited.claims = edited.claims.filter((c) => c.ref !== 'gone.txt:1');
  const editedText = REGISTER_TEXT.replace(/\n {4}\{\n {6}"ref": "gone\.txt:1"[\s\S]*?\n {4}\},/, '');
  assert.equal(JSON.parse(editedText).claims.length, 5);
  const results = compare(JSON.parse(editedText), 'pkg', OLD, NEW, new Set(['b.txt:2']));
  const out = applyResults(editedText, 'pkg', '1.1.0', results);
  assert.equal(out.bumped, true);
  const after = JSON.parse(out.text);
  assert.equal(after.verifiedAgainst.pkg, '1.1.0');
  assert.equal(after.verifiedAgainst.other, '2.0.0');
  // Only the moved lines and the version changed: the rest of the text is byte-for-byte the same.
  const expected = editedText
    .replace('"lines": "2-4"', '"lines": "4-6"')
    .replace('"lines": "5"', '"lines": "7"')
    .replace('"lines": "4",\n      "anchor": "}"', '"lines": "7",\n      "anchor": "}"')
    .replace('"pkg": "1.0.0"', '"pkg": "1.1.0"');
  assert.equal(out.text, expected);
});

it('refuses an accepted claim whose anchor is not inside its lines in the new version', () => {
  const results = compare(register, 'pkg', OLD, NEW, new Set(['b.txt:2']));
  assert.equal(byRef(results)['b.txt:2'].status, 'ACCEPTED', 'line 2 of the new b.txt still holds the anchor');
  const wrong = JSON.parse(REGISTER_TEXT);
  wrong.claims.find((c) => c.ref === 'b.txt:2').lines = '1';
  const again = byRef(compare(wrong, 'pkg', OLD, NEW, new Set(['b.txt:2'])))['b.txt:2'];
  assert.equal(again.status, 'ANCHOR NOT IN LINES');
});

process.stdout.write(
  failed > 0 ? `claims-reverify: FAILED (${failed} of ${run} cases)\n` : `claims-reverify: ${run} cases OK\n`,
);
process.exit(failed > 0 ? 1 : 0);
