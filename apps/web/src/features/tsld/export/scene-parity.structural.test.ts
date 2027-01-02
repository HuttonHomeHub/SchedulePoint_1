import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { EXPORT_CHROME_INPUTS, EXPORT_LAYER_INPUTS } from './render-export-image';

const SRC = join(__dirname, '..', '..', '..');

/**
 * **The exported diagram is composed from the same vocabulary as the screen** — and every key it
 * leaves out is a decision somebody made, named here with a reason.
 *
 * `docs/TECH_DEBT.md` #164 recorded the export dropping two default-on layers. It was **seven**,
 * and the count was only reachable by enumerating both compositions: `TsldCanvas` builds 25 scene
 * keys and the export built six. The difference was not a design decision anybody had taken — it
 * was nine features each adding correctly to the screen and nobody re-reading the export.
 *
 * **This gate is DERIVED, not a list, and that distinction is the whole point.** The plan specified
 * it as "fails on a literal `monthBands:` / … outside the composer" — a hard-coded
 * six-name roster beside a vocabulary that grows, which is the ADR-0073 C4 defect the same plan
 * cites approvingly elsewhere. A seventh key would have been in neither list and failed nothing;
 * `todayFraction` already was that seventh key, present on the screen since 2026-07-27 and absent
 * from the artefact, unreported. So the rosters are parsed from the two files and compared, and a
 * key added to the canvas tomorrow fails here until somebody classifies it.
 *
 * Carries ADR-0093's **second** assertion too — that the export roster is non-empty. Without it a
 * refactor that emptied the export scene would satisfy the difference check and pass, which is the
 * green-for-having-tested-nothing shape.
 */

const CANVAS = join(SRC, 'features/tsld/components/TsldCanvas.tsx');
const EXPORT = join(SRC, 'features/tsld/toolbar/commands/use-diagram-image.ts');

/**
 * The keys the export deliberately does not compose, each with the reason. **A reason per entry,
 * not a bare list** — the previous state of this boundary was a bare absence, and an absence a
 * reader cannot distinguish from an oversight is what let seven layers go missing.
 *
 * **Three of these reasons were wrong when first written, and a wrong reason is worse than a bare
 * absence because it closes the question.** `barFill`/`barInk` were described as "a per-bar
 * override the canvas threads for live preview during a drag"; they are the **Colour-by lens**, a
 * persistent view mode gated on `colourMode !== 'criticality'` (`TsldPanel.tsx:1091-1100`), with
 * nothing gesture-scoped about them. `flaggedIds` was described as the ADR-0094 conflict cycle;
 * it is the **over-allocation highlight** (ADR-0041), driven by its own toggle (`:1143-1146`) and
 * painted as a persistent badge on every flagged bar. Both were caught by a deferred review
 * reading the code, not by anything automatic.
 *
 * **Five entries are marked LENS, and that is a live question rather than a settled exclusion.**
 * A planner who colours by resource and exports gets a criticality-coloured picture; one who has
 * isolated a subnetwork exports the whole plan. That is the same screen-vs-deliverable divergence
 * this gate exists for, one category along — so it is filed as `docs/TECH_DEBT.md` #167 with the
 * enumeration attached, rather than resolved by a sentence here.
 */
const SCREEN_ONLY: Record<string, string> = {
  selectedLinkId:
    'The link whose card is open: a highlight for the reader at the screen, like a selection.',
  selectedId: 'a selection is a live interaction; a delivered picture has no selected bar',
  selectedIds: 'as selectedId — the plural selection (ADR-0080) is interaction state',
  showEdgeHandles: 'edge handles are grab targets, and paper has no pointer',
  hoverId: 'hover cannot exist in a raster',
  lagHandles: 'a lag handle is a drag target (ADR-0052 M3)',
  activeLagId: 'the lag drag in progress',
  gestureSourceId: 'the bar a gesture started on',
  // The five LENS keys (`barFill`, `barInk`, `flaggedIds`, `baselineGhosts`, `dimmedIds`) left
  // this record on 2026-08-28 (#167 closed): the export now composes them from the live scene via
  // `TsldCanvasHandle.getSceneLenses()`, so the deliverable is the planner's picture — colour-by,
  // over-allocation, baseline variance and isolate/filter dimming all export as shown. Their
  // removal made this gate demand the keys in the export composer, verified red before the
  // composer carried them.
};

/**
 * Keys the export does not compose YET, each naming the task that owes it. **Not a reason — a debt**
 * (ADR-0200's precedent: the gate ships one commit ahead of the fix and the entry is deleted with
 * it). Empty since swimlanes M2-T7 composed `swimlaneMarks`; kept, with the staleness check below,
 * so the next gate that ships ahead of its fix has somewhere to say so rather than a bare absence.
 */
const KNOWN_GAPS: Record<string, string> = {};

/**
 * A source file with its comments removed and its line numbers kept (each block comment is replaced
 * by the newlines it contained), so a finding can name a real line. Shared by both halves of this
 * gate because the ordering rule is the same for both: strip BEFORE matching anything.
 */
function readStripped(file: string): string {
  return readFileSync(file, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, ''))
    .replace(/^[ \t]*\/\/.*$/gm, '');
}

/**
 * Parse the top-level keys of a scene composition.
 *
 * The two files spell it differently — the canvas seeds a ref (`useRef<TsldScene>({ … })`), the
 * export builds a local (`const scene = { … }`) — so the anchor is a parameter rather than a
 * guess. It **throws** when it cannot find one: a gate that cannot see its own input must refuse
 * rather than answer, because a default is indistinguishable from a measurement in the report.
 * That is not hypothetical here — the first version of this file assumed both used `const scene`
 * and would have reported an empty canvas roster, i.e. no missing keys, i.e. green.
 */
function sceneKeys(file: string, anchor: string): string[] {
  // **Comments are stripped BEFORE brace matching, and that ordering is the whole correctness of
  // this function.** The first version matched braces over raw text and stripped comments after,
  // so an unbalanced brace inside a comment truncated the object's extent — and a scene key after
  // that point vanished from the roster. Reproduced: a comment reading "mirrors the } that closes
  // the band block" placed above a brand-new unexported key made all three assertions pass. The
  // gate could be silenced, on the exact defect it exists to catch, by a comment.
  const text = readStripped(file);
  const start = text.indexOf(anchor);
  if (start === -1) {
    throw new Error(
      `no \`${anchor}\` in ${file}. A gate that cannot see its own input must refuse rather than ` +
        `answer — a default here reads as "no missing keys", which is indistinguishable from parity.`,
    );
  }
  let depth = 0;
  let end = start;
  for (let i = text.indexOf('{', start); i < text.length; i += 1) {
    if (text[i] === '{') depth += 1;
    else if (text[i] === '}') {
      depth -= 1;
      if (depth === 0) {
        end = i;
        break;
      }
    }
  }
  const body = text.slice(text.indexOf('{', start) + 1, end);
  const keys: string[] = [];
  let nest = 0;
  for (const line of body.split('\n')) {
    const trimmed = line.trim();
    // **Refuse rather than under-report.** A spread contributes keys this parser cannot see, so a
    // composition using one would look smaller than it is and the difference check would pass on
    // keys that are present. Silence would be indistinguishable from parity.
    if (nest === 0 && trimmed.startsWith('...')) {
      throw new Error(
        `${file} composes its scene with a spread (${trimmed.slice(0, 40)}…), which this gate ` +
          `cannot resolve. Write the keys explicitly so the two rosters stay comparable.`,
      );
    }
    const match = /^([a-zA-Z][a-zA-Z0-9]*)\s*[:,]/.exec(trimmed);
    if (nest === 0 && match) keys.push(match[1]!);
    nest += (line.match(/[{[(]/g) ?? []).length - (line.match(/[}\])]/g) ?? []).length;
  }
  return keys;
}

describe('the exported diagram composes the same scene as the screen (structural)', () => {
  const canvasKeys = sceneKeys(CANVAS, 'useRef<TsldScene>({');
  // The canvas composes the SAME object twice — the ref initialiser and the resync effect.
  const canvasResyncKeys = sceneKeys(CANVAS, 'sceneRef.current = {\n');
  const exportKeys = sceneKeys(EXPORT, 'const scene = {');

  it('both rosters are plausibly sized, so a truncated parse cannot read as parity', () => {
    // ADR-0093's second assertion, applied to BOTH sides. The difference check is satisfied
    // equally by an export that composes nothing and by a canvas roster the parser truncated —
    // and a green suite could not tell either from "the gap is closed". The canvas floor is the
    // one the comment-brace defect would have tripped.
    expect(canvasKeys.length, 'the canvas roster looks truncated').toBeGreaterThan(20);
  });

  it('the export roster is non-empty', () => {
    // ADR-0093's second assertion. The difference check below is satisfied equally by an export
    // that composes nothing at all, and a green suite could not then tell "the gap is closed"
    // from "the export stopped composing".
    expect(exportKeys.length).toBeGreaterThan(10);
  });

  it('every key the canvas composes is either exported or named screen-only, with a reason', () => {
    const missing = canvasKeys.filter(
      (k) => !exportKeys.includes(k) && !(k in SCREEN_ONLY) && !(k in KNOWN_GAPS),
    );
    expect(
      missing,
      `these scene keys are on the screen and absent from the export, and nobody has said why: ` +
        `${missing.join(', ')}.\nCompose them in the export, or name them in SCREEN_ONLY with a reason.`,
    ).toEqual([]);
  });

  it("the canvas's two compositions agree with each other", () => {
    // **`TsldCanvas` builds the scene object twice** — once to seed the ref and once in the resync
    // effect — and this gate read only the first. The pair agreeing is not an assumption worth
    // making: `TsldCanvas.tsx:841-843` records that it has already drifted once, which is why the
    // two flag expressions were hoisted to a shared const in the first place.
    //
    // Without this, a key added to the initialiser and forgotten in the effect passes every other
    // assertion here — the export would compose it, the difference would be empty, and the screen
    // would simply stop painting it after the first data change. Found by a deferred review.
    const missingFromResync = canvasKeys.filter((k) => !canvasResyncKeys.includes(k));
    const missingFromInit = canvasResyncKeys.filter((k) => !canvasKeys.includes(k));
    expect(
      { missingFromResync, missingFromInit },
      "the canvas's ref initialiser and its resync effect compose different scene keys",
    ).toEqual({ missingFromResync: [], missingFromInit: [] });
  });

  it('KNOWN_GAPS names only keys that are still missing from the export', () => {
    // A gap the export has since closed is a stale entry that would excuse a regression.
    const closed = Object.keys(KNOWN_GAPS).filter((k) => exportKeys.includes(k));
    expect(closed, `these gaps are closed; delete their entries: ${closed.join(', ')}`).toEqual([]);
    const stale = Object.keys(KNOWN_GAPS).filter((k) => !canvasKeys.includes(k));
    expect(stale, `KNOWN_GAPS names keys the canvas no longer composes`).toEqual([]);
  });

  it('SCREEN_ONLY names nothing the canvas has stopped composing', () => {
    // The other direction, so the list cannot rot into a record of keys that no longer exist.
    const stale = Object.keys(SCREEN_ONLY).filter((k) => !canvasKeys.includes(k));
    expect(
      stale,
      `SCREEN_ONLY names keys the canvas no longer composes: ${stale.join(', ')}`,
    ).toEqual([]);
  });
});

/**
 * **The LAYER half of the gate** (ADR-0198, `docs/TECH_DEBT.md` #223). The scene-key half above can
 * only see what lives inside `TsldScene`, and a layer that gets its own ref and its own `<canvas>` is
 * not a scene key — so the resource strip, which the screen has painted under the diagram since
 * ADR-0049, was absent from every export and not one assertion above could have said so. It is not a
 * one-off: the WBS band, the interaction layer and the minimap are canvases too.
 *
 * A layer is a `<canvas>` because that is what makes it one: anything painted into the scene's own
 * bitmap is a scene key and the half above already covers it. So the roster is taken from the
 * canvases (not from a ref name, which the next layer would not share), each named by a literal
 * `data-layer`, and each must be composed by the export or listed screen-only with a reason.
 *
 * **What this half cannot see, stated rather than implied:** DOM chrome (the ruler, the legend, the
 * strip's panel). Those are not layers; their export equivalents are painted rows that are hand
 * mirrors (ADR-0106), and that residue is recorded in ADR-0198 rather than claimed covered. The
 * chrome that has a roster of its own is gated by the third half of this file (swimlanes M2-T7);
 * the legend and the strip's panel still have none.
 */
const CANVAS_ROOTS = [
  join(SRC, 'features/tsld'),
  // The strip's host panel is the other place a diagram surface could grow a canvas.
  join(SRC, 'components/layout/workspace'),
];

/**
 * Layers the export deliberately does not compose, each with the reason. Same discipline as
 * {@link SCREEN_ONLY}: a wrong reason closes a question, so a reason states what the layer is FOR.
 */
const SCREEN_ONLY_LAYERS: Record<string, string> = {
  interaction: 'hover, selection and drag feedback; a raster has no pointer',
  minimap: 'a navigation instrument for a viewport the paper does not have',
};

interface CanvasLayer {
  layer: string;
  file: string;
  line: number;
}

/** The JSX opening tag starting at `from`: ends at the first `>` that is outside braces. */
function tagExtent(text: string, from: number): string {
  let depth = 0;
  for (let i = from; i < text.length; i += 1) {
    if (text[i] === '{') depth += 1;
    else if (text[i] === '}') depth -= 1;
    else if (text[i] === '>' && depth === 0) return text.slice(from, i);
  }
  throw new Error(`an unterminated <canvas tag: ${text.slice(from, from + 40)}…`);
}

/**
 * Every `<canvas>` under the diagram's components, with its literal `data-layer`. **Refuses** a
 * canvas without one: an unnamed layer cannot be classified, and a default would read as parity.
 */
function canvasLayers(): CanvasLayer[] {
  const layers: CanvasLayer[] = [];
  const files = CANVAS_ROOTS.flatMap((root) =>
    (readdirSync(root, { recursive: true }) as string[])
      .filter((f) => f.endsWith('.tsx') && !f.includes('.test.'))
      .map((f) => join(root, f)),
  );
  for (const file of files) {
    const text = readStripped(file);
    for (const match of text.matchAll(/<canvas\b/g)) {
      const line = text.slice(0, match.index).split('\n').length;
      const layer = /\bdata-layer="([a-z][a-z-]*)"/.exec(tagExtent(text, match.index))?.[1];
      if (layer === undefined) {
        throw new Error(
          `${file}:${line} renders a <canvas> with no literal data-layer="…". A diagram layer the ` +
            `export is not told about is the #223 defect; name it, then compose it or list it in ` +
            `SCREEN_ONLY_LAYERS with a reason.`,
        );
      }
      layers.push({ layer, file, line });
    }
  }
  return layers;
}

/**
 * The composer's `renderExportImage({ … })` call, brace-matched. Searched for a literal key rather
 * than parsed for top-level keys: the WBS band rides a conditional spread, which the scene parser
 * above would (rightly) refuse.
 */
function composerCall(): string {
  const text = readStripped(EXPORT);
  const anchor = 'renderExportImage({';
  const start = text.indexOf(anchor);
  if (start === -1) {
    throw new Error(`no \`${anchor}\` in ${EXPORT}; the layer gate cannot see the composition.`);
  }
  const open = start + anchor.length - 1;
  let depth = 0;
  for (let i = open; i < text.length; i += 1) {
    if (text[i] === '{') depth += 1;
    else if (text[i] === '}') {
      depth -= 1;
      if (depth === 0) return text.slice(open, i + 1);
    }
  }
  throw new Error(`unbalanced braces in the renderExportImage call in ${EXPORT}`);
}

describe('the exported diagram accounts for every canvas layer the screen renders (structural)', () => {
  const found = canvasLayers();
  const names = found.map((l) => l.layer);
  const call = composerCall();
  const composes = (input: string): boolean =>
    new RegExp(`(?:^|[\\s{,])${input}\\s*(?::|,|\\})`).test(call);

  it('the roster is exactly the five known layers, so a truncated parse cannot read as parity', () => {
    // ADR-0093's second assertion, pinned by NAME rather than by a floor: a count passes when one
    // layer vanishes and another appears, and a new layer should be a conscious edit here.
    expect([...names].sort()).toEqual([
      'interaction',
      'minimap',
      'resource-strip',
      'scene',
      'wbs-band',
    ]);
  });

  it('every layer is composed or listed screen-only with a reason', () => {
    const unaccounted = names.filter(
      (n) => !(n in EXPORT_LAYER_INPUTS) && !(n in SCREEN_ONLY_LAYERS),
    );
    expect(
      unaccounted,
      `these canvas layers are on the screen and the export has not been told about them: ` +
        `${unaccounted.join(', ')}.\nCompose them (EXPORT_LAYER_INPUTS) or name them in ` +
        `SCREEN_ONLY_LAYERS with a reason.`,
    ).toEqual([]);
  });

  it('every composed layer is named in the composer, as a literal key', () => {
    const silent = Object.entries(EXPORT_LAYER_INPUTS)
      .filter(([, input]) => !composes(input))
      .map(([layer, input]) => `${layer} (${input})`);
    expect(
      silent,
      `EXPORT_LAYER_INPUTS says these layers are composed, and the composer's renderExportImage ` +
        `call does not name their input: ${silent.join(', ')}`,
    ).toEqual([]);
  });

  it('the two records name no layer the canvases have stopped rendering', () => {
    const stale = [...Object.keys(EXPORT_LAYER_INPUTS), ...Object.keys(SCREEN_ONLY_LAYERS)].filter(
      (n) => !names.includes(n),
    );
    expect(stale, `these layers are no longer rendered by any canvas: ${stale.join(', ')}`).toEqual(
      [],
    );
  });

  it('no layer sits in two records at once', () => {
    const all = [...Object.keys(EXPORT_LAYER_INPUTS), ...Object.keys(SCREEN_ONLY_LAYERS)];
    expect(all.filter((n, i) => all.indexOf(n) !== i)).toEqual([]);
  });
});

/**
 * **The CHROME half of the gate** (ADR-0200 D2, swimlanes M2-T7). The layer half finds `<canvas
 * data-layer>` and the scene-key half finds `TsldScene` keys, so a DOM element passed both whether
 * or not the export drew it — the swimlane gutter's labels are DOM text (WCAG 1.4.5), and the file
 * above said outright that it "cannot see … DOM chrome". Swimlanes' SC-5 leaned on exactly that hole.
 *
 * So chrome is declared the way a layer is: a literal `data-chrome="…"` on the element, found in the
 * same files, and each must be a key of {@link EXPORT_CHROME_INPUTS} whose input the composer names.
 * Scoped to what has a roster — the ruler and the gutter — and says so: a chrome element with no
 * `data-chrome` is still invisible here, which the floor below pins by NAME rather than by count.
 *
 * Unlike layers there is no screen-only record: the two pieces of chrome are both read by whoever
 * receives the picture, and a piece that is not is a decision for a spec, not for a list.
 */
interface ChromeElement {
  chrome: string;
  file: string;
  line: number;
}

/**
 * Every `data-chrome` in `text`. **Scans for the attribute NAME, then demands the strict literal
 * form right after it**, and throws on anything else: a pattern that only matched the literal form
 * would silently skip `data-chrome={'x'}`, `{name}` and a template literal, so the one way to hide a
 * piece of chrome from this roster would be to write it in a slightly different way. A default
 * would read as parity.
 */
export function chromeNamesIn(text: string, file: string): ChromeElement[] {
  const found: ChromeElement[] = [];
  for (const match of text.matchAll(/\bdata-chrome\b/g)) {
    const line = text.slice(0, match.index).split('\n').length;
    const literal = /^="([a-z][a-z-]*)"/.exec(text.slice(match.index + match[0].length));
    if (!literal) {
      throw new Error(
        `${file}:${line} has a data-chrome that is not the literal data-chrome="lower-case-name". ` +
          `A computed or braced value cannot be classified, and a default would read as parity.`,
      );
    }
    found.push({ chrome: literal[1]!, file, line });
  }
  return found;
}

function chromeElements(): ChromeElement[] {
  const files = CANVAS_ROOTS.flatMap((root) =>
    (readdirSync(root, { recursive: true }) as string[])
      .filter((f) => f.endsWith('.tsx') && !f.includes('.test.'))
      .map((f) => join(root, f)),
  );
  return files.flatMap((file) => chromeNamesIn(readStripped(file), file));
}

describe('the chrome detector refuses what it cannot classify', () => {
  it('reads the literal form', () => {
    expect(chromeNamesIn('<div data-chrome="swimlane-gutter" />', 'x.tsx')).toEqual([
      { chrome: 'swimlane-gutter', file: 'x.tsx', line: 1 },
    ]);
  });

  it.each([
    ['a braced literal', "<div data-chrome={'ruler'} />"],
    ['a computed value', '<div data-chrome={name} />'],
    ['a template literal', '<div data-chrome={`ruler`} />'],
    ['an upper-case name', '<div data-chrome="Ruler" />'],
    ['a bare attribute', '<div data-chrome />'],
  ])('throws on %s, naming the file and line', (_name, source) => {
    expect(() => chromeNamesIn(`\n${source}`, 'x.tsx')).toThrow(/x\.tsx:2 .*data-chrome/);
  });
});

describe('the exported diagram accounts for every piece of DOM chrome the screen names (structural)', () => {
  const found = chromeElements();
  const names = found.map((c) => c.chrome);
  const call = composerCall();
  const composes = (input: string): boolean =>
    new RegExp(`(?:^|[\\s{,])${input}\\s*(?::|,|\\})`).test(call);

  it('the roster is exactly the four known pieces, so a truncated parse cannot read as parity', () => {
    // ADR-0093's second assertion, by NAME: a count passes when one element vanishes and another
    // appears, and a new piece of chrome should be a conscious edit here.
    expect([...names].sort()).toEqual(['legend', 'ruler', 'strip-caption', 'swimlane-gutter']);
  });

  it('every named piece is composed: a key of EXPORT_CHROME_INPUTS', () => {
    const unaccounted = names.filter((n) => !(n in EXPORT_CHROME_INPUTS));
    expect(
      unaccounted,
      `these DOM chrome elements are on the screen and the export has not been told about them: ` +
        `${unaccounted.join(', ')}.\nCompose them and add them to EXPORT_CHROME_INPUTS.`,
    ).toEqual([]);
  });

  it('every composed piece is named in the composer, as a literal key', () => {
    const silent = Object.entries(EXPORT_CHROME_INPUTS)
      .filter(([, input]) => !composes(input))
      .map(([chrome, input]) => `${chrome} (${input})`);
    expect(
      silent,
      `EXPORT_CHROME_INPUTS says these are composed, and the composer's renderExportImage call ` +
        `does not name their input: ${silent.join(', ')}`,
    ).toEqual([]);
  });

  it('the record names nothing the screen has stopped marking, and nothing twice', () => {
    // The other direction (ADR-0200 D2): a stale entry would excuse a deletion.
    const stale = Object.keys(EXPORT_CHROME_INPUTS).filter((n) => !names.includes(n));
    expect(stale, `no element carries data-chrome for: ${stale.join(', ')}`).toEqual([]);
    expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
  });
});
