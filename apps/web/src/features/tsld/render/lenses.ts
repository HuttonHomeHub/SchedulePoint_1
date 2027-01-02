import type {
  ActivitySummary,
  ActivityType,
  BaselineVarianceRow,
  ConstraintType,
} from '@repo/types';

import { CONFLICT_FLAGS, type ConflictFlagFields } from './conflicts';

/**
 * The pure, renderer-agnostic logic behind the TSLD **insight lenses** (spec
 * `docs/specs/canvas-lenses/`): the client-side **filter matcher**, the
 * **Colour-by** key/bucket/palette machinery, and the **baseline ghost** geometry builder. Like
 * `render-model.ts` it has **no** canvas, DOM, React or data-fetching dependency and does **no**
 * schedule arithmetic — it only reads fields the engine already computed and shipped on
 * `ActivitySummary` / `BaselineVarianceRow`, so it is exhaustively unit-tested. `TsldPanel` memoises
 * these into the `TsldScene` (`dimmedIds` / `barFill` / `baselineGhosts`), and the painter draws from
 * the precomputed maps with zero per-frame allocation (ADR-0026 draw budget).
 */

// ── Filter / search ─────────────────────────────────────────────────────────────────────

/**
 * The canvas filter attributes (the Filter menu's toggles). Each maps to a boolean predicate over an
 * already-shipped `ActivitySummary` field, so the lens adds no new data:
 * - `critical`   → `isCritical` (on the critical path)
 * - `constraint` → a set date constraint (`constraintType !== null`)
 * - `conflict`   → **any** member of `CONFLICT_FLAGS` — the same set the Next-conflict count and
 *   cycle use (ADR-0094 D2).
 *
 * That last one meant `visualConflict` **alone** until ADR-0094, while the Next-conflict control
 * sitting beside it in the same `find` group counted the whole set. Two meanings of one word, one
 * toolbar apart. It was invisible while the count only appeared mid-cycle and the button lived in
 * the `⋯`; putting the count on the bar would have made a planner who filters see fewer bars than
 * the number promised. Sourced from `CONFLICT_FLAGS` rather than re-derived, so the two cannot
 * drift again — pinned by `lenses.conflict-source.structural.test.ts`.
 */
export type FilterAttr = 'critical' | 'constraint' | 'conflict';

/** The ordered attribute set the Filter menu offers, with its human label (single source for the menu). */
export const FILTER_ATTRS: ReadonlyArray<{ attr: FilterAttr; label: string }> = [
  { attr: 'critical', label: 'Critical' },
  { attr: 'constraint', label: 'Has constraint' },
  { attr: 'conflict', label: 'Has conflict' },
];

/** The minimal activity shape the matcher reads — a subset of {@link ActivitySummary}. */
export interface MatchableActivity extends ConflictFlagFields {
  code: string | null;
  name: string;
  isCritical: boolean;
  constraintType: ConstraintType | null;
}

function matchesAttr(activity: MatchableActivity, attr: FilterAttr): boolean {
  switch (attr) {
    case 'critical':
      return activity.isCritical;
    case 'constraint':
      return activity.constraintType !== null;
    case 'conflict':
      // The SAME predicates the count and the cycle run — not a second opinion about what a
      // conflict is. `ConflictFlagFields` is exactly the fields they read, which is why extending it
      // costs this shape nothing it does not use (ADR-0094 M1-T2).
      return CONFLICT_FLAGS.some((flag) => flag.matches(activity));
  }
}

/**
 * Whether an activity matches the active filter — the **intersection** of the text query and every
 * toggled attribute. The text test is a case-insensitive substring over `{code} {name}` (trimmed;
 * empty ⇒ no text constraint). An empty query with no attributes matches everything (the "no filter"
 * identity), so a cleared filter dims nothing. Pure and allocation-light (one lower-cased haystack).
 */
export function matchesActivityFilter(
  activity: MatchableActivity,
  query: string,
  attrs: ReadonlySet<FilterAttr>,
): boolean {
  const q = query.trim().toLowerCase();
  if (q.length > 0) {
    const haystack = `${activity.code ?? ''} ${activity.name}`.toLowerCase();
    if (!haystack.includes(q)) return false;
  }
  for (const attr of attrs) {
    if (!matchesAttr(activity, attr)) return false;
  }
  return true;
}

/** True when the filter constrains anything (a non-blank query or at least one attribute). When false,
 * every activity matches, so `TsldPanel` skips building a `dimmedIds` set (parity — no scene field). */
export function isFilterActive(query: string, attrs: ReadonlySet<FilterAttr>): boolean {
  return query.trim().length > 0 || attrs.size > 0;
}

// ── Colour by… ──────────────────────────────────────────────────────────────────────────

/**
 * The Colour-by modes (a closed client enum; ADR-0031 lens taxonomy, `docs/DECISIONS.md`). Driving-
 * resource is a deferred fast-follow (needs the assignments query) — the machinery
 * is mode-generic so a `'resource'` member drops in additively without changing this contract.
 */
export type ColourMode = 'criticality' | 'totalFloat' | 'wbs';

/** The stable colour key each Total-float bucket / criticality band / ungrouped WBS resolves to. */
export type ColourKey = string;

/** The neutral "uncomputed / ungrouped" key — a `null` total float or a `null` WBS parent. */
export const NEUTRAL_COLOUR_KEY = 'neutral';

/**
 * Work with no float to speak of: finished, or a summary of other work. Both carry a total float of 0, so
 * the first band took them and nearly every line of a large plan read as critical (app review area 4,
 * finding 7).
 */
const hasNoFloat = (activity: ColourableActivity): boolean =>
  activity.type === 'WBS_SUMMARY' || activity.percentComplete === 100;

/**
 * The Total-float buckets, defined **once** as a documented constant and unit-tested on every
 * boundary. Boundaries are inclusive upper bounds in **working days**; a `null` total float is the
 * neutral bucket (never recalculated). The first bucket ("critical / ≤ 0") also captures negative
 * float (an over-constrained activity).
 *
 * - `critical` — `totalFloat ≤ 0`  (critical or behind)
 * - `low`      — `1 … 5` days       (little slack)
 * - `medium`   — `6 … 20` days      (some slack)
 * - `high`     — `> 20` days        (lots of slack)
 */
export const FLOAT_BUCKETS: ReadonlyArray<{ key: ColourKey; maxInclusive: number; label: string }> =
  [
    { key: 'critical', maxInclusive: 0, label: 'Critical / ≤ 0 days' },
    { key: 'low', maxInclusive: 5, label: '1–5 days' },
    { key: 'medium', maxInclusive: 20, label: '6–20 days' },
    { key: 'high', maxInclusive: Infinity, label: 'Over 20 days' },
  ];

/** The float bucket key for a total float (working days), or the neutral key when it is `null`. */
export function floatBucketKey(totalFloat: number | null): ColourKey {
  if (totalFloat === null) return NEUTRAL_COLOUR_KEY;
  for (const bucket of FLOAT_BUCKETS) {
    if (totalFloat <= bucket.maxInclusive) return bucket.key;
  }
  // Unreachable — the last bucket's bound is Infinity — but keeps the function total.
  return 'high';
}

/** The minimal activity shape the colour machinery reads — a subset of {@link ActivitySummary}. */
export interface ColourableActivity {
  id: string;
  isCritical: boolean;
  isNearCritical: boolean;
  totalFloat: number | null;
  parentId: string | null;
  type: ActivityType;
  percentComplete: number;
}

/**
 * The stable colour **key** an activity resolves to under a mode. Criticality mirrors the painter's
 * `barColour` exactly (critical → `critical`, near-critical → `nearCritical`, else `normal`) so the
 * default mode is byte-for-byte today's fills. Total-float buckets by {@link floatBucketKey}; WBS keys
 * by `parentId` (ungrouped → the neutral key).
 */
export function colourKeyFor(activity: ColourableActivity, mode: ColourMode): ColourKey {
  switch (mode) {
    case 'criticality':
      return activity.isCritical ? 'critical' : activity.isNearCritical ? 'nearCritical' : 'normal';
    case 'totalFloat':
      return hasNoFloat(activity) ? NEUTRAL_COLOUR_KEY : floatBucketKey(activity.totalFloat);
    case 'wbs':
      return activity.parentId ?? NEUTRAL_COLOUR_KEY;
  }
}

/**
 * The palette the colour machinery resolves keys against — from the app's design tokens (ADR-0006) so
 * the canvas stays theme-aware without hardcoding colour. `criticality`/`nearCritical`/`bar` mirror
 * the painter's own values (same tokens) so Colour-by's Criticality mode is byte-identical; `neutral`
 * is the muted "uncomputed / ungrouped" colour; the float band + WBS cycle are lens-only bands.
 */
export interface LensPalette {
  critical: string;
  nearCritical: string;
  bar: string;
  neutral: string;
  floatCritical: string;
  floatLow: string;
  floatMedium: string;
  floatHigh: string;
  /** A deterministic, ordered cycle of distinguishable hues for WBS groups (cycled by index). */
  wbsCycle: readonly string[];
  // ── Inside-bar label inks (WCAG 1.4.3, ≥ 4.5:1) ─────────────────────────────────────────
  // Each lens fill band carries a paired, contrast-safe foreground so an on-bar label stays legible
  // when Colour-by repaints the bar a non-criticality hue (the painter's criticality-based ink assumed
  // the critical/near-critical/primary fills, and e.g. white-on-warning-yellow measured only 2.02:1).
  // Resolved from the same tokens as the fills; ratios are documented at {@link resolveLensPalette}.
  /** Ink for the neutral (uncomputed / ungrouped) fill. */
  neutralInk: string;
  floatCriticalInk: string;
  floatLowInk: string;
  floatMediumInk: string;
  floatHighInk: string;
  /** Contrast-safe inks paired 1:1 with {@link wbsCycle} (same index/cycle). */
  wbsInkCycle: readonly string[];
}

/**
 * The **upper bound** on how many distinct WBS groups the on-canvas Legend spells out before collapsing
 * the remainder into a "+N more" row (edge case: hundreds of parents). The *effective* cap is the
 * smaller of this and the palette's {@link LensPalette.wbsCycle} length ({@link legendGroupCap}), so the
 * key never shows two groups with the **same** swatch (the cycle wraps at `wbsCycle.length`, so groups
 * beyond it re-use earlier colours — listing them with distinct labels would be misleading, a11y). The
 * colour cycle itself stays unbounded; this only caps the *legend* length.
 */
export const WBS_LEGEND_CAP = 8;

/** The effective WBS legend cap: never more than the palette has distinct swatches (see {@link WBS_LEGEND_CAP}). */
function legendGroupCap(palette: LensPalette): number {
  return Math.min(WBS_LEGEND_CAP, palette.wbsCycle.length);
}

/**
 * The resolved fill colour for a mode's key. Criticality/near-critical/normal read the painter-mirror
 * entries; float buckets their band; WBS cycles the palette deterministically by a stable index; the
 * neutral key is the muted colour. The `wbsIndexOf` map makes WBS assignment stable across renders
 * (same parent ⇒ same colour) rather than dependent on iteration order.
 */
function fillForKey(
  key: ColourKey,
  mode: ColourMode,
  palette: LensPalette,
  wbsIndexOf: ReadonlyMap<string, number>,
): string {
  if (key === NEUTRAL_COLOUR_KEY) return palette.neutral;
  if (mode === 'criticality') {
    return key === 'critical'
      ? palette.critical
      : key === 'nearCritical'
        ? palette.nearCritical
        : palette.bar;
  }
  if (mode === 'totalFloat') {
    switch (key) {
      case 'critical':
        return palette.floatCritical;
      case 'low':
        return palette.floatLow;
      case 'medium':
        return palette.floatMedium;
      default:
        return palette.floatHigh;
    }
  }
  // WBS: `key` is the parentId; cycle the palette by the stable index.
  const index = wbsIndexOf.get(key) ?? 0;
  const cycle = palette.wbsCycle;
  return cycle[index % cycle.length] ?? palette.neutral;
}

/**
 * A deterministic, stable id→group-index assignment for WBS colouring: parents are indexed in **first
 * appearance order** over the activities, so the same plan always yields the same parent→colour
 * mapping across renders (the palette then cycles by this index). Exported so the Legend can list the
 * groups in the same order and cap them.
 */
export function buildWbsIndex(activities: readonly ColourableActivity[]): Map<string, number> {
  const index = new Map<string, number>();
  for (const activity of activities) {
    const parent = activity.parentId;
    if (parent !== null && !index.has(parent)) index.set(parent, index.size);
  }
  return index;
}

/**
 * The per-activity fill map the painter reads as `barFill` (id → CSS colour). Every mode — including
 * Criticality — produces a full map; `TsldPanel` passes it into the scene only for the non-default
 * modes (Criticality ⇒ `barFill` absent ⇒ the painter's own `barColour` runs ⇒ byte-for-byte parity),
 * while the Criticality map exists so its equality with today's fills is directly unit-testable.
 * Precomputed once (memoised upstream); the paint path does a single `Map.get` per bar, no allocation.
 */
export function buildColourMap(
  activities: readonly ColourableActivity[],
  mode: ColourMode,
  palette: LensPalette,
): Map<string, string> {
  const wbsIndexOf = mode === 'wbs' ? buildWbsIndex(activities) : new Map<string, number>();
  const map = new Map<string, string>();
  for (const activity of activities) {
    const key = colourKeyFor(activity, mode);
    map.set(activity.id, fillForKey(key, mode, palette, wbsIndexOf));
  }
  return map;
}

/**
 * The contrast-safe **ink** paired with a key's {@link fillForKey} fill, so an inside-bar label clears
 * 4.5:1 on the recoloured bar (WCAG 1.4.3). Float buckets read their band's `*-foreground` token; WBS
 * cycles {@link LensPalette.wbsInkCycle} by the same stable index as the fill; the neutral key and the
 * Criticality mode (never passed as a lens override — the painter owns its own criticality inks) fall
 * back to the neutral ink.
 */
function inkForKey(
  key: ColourKey,
  mode: ColourMode,
  palette: LensPalette,
  wbsIndexOf: ReadonlyMap<string, number>,
): string {
  if (key === NEUTRAL_COLOUR_KEY) return palette.neutralInk;
  if (mode === 'totalFloat') {
    switch (key) {
      case 'critical':
        return palette.floatCriticalInk;
      case 'low':
        return palette.floatLowInk;
      case 'medium':
        return palette.floatMediumInk;
      default:
        return palette.floatHighInk;
    }
  }
  if (mode === 'wbs') {
    const index = wbsIndexOf.get(key) ?? 0;
    const cycle = palette.wbsInkCycle;
    return cycle[index % cycle.length] ?? palette.neutralInk;
  }
  return palette.neutralInk;
}

/**
 * The per-activity **ink** map the painter reads as `barInk` (id → CSS colour), paired 1:1 with
 * {@link buildColourMap}'s fills, so an inside-bar label stays ≥ 4.5:1 on the recoloured bar
 * (WCAG 1.4.3). `TsldPanel` passes it into the scene only for the non-default Colour-by modes (as with
 * `barFill`), so Criticality ⇒ absent ⇒ the painter's own criticality inks run ⇒ byte-for-byte parity.
 * Precomputed once (memoised); the paint path does a single `Map.get` per bar, no allocation.
 */
export function buildColourInkMap(
  activities: readonly ColourableActivity[],
  mode: ColourMode,
  palette: LensPalette,
): Map<string, string> {
  const wbsIndexOf = mode === 'wbs' ? buildWbsIndex(activities) : new Map<string, number>();
  const map = new Map<string, string>();
  for (const activity of activities) {
    const key = colourKeyFor(activity, mode);
    map.set(activity.id, inkForKey(key, mode, palette, wbsIndexOf));
  }
  return map;
}

// ── Baseline overlay ────────────────────────────────────────────────────────────────────

/**
 * A baseline **ghost** bar — the captured baseline span drawn behind the live bar so slip reads on the
 * canvas. Carries the baseline's absolute inclusive dates (`YYYY-MM-DD`) and the **live** activity's
 * current lane (joined by id), so the ghost sits directly behind its bar. The painter turns these into
 * a screen rect with the same inclusive-finish `+1` convention as `activityRect`, and culls the layer.
 */
export interface GhostBar {
  id: string;
  baselineStart: string;
  baselineFinish: string;
  laneIndex: number;
  /** The live activity's type, so the painter places and shapes the ghost by the live bar's rule: a
   * milestone as a diamond on a day boundary, a finish milestone's on its day's END (ADR-0026,
   * ADR-0155, #383). Carried from the joined live activity. */
  type: ActivityType;
}

/** The minimal live-activity shape the ghost builder joins against — the current lane + whether it is a
 * milestone (so the ghost matches its live bar's shape), by id. */
export interface GhostLaneSource {
  laneIndex: number;
  type: ActivityType;
}

/**
 * Build the baseline ghost bars from the shipped variance rows (`useBaselineVariance`) joined to the
 * live activities by id (ADR-0025 CQ-3/CQ-4). A row contributes a ghost only when it has both baseline
 * dates AND a live activity to sit behind: rows flagged `removed` (in the baseline, no longer live)
 * have no lane and are **omitted** (the table already lists them), as are rows whose live activity
 * isn't present (e.g. still loading) or whose baseline dates are null. Pure — no canvas/React; the
 * painter owns the geometry + culling.
 */
export function buildBaselineGhosts(
  varianceRows: readonly BaselineVarianceRow[],
  activitiesById: ReadonlyMap<string, GhostLaneSource>,
): GhostBar[] {
  const ghosts: GhostBar[] = [];
  for (const row of varianceRows) {
    if (row.removed) continue;
    if (row.baselineStart === null || row.baselineFinish === null) continue;
    const live = activitiesById.get(row.activityId);
    if (!live) continue;
    ghosts.push({
      id: row.activityId,
      baselineStart: row.baselineStart,
      baselineFinish: row.baselineFinish,
      laneIndex: live.laneIndex,
      type: live.type,
    });
  }
  return ghosts;
}

/**
 * **The levelled ghost** — where the resource-levelling pass would put this bar
 * (one-planning-surface M-E, spec §4.8).
 *
 * A SEPARATE shape from {@link GhostBar} and {@link CompareGhost}, on the same reasoning ADR-0127
 * used to keep those two apart: the three answer different questions (against the active baseline;
 * against another revision; against what resources would force), any two can be on at once, and a
 * shared field name would make a levelled date read as a baseline one at the call site.
 *
 * **A bound and a position are different objects**, which is why this is a lens and the feasible
 * window is a toggle: the window is where the bar MAY go, this is a rival place it COULD be.
 */
export interface LevelledGhost {
  id: string;
  leveledStart: string;
  leveledFinish: string;
  laneIndex: number;
  type: ActivityType;
}

/**
 * The minimal activity shape the levelled ghost reads — the engine's levelling overlay, the lane,
 * and the live bar's type so the ghost matches its shape and position.
 *
 * **It carries the type, not an `isMilestone` boolean** (#383). The boolean was enough to choose a
 * diamond over a rect and not enough to place it: since ADR-0155 a finish milestone is drawn on the
 * END of its dated day, so the painter needs the type to go through `axisDayOf` as the live bar
 * does. Nothing here restates the milestone labels — the painter asks `geometry.isMilestone`, the
 * one owner of that fact inside `render/`. (An earlier version of this function compared against a
 * `'MILESTONE'` label that does not exist in `ActivityType` at all, which is why that matters.)
 */
export interface LevellableActivity {
  id: string;
  laneIndex: number;
  type: ActivityType;
  /** The placed / effective start — the placement if set, else the effective earliest (ADR-0033). The Late overlay draws bars elsewhere; the ghost still compares with this. */
  visualEffectiveStart: string | null;
  leveledStart: string | null;
  leveledFinish: string | null;
}

/**
 * Build the levelled ghosts — one per activity the levelling pass MOVED: delayed by a resource, or
 * pushed by the work before it (`docs/specs/logic-aware-levelling/`), so a bar that holds no resource
 * at all can carry one.
 *
 * **The draw predicate is `leveledStart !== visualEffectiveStart`, and it was chosen rather than
 * discovered.** The comparison is with the DRAWN start, not the early one (#413): levelling anchors
 * a placed activity at its placement, so a placed participant that levelling did not move has
 * `leveledStart === visualEffectiveStart` while differing from `earlyStart`, and comparing with the
 * early date would draw a ghost on top of the very bar it describes.
 * The obvious alternative is `levelingDelayDays > 0`, and at day granularity the two agree; the
 * reason to prefer the date test is this epic's own rule. The ghost is a rect positioned **from date
 * strings**, and `levelingDelayDays` is a **separately rounded** day quantity — deciding whether to
 * draw a rect by a number rounded independently of the dates that position it is two derivations of
 * one fact, which is exactly what the feasible window's single derivation removes one layer up.
 *
 * It also collapses two rules into one: the draw predicate **is** the coincidence test, so there is
 * no separate withholding rule to keep in step. An UNDELAYED participant is not drawn because
 * `pinAtNetwork` pins it at the date its bar is drawn (`level.ts`, the anchor M1 moved to the
 * placed start), so its ghost would sit exactly on the bar.
 *
 * **Three states, derived from `level.ts`'s exit paths rather than from a golden fixture**:
 *
 * - the pass never ran (`plan.levelResources === false`) — the control is shaded with a reason and
 *   this is never called;
 * - it ran and this activity was **not a participant** (`level.ts:186` — no finite assignments, so
 *   no overlay at all): `leveledStart` is null, no ghost, and **no shading** — nothing is wrong;
 * - it ran and moved it: a ghost.
 */
export function buildLevelledGhosts(activities: readonly LevellableActivity[]): LevelledGhost[] {
  const ghosts: LevelledGhost[] = [];
  for (const a of activities) {
    if (a.leveledStart === null || a.leveledFinish === null) continue; // not a participant
    if (a.leveledStart === a.visualEffectiveStart) continue; // a participant levelling did not move
    ghosts.push({
      id: a.id,
      leveledStart: a.leveledStart,
      leveledFinish: a.leveledFinish,
      laneIndex: a.laneIndex,
      type: a.type,
    });
  }
  return ghosts;
}

/**
 * How many of the `levelledCount` activities the engine delayed have NO ghost on the diagram (#426).
 *
 * `levelledCount` is the engine's `leveledActivityCount`, which counts every participant delayed by
 * more than zero working minutes. The ghost is drawn only when the DATES differ
 * ({@link buildLevelledGhosts}), so a delay inside one day — 08:00 to 12:00 — is counted and never
 * drawn. This is the difference, taken against the very function that decides what is drawn, so the
 * summary's sentence and the canvas cannot drift apart. It is a subtraction rather than a per-activity
 * test because the read carries only `levelingDelayDays`, which is rounded to whole days and so reads
 * 0 for a delay under half a day; no client predicate can recover the sub-day delays from it. It
 * assumes every ghost belongs to a counted (delayed) activity — a ghost on an undelayed one would
 * make this under-report, never over-report, hence the floor at zero.
 */
export function countLevelledWithoutGhost(
  levelledCount: number,
  activities: readonly LevellableActivity[],
): number {
  return Math.max(0, levelledCount - buildLevelledGhosts(activities).length);
}

/** Narrowing helper for `TsldPanel` — `ActivitySummary` satisfies both matcher and colour shapes. */
export type LensActivity = ActivitySummary;

// ── Over-allocation highlight (Stage E M2, spec `docs/specs/canvas-resource-view/`) ─────────

/**
 * The minimal activity shape the over-allocation highlight reads — the two **engine-owned** levelling
 * flags (ADR-0041, a subset of {@link ActivitySummary}). The highlight NEVER re-derives over-allocation
 * client-side; it only reads these flags the levelling pass already computed and shipped.
 */
export interface OverAllocatable {
  id: string;
  /** True when serialising pushed the activity past a resource's availability window (ADR-0041 §6). */
  levelingWindowExceeded: boolean;
  /** True when the activity's own single-activity demand exceeds the resource capacity (ADR-0041 §2). */
  selfOverAllocated: boolean;
}

/**
 * Whether the engine flagged this activity as over-allocated — its levelling window was exceeded OR it
 * self-over-allocates. Reads engine-owned flags only (ADR-0041); pure, allocation-free.
 */
export function isOverAllocated(activity: OverAllocatable): boolean {
  return activity.levelingWindowExceeded || activity.selfOverAllocated;
}

/**
 * The set of ids the over-allocation highlight flags — the activities carrying either engine-owned
 * levelling over-allocation flag ({@link isOverAllocated}). Returns `undefined` when **none** are
 * flagged, so `TsldPanel` contributes no `flaggedIds` scene field and the highlight is a no-op ⇒
 * byte-for-byte today's paint (the mode-off / no-over-allocation parity gate). Pure; the paint path
 * then does a single `Set.has` per bar (no per-frame allocation, ADR-0026 draw budget).
 */
export function overAllocatedIds(activities: readonly OverAllocatable[]): Set<string> | undefined {
  const set = new Set<string>();
  for (const activity of activities) if (isOverAllocated(activity)) set.add(activity.id);
  return set.size > 0 ? set : undefined;
}

// ── Colour-by legend ────────────────────────────────────────────────────────────────────

/** One entry in the on-canvas Legend's Colour-by key — a text label paired with its band colour. */
export interface LegendBand {
  label: string;
  colour: string;
  /** No activity wears it, so a key of what is drawn leaves it out. */
  unused?: boolean;
}

/** The Colour-by legend for a mode: the ordered bands plus how many WBS groups were capped ("+N more"). */
export interface ColourLegend {
  bands: LegendBand[];
  moreCount: number;
}

/** The activity shape the WBS legend reads — colourable + its display name/code (for the group label). */
export interface LegendActivity extends ColourableActivity {
  name: string;
  code: string | null;
}

/** The minimal shape {@link wbsGroupLabelById} needs — an id and something to call it by. */
export interface WbsLabellable {
  id: string;
  name: string;
  code: string | null;
}

/**
 * The **one** producer of a WBS group's display label: `id → code ?? name`, over the activities the
 * plan actually holds. Both the on-canvas Colour-by legend and the parallel listbox's spoken
 * `(group: …)` clause read it, so the label a sighted planner sees in the key and the one a
 * screen-reader user hears on the row cannot drift apart (WCAG 1.4.1 — the lens's text equivalent).
 *
 * Keyed by **every present activity**, not only the ones that are parents, which is what makes the
 * orphan rule fall out rather than being restated: a `parentId` naming a row that is not in the plan
 * simply misses, and the caller treats a miss as ungrouped — the same resolution
 * `features/wbs/model/wbs-groups.ts` and the Gantt row model already agree on.
 */
export function wbsGroupLabelById(
  activities: readonly WbsLabellable[],
): ReadonlyMap<string, string> {
  return new Map(activities.map((a) => [a.id, a.code ?? a.name]));
}

/**
 * Build the Colour-by legend bands for a mode, so the on-canvas Legend spells out every band in **text**
 * (WCAG 1.4.1 — colour is never the sole carrier). **Criticality** returns no bands (the Legend keeps
 * its existing Critical / Near-critical / On-schedule key). **Total float** returns the four
 * {@link FLOAT_BUCKETS} plus a neutral band for work with no float to show, saying why. **WBS**
 * returns up to {@link WBS_LEGEND_CAP} groups (labelled by the parent activity's code/name) in the same
 * deterministic order the colours cycle, plus an "Ungrouped" band when any activity has no parent, and
 * a `moreCount` for the groups beyond the cap. Pure — the palette is resolved by the caller.
 */
export function buildColourLegend(
  activities: readonly LegendActivity[],
  mode: ColourMode,
  palette: LensPalette,
): ColourLegend {
  if (mode === 'criticality') return { bands: [], moreCount: 0 };

  if (mode === 'totalFloat') {
    const used = new Set(activities.map((a) => colourKeyFor(a, mode)));
    const inks = [palette.floatCritical, palette.floatLow, palette.floatMedium, palette.floatHigh];
    const bands: LegendBand[] = FLOAT_BUCKETS.map(({ key, label }, i) => ({
      label,
      colour: inks[i]!,
      ...(used.has(key) ? {} : { unused: true }),
    }));
    // One grey for three reasons, so the key gives the ones this plan has.
    const reasons = [
      activities.some((a) => a.percentComplete === 100) ? 'finished' : null,
      activities.some((a) => a.type === 'WBS_SUMMARY') ? 'a summary' : null,
      activities.some((a) => a.totalFloat === null) ? 'not calculated' : null,
    ].filter((reason) => reason !== null);
    if (reasons.length > 0) {
      const last = reasons.pop()!;
      const why = reasons.length > 0 ? `${reasons.join(', ')} or ${last}` : last;
      bands.push({ label: `No float: ${why}`, colour: palette.neutral });
    }
    return { bands, moreCount: 0 };
  }

  // WBS: groups in first-appearance order, labelled by the parent activity, capped with "+N more".
  // The cap never exceeds the palette's distinct-swatch count, so no two shown bands share a colour.
  const cap = legendGroupCap(palette);
  const wbsIndexOf = buildWbsIndex(activities);
  const nameById = wbsGroupLabelById(activities);
  const groups = [...wbsIndexOf.entries()].sort((a, b) => a[1] - b[1]);
  const bands: LegendBand[] = [];
  const shown = groups.slice(0, cap);
  for (const [parentId, index] of shown) {
    const cycle = palette.wbsCycle;
    bands.push({
      label: nameById.get(parentId) ?? 'Group',
      colour: cycle[index % cycle.length] ?? palette.neutral,
    });
  }
  if (activities.some((a) => a.parentId === null)) {
    bands.push({ label: 'Ungrouped', colour: palette.neutral });
  }
  return { bands, moreCount: Math.max(0, groups.length - cap) };
}
