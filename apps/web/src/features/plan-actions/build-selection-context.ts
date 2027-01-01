import type { ActivitySummary } from '@repo/types';

import { deriveMakeMilestoneGate } from './make-milestone-gate';
import type { SelectionBarContext, SelectionCanvasContext, SetCodeGate } from './selection-actions';

import type { SwimlaneAssignment } from '@/features/tsld/model/swimlane-assignment';
import { matchingConflictFlags } from '@/features/tsld/render/conflicts';
import type { ScopeGate } from '@/lib/scope-gate';

/**
 * **One builder, two hosts.**
 *
 * The object-action bar's context was assembled inside `TsldPanel`, which made it a canvas artefact
 * by accident of where it lived. The Gantt needs the same bar over the same objects — that is
 * ADR-0093's discriminator, and the promise ADR-0094 left outstanding when it took `Report progress`
 * off the command surface on the explicit basis that the Gantt would pick it up.
 *
 * Two hosts assembling this independently is the defect this epic has already found twice at one
 * layer up (`barDateSource`, `lateOverlayActive`): each host looks right on its own, and the two
 * views disagree about the same activity in a way only somebody opening both would see. So the
 * assembly moves here and both hosts call it.
 *
 * **`canvas` is the whole of the difference.** `SelectionBarContext.canvas` is
 * `SelectionCanvasContext | null`, and the two canvas-only items gate on `ctx.canvas !== null`
 * (`selection-actions.tsx`). A Gantt host passes `null` and those items disappear — not shaded,
 * absent, because zoom-to-selection and isolate are things the object cannot do in this view rather
 * than things this reader may not do (ADR-0082's omit branch). Nothing else about the object
 * changes with the projection, which is why nothing else is parameterised.
 */
export interface SelectionContextInput {
  /** The canvas half, supplied whole or not at all. `null` in a Gantt host. */
  canvas: SelectionCanvasContext | null;
  /** The plan's activities, for resolving the selected id. */
  activities: readonly ActivitySummary[];
  /** The primary selected id, or null/undefined when nothing is selected. */
  selectedId: string | null | undefined;
  /** How many activities are selected. A plural selection yields `null` — see below. */
  selectionCount: number;
  /** Fused role + pen (ADR-0060). One boolean, already decided by the workspace. */
  canEditSchedule: boolean;
  /**
   * Why a given pen-gated action is shut, or null when it is not. A **function**, not a string —
   * the refusal is per action (`selection-actions.tsx:65`), which I had typed as a plain message
   * until the compiler said otherwise.
   */
  scheduleRefusal: (action: string) => string | null;
  canReportProgress: boolean;
  /** Their role can never edit the plan: editing commands are left out, not shaded. */
  roleCannotEdit?: boolean | undefined;
  /** Whether the viewer may write notes — a Contributor right, NOT pen-gated (ADR-0046). */
  canWriteNotes: boolean;
  /** `reason` is required and present exactly when `enabled` is false — `BulkActionGate` never
   * invents one, so a host that cannot offer this must say why. */
  clearPlacement?: { enabled: boolean; reason: string | null } | undefined;
  onOpenLogic: (activity: ActivitySummary) => void;
  onEdit: (activity: ActivitySummary) => void;
  onDelete: (activity: ActivitySummary) => void;
  onDissolve?: ((activity: ActivitySummary) => void) | undefined;
  onDuplicate?: ((activity: ActivitySummary) => void) | undefined;
  onDuplicateBand?: ((activity: ActivitySummary) => void) | undefined;
  onResources?: ((activity: ActivitySummary) => void) | undefined;
  onProgress?: ((activity: ActivitySummary) => void) | undefined;
  onNotes?: ((activity: ActivitySummary) => void) | undefined;
  onClearVisualPlacement?: ((activity: ActivitySummary) => void) | undefined;
  /**
   * The arrow beside Follow logic (ADR-0216 D6). `ids` are the bars the whole-plan offer counts and
   * `shown` is whether this window offers the arrow at all (a short one). The builder decides per
   * activity: only a counted bar, and only when two or more are counted, gets it. Absent ⇒ none.
   */
  followAll?:
    | {
        ids: ReadonlySet<string>;
        shown: boolean;
        reason: string | null;
        onFollowAll: () => void;
      }
    | undefined;
  /**
   * The workspace's `activityEditorGating.general`, **passed through untouched** (ADR-0162
   * decision 4, spec D6). Make milestone… shades from this object, by identity, exactly as the
   * activities table's row menu does; `make-milestone-gate-identity.test.tsx` pins both hosts.
   * Absent in a host that offers no conversion (the guest view), which omits the action.
   */
  definitionGate?: ScopeGate | undefined;
  /** Open the Make milestone dialog for the activity. Absent ⇒ the action is omitted, never lit
   * and inert (the ADR-0064 §7 dead end). */
  onMakeMilestone?: ((activity: ActivitySummary) => void) | undefined;
  /** `at` is the editor scope the remedy routes to — a closed union, not a free string
   * (`selection-actions.tsx:98`). Typed loosely here first, which the compiler rejected. */
  onOpenEditorAt?:
    ((activity: ActivitySummary, at: 'constraint' | 'resources') => void) | undefined;
  /** Whether the Float paths panel is showing (the item's `aria-pressed`). Absent ⇒ not showing. */
  floatPathsOpen?: boolean | undefined;
  /**
   * Open Float paths into this activity, or close the panel if it is showing. Absent ⇒ the host has
   * no panel and the action is omitted, never lit and inert.
   */
  onToggleFloatPaths?: ((activity: ActivitySummary) => void) | undefined;
  /** Move to swimlane… — absent where swimlanes are not offered, which omits the item. */
  moveToSwimlane?: SwimlaneAssignment | null | undefined;
  /**
   * Set code… — renders the code panel for one activity. Absent where the plan has no code types,
   * which omits the item. A render function because this feature must not import `features/codes`.
   */
  setCodePanel?:
    | ((
        activity: ActivitySummary,
        gate: SetCodeGate,
        initialFocus: React.RefObject<HTMLSelectElement | null>,
      ) => React.ReactNode)
    | undefined;
}

/**
 * The context for the singular object bar, or `null` when there is nothing to act on.
 *
 * Returns `null` for a **plural** selection: `BulkSelectionBar` replaces the per-object bar rather
 * than joining it (ADR-0080), and docked into one 36 px row that does not wrap, rendering both
 * produces visible clipping and a control that is in the tab order but not on screen.
 */
export function buildSelectionBarContext(input: SelectionContextInput): SelectionBarContext | null {
  if (input.selectionCount > 1) return null;
  // A linear scan, and deliberately still one: this is called ONCE per bar (and, since the M6
  // performance gate, only when a row menu actually opens — not per rendered row). An index would
  // have to be built and threaded by every caller to save a scan nobody runs in a loop.
  const activity = input.selectedId
    ? input.activities.find((a) => a.id === input.selectedId)
    : undefined;
  if (!activity) return null;
  // Matched ONCE: `conflictKey` is the lead and `conflictKeys` the whole list, so the remedy and the
  // reason line are two views of one match and cannot disagree.
  const conflictKeys = matchingConflictFlags(activity).map((flag) => flag.key);

  return {
    canvas: input.canvas,
    targetName: activity.name,
    canEditSchedule: input.canEditSchedule,
    scheduleRefusal: input.scheduleRefusal,
    canReportProgress: input.canReportProgress,
    roleCannotEdit: input.roleCannotEdit === true,
    canWriteNotes: input.canWriteNotes,
    // Facts about the activity, not policies a host could reasonably differ on.
    isSummary: activity.type === 'WBS_SUMMARY',
    // **`visualStart`, the planner's INPUT — never `visualEffectiveStart`, the engine's output**
    // (`packages/types`). The engine writes an effective start for every activity of every plan,
    // so reading it here would report every bar as placed and the control would be back to
    // unconditional with an explanation that sounds convincing.
    hasPlacement: activity.visualStart !== null,
    onOpenLogic: () => input.onOpenLogic(activity),
    onEdit: () => input.onEdit(activity),
    onDelete: () => input.onDelete(activity),
    onDissolve: () => input.onDissolve?.(activity),
    onDuplicate: () => input.onDuplicate?.(activity),
    onDuplicateBand: () => input.onDuplicateBand?.(activity),
    onResources: () => input.onResources?.(activity),
    onProgress: () => input.onProgress?.(activity),
    onNotes: () => input.onNotes?.(activity),
    // Derived through the SAME `CONFLICT_FLAGS` the count and the filter run (ADR-0094 D2), so a
    // planner who arrived by pressing Next conflict and one who simply clicked the bar meet the
    // same remedy.
    conflictKey: conflictKeys[0] ?? null,
    conflictKeys,
    // Shut with a reason when the host did not wire it — never enabled-but-inert.
    clearPlacement: input.clearPlacement ?? {
      enabled: false,
      reason: 'Clearing a placement is unavailable here',
    },
    onClearVisualPlacement: () => input.onClearVisualPlacement?.(activity),
    followAll:
      input.followAll?.shown &&
      input.followAll.ids.size >= 2 &&
      input.followAll.ids.has(activity.id)
        ? {
            count: input.followAll.ids.size,
            reason: input.followAll.reason,
            onFollowAll: input.followAll.onFollowAll,
          }
        : null,
    onOpenEditorAt: (at) => input.onOpenEditorAt?.(activity, at),
    definitionGate: input.definitionGate ?? null,
    // Omitted unless the host both gates and handles it: a gate with no handler would be a lit
    // control that does nothing, and a handler with no gate would have nothing to shade with.
    makeMilestone:
      input.definitionGate !== undefined && input.onMakeMilestone !== undefined
        ? deriveMakeMilestoneGate(activity, input.definitionGate)
        : { applies: false },
    onMakeMilestone: () => input.onMakeMilestone?.(activity),
    floatPathsOpen: input.floatPathsOpen ?? false,
    toggleFloatPaths:
      input.onToggleFloatPaths === undefined ? null : () => input.onToggleFloatPaths?.(activity),
    moveToSwimlane: input.moveToSwimlane
      ? { assignment: input.moveToSwimlane, ids: [activity.id], names: [activity.name] }
      : null,
    setCode: input.setCodePanel
      ? {
          panel: (gate, initialFocus) => input.setCodePanel?.(activity, gate, initialFocus),
        }
      : null,
  };
}
