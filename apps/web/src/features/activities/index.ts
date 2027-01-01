/** Public surface of the activities feature. */
export {
  useActivities,
  useCreateActivity,
  useCreatePlacedActivity,
  useUpdateActivity,
  useUpdateActivityFields,
  useRepositionLane,
  useSetActivityVisualStart,
  useBatchPositions,
  useUpdateActivityParents,
  useDissolveSummary,
  useUpdateActivityProgress,
  useWriteActivityProgress,
  useDeleteActivity,
  useBulkDeleteActivities,
  useRestoreDeleteBatch,
  useBatchPlacements,
  activitiesQueryOptions,
  activityKeys,
  type DissolveSummaryInput,
  type DissolveSummaryResponse,
  type PlacedActivityInput,
} from './api/use-activities';
export {
  useWriteSwimlaneLanes,
  type PlainLaneRow,
  type SwimlaneLaneRow,
} from './api/use-swimlane-lanes';
export {
  useActivitySteps,
  useReplaceActivitySteps,
  activityStepsQueryOptions,
  stepKeys,
} from './api/use-activity-steps';
export {
  ActivitiesTable,
  type ActivitiesTableCodeBulk,
  type ActivitiesTableSwimlanes,
} from './components/ActivitiesTable';
export { CreateActivityButton } from './components/CreateActivityButton';
export { ActivityCreateDialog } from './components/ActivityCreateDialog';
export { ActivityEditorDialog } from './components/ActivityEditorDialog';
export {
  ActivityQuickCard,
  isQuickEditable,
  type ActivityQuickEdit,
} from './components/ActivityQuickCard';
export { seedProgress } from './components/activity-editor-seeds';
export {
  deriveActivityEditorGating,
  type ActivityEditorGating,
} from './lib/activity-editor-gating';
export { deleteActivityDescription, dissolveSummaryDescription } from './lib/delete-activity-copy';
export {
  openActivityEditor,
  type ActivityEditorIntent,
  type ActivityEditorPurpose,
  type ActivityEditorTab,
} from './lib/activity-editor-intent';
export {
  ACTIVITY_TYPE_LABELS,
  ACTIVITY_STATUS_LABELS,
  CONSTRAINT_TYPE_LABELS,
  DURATION_TYPE_LABELS,
  PERCENT_COMPLETE_TYPE_LABELS,
  ACCRUAL_TYPE_LABELS,
  isMilestoneType,
  isDurationDerivedType,
} from './schemas/activity-schemas';
export { rollupPhysicalPercent, stepsFormSchema } from './schemas/step-schemas';
