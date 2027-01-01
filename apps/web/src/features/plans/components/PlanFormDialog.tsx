import { zodResolver } from '@hookform/resolvers/zod';
import type { PlanSummary } from '@repo/types';
import { useForm, useWatch } from 'react-hook-form';

import { useCreatePlan, useUpdatePlan } from '../api/use-plans';
import {
  PLAN_STATUSES,
  PLAN_STATUS_LABELS,
  defaultPlanStart,
  planFormSchema,
  type PlanFormValues,
} from '../schemas/plan-schemas';

import { useAnnounce } from '@/components/ui/announcer';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { FormProblemCount, SelectField, TextField, TextareaField } from '@/components/ui/form';

/**
 * Create-or-edit dialog for a plan under a project. Adds a status select and a
 * required start date, which is the plan's data date (native `<input type="date">`, so the wire
 * value is always `YYYY-MM-DD`). Edit mode PATCHes with the row's `version`.
 */
export function PlanFormDialog({
  orgSlug,
  projectId,
  open,
  onClose,
  plan,
  onCreated,
  reported,
}: {
  orgSlug: string;
  projectId: string;
  open: boolean;
  onClose: () => void;
  plan?: PlanSummary;
  /** Called with the new plan after a successful create (for post-create orientation). */
  onCreated?: (created: PlanSummary) => void;
  /** The actual dates already reported in this plan, so moving the data date before one is noticed. */
  reported?: readonly string[];
}): React.ReactElement {
  const isEdit = plan !== undefined;
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={isEdit ? 'Edit plan details' : 'New plan'}
      {...(isEdit ? {} : { description: 'Add a plan to this project.' })}
    >
      <PlanForm
        key={plan?.id ?? 'new'}
        orgSlug={orgSlug}
        projectId={projectId}
        plan={plan}
        onClose={onClose}
        onCreated={onCreated}
        reported={reported}
      />
    </Dialog>
  );
}

/**
 * The form proper — seeded at mount, not by an effect; see `ClientForm` (`docs/TECH_DEBT.md` #420).
 * The `key` must not change while the dialog is open: if a caller ever retargets a live dialog,
 * focus must be restored to the first field (WCAG 2.4.3), because the remount drops it.
 */
function PlanForm({
  orgSlug,
  projectId,
  plan,
  onClose,
  onCreated,
  reported,
}: {
  orgSlug: string;
  projectId: string;
  // Required-but-`undefined` rather than optional: `exactOptionalPropertyTypes`.
  plan: PlanSummary | undefined;
  onClose: () => void;
  onCreated: ((created: PlanSummary) => void) | undefined;
  reported: readonly string[] | undefined;
}): React.ReactElement {
  const isEdit = plan !== undefined;
  const create = useCreatePlan(orgSlug, projectId);
  const update = useUpdatePlan(orgSlug, projectId);
  const mutation = isEdit ? update : create;
  const announce = useAnnounce();

  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<PlanFormValues>({
    resolver: zodResolver(planFormSchema),
    defaultValues: {
      name: plan?.name ?? '',
      description: plan?.description ?? '',
      status: plan?.status ?? 'DRAFT',
      plannedStart: plan ? (plan.plannedStart ?? '') : defaultPlanStart(),
    },
  });

  // Allowed, and said before it is saved: the work keeps the dates it was reported with, but they are
  // then after the date the plan is calculated from, which the health check counts as invalid.
  const dataDate = useWatch({ control, name: 'plannedStart' });
  const stranded = dataDate === '' ? 0 : (reported ?? []).filter((day) => day > dataDate).length;

  const onSubmit = handleSubmit((values) => {
    if (isEdit) {
      update.mutate(
        { planId: plan.id, version: plan.version, ...values },
        {
          onSuccess: () => {
            announce(`Plan “${values.name}” saved.`);
            onClose();
          },
        },
      );
    } else {
      create.mutate(values, {
        onSuccess: (created) => {
          announce(`Plan “${values.name}” created.`);
          onCreated?.(created);
          onClose();
        },
      });
    }
  });

  return (
    <form noValidate onSubmit={(event) => void onSubmit(event)} className="flex flex-col gap-4">
      <FormProblemCount errors={errors} />
      {mutation.isError ? (
        <p role="alert" className="text-destructive-text text-sm">
          {mutation.error.message}
        </p>
      ) : null}
      <TextField
        label="Name"
        autoComplete="off"
        error={errors.name?.message}
        {...register('name')}
      />
      <SelectField label="Status" id="plan-status" {...register('status')}>
        {PLAN_STATUSES.map((status) => (
          <option key={status} value={status}>
            {PLAN_STATUS_LABELS[status]}
          </option>
        ))}
      </SelectField>
      {/* **Not "(optional)"** — `planFormSchema` requires it, and its own docblock says so in
          bold. A planner told the field was optional left it blank, pressed Create plan and was
          refused by the field they had just been told to skip; the refusal then called it "a
          project start date", a third name for one control on one screen. Found by the ADR-0096
          journey, which could not create a plan at all.
          **Two labels for one stored value, on purpose** (`docs/specs/progress-before-data-date/`
          D-b): a new plan has no data date to speak of yet, so it asks for a start and says the
          date doubles as the data date; an existing plan's date is the thing progress is refused
          against, so the box carries that name, which is also what the refusal tells the planner
          to look for. */}
      <TextField
        label={isEdit ? 'Data date' : 'Start date'}
        hint={
          isEdit
            ? 'Activities are scheduled from this date. Progress can be reported up to it.'
            : 'Required. This is also the plan’s data date.'
        }
        type="date"
        aria-required="true"
        error={errors.plannedStart?.message}
        {...register('plannedStart')}
      />
      {stranded > 0 ? (
        <p role="status" className="text-warning-text text-sm">
          {stranded === 1 ? '1 activity has' : `${String(stranded)} activities have`} work reported
          after this date. {stranded === 1 ? 'It keeps its' : 'They keep their'} reported dates.
        </p>
      ) : null}
      <TextareaField
        label="Description (optional)"
        error={errors.description?.message}
        {...register('description')}
      />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button
          type="submit"
          className="aria-disabled:pointer-events-none"
          aria-disabled={mutation.isPending}
          aria-busy={mutation.isPending}
          onClick={(event) => {
            if (mutation.isPending) event.preventDefault();
          }}
        >
          {mutation.isPending ? 'Saving…' : isEdit ? 'Save changes' : 'Create plan'}
        </Button>
      </div>
    </form>
  );
}
