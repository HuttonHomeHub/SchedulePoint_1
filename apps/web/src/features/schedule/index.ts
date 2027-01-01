/**
 * The schedule feature's public surface: the read-only summary strip and the
 * summary query hook/keys. The per-activity computed columns and criticality
 * badges live on the M3 activities table (they read fields already on
 * `ActivitySummary`), using the shared `Badge` primitive and `lib/schedule-format`.
 */
export { ScheduleSummaryStrip } from './components/ScheduleSummaryStrip';
export { RecalculateButton } from './components/RecalculateButton';
export { ProgrammeScheduleSection } from './components/ProgrammeScheduleSection';
export {
  useRecalculateProgramme,
  programmeLockedDetails,
  isProgrammeTooLarge,
  programmeErrorMessage,
  PROGRAMME_RECALC_FAILED_MESSAGE,
} from './api/use-programme-schedule';
export {
  useScheduleSummary,
  invalidateCalculated,
  useRecalculate,
  useRecalculateAfterProgress,
  useRecalculateCommand,
  scheduleKeys,
  scheduleSummaryQueryOptions,
  useLevellingApplication,
  PLAN_START_REQUIRED,
} from './api/use-schedule';
export {
  APPLY_LEVELLING_CONFLICT,
  APPLY_LEVELLING_LIMIT,
  applyLevellingAnnouncement,
  applyLevellingLabel,
  applyLevellingLines,
  applyLevellingSummary,
  applyLevellingTooMany,
  levellingApplicationSnapshots,
} from './model/levelling-application';
export { ApplyLevellingDialog } from './components/ApplyLevellingDialog';
export {
  usePlanAutoRecalc,
  AUTO_RECALC_DEBOUNCE_MS,
  type PlanAutoRecalc,
} from './api/use-plan-auto-recalc';
