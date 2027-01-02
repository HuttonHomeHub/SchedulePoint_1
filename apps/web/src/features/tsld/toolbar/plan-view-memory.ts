import type { ColourMode } from '../render/lenses';
import type { Viewport } from '../render/render-model';
import type { TsldViewToggles } from '../render/view-toggles';

/**
 * **How each plan's diagram was left**, on this device (app review area 4, finding 2): the zoom and place,
 * the colours and the View switches. They were lost on a reload, on another page, and on a look at the
 * Gantt. Kept in `localStorage`, never on the server or in the URL (ADR-0004), by plan id alone.
 *
 * The late-start overlay is left out on purpose: it pauses editing, so a plan that opened with it on would
 * look broken to somebody who had forgotten.
 */
export interface PlanView {
  toggles?: Partial<TsldViewToggles>;
  colourMode?: ColourMode;
  baselineOverlay?: boolean;
  swimlanesOverride?: boolean | null;
  /** The place, with the data date it is measured from: a plan whose data date has moved is fitted. */
  viewport?: Viewport & { dataDate: string };
}

const STORAGE_KEY = 'schedulepoint-tsld-plan-views';
/** Plans remembered; the one longest untouched is dropped first. */
const MAX_PLANS = 40;

type Stored = Record<string, PlanView & { at: number }>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function readAll(): Stored {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    return isRecord(parsed) ? (parsed as Stored) : {};
  } catch {
    // Blocked or corrupt storage: nothing is remembered, and the plan opens as it always has.
    return {};
  }
}

/** What is remembered of a plan, with anything stale or hand-edited left out. */
export function readPlanView(planId: string | undefined): PlanView {
  const raw: unknown = planId === undefined ? undefined : readAll()[planId];
  if (!isRecord(raw)) return {};
  const view: PlanView = {};
  if (isRecord(raw.toggles)) {
    const toggles: Partial<TsldViewToggles> = {};
    // By what is stored and not by the defaults, which leave out the switches that are off unless asked for.
    for (const [key, on] of Object.entries(raw.toggles))
      if (typeof on === 'boolean' && key !== 'lateOverlay')
        toggles[key as keyof TsldViewToggles] = on;
    view.toggles = toggles;
  }
  const { colourMode, baselineOverlay, swimlanesOverride, viewport } = raw;
  if (colourMode === 'criticality' || colourMode === 'totalFloat' || colourMode === 'wbs')
    view.colourMode = colourMode;
  if (typeof baselineOverlay === 'boolean') view.baselineOverlay = baselineOverlay;
  if (typeof swimlanesOverride === 'boolean') view.swimlanesOverride = swimlanesOverride;
  if (isRecord(viewport) && typeof viewport.dataDate === 'string') {
    const { pxPerDay, originX, originY, dataDate } = viewport;
    if (
      [pxPerDay, originX, originY].every((n) => typeof n === 'number' && Number.isFinite(n)) &&
      (pxPerDay as number) > 0
    )
      view.viewport = {
        pxPerDay: pxPerDay as number,
        originX: originX as number,
        originY: originY as number,
        dataDate,
      };
  }
  return view;
}

export function writePlanView(planId: string, patch: PlanView): void {
  try {
    const all = readAll();
    all[planId] = { ...all[planId], ...patch, at: Date.now() };
    const ids = Object.keys(all).sort((a, b) => (all[b]?.at ?? 0) - (all[a]?.at ?? 0));
    for (const id of ids.slice(MAX_PLANS)) delete all[id];
    localStorage.setItem(STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Storage full or disabled: the view simply will not be remembered.
  }
}
