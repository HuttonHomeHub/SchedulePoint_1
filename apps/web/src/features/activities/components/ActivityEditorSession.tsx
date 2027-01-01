import { zodResolver } from '@hookform/resolvers/zod';
import { type ActivitySummary } from '@repo/types';
import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';

import { costBody, generalBody, measureBody, schedulingBody } from '../api/scope-bodies';
import { useActivitySteps } from '../api/use-activity-steps';
import { activityContextFacts } from '../lib/activity-editor-context';
import type { ActivityEditorTab } from '../lib/activity-editor-intent';
import { DURATION_NEEDS_WHOLE_DAYS, durationWriteFields } from '../model/duration-field';
import { progressRefusal, type ProgressRefusal } from '../model/progress-refusal';
import { seedRemainingText } from '../model/remaining-field';
import { useDurationSeed, useLateSeed } from '../model/use-duration-seed';
import {
  isDurationDerivedType,
  isMilestoneType,
  progressFormSchema,
  type ProgressFormValues,
} from '../schemas/activity-schemas';
import {
  activityCostSchema,
  activityGeneralSchema,
  activityMeasureSchema,
  activitySchedulingSchema,
  type ActivityMeasureValues,
} from '../schemas/activity-scope-schemas';
import {
  sameStepRows,
  stepRowsFromSaved,
  stepsFormSchema,
  type StepsFormValues,
} from '../schemas/step-schemas';

import {
  seedCost,
  seedGeneral,
  seedMeasure,
  seedProgress,
  seedScheduling,
} from './activity-editor-seeds';
import type { ActivityEditorSessionProps } from './activity-editor-types';
import {
  ReportedProgressPanel,
  ValueMeasurePanel,
  WeightedStepsPanel,
} from './ActivityProgressPanels';
import { ActivityAccrualField } from './fields/ActivityAccrualField';
import { ActivityBreakdownField } from './fields/ActivityBreakdownField';
import { ActivityCalendarField } from './fields/ActivityCalendarField';
import { ActivityConstraintFields } from './fields/ActivityConstraintFields';
import { ActivityExpenseFields } from './fields/ActivityExpenseFields';
import { ActivityExternalDatesFields } from './fields/ActivityExternalDatesFields';
import { ActivityIdentityFields } from './fields/ActivityIdentityFields';
import { ActivityLevellingField } from './fields/ActivityLevellingField';
import { MEASURE_SECTION_TITLE } from './fields/ActivityMeasureFields';
import { ActivityPlacementFields } from './fields/ActivityPlacementFields';
import { ActivityWorkFields } from './fields/ActivityWorkFields';
import { resetKeepingLaterEdits, useScopeForm } from './useScopeForm';

import { useRegisterUnsavedWork } from '@/components/layout/unsaved-work/unsaved-work-provider';
import { useAnnounce } from '@/components/ui/announcer';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { FieldGateProvider } from '@/components/ui/field-gate';
import { FormProblemCount } from '@/components/ui/form';
import { ContextStrip, FieldGridContainer, FormSection } from '@/components/ui/form-layout';
import { ScopeSaveBar, type ScopeSaveError } from '@/components/ui/scope-save-bar';
import { Tabs, type TabDescriptor, type TabMarker } from '@/components/ui/tabs';
import { useMediaQuery } from '@/components/ui/use-media-query';
import { ActivityLogicPanel } from '@/features/dependencies';
import { ActivityResourcesPanel } from '@/features/resources';
import { ActivityMembersPanel, ancestorIds, wouldCloseLoop } from '@/features/wbs';
import { barDatesFor } from '@/lib/bar-dates';
import { activityDayFactorFrame, effectiveHoursPerDay } from '@/lib/effective-hours-per-day';
import { isDerivedSpanType, statedDuration } from '@/lib/stated-duration';
import {
  buildReport,
  describeUnsavedWork,
  type UnsavedWorkReport,
} from '@/lib/unsaved-work/report';
import { cn } from '@/lib/utils';

type TabKey = ActivityEditorTab;

/** What a Save explains itself with while it is busy only because another scope's save is finishing. */
const ANOTHER_SAVE_FINISHING = 'Another save is finishing.';

/** Why a summary's reported progress is shut. */
const SUMMARY_PROGRESS = {
  writable: false,
  reason: 'A summary’s progress is worked out from the activities inside it.',
} as const;

/** The Progress tab's three panels, each of which saves and fails on its own. */
type PanelSlot = 'progress' | 'measure' | 'steps';

/**
 * A Progress-tab panel's held failure. `refusal` is the progress panel's decoded refusal, derived
 * once when the save settled; `placed` is whether its first named field could carry the sentence.
 */
interface PanelFailure {
  error: Error;
  refusal: ProgressRefusal | null;
  placed: boolean;
}

/**
 * The panel's top alert: the sentence when the refusal names no field, or names one the form could
 * not show — and nothing when the field carries it, so the sentence is never on screen twice.
 */
function progressAlert(failure: PanelFailure | undefined): string | null {
  if (!failure) return null;
  if (failure.refusal === null) return failure.error.message;
  return failure.refusal.fields.length === 0 || !failure.placed ? failure.refusal.sentence : null;
}

/** Every scope that can say "Saved.": the tabs' definition scopes and the Progress tab's panels. */
type SaveSlot = TabKey | PanelSlot | 'codes';

/**
 * One opening of the editor (ADR-0169 D3): every form and every other piece of working state, mounted
 * when the dialog opens and gone when it closes. What must outlive an opening — the `<dialog>` and
 * the scope-save mutation — stays in {@link ActivityEditorDialog}, which is why its forms are
 * born with their values rather than reset into them.
 */
export function ActivityEditorSession({
  handleRef,
  orgSlug,
  planId,
  onClose,
  saves,
  gating: planGating,
  dataDate = null,
  intent,
  activity,
  calendars = [],
  calendarsLoading = false,
  calendarsError = false,
  planCalendarId,
  planActivities = [],
  planActivitiesLoading = false,
  planActivitiesError = false,
  logic,
  notesSlot,
  historySlot,
  swimlaneSlot,
  codesSlot,
  onAssignmentEdited,
  onReparented,
}: ActivityEditorSessionProps): React.ReactElement {
  const announce = useAnnounce();
  // A summary's progress is worked out from what is inside it, so there is nothing to report on it.
  const gating =
    activity.type === 'WBS_SUMMARY' && planGating.progress.writable
      ? { ...planGating, progress: { ...planGating.progress, ...SUMMARY_PROGRESS } }
      : planGating;
  // The day it was due to start, or the data date if that is earlier: an actual may not be later.
  const suggestedStart =
    dataDate === null
      ? null
      : activity.earlyStart !== null && activity.earlyStart < dataDate
        ? activity.earlyStart
        : dataDate;
  const [active, setActive] = useState<TabKey>(intent?.tab ?? 'general');
  /**
   * The failing scope and its message — **scoped**, not one dialog-level banner.
   *
   * The first draft kept a single string above the tablist and cleared it when *any* scope's next
   * save started, so a Scheduling 409 vanished the moment General saved successfully and no marker
   * ever recorded that a conflict was still unresolved. Keyed by scope, the error stays with the tab
   * that owns it.
   */
  const [saveError, setSaveError] = useState<{ scope: TabKey; message: string } | null>(null);
  /**
   * The scopes that have saved — the visible half of the save signal, shown by `ScopeSaveBar` while
   * the scope is clean. A record rather than one slot because the Progress tab shows three scopes at
   * once, each of which says "Saved." for itself. Cleared per scope when its next save begins.
   */
  const [savedSlots, setSavedSlots] = useState<Partial<Record<SaveSlot, true>>>({});
  /**
   * The definition-scope saves this opening has in flight. The four scopes that save through
   * `PATCH …/:id` share one observer, so every bar reads "Saving…" while any of them is — and a bar
   * that is busy for a save it did not make needs to say so (SC 3.3.2), not just look stuck.
   */
  const [savingSlots, setSavingSlots] = useState<Partial<Record<SaveSlot, true>>>({});
  const markSaving = (slot: SaveSlot, saving: boolean): void =>
    setSavingSlots((held) => {
      if (saving) return { ...held, [slot]: true };
      const { [slot]: _cleared, ...rest } = held;
      return rest;
    });
  /**
   * Codes save through their own endpoint but bump the same row `version` the definition scopes send, so
   * each waits for the other: a codes Save pressed while "Save general" is in flight would 409 against
   * the version that save is about to produce, and the other way about.
   */
  const codesSaving = savingSlots.codes === true;
  /** The sentence for a dirty bar blocked only by somebody else's save, or `undefined` to say nothing new. */
  const othersSaving = (slot: SaveSlot): { dirtyMessage: string } | Record<string, never> =>
    (saves.fieldsPending || codesSaving) && savingSlots[slot] !== true
      ? { dirtyMessage: ANOTHER_SAVE_FINISHING }
      : {};
  const markSaved = (slot: SaveSlot, saved: boolean): void =>
    setSavedSlots((held) => {
      if (saved) return { ...held, [slot]: true };
      const { [slot]: _cleared, ...rest } = held;
      return rest;
    });
  /**
   * A Progress-tab panel's save failure, shown inside the panel that made the write. These panels have
   * no "Refresh this section" recovery (their rows are not re-seeded from the list), so they carry a
   * message and nothing else — held here, not in the mutation, because the mutation outlives the
   * session (ADR-0169 D-10) and its error would greet the next opening.
   */
  const [panelErrors, setPanelErrors] = useState<Partial<Record<PanelSlot, PanelFailure>>>({});
  const setPanelError = (slot: PanelSlot, failure: PanelFailure | null): void =>
    setPanelErrors((held) => {
      if (failure !== null) return { ...held, [slot]: failure };
      const { [slot]: _cleared, ...rest } = held;
      return rest;
    });
  /** Whether the discard confirmation (spec US-5) is showing. */
  const [confirmingClose, setConfirmingClose] = useState(false);
  /**
   * The Codes section's working state (P6 activity codes, M3-T3): the planner's unsaved choices by code
   * type, and the last save's failure. **Held here, not in the section**, because the section is
   * mounted only while General shows, and the tab's dot, the close confirmation and the navigation
   * guard have to count a choice made before the planner clicked away (the Progress forms' lesson,
   * ADR-0169 §4.6). An entry equal to what is saved is not a change.
   */
  const [codesDraft, setCodesDraft] = useState<Readonly<Record<string, string | null>>>({});
  const [codesError, setCodesError] = useState<string | null>(null);
  const savedCodeValue = (codeTypeId: string): string | null =>
    activity.codes?.find((c) => c.codeTypeId === codeTypeId)?.codeValueId ?? null;
  const codesDirty = Object.entries(codesDraft).some(
    ([codeTypeId, value]) => savedCodeValue(codeTypeId) !== value,
  );

  // The entry point chooses the landing tab (ADR-0060 §7): **Report progress** and **Steps** open
  // the same editor as **Edit**, on the tab that answers the action. A session is born per opening,
  // so `useState` above already lands it; this adjustment covers a host that hands the SAME session
  // a new intent without closing, while the user's own tab clicks survive every other re-render.
  //
  // Adjusted **during render** against the previous intent, not in an effect: an effect would paint
  // the stale tab first and then correct it, and setting state from one is the cascading-render
  // pattern the lint rule rejects. A new intent is a fresh object, so identity is the signal.
  const [seenIntent, setSeenIntent] = useState(intent);
  /**
   * Whether the **Steps** entry point's focus request is still owed. The panel mounts on every visit
   * to Progress, so a flag read straight off `intent` would pull focus back to the heading each time
   * the reader returned; the panel reports back once it has landed and the request is spent.
   */
  const [stepsFocusDue, setStepsFocusDue] = useState(intent?.focusSteps === true);
  if (intent !== seenIntent) {
    setSeenIntent(intent);
    if (intent) {
      setActive(intent.tab);
      setStepsFocusDue(intent.focusSteps === true);
    }
  }
  // The tab showing AT THE MOMENT a save settles — a promise callback would otherwise read the tab
  // from the render that began the save. Written in an effect, never during render.
  const activeRef = useRef(active);
  useEffect(() => {
    activeRef.current = active;
  }, [active]);

  // The steps list is fetched on the first visit to Progress in an opening, not at open (D-8) — the
  // query lives with the form it seeds, and a Contributor who never looks at Progress never pays for
  // it. Adjusted during render for the same reason as the intent above: it is derived from `active`.
  const [stepsRequested, setStepsRequested] = useState(active === 'progress');
  if (active === 'progress' && !stepsRequested) setStepsRequested(true);

  // The General scope seeds its duration from the factor known at OPEN; `useDurationSeed` below
  // re-reads it once the calendar list lands, so a sub-day duration is never shown (or saved) as
  // its rounded day. The seed factor deliberately reads the SAVED calendar, not a watched one —
  // nothing is watched yet at this point in the render.
  //
  // **Two rules, so two values** (`docs/TECH_DEBT.md` #86). This was one `seedFactor` serving both
  // the duration seed and the Resources tab's join-lag prop, and those are measured on different
  // calendars for a driven activity: a duration measures the WORK (the driving resource's calendar,
  // ADR-0039 §4) and the join lag is deliberately framed on the activity's OWN (ADR-0071 §1).
  // Before this split the single value was the second answer, which made the duration seed wrong.
  const seedFrame = activityDayFactorFrame(activity);
  // The derived span the Work group states for a saved summary or level-of-effort (ADR-0197). The
  // dates are the DRAWN ones, so the sentence agrees with the bar and the table beside it; a
  // sub-day span is said in hours and minutes (`spokenWorkingTime`) rather than rounded to zero.
  const stated = statedDuration(activity);
  const drawn = barDatesFor(activity, 'visual');
  const derivedSpan =
    isDerivedSpanType(activity.type) &&
    stated !== null &&
    stated.durationMinutes > 0 &&
    drawn.start !== null &&
    drawn.finish !== null
      ? { ...stated, start: drawn.start, finish: drawn.finish }
      : undefined;
  const durationSeedFactor = effectiveHoursPerDay(calendars, {
    activityCalendarId: activity.calendarId ?? '',
    ...(planCalendarId === undefined ? {} : { planCalendarId }),
    frame: seedFrame,
  });
  const joinLagFactor = effectiveHoursPerDay(calendars, {
    activityCalendarId: activity.calendarId ?? '',
    ...(planCalendarId === undefined ? {} : { planCalendarId }),
    frame: { kind: 'own' },
  });
  const general = useScopeForm(
    activityGeneralSchema,
    (a) => seedGeneral(a, durationSeedFactor),
    activity,
  );
  const scheduling = useScopeForm(activitySchedulingSchema, seedScheduling, activity);
  const cost = useScopeForm(activityCostSchema, seedCost, activity);

  // The live factor follows the calendar the SCHEDULING scope currently selects — a planner can
  // change the calendar and the duration in one visit, and the two tabs must agree (ADR-0070 §3).
  //
  // `useWatch`, never `form.watch`, and on a multi-form host that is not a style choice:
  // `form.watch` subscribes the WHOLE component to that form's every field, so a keystroke in any
  // Scheduling control re-renders all four tabs' worth of markup. This value is also the one the
  // calendar field renders, which is why there is exactly one subscription rather than two.
  const scopeCalendarId = useWatch({ control: scheduling.form.control, name: 'calendarId' });
  const hoursPerDay = effectiveHoursPerDay(calendars, {
    activityCalendarId: scopeCalendarId ?? '',
    ...(planCalendarId === undefined ? {} : { planCalendarId }),
    // The Duration field and the Progress tab's remaining both measure the WORK, so they read on the
    // calendar the activity schedules on (#86). The calendar id is the WATCHED one — a planner can
    // change calendar and duration in one edit — while the type and driver come from the saved row,
    // because neither is editable here.
    frame: seedFrame,
  });
  // Hoisted rather than inlined, for the same reason as in `ActivityCreateDialog`: an arrow rebuilt
  // per render defeats the React Compiler's memoization downstream of it.
  const generalSetValue = general.form.setValue;
  const generalGetValues = general.form.getValues;
  const setDuration = useCallback(
    (text: string) => generalSetValue('duration', text),
    [generalSetValue],
  );
  const readDuration = useCallback(() => generalGetValues('duration'), [generalGetValues]);
  useDurationSeed({
    hoursPerDay,
    activity,
    // The field's LIVE value, not a dirty flag captured by this render — see TECH_DEBT #83.
    readDuration,
    setDuration,
  });

  // **The Progress tab's three forms live here, with the others** (F4, ADR-0169 §4.6). The panels are
  // mounted only while their tab shows, so a form made inside one died on every tab switch while the
  // marker and the close confirmation went on claiming it. Born with their values, like every other
  // scope: nothing seeds them again, so they open no typed-input window.
  const progress = useScopeForm<ProgressFormValues>(
    progressFormSchema,
    (row) => seedProgress(row, hoursPerDay),
    activity,
  );
  const measure = useScopeForm<ActivityMeasureValues>(activityMeasureSchema, seedMeasure, activity);

  // Remaining was seeded late only because its panel used to mount late. It takes the duration's
  // treatment: once per opening, compared to the field's live value, never over typed text.
  //
  // The write is a `reset` of the whole row's seed with `keepDirtyValues`, NOT `resetField`: the
  // input is registered only while the Progress tab is mounted (and never with the ingestion flag
  // off), and `resetField` is a no-op for an unregistered field — so a list that landed while the
  // reader was on General resolved the seed and wrote nothing, and a later Save wrote the degraded
  // whole day over the real hours (TECH_DEBT #83). Resetting to the seed makes the seeded text the
  // field's default, so a seed is not an edit, while `keepDirtyValues` leaves anything the reader
  // has typed (and its dirtiness) exactly as it was.
  const progressReset = progress.form.reset;
  const progressGetValues = progress.form.getValues;
  const readRemaining = useCallback(
    () => progressGetValues('remaining') ?? '',
    [progressGetValues],
  );
  const setRemaining = useCallback(
    (text: string) =>
      progressReset(
        // Only `remaining` depends on the factor, so the factor-less seed supplies every other default.
        { ...seedProgress(activity, undefined), remaining: text },
        { keepDirtyValues: true },
      ),
    [progressReset, activity],
  );
  useLateSeed({
    hoursPerDay,
    read: readRemaining,
    write: setRemaining,
    seed: (factor) => seedRemainingText(activity, factor),
  });

  const stepsQuery = useActivitySteps(orgSlug, stepsRequested ? activity.id : '');
  const stepsForm = useForm<StepsFormValues>({
    resolver: zodResolver(stepsFormSchema),
    defaultValues: { steps: [] },
  });
  const stepsArray = useFieldArray({ control: stepsForm.control, name: 'steps' });

  const stepsDirty = stepsForm.formState.isDirty;

  /**
   * The rows the steps form was last seeded or saved with. The seed guard below compares the form to
   * them directly, because a refetch must leave a draft alone however RHF has marked it. RHF's own
   * `isDirty` is the same question asked of its default values (a `move()` put back to the original
   * order reads clean — pinned in `ActivityEditor.progress-drafts.test.tsx`), so the marker, the
   * census and the close confirmation use it rather than a second watch on every keystroke. Written
   * only from the seed effect and the save callback, never during render.
   */
  const stepsHeld = useRef<StepsFormValues['steps'] | null>(null);
  const stepsData = stepsQuery.data;
  const resetSteps = stepsForm.reset;
  const getSteps = stepsForm.getValues;
  // The first arrival seeds with `keepFieldsRef`, so the registered inputs keep their refs and the
  // rows are not re-registered under a typist. A LATER arrival with different data re-seeds only a
  // clean form (spec D-9): steps are pen-gated, so a change under a draft means the pen moved, and a
  // draft is reported as unsavable (ADR-0108 D5), never wiped by a refetch.
  useEffect(() => {
    if (!stepsData) return;
    const incoming = stepRowsFromSaved(stepsData);
    const held = stepsHeld.current;
    if (held !== null) {
      if (sameStepRows(incoming, held)) return;
      if (!sameStepRows(getSteps('steps'), held)) return;
    }
    stepsHeld.current = incoming;
    resetSteps({ steps: incoming }, { keepFieldsRef: true });
  }, [stepsData, getSteps, resetSteps]);

  const type = useWatch({ control: general.form.control, name: 'type' });

  // The edited activity's own contents are not offered as its parent either: filing a summary under
  // something inside it closes a loop, which the server refuses (`PARENT_CYCLE`). The same
  // predicate the Members panel shades its rows with, so the two pickers cannot disagree.
  const { parentOptions, parentContentsHidden } = useMemo(() => {
    const byId = new Map(planActivities.map((a) => [a.id, a]));
    const summaries = planActivities.filter(
      (a) => a.type === 'WBS_SUMMARY' && a.id !== activity.id,
    );
    const offerable = summaries.filter(
      (candidate) => !wouldCloseLoop(activity.id, candidate.id, ancestorIds(candidate.id, byId)),
    );
    return { parentOptions: offerable, parentContentsHidden: offerable.length < summaries.length };
  }, [planActivities, activity.id]);

  /**
   * **Every scope this editor can hold work in, with whether it could still be saved.**
   *
   * Six, not three. The `cost` condition on `gating.cost.readable` is preserved exactly: a role that
   * cannot read cost has no Cost tab, and naming a tab the reader cannot see would be worse than
   * saying nothing. That was the one piece of the old derivation that was not a plain `isDirty`.
   *
   * `savable` carries the product owner's CQ-2 answer: when the pen is lost mid-edit the work is
   * unsaved AND unsavable, and the reader is told so rather than let go in silence.
   */
  const unsavedReport = useMemo<UnsavedWorkReport>(
    () =>
      buildReport('This activity', [
        {
          when: general.isDirty,
          key: 'general',
          label: 'General',
          savable: gating.general.writable,
        },
        {
          when: scheduling.isDirty,
          key: 'scheduling',
          label: 'Scheduling',
          savable: gating.general.writable,
        },
        // The section heading, as the other labels are (the Progress panels' lesson above).
        { when: codesDirty, key: 'codes', label: 'Codes', savable: gating.codes.writable },
        {
          when: cost.isDirty && gating.cost.readable,
          key: 'cost',
          label: 'Cost',
          savable: gating.cost.writable,
        },
        // The labels are the SECTION HEADINGS a planner actually sees, not shorthand. The first
        // version said 'Progress', 'Value measure' and 'Steps' — and 'Progress' is also the name of
        // the TAB that hosts all three, so the dialog could say "Progress, Value measure have
        // unsaved changes", naming a tab and a string that appears nowhere on screen. Found by the
        // ux review; the spec had named the right labels and the code had not used them.
        {
          when: progress.isDirty,
          key: 'progress',
          label: 'Reported progress',
          savable: gating.progress.writable,
        },
        {
          when: measure.isDirty,
          key: 'measure',
          label: MEASURE_SECTION_TITLE,
          savable: gating.progress.writable,
        },
        {
          when: stepsDirty,
          key: 'steps',
          label: 'Weighted steps',
          savable: gating.steps.writable,
        },
      ]),
    [
      general.isDirty,
      scheduling.isDirty,
      codesDirty,
      cost.isDirty,
      progress.isDirty,
      measure.isDirty,
      stepsDirty,
      gating.general.writable,
      gating.codes.writable,
      gating.cost.readable,
      gating.cost.writable,
      gating.progress.writable,
      gating.steps.writable,
    ],
  );

  /**
   * Register with the app shell so a navigation, a reload or a closed tab is guarded too — not just
   * this dialog's own Close (unsaved-work guard, M2-T4). The session exists only while the editor is
   * open, so unmounting is what unregisters it: a stale form from a dismissed editor cannot block
   * navigation.
   */
  useRegisterUnsavedWork(unsavedReport);

  const dirtyScopeNames = unsavedReport.scopes.map((scope) => scope.label);

  /** Close, unless there is work to lose — then ask (spec US-5). */
  const requestClose = (): void => {
    if (dirtyScopeNames.length > 0) {
      setConfirmingClose(true);
      return;
    }
    onClose();
  };
  // No deps array, deliberately: `requestClose` closes over this render's `dirtyScopeNames`, and the
  // frame must read the answer as of the latest render, at the moment of the click. A memoised
  // handle would answer from a stale dirty set.
  useImperativeHandle(handleRef, () => ({ requestClose }));

  /**
   * Recover a scope after a conflict: re-seed it from the row the failed save's refetch brought
   * back, so the retry carries the CURRENT version rather than the one that just 409'd. Without
   * this a user's only route out of a stale-version error is to close and reopen the editor —
   * discarding every other tab's work on the way.
   */
  const refreshScope = (scope: TabKey): void => {
    setSaveError(null);
    if (scope === 'general') general.form.reset(seedGeneral(activity));
    if (scope === 'scheduling') scheduling.form.reset(seedScheduling(activity));
    if (scope === 'cost') cost.form.reset(seedCost(activity));
  };

  /**
   * One scope's refusal for its save bar, with the way out (ADR-0217 D2). The bar shows it beside Save
   * and describes Save by it; Refresh removes the sentence, so focus is handed to the Save that stays —
   * it would otherwise fall to `<body>` from the very button that was just pressed (SC 2.4.3).
   */
  const scopeFailure = (scope: TabKey): ScopeSaveError | null => {
    if (saveError?.scope !== scope) return null;
    return {
      message: saveError.message,
      action: (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={(event) => {
            const save = event.currentTarget
              .closest('form')
              ?.querySelector<HTMLButtonElement>('button[type="submit"]');
            refreshScope(scope);
            save?.focus();
          }}
        >
          Refresh this section
        </Button>
      ),
    };
  };

  /**
   * Save one definition scope through the frame, which owns the mutation (see
   * {@link ActivityEditorDialog}). A 409 surfaces its message and the list refetch re-seeds, so a retry
   * carries the version the other tab's save produced.
   */
  const saveScope = (
    scope: 'general' | 'scheduling' | 'cost',
    patch: Record<string, unknown>,
    label: string,
    resetTo: (after: ActivitySummary) => void,
  ): void => {
    setSaveError((current) => (current?.scope === scope ? null : current));
    markSaved(scope, false);
    markSaving(scope, true);
    saves.saveFields({
      activity,
      patch,
      label,
      // The editor stays open (the agreed behaviour): a multi-scope session would be pointless
      // if saving one tab closed the others. Reset marks the scope clean so its dirty marker
      // clears without discarding what the user just saved.
      onSuccess: (after) => {
        markSaving(scope, false);
        resetTo(after);
        markSaved(scope, true);
      },
      onError: (error) => {
        markSaving(scope, false);
        setSaveError({ scope, message: error.message });
        setActive(scope);
      },
    });
  };

  /** The Progress tab's three writes: the panel's own error and "Saved.", never another scope's. */
  const savePanel = (slot: PanelSlot, begin: () => void): void => {
    setPanelError(slot, null);
    markSaved(slot, false);
    if (slot === 'measure') markSaving(slot, true);
    begin();
  };

  /**
   * Whether the reader may move the plan's dates, which decides whether a refused progress save tells
   * them to do it or to ask a planner. The definition gate is denied by role exactly when the reader
   * lacks `activity:update`, the role set that holds `plan:update` (pinned in `org-permissions.spec.ts`).
   * That is the **role** only: Edit plan details is not pen-gated (`derivePlanGating`'s `canWrite`
   * feeds `editPlan` directly), so a Planner without the pen is not told to press Start editing.
   */
  const canMovePlanDates = gating.general.roleDenied !== true;

  /**
   * Whether this session is still mounted. The save outlives it (ADR-0169 D-10), so a settle callback
   * must not touch the form or the cursor of an editor that has gone.
   */
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  /** The Reported progress `<form>`, mounted only while that tab shows — read to place a refusal. */
  const progressFormRef = useRef<HTMLFormElement | null>(null);

  /**
   * A panel's failure is shown inside the panel, which is only on screen while Progress is — so with
   * the reader on another tab it would be invisible and the live region is the one signal left. The
   * frame announces the same sentence when the whole session is gone.
   */
  const panelFailed = (slot: PanelSlot, label: string, error: Error): void => {
    if (slot === 'measure') markSaving(slot, false);
    if (slot !== 'progress' || !mountedRef.current) {
      setPanelError(slot, { error, refusal: null, placed: true });
      if (activeRef.current !== 'progress') announce(`${label} not saved: ${error.message}`);
      return;
    }
    // A refusal about a field goes on that field (ADR-0217 D1): set on the session-held form, so it
    // is there when the reader comes back from another tab too. Derived once, here, and held.
    const refusal = progressRefusal(error, { canMovePlanDates });
    refusal.fields.forEach((field) =>
      progress.form.setError(field, {
        type: 'server',
        message: refusal.fieldMessages[field] ?? refusal.sentence,
      }),
    );
    const [first] = refusal.fields;
    const formEl = progressFormRef.current;
    // Off the Progress tab the form element is gone but the form is not: the error is on the field
    // for the reader's return. On the tab, a named field the form does not render has nowhere to
    // show it, so the panel alert carries the sentence instead of nothing.
    const placed =
      first === undefined || formEl === null || formEl.elements.namedItem(first) !== null;
    setPanelError(slot, { error, refusal, placed });

    let moved = false;
    if (first !== undefined && placed && formEl !== null && activeRef.current === 'progress') {
      // The cursor goes to the field only from where the reader pressed Save (or from nowhere): a
      // reader who has since moved to another field, a menu or a dialog keeps their place and is
      // told by the live region instead — a focus change they did not ask for is SC 3.2.2's reverse.
      const at = document.activeElement;
      const pressedSave =
        at instanceof HTMLButtonElement && at.type === 'submit' && formEl.contains(at);
      if (at === null || at === document.body || pressedSave) {
        progress.form.setFocus(first);
        moved = true;
      }
    }
    if (!moved && (activeRef.current !== 'progress' || (first !== undefined && placed))) {
      announce(`${label} not saved: ${refusal.sentence}`);
    }
  };

  const saveMeasure = (values: ActivityMeasureValues): void =>
    savePanel('measure', () =>
      saves.saveFields({
        activity,
        // The body comes from the shared builder, never a literal here — `scope-bodies.ts` is where
        // "this scope's keys and no other's" is stated once and pinned by test.
        patch: measureBody(values),
        label: 'Measure',
        onSuccess: () => {
          markSaving('measure', false);
          resetKeepingLaterEdits(measure.form, values);
          markSaved('measure', true);
        },
        onError: (error) => panelFailed('measure', 'Measure', error),
      }),
    );

  const saveProgress = (values: ProgressFormValues): void =>
    savePanel('progress', () =>
      saves.saveProgress({
        activity,
        hoursPerDay,
        values,
        onSuccess: () => {
          resetKeepingLaterEdits(progress.form, values);
          markSaved('progress', true);
        },
        onError: (error) => panelFailed('progress', 'Progress', error),
      }),
    );

  const saveSteps = (steps: StepsFormValues['steps']): void =>
    savePanel('steps', () =>
      saves.saveSteps({
        activity,
        // `undefined` until the list has loaded: the frame records nothing then, because an undo built
        // from a guessed empty list would replace the real steps with none.
        before: stepsQuery.data,
        steps,
        onSuccess: (saved) => {
          const rows = stepRowsFromSaved(saved);
          // Rows edited since the press are put back as a draft over the saved ones (#430). The
          // array regenerates its row keys on either write, which only matters to a typist who
          // is mid-edit — and that is exactly the reader whose text this keeps.
          const later = stepsForm.getValues('steps');
          stepsHeld.current = rows;
          stepsForm.reset({ steps: rows });
          if (!sameStepRows(later, steps)) {
            stepsForm.setValue('steps', later, { shouldDirty: true });
          }
          markSaved('steps', true);
        },
        onError: (error) => panelFailed('steps', 'Steps', error),
      }),
    );

  const tabs: TabDescriptor<TabKey>[] = [
    {
      id: 'general',
      label: 'General',
      ...marker(general.errorCount, general.isDirty || codesDirty, gating.general.writable),
    },
    {
      id: 'scheduling',
      label: 'Scheduling',
      ...marker(scheduling.errorCount, scheduling.isDirty, gating.scheduling.writable),
    },
    // Logic is a **collection**, not a form: it has no draft state to be dirty and no field to be
    // invalid, so it can only ever carry the read-only marker (spec §2 "Save model").
    { id: 'logic' as const, label: 'Logic', ...collectionMarker(gating.logic) },
    // Resources sits **before** Progress, following the spec's order (§4.11): what the activity IS
    // (General/Scheduling) → what it depends on (Logic) → what does the work (Resources) → how it is
    // going (Progress) → what it costs (Cost) → what people said (Notes). Resources is a definition
    // scope on the same pen-gated rule as Logic, so it belongs on that side of the status divide.
    { id: 'resources' as const, label: 'Resources', ...collectionMarker(gating.resources) },
    // Members — a WBS summary's contents. Conditional on the SUBJECT: every other tab here asks something of any activity, and "what is filed under
    // this?" is meaningless for one that cannot hold anything. It sits after Resources and before
    // Progress, on the definition side of the status divide, because membership is a pen-gated
    // structural fact and reuses the `definition` gate object verbatim (see `gating.members`).
    ...(activity.type === 'WBS_SUMMARY'
      ? [{ id: 'members' as const, label: 'Members', ...collectionMarker(gating.members) }]
      : []),
    // Progress is never marked read-only: it is the one scope the pen does not gate (ADR-0028 Q-C),
    // so a padlock here would be a lie in exactly the situation the rail exists to clarify. It DOES
    // carry the unsaved dot (`docs/TECH_DEBT.md` #63), read from the three forms this session holds.
    {
      id: 'progress',
      label: 'Progress',
      ...progressMarker(progress.isDirty || measure.isDirty || stepsDirty),
    },
    ...(gating.cost.readable
      ? [
          {
            id: 'cost' as const,
            label: 'Cost',
            ...marker(cost.errorCount, cost.isDirty, gating.cost.writable),
          },
        ]
      : []),
    // Notes, like Progress, are **never** marked read-only: the pen does not gate them (ADR-0046),
    // so a padlock would be false for exactly the reader it is meant to inform. Needs the composition
    // root's slot to have anything to show.
    ...(notesSlot ? [{ id: 'notes' as const, label: 'Notes' }] : []),
    // History is last (subject-first order, ADR-0062 §5) and, like Notes, never marked read-only: it
    // has no write scope at all, so a padlock would claim a gate that does not exist. Unflagged
    // (ADR-0088 D1) — present whenever the composition root supplies the panel.
    ...(historySlot ? [{ id: 'history' as const, label: 'History' }] : []),
  ];

  const facts = activityContextFacts(activity);

  // The rail needs ~208px of the dialog's width before the pane starts squeezing its two-column
  // grids into unusable stubs. Below `md` the same list becomes the horizontal strip it was — a
  // structural switch, which is what `useMediaQuery` is for rather than a CSS utility. The fallback
  // is the rail, so jsdom and a server render both get the desktop shape.
  const viewportFitsRail = useMediaQuery('(min-width: 768px)', true);

  return (
    <>
      {facts.length > 0 ? (
        <ContextStrip
          label="Computed schedule"
          className="mx-6 mb-4 shrink-0"
          facts={facts.map((fact) => ({
            label: fact.label,
            value: (
              <span
                className={cn(
                  fact.tone === 'critical' && 'text-destructive-text',
                  fact.tone === 'warning' && 'text-warning-text',
                )}
              >
                {fact.text}
              </span>
            ),
          }))}
        />
      ) : null}

      <div className="border-border flex min-h-0 flex-1 flex-col border-t">
        <Tabs
          label="Activity sections"
          tabs={tabs}
          active={active}
          onChange={setActive}
          orientation={viewportFitsRail ? 'vertical' : 'horizontal'}
          className="flex-1"
        >
          {(current) => (
            <FieldGridContainer className="flex flex-1 flex-col gap-4 p-6">
              {current === 'general' ? (
                <>
                  <form
                    noValidate
                    onSubmit={(event) => {
                      event.preventDefault();
                      void general.form.handleSubmit((values) => {
                        // The one check the schema deliberately cannot make (ADR-0070): reachable
                        // only on the degraded whole-days path, where `4h` is well-formed text this
                        // field cannot express without a factor.
                        if (
                          !isDurationDerivedType(values.type) &&
                          durationWriteFields(values.duration, hoursPerDay) === null
                        ) {
                          general.form.setError(
                            'duration',
                            { message: DURATION_NEEDS_WHOLE_DAYS },
                            { shouldFocus: true },
                          );
                          return;
                        }
                        saveScope(
                          'general',
                          generalBody(values, hoursPerDay),
                          'General',
                          (after) => {
                            resetKeepingLaterEdits(general.form, values);
                            // A type change across the finish-milestone convention made the server
                            // re-express the stored dates (ADR-0162 decision 3), and the Scheduling
                            // form still shows the old ones: a later edit there would send them back
                            // and undo the move. Re-seed it from the saved row — but only when clean,
                            // because a dirty Scheduling tab holds dates the reader typed, and
                            // replacing them would discard work (plan M2-T2 risk R2; the Type hint
                            // says a later Scheduling save is read the new way).
                            if (
                              after.type !== activity.type &&
                              !scheduling.form.formState.isDirty
                            ) {
                              scheduling.form.reset(seedScheduling(after));
                            }
                          },
                        );
                      })(event);
                    }}
                    className="flex flex-col gap-4"
                  >
                    <FormProblemCount errors={general.form.formState.errors} />

                    <FieldGateProvider gate={gating.general}>
                      <ActivityIdentityFields form={general.form} />

                      <ActivityWorkFields
                        form={general.form}
                        hoursPerDay={hoursPerDay}
                        savedType={activity.type}
                        savedDurationMinutes={activity.durationMinutes}
                        derivedSpan={derivedSpan}
                      />

                      {/* The WBS hint is invariant to loading (mirrors the calendar picker), so it
                      never asserts a false state while the plan activities are still resolving.
                      The "no summaries yet" guidance is a distinct, appended clause shown only
                      once the list has resolved empty — not conflated with loading or a load
                      failure.

                      The section's `aside` is deliberately gone: it read "No summaries in this
                      plan" whenever the offerable list was empty, which is exactly when a stored
                      but unresolvable parent is most likely — so the one activity that disproves
                      the sentence was the one it was shown to. */}
                      <ActivityBreakdownField
                        form={general.form}
                        parentOptions={parentOptions}
                        parentContentsHidden={parentContentsHidden}
                        loading={planActivitiesLoading}
                        errored={planActivitiesError}
                      />
                      <ScopeSaveBar
                        gate={gating.general}
                        dirty={general.isDirty}
                        pending={saves.fieldsPending || codesSaving}
                        saved={savedSlots.general === true}
                        error={scopeFailure('general')}
                        label="Save general"
                        {...othersSaving('general')}
                      />
                    </FieldGateProvider>
                  </form>
                  {swimlaneSlot?.({ generalDirty: general.isDirty })}
                  {codesSlot?.({
                    activity,
                    gate: gating.codes,
                    draft: codesDraft,
                    choose: (codeTypeId, value) => {
                      setCodesError(null);
                      markSaved('codes', false);
                      setCodesDraft((held) => ({ ...held, [codeTypeId]: value }));
                    },
                    dirty: codesDirty,
                    saving: codesSaving,
                    otherSaveInFlight: saves.fieldsPending,
                    saved: savedSlots.codes === true,
                    error: codesError,
                    begin: () => {
                      setCodesError(null);
                      markSaved('codes', false);
                      markSaving('codes', true);
                    },
                    succeeded: (sent) => {
                      markSaving('codes', false);
                      // Choices made while the save ran stay as drafts: only what was sent is settled.
                      setCodesDraft((held) => {
                        const next = { ...held };
                        for (const [codeTypeId, value] of sent) {
                          if (next[codeTypeId] === value) delete next[codeTypeId];
                        }
                        return next;
                      });
                      markSaved('codes', true);
                    },
                    failed: (message) => {
                      markSaving('codes', false);
                      setCodesError(message);
                    },
                  })}
                </>
              ) : null}

              {current === 'scheduling' ? (
                <form
                  noValidate
                  onSubmit={(event) => {
                    event.preventDefault();
                    void scheduling.form.handleSubmit((values) =>
                      saveScope('scheduling', schedulingBody(values), 'Scheduling', () =>
                        resetKeepingLaterEdits(scheduling.form, values),
                      ),
                    )(event);
                  }}
                  className="flex flex-col gap-4"
                >
                  <FormProblemCount errors={scheduling.form.formState.errors} />

                  <FieldGateProvider gate={gating.scheduling}>
                    <FormSection
                      title="Working time"
                      description="Which calendar's working days this activity's duration is measured in."
                    >
                      <ActivityCalendarField
                        value={scopeCalendarId ?? ''}
                        onChange={(calendarId) =>
                          scheduling.form.setValue('calendarId', calendarId, {
                            shouldDirty: true,
                            shouldValidate: true,
                          })
                        }
                        calendars={calendars}
                        loading={calendarsLoading}
                        errored={calendarsError}
                        activityType={type}
                      />
                    </FormSection>

                    <ActivityConstraintFields form={scheduling.form} />

                    <ActivityPlacementFields form={scheduling.form} activityType={type} />

                    <ActivityExternalDatesFields
                      form={scheduling.form}
                      externalDriven={activity.externalDriven === true}
                    />

                    <ActivityLevellingField form={scheduling.form} activityType={type} />
                    <ScopeSaveBar
                      gate={gating.scheduling}
                      dirty={scheduling.isDirty}
                      pending={saves.fieldsPending || codesSaving}
                      saved={savedSlots.scheduling === true}
                      error={scopeFailure('scheduling')}
                      label="Save scheduling"
                      {...othersSaving('scheduling')}
                    />
                  </FieldGateProvider>
                </form>
              ) : null}

              {/* Logic — the same `ActivityLogicPanel` the Logic dialog renders, not a copy of it.
                  Its queries are gated on this tab being the active one, so opening the editor on
                  General does not fetch every activity's predecessors on the way past. */}
              {current === 'logic' ? (
                <ActivityLogicPanel
                  orgSlug={orgSlug}
                  planId={planId}
                  planActivities={planActivities}
                  calendars={calendars}
                  {...(planCalendarId === undefined ? {} : { planCalendarId })}
                  canManageLogic={gating.logic.writable}
                  // A Viewer keeps the plain tables; a Planner whose pen was taken keeps the row
                  // buttons, shaded (`docs/TECH_DEBT.md` #535).
                  roleCanManageLogic={!gating.logic.roleDenied}
                  enabled={current === 'logic'}
                  activity={activity}
                  {...(gating.logic.reason ? { manageLogicReason: gating.logic.reason } : {})}
                  {...(logic?.crossPlanSlot ? { crossPlanSlot: logic.crossPlanSlot } : {})}
                  {...(logic?.onAdded ? { onAdded: logic.onAdded } : {})}
                  {...(logic?.onRemoved ? { onRemoved: logic.onRemoved } : {})}
                  {...(logic?.onEdited ? { onEdited: logic.onEdited } : {})}
                  {...(logic?.onNudgeLag ? { onNudgeLag: logic.onNudgeLag } : {})}
                />
              ) : null}

              {/* Members — a WBS summary's contents. Rendered only for a `WBS_SUMMARY`, which is
                  also the only case the tab exists for, so the two conditions cannot disagree. It
                  is handed the plan's already-loaded activities rather than fetching its own: the
                  editor has them, the plan is bounded, and a second list here could disagree with
                  the one the Scheduling tab's parent picker shows. */}
              {current === 'members' ? (
                <ActivityMembersPanel
                  orgSlug={orgSlug}
                  planId={planId}
                  summary={activity}
                  planActivities={planActivities}
                  loading={planActivitiesLoading}
                  // Only when there is nothing to edit: a failed background refetch keeps the query's
                  // `isError` set while the rows it already holds stay usable, and an editor open on
                  // an activity always has at least that activity in a loaded list.
                  error={planActivitiesError && planActivities.length === 0}
                  gate={gating.members}
                  {...(onReparented ? { onReparented } : {})}
                />
              ) : null}

              {/* Resources — the same `ActivityResourcesPanel` the Resources dialog renders. The
                  milestone and duration-type facts are derived from the row the editor already
                  holds, rather than passed in by each host as the dialog required. */}
              {current === 'resources' ? (
                <ActivityResourcesPanel
                  key={activity.id}
                  orgSlug={orgSlug}
                  planId={planId}
                  activityId={activity.id}
                  activityDurationType={activity.durationType}
                  // The join lag's day↔minute factor (ADR-0071 M4). Deliberately `joinLagFactor` — the
                  // SAVED calendar — and not the `hoursPerDay` the duration field uses: that one
                  // follows the Scheduling tab's pending selection, which is right for a duration
                  // saved alongside it and wrong for an assignment write that does not carry the
                  // calendar at all.
                  {...(joinLagFactor === undefined ? {} : { activityHoursPerDay: joinLagFactor })}
                  isMilestone={isMilestoneType(activity.type)}
                  canWrite={gating.resources.writable}
                  // A Viewer keeps the one-line summary on each row; a Planner whose pen was taken
                  // keeps the editors, shaded (`docs/TECH_DEBT.md` #64). Only `gating` can tell the
                  // two apart — `writable` and `reason` are the same shape for both.
                  roleCanWrite={!gating.resources.roleDenied}
                  // Shaded with the reason, never hidden — the same seam the Logic tab uses one
                  // block above. Dropping it made a Planner without the pen meet a Resources tab
                  // whose assign form had simply vanished, with a padlock on the rail as the only
                  // clue: the lit-but-inert dead end inverted, which is no better.
                  {...(gating.resources.reason ? { writeReason: gating.resources.reason } : {})}
                  // The Cost tab and the assignment money fields answer to one gate: a role that
                  // cannot read cost gets no tab AND no cost fields on a row. Latent today
                  // (`canReadCost === canWrite`, TECH_DEBT #62) and load-bearing the day it isn't.
                  canReadCost={gating.cost.readable}
                  enabled={current === 'resources'}
                  {...(onAssignmentEdited ? { onAssignmentEdited } : {})}
                />
              ) : null}

              {/* Notes — the composition root's section, given a tab of its own so **Add note**
                  lands on it directly. Before this it opened the Logic dialog and then scrolled +
                  focused a section three panels down; the reveal plumbing that did so survives
                  untouched on the flag-off path, which still needs it. */}
              {current === 'notes' ? notesSlot : null}
              {current === 'history' ? historySlot : null}

              {/* The co-location (M4): three panels, three write scopes, each headed by what it
                  does to the schedule. Rendered only when a row exists — every panel writes. */}
              {current === 'progress' ? (
                <div className="flex flex-col gap-8">
                  <ReportedProgressPanel
                    form={progress.form}
                    isDirty={progress.isDirty}
                    hoursPerDay={hoursPerDay}
                    gate={gating.progress}
                    onSave={saveProgress}
                    pending={saves.progressPending}
                    saved={savedSlots.progress === true}
                    // A refusal the server attributed to a field is shown on that field (ADR-0217 D1); only a
                    // field-less one, or one that could not be placed, reaches the Save bar through `error`.
                    error={progressAlert(panelErrors.progress)}
                    refusal={panelErrors.progress?.refusal ?? null}
                    formRef={progressFormRef}
                    suggestedStart={suggestedStart}
                  />
                  <ValueMeasurePanel
                    form={measure.form}
                    isDirty={measure.isDirty}
                    steps={stepsQuery.data ?? []}
                    gate={gating.measure}
                    onSave={saveMeasure}
                    pending={saves.fieldsPending || codesSaving}
                    saved={savedSlots.measure === true}
                    error={panelErrors.measure?.error.message ?? null}
                    {...othersSaving('measure')}
                  />
                  <WeightedStepsPanel
                    form={stepsForm}
                    array={stepsArray}
                    isDirty={stepsDirty}
                    query={stepsQuery}
                    activity={activity}
                    gate={gating.steps}
                    onSave={saveSteps}
                    pending={saves.stepsPending}
                    saved={savedSlots.steps === true}
                    error={panelErrors.steps?.error.message ?? null}
                    announce={announce}
                    // Only the **Steps** entry point asks for this. Landing at the top of a
                    // three-panel tab would make that action feel like it opened the wrong thing.
                    autoFocusHeading={stepsFocusDue}
                    onHeadingFocused={() => setStepsFocusDue(false)}
                  />
                </div>
              ) : null}

              {current === 'cost' && gating.cost.readable ? (
                <form
                  noValidate
                  onSubmit={(event) => {
                    event.preventDefault();
                    void cost.form.handleSubmit((values) =>
                      saveScope('cost', costBody(values), 'Cost', () =>
                        resetKeepingLaterEdits(cost.form, values),
                      ),
                    )(event);
                  }}
                  className="flex flex-col gap-4"
                >
                  <FormProblemCount errors={cost.form.formState.errors} />

                  <FieldGateProvider gate={gating.cost}>
                    <ActivityExpenseFields form={cost.form} />
                    <ActivityAccrualField form={cost.form} />
                    <ScopeSaveBar
                      gate={gating.cost}
                      dirty={cost.isDirty}
                      pending={saves.fieldsPending || codesSaving}
                      saved={savedSlots.cost === true}
                      error={scopeFailure('cost')}
                      label="Save cost"
                      {...othersSaving('cost')}
                    />
                  </FieldGateProvider>
                </form>
              ) : null}
            </FieldGridContainer>
          )}
        </Tabs>

        {/* The dialog's own footer, outside the pane: Close belongs to the editor, not to whichever
            section happens to be open. It stays put while the pane scrolls, which is the point of
            `body="flush"` — previously it sat below the panel and scrolled away with it. */}
        <div className="border-border bg-muted flex shrink-0 justify-end border-t px-6 py-3">
          <Button type="button" variant="outline" onClick={requestClose}>
            Close
          </Button>
        </div>
      </div>

      {/* Discard confirmation (spec US-5). The blast radius is why it matters here and not in the
          dialogs this replaces: up to three scopes can be independently dirty at once, so one
          Escape reflex now risks three forms' worth of work instead of one. */}
      <ConfirmDialog
        open={confirmingClose}
        onClose={() => setConfirmingClose(false)}
        onConfirm={() => {
          setConfirmingClose(false);
          onClose();
        }}
        title="Discard unsaved changes?"
        // The first sentence comes from the shared builder so this dialog and the navigation
        // guard cannot drift about what is dirty (ADR-0065's one-implementation argument). The
        // action clause stays here, because only this call site knows which action it confirms.
        description={`${describeUnsavedWork([unsavedReport])} Closing will discard them.`}
        confirmLabel="Discard"
        cancelLabel="Keep editing"
      />
    </>
  );
}

/**
 * One marker per scope, in priority order: **errors, then unsaved edits, then read-only**.
 *
 * The order is the order a planner needs them. An invalid field is the only one that stops a save,
 * so it outranks everything. An unsaved edit is the next most perishable. Read-only comes last
 * because it is the *stable* fact — and a scope cannot be both dirty and read-only anyway, since a
 * shut form has nothing to dirty.
 */
/**
 * The marker for a **collection** tab — Logic, Resources — which owns no draft state.
 *
 * Deliberately never `dot` or `count`: a link is created by its own request the moment you press
 * Add, so there is nothing unsaved to warn about and nothing for the discard confirmation to name.
 * Sharing {@link marker} would have made that a bug waiting for someone to pass a count.
 */
function collectionMarker(gate: { writable: boolean }): Pick<TabDescriptor<string>, 'marker'> {
  return gate.writable
    ? {}
    : { marker: { kind: 'locked', label: 'read-only' } satisfies TabMarker };
}

/**
 * The marker for **Progress**, whose three panels have their own forms and their own Saves.
 *
 * Deliberately not {@link marker}: Progress can never be `locked` (the pen does not gate it,
 * ADR-0028 Q-C — a padlock would be false for exactly the reader it is meant to inform), and it has
 * no error COUNT to show, because each panel validates and reports its own problems at its own Save
 * rather than through one scope form. So the only marker it can honestly carry is the dot — which
 * is the whole of what `docs/TECH_DEBT.md` #63 was missing: switch to General with a changed
 * weighted step and the tab said nothing, while every other tab in the strip would have.
 *
 * It reads the three forms' own `isDirty`, which the session holds across tab switches, so the dot
 * can neither disappear while a draft exists nor outlive one (F4).
 */
function progressMarker(anyDirty: boolean): Pick<TabDescriptor<string>, 'marker'> {
  return anyDirty ? { marker: { kind: 'dot', label: 'unsaved changes' } satisfies TabMarker } : {};
}

function marker(
  errorCount: number,
  dirty: boolean,
  writable: boolean,
): Pick<TabDescriptor<string>, 'marker'> {
  if (errorCount > 0) {
    const label = errorCount === 1 ? '1 problem' : `${errorCount} problems`;
    return { marker: { kind: 'count', count: errorCount, label } satisfies TabMarker };
  }
  if (dirty) return { marker: { kind: 'dot', label: 'unsaved changes' } satisfies TabMarker };
  if (!writable) return { marker: { kind: 'locked', label: 'read-only' } satisfies TabMarker };
  return {};
}
