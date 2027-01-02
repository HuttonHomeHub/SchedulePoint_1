import {
  Check,
  ChevronDown,
  ClipboardCheck,
  Copy,
  Crosshair,
  Diamond,
  Eraser,
  Layers,
  Route,
  Split,
  SquarePen,
  StickyNote,
  Tag,
  Trash2,
  TriangleAlert,
  Ungroup,
  Users,
  Waypoints,
  X,
} from 'lucide-react';
import { useCallback, useId, useMemo, useRef } from 'react';

import { CONFLICT_READOUT_ICON, CONFLICT_READOUT_TEXT } from './conflict-readout';
import { CONFLICT_REMEDIES } from './conflict-remedy';
import { MAKE_MILESTONE_LABEL, type MakeMilestoneGate } from './make-milestone-gate';

import { Menu, MenuItem, MenuSection, useMenuTrigger } from '@/components/ui/menu';
import { ArrowKeysStayInPanel } from '@/components/ui/toolbar/ArrowKeysStayInPanel';
import { Toolbar } from '@/components/ui/toolbar/Toolbar';
import {
  defineToolbar,
  omitForReaders,
  type ToolbarGroupId,
  type ToolbarItem,
  type ToolbarItemRenderApi,
} from '@/components/ui/toolbar/toolbar-registry';
import {
  TOOLBAR_CARET_TARGET,
  toolbarCardVariants,
  toolbarControlVariants,
  toolbarLabelClass,
} from '@/components/ui/toolbar/toolbar-styles';
import { ToolbarButton } from '@/components/ui/toolbar/ToolbarButton';
import { ToolbarPopover } from '@/components/ui/toolbar/ToolbarPopover';
import { ToolbarSplitButton } from '@/components/ui/toolbar/ToolbarSplitButton';
import { useTooltip } from '@/components/ui/tooltip';
import { useContainerUnmountHandoff } from '@/components/ui/use-container-unmount-handoff';
import type { BulkActionGate } from '@/features/tsld/components/BulkSelectionBar';
import { MoveToSwimlaneControl } from '@/features/tsld/components/MoveToSwimlaneControl';
import {
  MOVE_TO_SWIMLANE_LABEL,
  SWIMLANES_OFF_MOVE_REASON,
  type SwimlaneAssignment,
} from '@/features/tsld/model/swimlane-assignment';
import {
  CONFLICT_FLAGS,
  joinConflictReasons,
  type ConflictKey,
} from '@/features/tsld/render/conflicts';
import type { LogicPathMode } from '@/features/tsld/render/logic-path';
import type { ScopeGate } from '@/lib/scope-gate';
import { cn } from '@/lib/utils';

/** The write right a code panel shades itself with: the pen's, as the item beside it shows it. */
export interface SetCodeGate {
  writable: boolean;
  reason: string | null;
}

/** What the host renders inside the **Set code…** popover (`initialFocus` is the first field). */
export type SetCodePanel = (
  gate: SetCodeGate,
  initialFocus: React.RefObject<HTMLSelectElement | null>,
) => React.ReactNode;

/** What the arrow on **Follow logic** offers: the count the menu item names, and the write behind it. */
export interface FollowAllChoice {
  /** The bars a press would move: the same number a tall window's strip prints. */
  count: number;
  /** Why the menu item is shaded (too many, a press already moving, the Late-start overlay), or `null` when open. */
  reason: string | null;
  /** The workspace's whole-plan Follow logic: one write, one undo step. */
  onFollowAll: () => void;
}

/**
 * The context for the **floating selection-actions** bar (ADR-0031, Fork-2 default): the commands
 * that act on the currently-selected activity. The read action (open logic) is always available;
 * the mutating actions (edit / delete) are pen-gated as a set via `canEditSchedule`.
 */
export interface SelectionActionContext {
  /** The selected activity's display name — for the bar's accessible name + action labels. */
  targetName: string;
  /** Whether schedule edits are allowed now (role + pen); gates the mutating actions. */
  canEditSchedule: boolean;
  /**
   * Why a mutating action is shut, given a phrase naming what it does — `null` when it is open.
   * The same seam the main toolbar takes (`docs/TECH_DEBT.md` #114.1/#115): `canEditSchedule` has
   * already fused role and pen, so a sentence built from it alone is false for one of the two
   * readers it addresses.
   */
  scheduleRefusal: (action: string) => string | null;
  /** Whether the viewer may report progress (Contributor upward, role only — NOT pen-gated); gates the
   * `progress` item exactly like the toolbar's Update-progress command (`canProgress`). */
  canReportProgress: boolean;
  /** Their role can never edit the plan: editing commands are left out, not shaded. */
  roleCannotEdit?: boolean;
  /**
   * Whether the viewer may write notes (Contributor upward) — gates the `notes` item.
   *
   * Deliberately a **separate** right from {@link canEditSchedule}: ADR-0046 does not pen-gate
   * notes, so a Contributor annotates a plan somebody else is editing.
   */
  canWriteNotes: boolean;
  /**
   * The selection is a `WBS_SUMMARY` — the only kind of activity that can be dissolved. A context
   * fact rather than a check inside the handler, so a non-summary selection cannot reach an action
   * the server would 422.
   */
  isSummary: boolean;
  /** Whether the selected activity carries a hand-placed `visualStart` there is anything to clear. */
  hasPlacement: boolean;
  /**
   * The conflict the selected activity leads with, or `null` when it is not flagged (ADR-0094 M4).
   *
   * Derived by the host from `CONFLICT_FLAGS` against the activity itself — the same single source
   * the count and the filter run — rather than read off the Next-conflict cursor. So the remedy is
   * offered whether a planner arrived by cycling or simply clicked the bar, which is what a remedy
   * attached to the OBJECT means (ADR-0093's discriminator).
   */
  conflictKey: ConflictKey | null;
  /**
   * **Every** conflict the selected activity matches, in `CONFLICT_FLAGS` order; `[]` when it is not
   * flagged. `conflictKey` is exactly `conflictKeys[0] ?? null` — the builder sets both from one
   * `matchingConflictFlags` call. The bar's reason line names all of them; the remedy answers the
   * leading one only (ADR-0094 D5).
   */
  conflictKeys: readonly ConflictKey[];
  /** Whether clearing a hand-placed placement is actionable now, and why not — from the shared
   * `clearVisualPlacementGate`, so this and the command surface cannot drift. The SAME
   * `BulkActionGate` type the plural bar uses, imported rather than re-typed: a third structurally
   * identical gate object is how two of them end up disagreeing about what `reason: null` means. */
  clearPlacement: BulkActionGate;
  /** Withdraw the selected activity's hand-placed `visualStart`. */
  onClearVisualPlacement: () => void;
  /**
   * The arrow beside **Follow logic**: let every bar the whole-plan offer counts follow its logic in
   * one write (ADR-0216 D6). `null` or absent when it is not offered here: the host sets it only on a
   * short window, where the standing offer is omitted, and only for a selected bar that offer counts,
   * when two or more bars are counted. Optional so a host that has no whole-plan offer says nothing.
   */
  followAll?: FollowAllChoice | null;
  /** Open the activity editor where a conflict actually lives. Opaque on purpose: `features/tsld`
   * must not import `ActivityEditorPurpose` from `features/activities` (§5/§12), so the composition
   * root maps this the way it already maps the bar's other editor callbacks. */
  onOpenEditorAt: (at: 'constraint' | 'resources') => void;
  onOpenLogic: () => void;
  /** Open the selected activity's **Notes** tab (ADR-0062 gave notes a tab of their own). */
  onNotes: () => void;
  onEdit: () => void;
  onDelete: () => void;
  /** Dissolve the selected summary — remove the grouping, keep the work. */
  onDissolve: () => void;
  /**
   * Duplicate the selected activity (`docs/specs/activity-copy-paste/` M1). Wired regardless of the
   * flag; the `duplicate` item that calls it is only registered when the flag is on.
   */
  onDuplicate: () => void;
  /**
   * Duplicate the selected **summary and its whole subtree** (M2, US-2) — a confirmed action,
   * because it creates as many activities as the band holds.
   *
   * A separate callback rather than a branch inside `onDuplicate`, for the reason Dissolve is
   * separate from Delete: the two operations differ in what they create, what they confirm and what
   * they announce, and one entry point is how they end up sharing one sentence.
   */
  onDuplicateBand: () => void;
  /**
   * **Move to swimlane…** for the selected activity, or `null`/absent when swimlanes are not offered
   * here (the plan has none, the host cannot plan the write). Omitted rather than lit and inert, like
   * every other item whose precondition is the plan's; where they exist but are not drawn it is
   * shaded with a reason instead (`assignment.shown`, ADR-0082/0204).
   */
  moveToSwimlane?: {
    assignment: SwimlaneAssignment;
    ids: readonly string[];
    names: readonly string[];
  } | null;
  /**
   * **Set code…** for the selected activity, or `null`/absent when the plan has no code types (the
   * plan's precondition, so the item is omitted rather than lit and inert). The host supplies the
   * panel as a render function because `features/plan-actions` must not import `features/codes`
   * (`docs/TECH_DEBT.md` #548): this file never learns what a code type is. `gate` is the pen's, so
   * the control inside can shade itself the way the item does.
   */
  setCode?: { panel: SetCodePanel } | null;
  /** Open the per-activity resource-assignment editor (entry-route win 2). Called by the
   * `resources` item, which is registered when the resource surface is on. */
  onResources: () => void;
  /** Open the progress editor (`ActivityProgressDialog`) for the selected activity. Called by the
   * `progress` item. */
  onProgress: () => void;
  /**
   * The workspace's `activityEditorGating.general`, carried through unchanged so an identity test
   * can assert this bar and the table shade Make milestone… from ONE object (ADR-0162 decision 4).
   * `null` in a host that offers no conversion.
   */
  definitionGate: ScopeGate | null;
  /** `deriveMakeMilestoneGate`'s verdict for the selected activity, computed once by the builder. */
  makeMilestone: MakeMilestoneGate;
  /** Open the Make milestone dialog for the selected activity. */
  onMakeMilestone: () => void;
  /**
   * Whether the Float paths panel is showing — the item's `aria-pressed`. A context **fact** rather
   * than a read of the panel's state from inside the registry, for the reason every other state on
   * this bar is one (ADR-0133 D6): the bar says what is true and the host owns where it came from.
   */
  floatPathsOpen: boolean;
  /**
   * Open Float paths on the selected activity, or close the panel if it is showing. `null` when the
   * host has no panel to open, in which case the item is **omitted** rather than lit and inert (the
   * ADR-0064 §7 dead end). It is a toggle because the panel's close path hands focus back to this
   * very control, which only exists to receive it while the bar is mounted.
   */
  toggleFloatPaths: (() => void) | null;
}

/**
 * The **canvas half** of the selection bar's context (ADR-0090 M2-T1): the three commands that act
 * on the selected activity *through the canvas* — zoom to it, isolate its logic, analyse its float
 * paths. They lived on Row 1 until M2 and were the single largest contribution to its pinned floor.
 *
 * **Deliberately a separate interface from {@link SelectionActionContext}, intersected rather than
 * merged.** The object actions are about the activity; these are about the view of it. Fusing them
 * into one interface would make "which half is missing?" unanswerable at the seam — the ADR-0062
 * lesson, where a gate object that had already fused role and pen could not say which one shut the
 * door. Here it is load-bearing for a different reason: the canvas half is **optional at the host**
 * (`TsldPanel`'s `selectionCanvas` prop), so its absence must be expressible.
 *
 * **State and callbacks only — no predicates, and that is the finding rather than a simplification.**
 * On Row 1 each of these three carried two or three shade reasons: `CANVAS_ONLY_REASON` (the Gantt
 * mounts no canvas), "Add an activity first", "Select an activity first". Every one is unreachable
 * here, because this bar renders **only from the canvas** and **only for a selection** — so
 * `canvasActive`, `hasDiagram`, `activityCount > 0` and `selectedActivity != null` all hold by
 * construction. The commands are simply enabled. That is ADR-0082's discriminating rule landing
 * where it belongs: *omit* when the action does not apply to the object, and with no selection there
 * is no object.
 *
 * The accepted cost is stated in `docs/specs/workspace-layout/implementation-plan.md`: a planner with
 * nothing selected no longer sees these commands shaded with the precondition that would teach them.
 */
export interface SelectionCanvasContext {
  /** Isolation is running — the main button's `aria-pressed`. */
  isolateActive: boolean;
  /** Which logic path is isolated; names the pressed button and ticks the menu. */
  isolateMode: LogicPathMode;
  /** Start isolation in the current/last mode, or exit it if running. */
  toggleIsolate: () => void;
  /** Pick a mode (and start isolating in it). */
  setIsolateMode: (mode: LogicPathMode) => void;
  /** Frame the viewport on the selected activity. */
  zoomToSelection: () => void;
}

/**
 * **`float-paths` is on this bar, and is deliberately NOT in {@link SelectionCanvasContext}.**
 *
 * It moved here from the command deck (toolbar-redesign M2-T4, ADR-0093: its `isEnabled` required a
 * selection, which makes the selected activity its subject). Until then this paragraph said the
 * opposite, and was right to: the item is an *analysis* that runs in the Gantt as well as the
 * diagram, so putting it in the canvas half would have deleted it from the Gantt. The plan that
 * once proposed exactly that (`implementation-plan.md` M2-T1 of the workspace-layout epic) conflated
 * **needs a selection** with **is a canvas command**.
 *
 * What made the move possible is that the Gantt DOES render this bar: `plan-workspace-toolbar.tsx`
 * mounts the same {@link SelectionActionsBar} in the Gantt's dock row, and the Gantt row menu is
 * derived from {@link selectionActionItems}. So the item lives in the object context
 * ({@link SelectionActionContext.floatPathsOpen}), reaches both views by construction, and
 * `float-paths-view-agnostic.structural.test.ts` still pins that the analysis imports nothing from
 * either view.
 */

/**
 * What the bar's items are actually typed over: the object actions, plus a **nullable** canvas half.
 *
 * Nested and nullable rather than a flat intersection, because the canvas half genuinely can be
 * absent — the Gantt renders this bar too, with `canvas: null`, so the two canvas-only items drop
 * out there — and the alternative (inert no-op defaults plus a separate "are these real?" boolean) is the
 * fused shape ADR-0062 warns about: two facts in one object where neither can be checked.
 * `canvas === null` is the whole statement, and the three items' `isVisible` reads exactly it.
 */
export type SelectionBarContext = SelectionActionContext & {
  /** The canvas commands, or `null` when the host has none to offer — see {@link SelectionCanvasContext}. */
  canvas: SelectionCanvasContext | null;
};

/** The phrase these five actions complete: "…to change this activity". The FRAME is chosen by
 * `ctx.scheduleRefusal` from the live role/pen state — see {@link SelectionActionContext}. */
const PEN_ACTION = 'change this activity';

/**
 * The reason a pen-gated item is shut, worded **once for the whole bar** (`docs/TECH_DEBT.md` #397).
 * Make milestone… shades with `definitionGate.reason` (ADR-0162 D6), so the five neighbours read the
 * same object first: a Viewer meets one role sentence across the bar, not two for one fact. The pen
 * wording is identical on both paths (`activity-editor-gating`'s `noPen` calls `penReason` with this
 * same action), and `scheduleRefusal` stays the fallback for a host that passes no gate.
 */
function penRefusal(ctx: SelectionActionContext): string | undefined {
  return ctx.definitionGate?.reason ?? ctx.scheduleRefusal(PEN_ACTION) ?? undefined;
}

/**
 * Why the Delete key is refused for the selected activity, or `null` when it is open — **the same
 * answer the bar's Delete button shades itself with** (`penGated` plus {@link penRefusal}), exported so
 * the key and the button cannot disagree about when deleting is allowed or what to say when it is not
 * (ADR-0218 D3). The fallback sentence is for a host that supplies no reason; a refusal is never silent.
 */
export function deleteRefusal(ctx: SelectionActionContext): string | null {
  if (ctx.canEditSchedule) return null;
  return penRefusal(ctx) ?? 'You can’t change this activity right now.';
}

/**
 * Where a double-click on the selected bar goes (ADR-0218 D4): the editor's General page when the bar's
 * Edit is usable, else its Progress page when Progress is, else nowhere, with **Edit's own refusal** to
 * say so. It reads the two items' own gates (`canEditSchedule`, `canReportProgress`) and Edit's own
 * sentence (`penRefusal`), so the gesture and the buttons cannot disagree about who may do what.
 */
export type DoubleClickRoute =
  { kind: 'edit' } | { kind: 'progress' } | { kind: 'refused'; reason: string };

export function doubleClickRoute(ctx: SelectionActionContext): DoubleClickRoute {
  if (ctx.canEditSchedule) return { kind: 'edit' };
  if (ctx.canReportProgress) return { kind: 'progress' };
  return {
    kind: 'refused',
    reason: penRefusal(ctx) ?? 'You can’t change this activity right now.',
  };
}

export const SET_CODE_LABEL = 'Set code…';
const PROGRESS_REASON = 'You don’t have permission to report progress';
// The same sentence `add-note` used on the command surface, kept verbatim so a planner who learnt
// the refusal there meets the identical wording here (`docs/specs/object-bar-defects/` M2).
const NOTES_REASON = 'You don’t have permission to add notes';

const ISOLATE_MODE_LABELS: Record<LogicPathMode, string> = {
  full: 'Full path',
  driving: 'Driving path',
};

const ISOLATE_OPTIONS_LABEL = 'Isolate logic path options';

/**
 * The **Isolate logic path** control (canvas nav, `docs/specs/canvas-nav/`, flag-on) — a **split
 * button** (mirroring {@link AddActivityControl}'s arm-vs-pick model): the **main** button starts /
 * exits isolation directly, and a separate **chevron** opens the mode menu (Full logic path / Driving
 * path only / Stop isolating). This is a deliberate TOGGLE-with-mode control — the main button carries
 * `aria-pressed` (unlike {@link ColourByControl}, which omits it, a11y-rec-3), so clicking the pressed
 * button EXITS isolate (`toggleIsolate`) rather than re-opening the menu (U1); when off it activates
 * isolate in the current/last mode. Keep this split + `aria-pressed`; don't "align" it to the plain
 * menu-buttons. The main button is the single roving stop (spreads `itemProps`); the chevron is a
 * pointer affordance (`tabIndex -1`) with a keyboard equivalent (ArrowDown/Up on the main button opens
 * the menu, the standard split-button keystroke). View-only (never pen-gated); shaded with a reason
 * when nothing is selected / no diagram. The dim + its a11y listbox marking + the live-region
 * announcement carry the state for SR users (WCAG 1.4.1 — never colour/dim alone).
 */
function IsolateControl({
  canvas: ctx,
  api,
}: {
  canvas: SelectionCanvasContext;
  api: ToolbarItemRenderApi;
}): React.ReactElement {
  const { triggerRef, open, anchor, close, toggle } = useMenuTrigger();
  const mainButtonRef = useRef<HTMLButtonElement>(null);
  const disabled = api.disabled;
  const modeLabel = ISOLATE_MODE_LABELS[ctx.isolateMode];
  const reasonId = useId();
  const reason = disabled ? api.disabledReason : undefined;
  // The reason is the tip (ADR-0204): the native `title` it replaces was hover-only. The `title`
  // also reached AT as the description (the `aria-label` pins the name), so the same sentence now
  // rides an `sr-only` span linked by `aria-describedby`, and the tip is `'reason-echo'`.
  const reasonTip = useTooltip({ content: reason, purpose: 'reason-echo' });
  const setTipRef = reasonTip.triggerProps.ref;
  const setMainButtonRef = useCallback(
    (el: HTMLButtonElement | null) => {
      setTipRef(el);
      mainButtonRef.current = el;
    },
    [setTipRef],
  );
  return (
    <>
      <span className="inline-flex items-center">
        <button
          {...api.itemProps}
          {...reasonTip.triggerProps}
          ref={setMainButtonRef}
          onFocus={(event) => {
            reasonTip.triggerProps.onFocus(event);
            api.itemProps.onFocus?.();
          }}
          type="button"
          aria-pressed={ctx.isolateActive}
          aria-disabled={disabled || undefined}
          aria-label={ctx.isolateActive ? `Isolate logic path: ${modeLabel}` : 'Isolate logic path'}
          {...(reason ? { 'aria-describedby': reasonId } : {})}
          {...(reason ? {} : { title: 'Isolate logic path' })}
          onClick={() => {
            // Primary affordance TOGGLES isolate (off → start in the current/last mode; on → exit),
            // so a pressed button exits rather than re-opening the menu (U1).
            if (!disabled) ctx.toggleIsolate();
          }}
          onKeyDown={(event) => {
            // Split-button keyboard equivalent: ArrowDown/Up (from the main button) opens the mode menu,
            // so keyboard users reach Full / Driving / Stop without a pointer on the chevron.
            if (!disabled && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
              event.preventDefault();
              toggle();
            }
          }}
          className={cn(
            // Isolate is the fourth MODAL tool (console epic M3-T2): while it is on, the canvas
            // shows a subset and the planner's next reading of the diagram is governed by it. Its
            // caret's menu being open is a different fact and takes the disclosure state below.
            // `api.activeKind`, not the literal `'armed'`: the registry declares which tools are
            // modal, and hard-coding it here makes that declaration decorative — the "plumbed to
            // nowhere" hazard the same diff documents fixing in this control's three siblings, and
            // which the accessibility review found still live on the fourth.
            toolbarControlVariants({
              state: ctx.isolateActive ? api.activeKind : 'rest',
              disabled,
            }),
            'rounded-r-none pr-1',
            // Icon-only, it is the width of its neighbours: 21 px where the workspace is scaled otherwise.
            '@max-selection-bar/dock:min-w-8 @max-selection-bar/dock:justify-center',
          )}
        >
          <Route aria-hidden="true" className="size-4" />
          <span className={toolbarLabelClass(api.labelState) ?? 'sr-only'}>
            {ctx.isolateActive ? `Isolating · ${modeLabel}` : 'Isolate'}
          </span>
          {reason ? (
            <span id={reasonId} className="sr-only">
              {reason}
            </span>
          ) : null}
          {reasonTip.tooltip}
        </button>
        <button
          ref={triggerRef}
          type="button"
          tabIndex={-1}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-disabled={disabled || undefined}
          aria-label={ISOLATE_OPTIONS_LABEL}
          title={ISOLATE_OPTIONS_LABEL}
          onClick={() => {
            if (!disabled) toggle();
          }}
          // `TOOLBAR_CARET_TARGET` — the 24 px floor §2.5.8 requires. This caret is the **third**
          // copy of the split-button affordance (`docs/TECH_DEBT.md` #76 asked for an extraction and
          // got two consumers, not three), and at `px-1` around a `size-3.5` chevron it measured
          // 22 px. **The fit gate DOES see it now** — this comment claimed the selection bar was
          // out of that gate's scope by decision (#124) while the same commit widened the sweep to
          // cover this bar (`e2e-workspace-fit/command-surface.spec.ts`, "every object action a
          // pointer can see, it can also reach"). Corrected rather than deleted, because the
          // constant is still what holds the floor and the gate is what proves it.
          className={cn(
            toolbarControlVariants({ state: open ? 'open' : 'rest', disabled }),
            'rounded-l-none px-1',
            TOOLBAR_CARET_TARGET,
          )}
        >
          <ChevronDown aria-hidden="true" className="text-muted-foreground size-3.5" />
        </button>
      </span>
      <Menu
        open={open}
        onClose={close}
        anchor={anchor}
        label="Isolate logic path"
        openerRef={triggerRef}
        restoreFocusRef={mainButtonRef}
      >
        <MenuSection label="Show the logic path" />
        <MenuItem
          selected={ctx.isolateActive && ctx.isolateMode === 'full'}
          onSelect={() => ctx.setIsolateMode('full')}
        >
          <Check
            aria-hidden="true"
            className={cn(
              'size-4',
              ctx.isolateActive && ctx.isolateMode === 'full' ? 'opacity-100' : 'opacity-0',
            )}
          />
          Full logic path
        </MenuItem>
        <MenuItem
          selected={ctx.isolateActive && ctx.isolateMode === 'driving'}
          onSelect={() => ctx.setIsolateMode('driving')}
        >
          <Check
            aria-hidden="true"
            className={cn(
              'size-4',
              ctx.isolateActive && ctx.isolateMode === 'driving' ? 'opacity-100' : 'opacity-0',
            )}
          />
          Driving path only
        </MenuItem>
        {ctx.isolateActive ? (
          <MenuItem onSelect={() => ctx.toggleIsolate()}>
            <span aria-hidden="true" className="size-4" />
            Stop isolating
          </MenuItem>
        ) : null}
      </Menu>
    </>
  );
}

/**
 * The **find read-out** — how many activities the live search matches, and
 * which one the planner is standing on.
 *
 * Modelled on {@link CurrentConflictStatus} down to the `aria-hidden`, and for the same reason: the
 * spoken channel is the shared polite announcer `goToMatch` already writes to, so a second live region
 * here would say "Match 3 of 12" twice to a screen-reader user and once to nobody else. This is the
 * visible half only.
 *
 * Two states, and the difference matters: **"12 matches"** before the first Enter (the planner has
 * typed and wants to know whether it was worth pressing), **"3 of 12"** after (they are walking them).
 * Collapsing the two into one would make the read-out say a position the planner has not reached.
 */

/** The label of one conflict key, from the same table the announcer and the reason line read. */
function conflictReasonLabel(key: ConflictKey): string | undefined {
  return CONFLICT_FLAGS.find((flag) => flag.key === key)?.label;
}

/**
 * **The reason, as a line above the bar's controls** (conflict-reason-on-object, ADR-0186).
 *
 * Shown whenever the selected activity is flagged, however the planner arrived. It is a caption on
 * the object, not a toolbar item: it takes no roving stop and no Tab stop (no `tabindex`, no role),
 * is not a live region (a conflict is a standing condition; ADR-0132), and never truncates
 * (ADR-0184). It sits on its OWN line so the controls below it never reflow — an inline item cost a
 * line at 1912 x 1080 (`m0-measurement.md`), which is why this is not one.
 *
 * Every reason is named, joined as the announcer joins them; the remedy beside it answers the
 * leading one only. Not `aria-hidden`: where no described control exists (no placement, quick wins
 * off, a second flag behind a leading `barAction`) this text is the only channel.
 */
function ConflictReasonLine({ keys }: { keys: readonly ConflictKey[] }): React.ReactElement | null {
  if (keys.length === 0) return null;
  // `pointer-coarse:leading-4` (and the foot row's `pointer-coarse:py-0.5`) give back the 8 px that
  // keep the stage at 122 px with a conflict selected on a finger-sized 1024 x 600 window, over the
  // 120 px floor `e2e-minimap/viewport-cluster.spec.ts` holds. Coarse only: a finger-sized column is
  // wide enough that the line stays on one line, so the tighter leading never meets a wrapped line.
  const labels = keys.flatMap((key) => conflictReasonLabel(key) ?? []);
  return (
    <p
      data-conflict-reason=""
      className={cn(
        'flex items-start gap-1.5 px-2 text-sm leading-5 pointer-coarse:leading-4',
        CONFLICT_READOUT_TEXT,
      )}
    >
      <TriangleAlert
        aria-hidden="true"
        className={cn('mt-0.5 size-4 pointer-coarse:mt-0', CONFLICT_READOUT_ICON)}
      />
      <span>{joinConflictReasons(labels, 'start')}</span>
    </p>
  );
}

/**
 * The conflict remedy, rendered from {@link CONFLICT_REMEDIES} (ADR-0094 M4).
 *
 * A `render` item rather than a plain button because its **label is data**: the map decides both the
 * copy and what activating it does, and `ToolbarItem.label` is a static string. That is the same
 * constraint that kept the conflict COUNT off the Next-conflict button — but the answer differs, and
 * for a reason worth stating. There, a variable-width label on a demotable button would have
 * re-run the width ladder on every click. Here the bar is a short, transient, non-demoting strip, so
 * a `render` item costs it nothing.
 *
 * **It renders only the `openEditorAt` remedies, and that is a decision rather than a gap.** The
 * third remedy — clearing a hand-placed `visualStart` — is an action the bar already carries in its
 * own right (M4-T1 moved it here from the command surface), available to every activity in Visual
 * mode whether or not it is flagged. Rendering a conflict-flavoured twin beside it would be
 * ADR-0093's defect reproduced inside one surface, one day after removing it between two.
 *
 * **Not pen-gated, and not shaded.** Both routes only OPEN the editor, which is a read; the editor
 * itself gates every write it offers (ADR-0060's per-scope save). Shading the route would leave a
 * Viewer looking at a flagged bar with no way to see what is wrong with it — which is the dead end
 * ADR-0082 exists to prevent, not an application of it.
 */
/**
 * The popover behind **Move to swimlane…** on the single-activity bar. A component and not inline in
 * `render` because the panel takes focus on the select, which needs a ref; and the panel is portalled
 * out of the toolbar but not out of its React tree, so an arrow key pressed in the select would
 * otherwise bubble to the toolbar's roving handler and walk focus off the field the reader is on.
 */
function MoveToSwimlaneItem({
  ctx,
  api,
}: {
  ctx: SelectionBarContext;
  api: ToolbarItemRenderApi;
}): React.ReactElement | null {
  const selectRef = useRef<HTMLSelectElement>(null);
  if (!ctx.moveToSwimlane) return null;
  return (
    <ToolbarPopover
      label={MOVE_TO_SWIMLANE_LABEL}
      icon={<Layers className="size-4" />}
      itemProps={api.itemProps}
      labelState={api.labelState}
      initialFocus={selectRef}
      {...(api.disabled ? { disabled: true } : {})}
      {...(api.disabled && api.disabledReason ? { disabledReason: api.disabledReason } : {})}
    >
      <ArrowKeysStayInPanel>
        <MoveToSwimlaneControl
          assignment={ctx.moveToSwimlane.assignment}
          ids={ctx.moveToSwimlane.ids}
          names={ctx.moveToSwimlane.names}
          gate={{ writable: ctx.canEditSchedule, reason: penRefusal(ctx) ?? null }}
          selectRef={selectRef}
        />
      </ArrowKeysStayInPanel>
    </ToolbarPopover>
  );
}

/**
 * The popover behind **Set code…**: the {@link MoveToSwimlaneItem} shape, for the same two reasons —
 * the panel takes focus on its first field, which needs a ref, and it is portalled out of the toolbar
 * but not out of its React tree, so the arrows must be kept from the toolbar's roving handler.
 */
/** `writable` is derived from the reason so the two cannot disagree: writable ⇔ nothing refuses. */
function setCodeGate(ctx: SelectionActionContext): {
  writable: boolean;
  reason: string | null;
} {
  const reason = penRefusal(ctx) ?? null;
  return { writable: reason == null, reason };
}

function SetCodeItem({
  ctx,
  api,
}: {
  ctx: SelectionBarContext;
  api: ToolbarItemRenderApi;
}): React.ReactElement | null {
  const selectRef = useRef<HTMLSelectElement>(null);
  if (!ctx.setCode) return null;
  return (
    <ToolbarPopover
      label={SET_CODE_LABEL}
      icon={<Tag className="size-4" />}
      itemProps={api.itemProps}
      labelState={api.labelState}
      initialFocus={selectRef}
      {...(api.disabled ? { disabled: true } : {})}
      {...(api.disabled && api.disabledReason ? { disabledReason: api.disabledReason } : {})}
    >
      <ArrowKeysStayInPanel>{ctx.setCode.panel(setCodeGate(ctx), selectRef)}</ArrowKeysStayInPanel>
    </ToolbarPopover>
  );
}

function ConflictRemedyControl({
  ctx,
  api,
}: {
  ctx: SelectionActionContext;
  api: ToolbarItemRenderApi;
}): React.ReactElement | null {
  const key = ctx.conflictKey;
  const reasonId = useId();
  // `barAction` renders nothing: that remedy is an item the bar already carries, and a second copy
  // of it would be ADR-0093's defect inside one surface. `isVisible` on the registry item says the
  // same thing, so this is a belt-and-braces guard rather than the rule's only home — and it is the
  // reason `conflict-remedy.structural.test.ts` asserts every `barAction.itemId` resolves to a real
  // registered item. A pointer into a registry is only as good as the id being right.
  if (!key) return null;
  const remedy = CONFLICT_REMEDIES[key];
  if (remedy.kind !== 'openEditorAt') return null;
  return (
    <>
      <button
        // `api.itemProps` already carries the focusable marker for a non-presentational render item;
        // repeating it was harmless duplication the accessibility gate asked to remove.
        {...api.itemProps}
        type="button"
        // The remedy's DESCRIPTION is the reason it answers, so a keyboard or screen-reader user
        // who Tabs here hears why before acting. A description, never part of the name.
        aria-describedby={reasonId}
        onClick={() => ctx.onOpenEditorAt(remedy.at)}
        className={cn(toolbarControlVariants({}), 'gap-1.5')}
      >
        <TriangleAlert aria-hidden="true" className="size-4 shrink-0" />
        <span className="truncate">{remedy.label}</span>
      </button>
      {/* A SIBLING of the button, and `hidden`: an `aria-describedby` reference is still computed
          from a hidden node, whereas text inside the button would be content and so become part of
          its accessible name ("Review the constraint…Constraint not met"). */}
      <span id={reasonId} hidden>
        {conflictReasonLabel(key)}
      </span>
    </>
  );
}

const FOLLOW_LOGIC_LABEL = 'Follow logic';

/**
 * **A `TriangleAlert` when Follow logic IS the conflict's remedy, an `Eraser` otherwise.** Asked of the
 * remedy map, not of a key literal (one-planning-surface M-D): this read `conflictKey ===
 * 'visualConflict'` until the placement conflict split in two, and a second hard-coded key beside a
 * total `Record` is the drift that record exists to prevent. `visualLaterThanBound`'s remedy is a
 * ROUTE, rendered as its own button, so Follow logic stays an ordinary `Eraser` there: two
 * alert-flavoured controls would make neither of them the answer.
 */
function followLogicIcon(ctx: SelectionActionContext): React.ReactElement {
  const remedy = ctx.conflictKey === null ? null : CONFLICT_REMEDIES[ctx.conflictKey];
  return remedy?.kind === 'barAction' && remedy.itemId === 'clear-visual-placement' ? (
    <TriangleAlert className="size-4" />
  ) : (
    <Eraser className="size-4" />
  );
}

/**
 * When Follow logic IS the conflict's remedy it carries the reason as its description, so a Viewer
 * reaching the shaded button hears why it is there. Asked of the remedy map, like the icon;
 * `visualLaterThanBound`'s route carries its own.
 */
function followLogicDescription(ctx: SelectionActionContext): string | undefined {
  const remedy = ctx.conflictKey === null ? null : CONFLICT_REMEDIES[ctx.conflictKey];
  return remedy?.kind === 'barAction' &&
    remedy.itemId === 'clear-visual-placement' &&
    ctx.conflictKey !== null
    ? conflictReasonLabel(ctx.conflictKey)
    : undefined;
}

/** The count in the menu item's name, so the reader sees how far it reaches before pressing. */
export function followAllLabel(count: number): string {
  return `Let all ${String(count)} bars follow their logic`;
}

/**
 * **Follow logic, and on a short window its arrow** (ADR-0216 D6). Today's plain button unless the
 * host offers {@link FollowAllChoice}; then the toolbar's own split button (Add and Link are the
 * precedent): the primary half is unchanged (this bar only), the arrow opens one item that lets every
 * counted bar follow in one write.
 *
 * **Shaded the way the plain button is, to every input** (ADR-0204): without the pen, or under the
 * Late-start overlay, both halves carry the shared gate's reason. The menu item has its own reason on
 * top of that (over the write's limit, a press already moving) and stays focusable (ADR-0082). The
 * menu returns focus to the primary, never the arrow, which is not a roving stop (WCAG 2.4.3).
 */
function FollowLogicControl({
  ctx,
  api,
}: {
  ctx: SelectionActionContext;
  api: ToolbarItemRenderApi;
}): React.ReactElement {
  const { triggerRef, open, anchor, close, toggle } = useMenuTrigger();
  const primaryRef = useRef<HTMLButtonElement>(null);
  const icon = followLogicIcon(ctx);
  const description = followLogicDescription(ctx);
  const choice = ctx.followAll ?? null;
  if (choice === null) {
    return (
      <ToolbarButton
        itemId={api.itemProps['data-toolbar-item']}
        label={FOLLOW_LOGIC_LABEL}
        icon={icon}
        labelState={api.labelState}
        activeKind={api.activeKind}
        disabled={api.disabled}
        disabledReason={api.disabledReason}
        srDescription={description}
        tabIndex={api.itemProps.tabIndex}
        onActivate={ctx.onClearVisualPlacement}
        {...(api.itemProps.onFocus ? { onFocus: api.itemProps.onFocus } : {})}
      />
    );
  }
  return (
    <>
      <ToolbarSplitButton
        activeKind={api.activeKind}
        itemProps={api.itemProps}
        primaryRef={primaryRef}
        caretRef={triggerRef}
        open={open}
        disabled={api.disabled}
        {...(api.disabledReason
          ? {
              primaryDisabledReason: api.disabledReason,
              caretDisabledReason: api.disabledReason,
            }
          : {})}
        {...(description ? { primaryDescription: description } : {})}
        labelState={api.labelState}
        title={FOLLOW_LOGIC_LABEL}
        icon={icon}
        label={FOLLOW_LOGIC_LABEL}
        caretLabel="More Follow logic choices"
        onPrimary={ctx.onClearVisualPlacement}
        onOpenMenu={toggle}
      />
      <Menu
        open={open}
        onClose={close}
        anchor={anchor}
        label="Follow logic choices"
        openerRef={triggerRef}
        restoreFocusRef={primaryRef}
      >
        <MenuItem
          onSelect={choice.onFollowAll}
          disabled={choice.reason !== null}
          {...(choice.reason === null ? {} : { disabledReason: choice.reason })}
        >
          {followAllLabel(choice.count)}
        </MenuItem>
      </Menu>
    </>
  );
}

/**
 * The bar's groups, left to right: the activity's own actions, then the viewing controls (ADR-0187).
 * `Toolbar`'s canonical order puts `find` first, which put the conflict remedy behind three viewing
 * controls, two lines under its reason, and made Zoom to selection (Diagram) or Float paths (Gantt)
 * the first Tab stop for every selection. One static order for every selection, flagged or not, so
 * a control never moves under the cursor as the selection changes (ADR-0094 refuses a per-context
 * order; this is not one).
 */
export const SELECTION_BAR_GROUP_ORDER: readonly ToolbarGroupId[] = ['object', 'find'];

/**
 * The selection object-actions, expressed as toolbar items over {@link SelectionActionContext}. Order:
 * Logic → (Progress) → (Resources) → (Steps) → Edit → Delete. Labels use the activities-table's
 * vocabulary — **Logic / Edit / Delete** (wording convergence) — so the same operation reads the same
 * on the canvas and in the table. The **Progress**, **Resources** and **Steps** items are entry-route
 * additions. Progress is role-gated (Contributor+, `canReportProgress`);
 * Resources is ungated (view-ish; the dialog gates writes); Steps hides for a duration-derived selection — matching the table's Steps row
 * action. None of the three is pen-gated (only Edit/Delete are).
 *
 * Every item pins `labelVisibility: 'always'` — this is a compact floating bar of five actions where the
 * name **is** the affordance, so a label is not something to trade away for width. The bar wraps
 * rather than overflowing.
 */
/**
 * **Which flippable items carry a `lostReason`, decided one at a time** (`use-focus-handoff.ts`).
 *
 * A sentence is added only where it is TRUE of the condition both before and after the change, and
 * omitted rather than invented everywhere else — the register's most-repeated defect is one correct
 * pattern applied to a control and not its neighbour, and its mirror is a pattern applied to a
 * neighbour it was never right for.
 *
 * Carries one: `conflict-remedy`, `duplicate`, `duplicate-band`, `dissolve`, `make-milestone`,
 * `clear-visual-placement`. Each names a condition of the selected activity or the plan, which is
 * what a reader needs to hear when it vanishes.
 *
 * Deliberately does NOT:
 *
 * - `zoom-to-selection` and `isolate-logic` (`canvas !== null`). These leave only when the reader
 *   themselves switches to the Gantt, which moves focus to the button they pressed — in a different
 *   container. Nothing else can remove them, so the handoff's premise never holds.
 * - `edit`. It has no `isVisible` at all since the ADR-0093 M5 pass; it is shaded, not omitted.
 * - `next-conflict-status`, which is `presentational` — it never holds a roving stop, so it cannot
 *   be the thing focus was on.
 * - `pen`. It survives a peer TAKING the pen; what would remove it is the
 *   lock feature itself going away mid-session, and any sentence about that would be a guess.
 */
export const selectionActionItems: ToolbarItem<SelectionBarContext>[] =
  defineToolbar<SelectionBarContext>(
    omitForReaders<SelectionBarContext>(
      omitForReaders<SelectionBarContext>(
        [
          // ── The conflict remedy (ADR-0094 M4) ───────────────────────────────────────────────────
          //
          // **Deliberately NOT gated on the Next-conflict navigation**, which is a way of FINDING a flagged
          // activity; the flag on the activity is the
          // engine's and is real whether or not that navigation exists. A planner who reaches a conflicted
          // bar by clicking it, or by the Has-conflict filter, should be offered the remedy — gating it
          // would make the fix reachable only through one route to the problem. Said here because the
          // component gate asked whether it was an oversight, and every other flag interaction in these
          // registries is annotated.
          //
          // FIRST, and conditional: it is present only when the selected activity is actually flagged, and
          // when it is, it is the reason a planner is looking at this bar at all. Everything after it is
          // what you can do to any activity; this is what is wrong with THIS one.
          //
          // **`order: -1` only ever ranked it within its group**, and until ADR-0187 the `find` group sorted
          // ahead of `object`, so on the Diagram it was the FOURTH control, behind Zoom to selection, Isolate
          // and Float paths, one or two lines under the sentence it answers (measured in
          // `docs/specs/selection-bar-fit/m0-measurement.md`: line 2 of the bar in every cell but one).
          // `SELECTION_BAR_GROUP_ORDER` below puts `object` first, which is what makes this comment true.
          //
          // One item, not one per conflict type. The `label` a `ToolbarItem` carries is a plain string, so
          // three types would otherwise mean three registrations differing only in copy — and the registry
          // has a precedent both ways (`duplicate`/`duplicate-band` are two items on inverse predicates).
          // Here the types are mutually exclusive by construction (`leadingConflictKey` returns one), so
          // one item reading its label from the remedy map keeps the map the single source rather than
          // spreading it across three registry entries that could each drift.
          {
            id: 'conflict-remedy',
            group: 'object',
            labelVisibility: 'always',
            order: -1,
            // A placeholder: the live label comes from the remedy map via `render`. `defineToolbar`
            // rejects an empty label, and the overflow menu reads `item.label` directly.
            label: 'Fix this conflict',
            icon: <TriangleAlert className="size-4" />,
            // Visible only for a conflict whose remedy is a ROUTE. A `barAction` remedy is already on the
            // bar as its own item, so registering a second control for it would duplicate it — and an
            // item that renders `null` while claiming a roving stop is worse than one that is absent.
            isVisible: (ctx) =>
              ctx.conflictKey !== null &&
              CONFLICT_REMEDIES[ctx.conflictKey].kind === 'openEditorAt',
            lostReason: 'This appears only while the selected activity has a conflict to resolve.',
            render: (ctx, api) => <ConflictRemedyControl ctx={ctx} api={api} />,
          },
          {
            id: 'open-logic',
            group: 'object',
            labelVisibility: 'always',
            order: 0,
            label: 'Logic',
            icon: <Waypoints className="size-4" />,
            onActivate: (ctx) => ctx.onOpenLogic(),
          },
          /**
           * **Notes — moved here from the command surface** (`docs/specs/object-bar-defects/` M2).
           *
           * It lived on the command deck as `Add note`, and the Gantt hid it there on the stated ground
           * that "the object bar is docked in the Gantt with a correctly-labelled route". **There was no
           * such route**: this bar had no notes item, `Logic` opens the Logic tab, and the Gantt row menu
           * mirrors this roster — so a planner working in the Gantt could not reach an activity's notes
           * at all. The reasoning described a replacement that did not exist.
           *
           * It belongs here rather than in both places. `add-note`'s `isEnabled` consulted the selection,
           * which is ADR-0093's discriminator verbatim: an action whose subject is the selected object
           * belongs on the object's surface. That ADR deleted `Report progress` from the command surface
           * for exactly this, so adding a second copy here would have re-created the defect it removed —
           * and `selection-duplication.structural.test.ts` could not have caught it, because it compares
           * ids and labels and `add-note`/"Add note" collides with neither `notes` nor "Notes".
           *
           * **Not pen-gated** (ADR-0046 — notes are a Contributor action, like progress), so it takes the
           * role gate alone. The reason puts the permanent condition BEFORE the transient one, which is
           * the wording `add-note` arrived at: a reader without the right is told that, not misleadingly
           * told to select something first.
           *
           * Sits next to `Logic` because that is where a planner last reached it — `Add note` opened the
           * Logic panel and scrolled to a Notes section until ADR-0062 gave notes a tab.
           */
          {
            id: 'notes',
            group: 'object',
            labelVisibility: 'fits',
            order: 0.5,
            label: 'Notes',
            description: 'Add or read notes on this activity.',
            srDescription: () => 'Add or read notes on this activity.',
            icon: <StickyNote className="size-4" />,
            isEnabled: (ctx: SelectionActionContext) => ctx.canWriteNotes,
            disabledReason: (ctx: SelectionActionContext) =>
              ctx.canWriteNotes ? undefined : NOTES_REASON,
            onActivate: (ctx: SelectionActionContext) => ctx.onNotes(),
          } satisfies ToolbarItem<SelectionActionContext>,
          {
            id: 'progress',
            group: 'object',
            labelVisibility: 'always',
            order: 1,
            /**
             * **`Progress`, not `Report progress`, and renamed on BOTH surfaces in one commit.**
             *
             * The UX review declined this shortening on a specific ground rather than a stylistic
             * one: `:423-425` requires this bar's labels to match the activities table's, "so the
             * same operation reads the same on the canvas and in the table", and renaming here
             * alone would have split that vocabulary across three surfaces and left the fourth.
             * `ActivitiesTable.tsx` moved with it, which answers the objection instead of
             * overriding it.
             *
             * It is here because it is worth a LINE: measured, the row was 32 px from fitting on
             * one line at 1920 and this is 46 (`docs/specs/foot-row/m0-measurement.md`). A bare
             * noun beside `Logic` / `Resources` / `Steps` also reads consistently — those are the
             * same editor's tabs — and the verb survives below for anyone whose only channel is the
             * accessible name.
             *
             * **It survives on `srDescription`, and `description` alone would NOT have carried it.**
             * This first shipped with `description` only, whose docblock says in as many words that
             * it is "appended to the native hover `title`" (`toolbar-registry.ts:298-303`) — so the
             * verb reached a sighted mouse user hovering, and nobody else: not a screen-reader user,
             * not a sighted keyboard user, which is precisely the audience the sentence above
             * claimed to be covering. `srDescription` is the `aria-describedby` channel
             * (`toolbar-registry.ts:342-362`). Both are set, because the two audiences are
             * different and neither is served by the other's mechanism. The gate this fell through
             * is the one `ToolbarSplitButton.tsx:47-52` records having caught four times.
             */
            label: 'Progress',
            description: 'Report progress on this activity.',
            srDescription: () => 'Report progress on this activity.',
            icon: <ClipboardCheck className="size-4" />,
            // Role-gated, NOT pen-gated — progress is a Contributor action (the notes/progress
            // precedent), mirroring the toolbar's Update-progress command's `canProgress` gate.
            isEnabled: (ctx: SelectionActionContext) => ctx.canReportProgress,
            disabledReason: (ctx: SelectionActionContext) =>
              ctx.canReportProgress ? undefined : PROGRESS_REASON,
            onActivate: (ctx: SelectionActionContext) => ctx.onProgress(),
          } satisfies ToolbarItem<SelectionActionContext>,
          {
            id: 'resources',
            group: 'object',
            labelVisibility: 'fits',
            order: 2,
            label: 'Resources',
            description: 'Assign the people, plant and materials',
            icon: <Users className="size-4" />,
            onActivate: (ctx: SelectionActionContext) => ctx.onResources(),
          } satisfies ToolbarItem<SelectionActionContext>,
          /*
           * **`Steps` was here and is gone** (`docs/specs/object-bar-defects/` M1).
           *
           * It opened the SAME dialog on the SAME tab as `Progress`: `openActivityEditor` maps
           * `progress → { tab: 'progress' }` and `steps → { tab: 'progress', focusSteps: true }`, and
           * `focusSteps` feeds one prop — `autoFocusHeading` on the steps panel. Two controls differing
           * only in scroll position, with the same subject, permission and effect, which is ADR-0093's
           * discriminator failing inside one surface rather than between two.
           *
           * It was also the only item on this bar that HID rather than shaded without the pen, while
           * `Edit`, `Duplicate` and `Delete` beside it shade with a reason (ADR-0082). Shading it would
           * have fixed what a planner sees and kept what caused it.
           *
           * `focusSteps` and the `'steps'` purpose deliberately REMAIN: they are how the Progress tab
           * knows to land focus on the steps panel, and deleting a mapping to remove a button is a wider
           * change than the defect needs.
           */
          {
            id: 'edit',
            group: 'object',
            labelVisibility: 'always',
            order: 4,
            label: 'Edit',
            icon: <SquarePen className="size-4" />,
            penGated: true,
            disabledReason: (ctx) => penRefusal(ctx),
            onActivate: (ctx) => ctx.onEdit(),
          },
          // Duplicate — after Edit, and present for EVERY selection including a summary.
          //
          // It read `isVisible: (ctx) => !ctx.isSummary` until the M5 enablement pass, with a comment
          // saying "copying a band with its subtree is M2" — M2 whose model, tests and measurement had
          // all shipped, and whose only missing piece was this line. Three independent reviews found the
          // capability unreachable and its unit tests validating dead code. A summary now gets the action
          // under its own name, which is what US-1's acceptance criterion always said.
          //
          // TWO items on inverse `isSummary` predicates, which is this bar's established shape (Dissolve
          // and Delete already do exactly that) rather than one item that branches. `ToolbarItem.label` is
          // a plain string — only `icon` takes a context function, and deliberately so — so a single item
          // could not rename itself without widening a shared primitive for one caller.
          {
            id: 'duplicate',
            group: 'object',
            labelVisibility: 'fits',
            order: 4.5,
            label: 'Duplicate',
            description: 'Make a copy of this activity',
            icon: <Copy className="size-4" />,
            penGated: true,
            disabledReason: (ctx) => penRefusal(ctx),
            isVisible: (ctx: SelectionActionContext) => !ctx.isSummary,
            lostReason: 'This action does not apply to a WBS summary.',
            onActivate: (ctx: SelectionActionContext) => {
              ctx.onDuplicate();
            },
          } satisfies ToolbarItem<SelectionActionContext>,
          {
            id: 'duplicate-band',
            group: 'object',
            labelVisibility: 'fits',
            order: 4.5,
            label: 'Duplicate band',
            description: 'Copies the summary and every activity in it',
            icon: <Copy className="size-4" />,
            penGated: true,
            disabledReason: (ctx) => penRefusal(ctx),
            isVisible: (ctx: SelectionActionContext) => ctx.isSummary,
            lostReason: 'This action applies only to a WBS summary.',
            onActivate: (ctx: SelectionActionContext) => {
              ctx.onDuplicateBand();
            },
          } satisfies ToolbarItem<SelectionActionContext>,
          /**
           * **Make milestone… — icon-only, and only for a zero-duration task** (ADR-0162 decision 4).
           *
           * `labelVisibility: 'never'`, against this bar's every-item-carries-its-name rule, on a measurement:
           * M0-T5 found no labelled candidate that keeps the foot row on one line at 1646 (the shortest,
           * `Milestone…`, needs 116 px against 70 px of room), and a wrap costs the diagram 36 px on the
           * product owner's own screen, which ADR-0115 exists to prevent. The name still reaches everyone:
           * `ToolbarButton` pins it to `aria-label` and shows it in an ADR-0117 `name-echo` tooltip on
           * hover, focus and long-press. The two menus render the same {@link MAKE_MILESTONE_LABEL} as
           * text. Recorded in `docs/specs/zero-duration-task/agreement-round.md`.
           *
           * Pen-gated, and its reason comes from the derivation, whose pen or role branch reads the
           * editor's own `general` gate — so the sentence on this control and on the table's row action
           * is one string.
           */
          {
            id: 'make-milestone',
            group: 'object',
            labelVisibility: 'never',
            order: 4.7,
            label: MAKE_MILESTONE_LABEL,
            icon: <Diamond className="size-4" />,
            penGated: true,
            isVisible: (ctx) => ctx.makeMilestone.applies,
            isEnabled: (ctx) => ctx.makeMilestone.applies && ctx.makeMilestone.enabled,
            disabledReason: (ctx) =>
              ctx.makeMilestone.applies && !ctx.makeMilestone.enabled
                ? ctx.makeMilestone.reason
                : undefined,
            // True before and after: it leaves when a peer gives the task a duration, converts it, or
            // changes its type — every one of which makes it no longer a task with no duration.
            lostReason: 'This action applies only to a task with no duration.',
            onActivate: (ctx) => ctx.onMakeMilestone(),
          },
          // Dissolve — only for a summary selection. Registered
          // BEFORE Delete for the same reason the table's row menu orders them that way: the two are
          // neighbours in intent ("get rid of this grouping") and opposites in effect, so the
          // non-destructive one must be visible at the moment the destructive one is being chosen.
          {
            id: 'dissolve',
            group: 'object',
            labelVisibility: 'fits',
            order: 5,
            label: 'Dissolve',
            description: 'Remove the grouping and keep the work',
            icon: <Ungroup className="size-4" />,
            penGated: true,
            disabledReason: (ctx) => penRefusal(ctx),
            // Registered for every selection but only VISIBLE on a summary: `isSummary` is a
            // context fact, so a non-summary selection cannot reach an action that would 422.
            isVisible: (ctx: SelectionActionContext) => ctx.isSummary,
            lostReason: 'This action applies only to a WBS summary.',
            onActivate: (ctx: SelectionActionContext) => ctx.onDissolve(),
          } satisfies ToolbarItem<SelectionActionContext>,
          // ── Move to swimlane… (swimlanes M2-T10, ui-architecture C10) ───────────────────────────
          //
          // A popover with the `SelectField` and a Move button, not a submenu: `Menu` has none and no
          // typeahead, and a plan may hold a hundred swimlanes. Registered for every selection and VISIBLE
          // only where the host offers swimlanes — omitted while the plan has none (the source is `NONE`),
          // and shaded with the lens's way out while they are not drawn. Pen-gated as a set with Edit and Delete, so a reader without
          // the pen is told once, here, and the panel is never opened onto a control that cannot act.
          {
            id: 'move-to-swimlane',
            group: 'object',
            labelVisibility: 'fits',
            order: 5.7,
            label: MOVE_TO_SWIMLANE_LABEL,
            icon: <Layers className="size-4" />,
            penGated: true,
            // Shaded, never hidden, while swimlanes are off (ADR-0082, ADR-0204): the reason names the way
            // out, which is the lens, and comes before the pen's because it is the one a reader can act on
            // from here. Omitted only where the plan has no swimlanes to move to.
            isEnabled: (ctx) => ctx.moveToSwimlane?.assignment.shown !== false,
            disabledReason: (ctx) =>
              ctx.moveToSwimlane?.assignment.shown === false
                ? SWIMLANES_OFF_MOVE_REASON
                : penRefusal(ctx),
            isVisible: (ctx: SelectionActionContext) => ctx.moveToSwimlane != null,
            lostReason: 'Not available here: the plan has no swimlanes to move to.',
            render: (ctx, api) => <MoveToSwimlaneItem ctx={ctx} api={api} />,
          },
          // ── Set code… (P6 activity codes, M3-T4) ─────────────────────────────────────────────────
          //
          // The same popover-on-the-bar shape as Move to swimlane…, so the two read as siblings. Omitted
          // while the plan has no code type (nothing to set), shaded with the pen's sentence otherwise.
          {
            id: 'set-code',
            group: 'object',
            labelVisibility: 'fits',
            order: 5.75,
            label: SET_CODE_LABEL,
            icon: <Tag className="size-4" />,
            penGated: true,
            disabledReason: (ctx) => penRefusal(ctx),
            isVisible: (ctx: SelectionActionContext) => ctx.setCode != null,
            lostReason: 'Not available here: the plan has no code types yet.',
            render: (ctx, api) => <SetCodeItem ctx={ctx} api={api} />,
          },
          {
            id: 'delete',
            group: 'object',
            labelVisibility: 'always',
            order: 6,
            label: 'Delete',
            icon: <Trash2 className="size-4" />,
            penGated: true,
            disabledReason: (ctx) => penRefusal(ctx),
            onActivate: (ctx) => ctx.onDelete(),
          },
          // ── Follow logic (named Clear visual start until 2026-11-11) — MOVED here from the command surface (ADR-0094 M4-T1) ──────────
          //
          // Its `isEnabled` consulted `ctx.selectedActivity`, which is ADR-0093's discriminator verbatim:
          // an action whose subject is the selected object belongs on the object's surface. It was one of
          // the four selection-consulting command-surface items that ADR-0093 enumerated and left alone,
          // because at the time only `update-progress` had a twin. This epic gives it one — the
          // `visualConflict` remedy IS this action — so rather than duplicate it, it moves.
          //
          // `selection-duplication.structural.test.ts` was verified RED against the two-copy state before
          // the command-surface item was deleted: the gate covers this by construction, which was the
          // whole point of deriving both rosters from the registries rather than listing them.
          //
          // Order 6.5 — after Delete, so it demotes to the `⋯` FIRST under width pressure. It is the
          // rarest action on the bar. The second half of that sentence said "and the only one that is
          // inert outside Visual mode", which stopped being true with the mode (M-F-T6): there is one
          // planning surface, so every plan can carry a placement and every plan can clear one.
          {
            id: 'clear-visual-placement',
            group: 'object' as const,
            labelVisibility: 'fits' as const,
            order: 6.5,
            label: 'Follow logic',
            description: 'Put the bar back where its links allow',
            // **The predicate moved from the PLAN to the ACTIVITY** (M-F-T6), and the measurement
            // is what moved it.
            //
            // foot-row-and-deck M1 omitted this control outside Visual mode on ADR-0082's
            // discriminator — the action did not APPLY to a plan scheduled Early, because such a
            // plan had no hand-placed start anywhere in it. The collapse removes that condition:
            // every plan can hold a placement. The first version of this change therefore made the
            // item unconditional, and **`e2e-workspace-chrome/dock.spec.ts` went red on its
            // equality**, which is precisely what that gate's docblock says the equality is for
            // ("if a future milestone genuinely needs to spend canvas on a selection, this number
            // is the conversation").
            //
            // Measured (`measure-toolbar/m-f-foot-row.spec.ts`, 2026-09-20): this control is
            // **146 px** of a bar summing **989 px**, against 1038 px of room at 1920, **958 at
            // 1646** and **752 at 1440** — so unconditionally it costs the diagram **0 / 36 / 76
            // px**. The 1646 figure is the product owner's own screen.
            //
            // So the honest successor to the plan-level predicate is the activity-level one: an
            // activity nobody has PLACED has no placement to clear, which is ADR-0082's omit clause
            // stated about the object rather than about the plan. The row grows only when a placed
            // activity is selected — exactly when this control is wanted.
            //
            // **`conflict-remedy.ts` rejected this refinement at T6 and its stated reason was
            // wrong**, which is recorded there rather than quietly reversed: it cited ADR-0094
            // refusing a per-context ORDER (because re-ordering moves controls under a planner's
            // cursor) and applied it to per-context VISIBILITY, which this bar already does three
            // times over — `isSummary` gates Dissolve, Duplicate and Duplicate band, with the
            // `lostReason` machinery built for exactly that.
            isVisible: (ctx: SelectionActionContext) => ctx.hasPlacement,
            // The ADR-0135 handoff sentence. A peer holding the pen can clear this activity's
            // placement, so the control really can leave under a reader's focus ring — the same
            // hazard `docs/TECH_DEBT.md` #204(c) measured, now produced by an activity write rather
            // than a plan one. Present tense, true before and after, which is what makes a static
            // string honest here.
            lostReason: 'This activity no longer has a hand-placed start to clear.',
            /**
             * **A `TriangleAlert` when this IS the conflict's remedy, an `Eraser` otherwise.**
             *
             * The ux gate's blocking finding, and it is the epic's own purpose failing on its
             * commonest conflict type. The two route remedies render first, ahead of Logic, with a
             * conflict icon; this one sits last, after Delete, with a neutral icon — so a planner
             * who pressed Next conflict, read "visual placement conflict" and landed on the bar had
             * to hunt nine controls for the one that answers it. The `barAction` decision (do not
             * render a twin) is right and stays; what it left out was any signal at all.
             *
             * The icon rather than the position, because `order` is static and a per-context order
             * would re-run the width ladder as the selection changes — moving controls under the
             * planner's cursor, which is exactly what kept the count off the `next-conflict` label.
             * `icon` already takes a ctx form for precisely this kind of state.
             */
            // The same two functions the render below calls, so the plain button and the split one cannot
            // disagree about the glyph or the description (the registry still declares them: the
            // structural tests and the overflow of any future surface read the item, not the control).
            icon: followLogicIcon,
            srDescription: followLogicDescription,
            penGated: true,
            // The shared `clearVisualPlacementGate`'s verdict, computed once by the host and passed
            // in — never re-derived here. Two independent copies of a four-condition ladder is how
            // the count and the filter came to disagree about the word "conflict" in the first place.
            isEnabled: (ctx: SelectionActionContext) => ctx.clearPlacement.enabled,
            disabledReason: (ctx: SelectionActionContext) => ctx.clearPlacement.reason ?? undefined,
            render: (ctx: SelectionActionContext, api: ToolbarItemRenderApi) => (
              <FollowLogicControl ctx={ctx} api={api} />
            ),
          },
          // ---------------------------------------------------------------- canvas commands (M2-T1)
          //
          // A separate `find` group, so the primitive draws its rule between "what to do with this
          // activity" and "how to look at it". Neither is pen-gated: looking is not editing. **It renders
          // AFTER the activity's own actions** (`SELECTION_BAR_GROUP_ORDER`, ADR-0187): the bar's subject is
          // the activity, so what you can do to it leads and how to look at it trails.
          //
          // `labelVisibility: 'always'` matches the object actions above rather than the Row-1 registrations
          // these replace, and the reason is the surface: this is a compact bar of a handful of commands
          // where the name IS the affordance, not a 25-item row rationing width.
          //
          // **This paragraph was here TWICE**, in near-identical copies, and the deleted one still said
          // "none of the three" after `float-paths` left. A comment that disagrees with its neighbour
          // about how many items it governs is the drift class this repository keeps filing, and it was
          // sitting in the block being edited.
          //
          // **`zoom-to-selection` KEEPS its label, and the round trip is worth recording.** M1 made it
          // `labelVisibility: 'never'`: at ten items the bar needed 1037.4 px against 775.6 px at 1646, so it
          // wrapped and the diagram paid 36 px, and dropping this one label plus omitting
          // `clear-visual-placement` was the measured fix.
          //
          // **M4 then widened the container by 231 px and nobody re-asked.** Bounding the plan's facts
          // handed that width to the dock, so the arithmetic M1 chose against no longer held — the
          // architecture review caught it, and it is the ADR-0113 rule (re-verify the PROBLEM, not only
          // the design) applied inside one epic. Re-measured with the label restored: **41 px in both
          // states at 1920 AND 1646**, the two widths the product owner actually uses, and 77 px at 1440
          // with a selection. They chose the label, with that cost stated.
          //
          // So the surface rule this file states one paragraph up survives intact: every item on this
          // bar carries its name, because the name IS the affordance here. The deck's `'never'` items
          // exist for glyphs a stranger cannot guess wrong, and a crosshair is not one of them.
          //
          // Moving these two to the command deck instead was approved and then **withdrawn on its own
          // measurement**: the deck goes two lines → three at 1646, costing 58 px to save 36. See
          // `docs/specs/workspace-foot-and-deck/m0-measurement.md`.
          //
          // **Two things a future reader will reach for, and neither works here.**
          //
          // `'roomy'` — the label that goes below the deck's container width — is **not available on this
          // bar**. `Toolbar` is not a container, so `resolveLabelVisibility` turns it into `'always'`
          // here, and a label that looks width-conditional and is not would read as a promise. `'never'`
          // is the only lever that exists on this surface.
          //
          // And this is **not** a reversal of ADR-0114 D7, which declined to shorten this item's label
          // text on WCAG 2.4.6 grounds. The accessible name is unchanged — `ToolbarButton` pins it to
          // `aria-label` exactly when the visible label is withheld. Only the painted text goes.
          //
          // Their Row-1 "Coming soon" placeholders are deliberately NOT
          // reproduced: a placeholder earns its place on a persistent row a planner scans, and this is a
          // transient contextual bar of live actions where an inert row is noise.
          {
            id: 'zoom-to-selection',
            group: 'find',
            labelVisibility: 'fits',
            order: 7,
            // 'Zoom to selection', not the shorter 'Zoom to' this first shipped with. The bar is
            // named "Actions for <activity>", so in context the short form reads fine — but an
            // accessible name has to stand on its own in a screen reader's control list, where
            // "Zoom to" is a sentence with its object missing (WCAG 2.4.6). The e2e journey caught
            // it, which no unit test could: the suite was rewritten alongside the rename.
            label: 'Zoom to selection',
            description: 'Fill the diagram with this activity',
            icon: <Crosshair className="size-4" />,
            isVisible: (ctx: SelectionBarContext) => ctx.canvas !== null,
            onActivate: (ctx: SelectionBarContext) => ctx.canvas?.zoomToSelection(),
          } satisfies ToolbarItem<SelectionBarContext>,
          {
            id: 'isolate-logic',
            // The fourth MODAL tool (console epic M3-T2): while it is on, the canvas shows a
            // subset and the diagram a planner reads is governed by it. `IsolateControl` paints
            // its own armed state, and this declaration is what makes the set readable.
            activeKind: 'armed' as const,
            group: 'find',
            labelVisibility: 'fits',
            order: 8,
            label: 'Isolate logic path',
            icon: <Route className="size-4" />,
            isVisible: (ctx: SelectionBarContext) => ctx.canvas !== null,
            isActive: (ctx: SelectionBarContext) => ctx.canvas?.isolateActive ?? false,
            // `isVisible` above is the narrowing: an item that is not visible is not rendered, so
            // `canvas` cannot be null here. The fallback is unreachable rather than defensive, and
            // it is an empty fragment rather than a non-null assertion so a future change to
            // `isVisible` degrades to nothing instead of throwing on a live surface.
            render: (ctx: SelectionBarContext, api: ToolbarItemRenderApi) =>
              ctx.canvas ? <IsolateControl canvas={ctx.canvas} api={api} /> : <></>,
          } satisfies ToolbarItem<SelectionBarContext>,
          // **Float paths — moved here from the command deck** (toolbar-redesign M2-T4, D-c). The ranked
          // driving chains INTO the selected activity, in a docked right panel (audit F4). Its subject is the selected object, which is ADR-0093's discriminator, and
          // on the deck it spent most of its life shaded with "Select an activity first".
          //
          // **View-agnostic, so it is NOT gated on `canvas`**: the analysis runs in the Gantt as well as
          // the diagram (the ADR-0059 M6 lesson inverted — shade what only the canvas can do, never what
          // both can). The gates the deck item carried carry over by construction rather than by copy: the
          // deck required `activityCount > 0` and a selected activity, and this bar renders only for a
          // selection, so both hold whenever the item exists. It is never pen-gated — looking is not
          // editing.
          {
            id: 'float-paths',
            group: 'find',
            // **Icon-only, on a measurement** (`dock.spec.ts`, ADR-0115): with its label this bar
            // wraps to a second line in the foot row and a selection then costs the diagram 36 px,
            // which is the guarantee that spec asserts as an equality. The name and the tooltip
            // carry the words, as they do for Make milestone… above.
            labelVisibility: 'never',
            order: 9,
            label: 'Float paths',
            description: 'Trace the chains of activities that drive this one',
            icon: <Split className="size-4" />,
            isVisible: (ctx: SelectionActionContext) => ctx.toggleFloatPaths !== null,
            isActive: (ctx: SelectionActionContext) => ctx.floatPathsOpen,
            onActivate: (ctx: SelectionActionContext) => ctx.toggleFloatPaths?.(),
          } satisfies ToolbarItem<SelectionActionContext>,
        ],
        // A Contributor: the editing commands go, Progress and Notes stay.
        (ctx) => ctx.roleCannotEdit === true,
      ),
      // Neither a Planner nor a Contributor: a Viewer.
      (ctx) => !ctx.canEditSchedule && !ctx.canReportProgress && !ctx.canWriteNotes,
      ['notes', 'progress'],
    ),
  );

/**
 * **The way out of a selection, on the bar that a selection opens.** Escape clears it from the
 * diagram's list and the Clear control of the plural bar does the same, but the singular bar had no
 * visible exit — and on a short, finger-sized window its own height leaves the diagram only a sliver
 * (`docs/specs/toolbar-redesign/m4-measurement.md` §6), where "press Escape" is no help to someone
 * without a keyboard. Icon-only, because the bar is already the tallest thing in the foot row; the
 * tip says the key.
 *
 * **A separate Tab stop outside the roving toolbar, and touch-only by design** (product owner,
 * accepted at the M4 review). It is rendered beside `Toolbar`, not as one of its items, so it is not
 * part of that toolbar's arrow-key walk and costs a keyboard planner one extra Tab; and it is shown
 * only on a finger-sized pointer, because Escape already does this for everyone with a keyboard.
 */
function ClearSelectionButton({ onActivate }: { onActivate: () => void }): React.ReactElement {
  const tip = useTooltip({ content: 'Clear selection (Esc)', purpose: 'name-echo' });
  return (
    <>
      <button
        {...tip.triggerProps}
        type="button"
        aria-label="Clear selection"
        aria-keyshortcuts="Escape"
        onClick={onActivate}
        // Finger-sized windows only. With a mouse the bar's twelve actions already fill the foot row
        // (`dock.spec.ts` holds a selection to zero canvas cost), the diagram is tall enough that
        // Escape and a click on empty canvas are no hardship, and one more 36 px control wrapped the bar.
        className={cn(
          toolbarControlVariants({ state: 'rest' }),
          // After the variants, which declare `inline-flex`: a merge keeps the later display.
          'hidden pointer-coarse:inline-flex',
        )}
      >
        <X aria-hidden="true" className="size-4" />
      </button>
      {tip.tooltip}
    </>
  );
}

/**
 * The **selection-actions toolbar** (ADR-0031, Fork-2) — the object actions for the selected
 * activity, in the reserved chrome **below** the scene beside the plural bar, never over it.
 *
 * It used to float, positioned each frame just above the selected bar so the actions were where
 * the planner's attention already was. The product owner reported the consequence directly: "when i
 * select an activity the bar that appears above it on the canvas gets in the way and obscures some
 * other activities and view." That was never a surprise — `docs/TECH_DEBT.md` #31 recorded it as a
 * known trade-off from the day it shipped, with "a lane-aware / side placement" as the fast-follow.
 * The fast-follow that was actually chosen is simpler than either: **stop overlaying the scene.**
 * ADR-0064 had already settled the same question for the mode statement ("reserved chrome, never an
 * overlay") and ADR-0080 for the plural bar; this is the singular case joining them, so the
 * workspace stops shipping two answers and giving the worse one to the commoner case.
 *
 * Removing the float removes an entire mechanism, not just a style: the per-frame `requestAnimation
 * Frame` placement loop, its clamping arithmetic, the `visibility: hidden` first-paint guard, and
 * the canvas's per-frame `selectionAnchorRef` write all go with it. The bar now re-renders only
 * when the selection changes, which it always did — the loop existed solely to move the node.
 *
 * It stays a normal `role="toolbar"` (roving tabindex, pen-gated set) rendered inline, DOM-adjacent
 * to the listbox for a sane Tab order, and it still does **not** auto-focus, so the canvas's
 * parallel listbox keeps its `aria-activedescendant` — the planner Tabs to it when they want it.
 * `restoreFocus` still fires when the bar goes (deselect, or the last activity deleted) while focus
 * was inside it, so focus is never stranded on `<body>`; it no longer has a "hidden while still mounted" state to guard, because
 * there is no longer anything that can hide it. Pass `context = null` to render nothing at all.
 */
export function SelectionActionsBar({
  context,
  restoreFocus,
  onClear,
}: {
  context: SelectionBarContext | null;
  /** Clear the selection. Present ⇒ the bar shows a visible Clear control after its actions. */
  onClear?: () => void;
  /** Called when the bar unmounts **while it holds focus**, to hand focus back (e.g. to the canvas
   * listbox) so keyboard focus is never stranded on `<body>`. Should be referentially stable. */
  restoreFocus?: () => void;
}): React.ReactElement | null {
  // The bar's removal is a re-render with `context === null`, which does not unmount THIS component
  // (the host renders it whenever `showDiagram && selectionActionsWired`). So the body is a child
  // that mounts only while there is something to show: its going is then a true unmount, and
  // `useContainerUnmountHandoff` — the one ADR-0135 container rule — applies as it does everywhere
  // else. A change of `context` that keeps the bar is a re-render of the body and hands nothing on.
  if (context === null) return null;
  return (
    <SelectionActionsBarBody context={context} restoreFocus={restoreFocus} onClear={onClear} />
  );
}

function SelectionActionsBarBody({
  context,
  restoreFocus,
  onClear,
}: {
  context: SelectionBarContext;
  onClear: (() => void) | undefined;
  restoreFocus: (() => void) | undefined;
}): React.ReactElement {
  // Losing the bar — on deselect, or when the last activity is deleted — would blur whatever inside
  // it held focus onto `<body>`, which silently disables the workspace accelerators: the exact WCAG
  // 2.4.3 failure ADR-0080's journey found for the bulk delete. So hand focus back first.
  //
  // The host's `restoreFocus` focuses its own destination, so the hook's target function runs it and
  // answers `null`: there is then nothing for the hook to focus or announce, and the sentence the
  // workspace already said stays the only one (ADR-0132).
  //
  // **This replaces a hand-written copy whose record was cleared on every change of `context`**, so a
  // refetch that rebuilt the context while focus stayed on a bar command, followed by the selection
  // going, found the record false and dropped focus to `<body>`. `multi-select.spec.ts` ("focus on a
  // selection-bar command survives a context rebuild…") was red against it. The bar's wrapper is
  // still in the document when the hook's cleanup runs, so the hook reads `document.activeElement`
  // and not its record: a click on blank space then a later deselect no longer pulls focus back to
  // the canvas — the hook's rule, accepted when the copies were unified.
  const { wrapperProps } = useContainerUnmountHandoff({
    target: () => {
      restoreFocus?.();
      return null;
    },
  });

  /**
   * **Make milestone… hands focus to the bar's restore target BEFORE it opens its dialog** (spec D4,
   * ADR-0149 D8). A native `<dialog>` restores focus on close to whatever held it at `showModal()`,
   * and this button is gone once the task is a milestone, so without this a successful conversion
   * would drop focus to `<body>` and silently switch off every workspace accelerator.
   *
   * The successor is `restoreFocus` itself — the canvas listbox from `TsldPanel`, the Gantt grid
   * from the workspace — because that is already each host's answer to "where does focus go when
   * this bar can no longer hold it". Done here, once, rather than by each host wrapping its handler:
   * the canvas host could not, because its successor is a ref and the builder call it would pass
   * through runs during render.
   */
  const actionContext = useMemo(
    () => ({
      ...context,
      onMakeMilestone: () => {
        restoreFocus?.();
        context.onMakeMilestone();
      },
    }),
    [context, restoreFocus],
  );

  return (
    <div
      // Asks the dock outlet for a line of its own on a finger-sized window — see `CanvasDockOutlet`.
      data-dock-wide=""
      // Read by the foot row, which sets the passive plan facts aside on a short window while a
      // selection bar is docked — see `SELECTION_FACTS_YIELD`.
      data-selection-bar=""
      {...wrapperProps}
      // **It has a card now, and the invariant this comment used to assert is not gone — it is a
      // variant.** It read: "No border, padding or radius: docked, the ROW is the container, and a
      // bar that brings its own box makes the row 6 px taller than the 36 px it already occupied —
      // measured, and the reason the journey's 'costs the canvas no height' assertion is an
      // equality rather than a bound."
      //
      // That measurement still holds, and measuring three candidates proved it holds harder than
      // it reads. The deck's own geometry took this row from ONE line to two at 1920 — its `px-2`
      // consumed exactly the 15 px of margin M3 had left — and dropping the padding still cost a
      // line at 1646, where the content sits at the container width and a 2 px border is enough to
      // wrap it. So what is shared is the background and the radius, which cost nothing; the border
      // and the padding were the deck's alone — its `boxed` variant, deleted at the console
      // epic's M1 when the deck lost its card too, so the CVA is now the shared base and nothing
      // else. See `toolbarCardVariants`.
      //
      // The rewrite is deliberate: a comment asserting an invariant the code no longer honours is
      // the defect class this repository keeps recording, and deleting it would have lost the
      // number that turned out to decide the design.
      //
      // **`min-w-0`, never `shrink-0` — this line was the clipping defect.** `Toolbar` wraps
      // unconditionally (`Toolbar.tsx:181-189`) and the dock outlet is `flex min-w-0 flex-1
      // flex-wrap` (`canvas-dock.tsx:104`), but a `shrink-0` item between them takes `max-content`
      // and never shrinks — so the outlet's width was never imposed on this wrapper and the
      // wrapping toolbar inside was never asked to break a line. The surplus painted past the row
      // and was clipped by the workspace body's `overflow-hidden`, putting `Clear visual placement`
      // off-screen at 1920 and `Edit`/`Duplicate`/`Delete` with it at 1646 — pointer-unreachable.
      // Measured both ways in `docs/specs/foot-row/m0-measurement.md` §C1b: content 1753 px against
      // containers of 1619 and 1345 before, exactly the container width after.
      //
      // **NOT "keyboard-reachable because focus scrolls it into view", which is what this comment
      // said until §C1d measured it.** Focusing a clipped control moved its rect by zero — the clip
      // is an ancestor's `overflow-hidden` and there is no scrollable ancestor to move. It shipped
      // unreported because nothing LOOKED wrong: the row simply ended, and a control that is not
      // painted looks exactly like a control that does not exist.
      //
      // **That cost is now zero, and this paragraph was wrong twice before it was stale.** It said
      // the row "wraps to 77 px at 1920 and 117 px at 1646" — the two figures belong to 1646 and
      // 1440, and 1920 never wrapped at all. ADR-0115 then removed the wrap entirely: measured, the
      // foot row is **41 px in both states at 1920, 1646 and 1440**, so a selection costs the canvas
      // nothing and `dock.spec.ts` asserts that as an equality rather than a bound.
      // The principle the sentence carried still holds and is worth keeping: a row that is too tall
      // is a trade; a row that hides a command is not.
      className={cn(toolbarCardVariants(), 'min-w-0 items-center')}
    >
      {/* **The SELECTION caption is gone with the deck's four** (console epic M6-T1, CQ-1).
          It was added on 2026-08-28 because the product owner asked for a label "so it ties in
          with the other toolbars" — the deck's rows carried VIEW / FIND / AUTHOR / PLAN and this
          bar had no visible subject at all. That reason lapses the moment those four go: a label
          tying this bar to captions that no longer exist ties it to nothing, and it would then be
          the only uppercase micro-caption left in the workspace.

          Nothing is lost to assistive technology, which was true of the deck's four and is true
          here for a different reason: the bar's `Actions for <name>` toolbar label names the
          subject, and names it more precisely than the word SELECTION did. The plural bar already
          had none, so the two bars now agree rather than differing by an accident of when each
          was written. */}
      {/* The reason sits on its own line ABOVE a row that is the same row the bar has always been, so
          flagging an activity never reflows a control. The row wrapper is always there (the caption
          is the only thing that comes and goes), so a conflict resolving while focus is on a control
          does not remount it. */}
      <div className="flex min-w-0 flex-col">
        <ConflictReasonLine keys={actionContext.conflictKeys} />
        <div className="flex min-w-0 items-center gap-2">
          <Toolbar
            items={selectionActionItems}
            context={actionContext}
            label={`Actions for ${actionContext.targetName}`}
            groupLabels={{ object: 'Activity actions' }}
            groupOrder={SELECTION_BAR_GROUP_ORDER}
            authoringEnabled={actionContext.canEditSchedule}
          />
          {onClear ? (
            <ClearSelectionButton
              onActivate={() => {
                // The press removes the bar that holds it, so focus goes to the restore target first —
                // the same order `onMakeMilestone` uses, and for the same reason.
                restoreFocus?.();
                onClear();
              }}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}
