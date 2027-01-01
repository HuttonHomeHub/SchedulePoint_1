import type {
  ActivityStep,
  ActivitySummary,
  CalendarSummary,
  DependencySummary,
} from '@repo/types';

import type { ActivityEditorGating, ScopeGate } from '../lib/activity-editor-gating';
import type { ActivityEditorIntent } from '../lib/activity-editor-intent';
import type { ProgressFormValues } from '../schemas/activity-schemas';
import type { StepsFormValues } from '../schemas/step-schemas';

import type { OnAssignmentEdited } from '@/features/resources';
import type { OnReparented } from '@/features/wbs';

/** The props the host sees — and the session is handed the same ones, minus `open`. */
export interface ActivityEditorDialogProps {
  orgSlug: string;
  planId: string;
  open: boolean;
  onClose: () => void;
  /**
   * Why the editor was opened (ADR-0060 §7): which tab to land on, and whether to move focus to the
   * Weighted-steps panel. Omitted ⇒ General, the plain **Edit** behaviour.
   */
  intent?: ActivityEditorIntent;
  /** Called after a scope saves, with the pre-save row and the server's post-save row (ADR-0048). */
  onSaved?: (before: ActivitySummary, after: ActivitySummary) => void;
  /**
   * Called after the weighted steps save, with the list as it stood before and the server's saved one
   * (undo-redo M3). Like {@link onSaved} it is made by the frame, so it survives the editor closing.
   */
  onStepsSaved?: (
    activity: ActivitySummary,
    before: readonly ActivityStep[],
    after: readonly ActivityStep[],
  ) => void;
  /** Called after a progress report saves, with the row before and the server's row after. */
  onProgressSaved?: (before: ActivitySummary, after: ActivitySummary) => void;
  /** The plan's data date, which bounds the actual start a percentage fills in. */
  dataDate?: string | null;
  /** Told of every resource-assignment write made on the Resources tab (undo-redo M3). */
  onAssignmentEdited?: OnAssignmentEdited;
  /** Told when the Members tab files rows under (or out of) the summary being edited (undo-redo M3). */
  onReparented?: OnReparented;
  /**
   * The row being edited. This editor is edit-only; creation is {@link ActivityCreateDialog}. A modal
   * guarantees it cannot change while the editor is open (ADR-0108 D7, ADR-0169 D5).
   */
  activity: ActivitySummary | undefined;
  /** Per-scope writability and its reason (`deriveActivityEditorGating`). */
  gating: ActivityEditorGating;
  calendars?: CalendarSummary[];
  /** The calendar list is still in flight — the picker says so rather than reading as "inherit". */
  calendarsLoading?: boolean;
  /** The calendar list failed — surfaced in the picker, not swallowed. */
  calendarsError?: boolean;
  /**
   * The plan's own calendar id — what an activity's empty `calendarId` ("inherit") resolves to.
   * Route-composed like {@link calendars}; needed only to read the duration field's working-hours
   * factor (ADR-0070). Absent leaves that field in whole working days.
   */
  planCalendarId?: string;
  planActivities?: ActivitySummary[];
  /**
   * The plan's activities are still in flight — the WBS picker says so rather than reading as
   * "this plan has no summaries", which is the same distinction {@link calendarsLoading} draws.
   * Both mount sites already held this signal and were passing it to the create dialog; the editor
   * had nowhere to put it until M2-T3.
   */
  planActivitiesLoading?: boolean;
  /** The plan's activities failed to load — surfaced in the WBS picker, not swallowed. */
  planActivitiesError?: boolean;
  /**
   * Composition-root wiring for the **Logic** tab, grouped so the tab's seams arrive and leave
   * together rather than as four loose props (the cross-plan slot is the `notesSlot` precedent:
   * this feature must not import `cross-plan-dependencies` sideways). Absent ⇒ the tab renders the
   * plain panel, which is what a host without those flags wants.
   */
  logic?: {
    /** The cross-plan links section (ADR-0045). */
    crossPlanSlot?: React.ReactNode;
    /** Undo recording for an added link (ADR-0048 M2). */
    onAdded?: (dependency: DependencySummary) => void;
    /** Undo recording for a removed link (ADR-0048 M2). */
    onRemoved?: (dependency: DependencySummary) => void;
    onEdited?: (before: DependencySummary, after: DependencySummary) => void;
    /** The coalesced keyboard lag nudge (ADR-0052 M3) — `Shift+←/→` on a link's row buttons. */
    onNudgeLag?: (dependency: DependencySummary, delta: number) => void;
  };
  /**
   * The activity-notes section (ADR-0046), passed by the composition root for the same
   * reason as the cross-plan slot: this feature must not import the notes data layer sideways.
   * Absent ⇒ no Notes tab.
   */
  notesSlot?: React.ReactNode;
  /**
   * The **History** tab's panel (ADR-0174), passed by the composition root because it needs the plan's
   * calendars and currency and this feature must not import the history feature sideways (it reads
   * this feature's labels). Absent ⇒ no History tab. Unflagged: ADR-0088 D1.
   */
  historySlot?: React.ReactNode;
  /**
   * The **Swimlane** region of the General tab (swimlanes M2-T10): Move to swimlane… as a field, the
   * same control the selection bars use. A slot for the reason the History panel is one — the control
   * plans a write against the diagram's own projection, which this feature must not reach sideways.
   *
   * **Rendered after the General form, not inside it**: Moving is an immediate write of its own (a
   * positions batch with a lane and an undo step), not a field that "Save general" carries, and
   * putting it inside the form would say otherwise. It is told whether General has unsaved edits so
   * it can say that the Move does not touch them. Absent ⇒ no region, which is what a plan with no
   * hand-made swimlanes (source `NONE`) gets.
   */
  swimlaneSlot?: (state: { generalDirty: boolean }) => React.ReactNode;
  /**
   * The **Codes** section of the General tab (P6 activity codes, M3-T3): one picker per code type, with
   * a Save of its own. A slot for the reason the History panel is one — it reads the plan's code types
   * and values, and this feature must not import the codes feature sideways.
   *
   * **It is its own write scope** (ADR-0060 §3), not a field of "Save general": codes are written by
   * `PATCH …/activities/codes`, a different endpoint that bumps the same `version`, and one button over
   * two endpoints is the two-phase write that ADR refuses. So it is rendered after the General form,
   * like {@link swimlaneSlot}, and the session — not the slot — owns its working state, so the tab's
   * unsaved dot, the close confirmation and the navigation guard count it like any other scope.
   * Absent ⇒ no section, which is what a host without the codes feature wants.
   */
  codesSlot?: (state: ActivityCodesSlotState) => React.ReactNode;
}

/**
 * What the session hands the Codes section: the activity, the gate, the working state and the hooks
 * that keep it honest. The slot does the write (it holds the codes feature) and reports back through
 * `begin`, `succeeded` and `failed`, so a Save's busy, saved and failed states are the session's.
 */
export interface ActivityCodesSlotState {
  /** The row as the editor holds it now. Its `version` is what a codes save sends: read at press time. */
  activity: ActivitySummary;
  /** `gating.codes`: by identity the `definition` gate. */
  gate: ScopeGate;
  /**
   * The planner's unsaved choices, by code type id: a value id, or `null` for None. A type with no
   * entry is untouched. An entry equal to what is saved is not a change.
   */
  draft: Readonly<Record<string, string | null>>;
  choose: (codeTypeId: string, value: string | null) => void;
  /** At least one choice differs from what is saved. */
  dirty: boolean;
  /** This Save is in flight. */
  saving: boolean;
  /** Another definition scope's save is in flight on the same row, so this Save waits for its version. */
  otherSaveInFlight: boolean;
  /** Saved and not edited since. */
  saved: boolean;
  /** The last save's failure, in words. */
  error: string | null;
  begin: () => void;
  /** `sent` is what the save wrote; choices made while it ran are kept. */
  succeeded: (sent: ReadonlyMap<string, string | null>) => void;
  failed: (message: string) => void;
}

/** What the frame can ask of the session it hosts: close the way the footer Close does. */
export interface ActivityEditorSessionHandle {
  requestClose: () => void;
}

/** One scope save, as the session describes it to the frame that owns the mutation. */
export interface ScopeSave {
  activity: ActivitySummary;
  patch: Record<string, unknown>;
  label: string;
  /** Session-local effects of a success: marking the scope clean, "Saved.". */
  onSuccess: (after: ActivitySummary) => void;
  onError: (error: Error) => void;
}

/** One Reported-progress save (`PATCH …/progress`). */
export interface ProgressSave {
  activity: ActivitySummary;
  hoursPerDay: number | undefined;
  values: ProgressFormValues;
  /** `adjustments` is how many repairs the server applied to keep the report consistent. */
  onSuccess: (adjustments: number) => void;
  onError: (error: Error) => void;
}

/** One weighted-steps save (`PUT …/steps`). */
export interface StepsSave {
  activity: ActivitySummary;
  /**
   * The saved list this save replaces, for the host that records it; `undefined` when the list had
   * not loaded, in which case nothing is recorded.
   */
  before: readonly ActivityStep[] | undefined;
  steps: StepsFormValues['steps'];
  onSuccess: (saved: ActivityStep[]) => void;
  onError: (error: Error) => void;
}

/**
 * The three writes the editor makes — definition fields, reported progress and weighted steps — as the
 * frame offers them to the session (ADR-0169 D-10). Each is its own endpoint and its own mutation.
 *
 * The frame owns the mutation observers so a save that finishes after the editor closed still
 * records its undo and announces. Each `save*` settles ITS OWN callbacks, so overlapping saves each
 * report. The `*Pending` flags are the observers': `fieldsPending` is shared by every scope that saves
 * through `PATCH …/:id` (General, Scheduling, Cost, Measure), and each follows the most recent call, and — the
 * observers outliving a session — a fresh opening sees the previous opening's save as pending until
 * it settles, which keeps a second write from racing a first on the same row version.
 */
export interface ActivityEditorSaves {
  saveFields: (save: ScopeSave) => void;
  saveProgress: (save: ProgressSave) => void;
  saveSteps: (save: StepsSave) => void;
  fieldsPending: boolean;
  progressPending: boolean;
  stepsPending: boolean;
}

/**
 * What the frame hands one opening of the editor: everything the dialog was given except the
 * frame-owned `open`, `onSaved` and `activity` (the row arrives non-optional, keyed), plus the seams
 * the frame owns — the close handle and the scope-save mutation.
 */
export interface ActivityEditorSessionProps extends Omit<
  ActivityEditorDialogProps,
  'open' | 'onSaved' | 'onStepsSaved' | 'onProgressSaved' | 'activity'
> {
  handleRef: React.Ref<ActivityEditorSessionHandle>;
  activity: ActivitySummary;
  saves: ActivityEditorSaves;
}
