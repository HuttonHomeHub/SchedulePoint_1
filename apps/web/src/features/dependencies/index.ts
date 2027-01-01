/** Public surface of the dependencies feature. */
export {
  usePredecessors,
  useSuccessors,
  usePlanDependencies,
  predecessorsQueryOptions,
  successorsQueryOptions,
  planDependenciesQueryOptions,
  dependencyKeys,
} from './api/use-dependencies';
export {
  useCreateDependency,
  useUpdateDependency,
  useDeleteDependency,
} from './api/use-dependencies';
export { ActivityLogicPanel } from './components/ActivityLogicPanel';
export { LinkCard, type LinkChange, type LinkWriteResult } from './components/LinkCard';
export { DEPENDENCY_TYPE_LABELS, formatLag } from './schemas/dependency-schemas';
export { lagHoursPerDay, lagEndpoint, ELAPSED_HOURS_PER_DAY } from './model/lag-factor';
export type { LagEndpoint, LagFactorContext } from './model/lag-factor';
export { resolveLagDragWrite, hasSubDayLag, type LagDragWrite } from './model/lag-drag';
