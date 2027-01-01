import type { ActivitySummary, PlanSummary } from '@repo/types';
import { useId, useMemo, useState } from 'react';

import { useSaveProgressUpdate } from '../api/use-save-progress-update';
import {
  asPlanned,
  editRow,
  isChanged,
  isMilestone,
  rowProblem,
  storedValues,
  toReport,
  updateGroups,
  type RowContext,
  type RowDraft,
  type RowField,
  type UpdateFilter,
  type UpdateGroup,
} from '../model/update-rows';
import type { UpdateDrafts } from '../model/use-update-drafts';

import { Alert } from '@/components/ui/alert';
import { useAnnounce } from '@/components/ui/announcer';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { ApiFetchError } from '@/lib/api/client';
import { barDatesFor } from '@/lib/bar-dates';
import { formatDurationText } from '@/lib/duration-text';
import { formatCalendarDate } from '@/lib/format-date';

/** More rows than this are not drawn: a search finds the rest, and every row is four fields. */
export const MAX_ROWS = 200;

const COLUMNS = ['Activity', 'Planned', 'Started', 'Done', 'Left', 'Finished'] as const;

function groupTitle(group: UpdateGroup, upTo: string): string {
  const count = group.rows.length;
  if (group.key === 'underWay') return `Under way · ${String(count)}`;
  if (group.key === 'due') return `Due to start by ${formatCalendarDate(upTo)} · ${String(count)}`;
  return `Later · ${String(count)}`;
}

/** What is left by the percentage, which is what an empty "left" means. */
function derivedLeft(activity: ActivitySummary, done: string, hours: number | undefined): string {
  const share = 1 - Math.min(100, Math.max(0, Number(done) || 0)) / 100;
  if (hours === undefined) return `${String(Math.round((activity.durationDays ?? 0) * share))}d`;
  // To the hour: a guide, and nobody reports a remainder in minutes.
  return formatDurationText(Math.round((activity.durationMinutes * share) / 60) * 60, hours);
}

/** A planned day, with its year only when that is not the year being reported. */
function shortDate(day: string, upTo: string): string {
  const full = formatCalendarDate(day);
  return day.slice(0, 4) === upTo.slice(0, 4) ? full.replace(/ \d{4}$/, '') : full;
}

function saveError(error: Error): string {
  if (error instanceof ApiFetchError && error.status === 409) {
    return 'Somebody else changed the plan while you were typing. Nothing was saved, and what you typed is still here. Check the rows and save again.';
  }
  return `Nothing was saved. ${error.message}`;
}

/**
 * **The weekly update sheet** (`docs/specs/weekly-progress-sheet/`): a plan's work that is under way
 * or due, reported row by row and saved in one go. What is typed is held by the workspace
 * (`useUpdateDrafts`), so this can be unmounted by a look at the diagram and lose nothing.
 */
export function WeeklyUpdatePanel({
  orgSlug,
  plan,
  activities,
  loading,
  held,
  canMoveDataDate,
  hoursPerDayFor,
  isWorking,
  onSaved,
}: {
  orgSlug: string;
  plan: PlanSummary;
  activities: readonly ActivitySummary[];
  loading: boolean;
  held: UpdateDrafts;
  /** May change the plan, so a save can move its data date. Anybody else reports up to it. */
  canMoveDataDate: boolean;
  hoursPerDayFor: (activity: ActivitySummary) => number | undefined;
  isWorking: (day: string) => boolean;
  onSaved: (saved: {
    before: ActivitySummary[];
    after: ActivitySummary[];
    dataDate: { before: string; after: string } | null;
  }) => void;
}): React.ReactElement {
  const announce = useAnnounce();
  const save = useSaveProgressUpdate(orgSlug, plan.id);
  const [filter, setFilter] = useState<UpdateFilter>('due');
  const [search, setSearch] = useState('');
  const ids = useId();
  const dataDate = plan.plannedStart ?? '';
  const upTo = (canMoveDataDate ? held.upTo : null) ?? dataDate;
  const upToProblem =
    upTo === ''
      ? 'Choose a day.'
      : upTo < dataDate
        ? `Choose ${formatCalendarDate(dataDate)} or later. To go back, change the data date in the plan’s details.`
        : null;

  const groups = useMemo(
    () => updateGroups(activities, { upTo, filter, search }),
    [activities, upTo, filter, search],
  );
  const total = groups.reduce((sum, group) => sum + group.rows.length, 0);
  const contextFor = (activity: ActivitySummary): RowContext => ({
    upTo,
    hoursPerDay: hoursPerDayFor(activity),
  });

  const changed = activities.flatMap((activity) => {
    const draft = held.drafts[activity.id];
    return draft && isChanged(activity, draft.values, hoursPerDayFor(activity))
      ? [{ activity, draft, problem: rowProblem(activity, draft, contextFor(activity)) }]
      : [];
  });
  const problems = changed.filter((row) => row.problem !== null).length;
  const moves = canMoveDataDate && upTo !== dataDate;

  const nothingHeld = Object.keys(held.drafts).length === 0 && !moves;

  const submit = (): void => {
    if (changed.length === 0 || problems > 0 || upToProblem !== null || save.isPending) return;
    const before = changed.map((row) => row.activity);
    save.mutate(
      {
        reports: changed.map((row) =>
          toReport(row.activity, row.draft, hoursPerDayFor(row.activity)),
        ),
        ...(moves ? { move: { dataDate: upTo, planVersion: plan.version } } : {}),
      },
      {
        onSuccess: (after) => {
          held.clear();
          onSaved({ before, after, dataDate: moves ? { before: dataDate, after: upTo } : null });
          announce(
            `Update saved for ${String(after.length)} ${after.length === 1 ? 'activity' : 'activities'}.`,
          );
        },
      },
    );
  };

  const drawn = groups.map((group, index) => {
    const above = groups.slice(0, index).reduce((sum, g) => sum + g.rows.length, 0);
    return { group, rows: group.rows.slice(0, Math.max(0, MAX_ROWS - above)) };
  });

  const status = (() => {
    if (upToProblem !== null) return upToProblem;
    if (changed.length === 0) {
      return moves ? 'Report on at least one activity to save.' : 'Nothing changed yet.';
    }
    if (problems > 0) {
      return problems === 1
        ? '1 changed row needs another look.'
        : `${String(problems)} changed rows need another look.`;
    }
    const count = `${String(changed.length)} changed.`;
    return moves
      ? `${count} Saving moves the data date to ${formatCalendarDate(upTo)} and updates every date.`
      : `${count} Saving updates every date.`;
  })();

  return (
    <section
      aria-label="Weekly update"
      className="bg-card text-card-foreground flex min-h-0 flex-1 flex-col"
    >
      <div className="border-border flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-4 py-2">
        <h2 className="text-base font-semibold">Weekly update</h2>
        <div className="flex items-center gap-2 text-sm">
          {canMoveDataDate ? (
            <>
              <label htmlFor={`${ids}-upto`} className="text-muted-foreground">
                Progress up to
              </label>
              <Input
                id={`${ids}-upto`}
                type="date"
                className="w-40"
                min={dataDate}
                value={upTo}
                aria-invalid={upToProblem !== null}
                aria-describedby={`${ids}-status`}
                onChange={(event) => held.setUpTo(event.target.value)}
              />
            </>
          ) : (
            <p className="text-muted-foreground">
              Progress up to <span className="text-foreground">{formatCalendarDate(dataDate)}</span>
              . A Planner can move this date.
            </p>
          )}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <Select
            aria-label="Show"
            value={filter}
            onChange={(event) => setFilter(event.target.value as UpdateFilter)}
          >
            <option value="due">Under way or due</option>
            <option value="unfinished">Everything unfinished</option>
          </Select>
          <Input
            type="search"
            aria-label="Find in the update"
            placeholder="Code or name"
            className="w-40"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
      </div>

      {save.isError ? (
        <div className="px-4 pt-2">
          <Alert tone="error" purpose="event">
            {saveError(save.error)}
          </Alert>
        </div>
      ) : null}

      <div className="min-h-0 flex-1 overflow-auto">
        {total === 0 ? (
          <p className="text-muted-foreground p-6 text-sm">
            {loading
              ? 'Loading activities…'
              : search.trim() !== ''
                ? 'No unfinished activity matches that.'
                : `Nothing is under way or due to start by ${formatCalendarDate(upTo)}.`}
          </p>
        ) : (
          <table className="w-full min-w-4xl border-collapse text-sm">
            <caption className="sr-only">Work to report on</caption>
            <thead className="bg-muted text-muted-foreground sticky top-0 z-10">
              <tr>
                {COLUMNS.map((column) => (
                  <th key={column} scope="col" className="px-2 py-1.5 text-left first:pl-4">
                    {column}
                  </th>
                ))}
                <th scope="col" className="px-2">
                  <span className="sr-only">Fill in or put back</span>
                </th>
              </tr>
            </thead>
            {drawn.map(({ group, rows }) =>
              rows.length === 0 ? null : (
                <tbody key={group.key}>
                  <tr className="bg-muted">
                    <th
                      scope="colgroup"
                      colSpan={COLUMNS.length + 1}
                      className="px-4 py-1.5 text-left"
                    >
                      {groupTitle(group, upTo)}
                    </th>
                  </tr>
                  {rows.map((activity) => (
                    <UpdateRow
                      key={activity.id}
                      activity={activity}
                      draft={held.drafts[activity.id]}
                      context={contextFor(activity)}
                      isWorking={isWorking}
                      onDraft={held.setDraft}
                    />
                  ))}
                </tbody>
              ),
            )}
          </table>
        )}
        {total > MAX_ROWS ? (
          <p className="text-muted-foreground px-4 py-3 text-sm">
            Showing the first {MAX_ROWS} of {total}. Type a code or name to find the rest.
          </p>
        ) : null}
      </div>

      <div className="border-border flex flex-wrap items-center gap-3 border-t px-4 py-2">
        <p id={`${ids}-status`} className="text-sm">
          {status}
        </p>
        <div className="ml-auto flex gap-2">
          <Button
            type="button"
            variant="outline"
            aria-disabled={nothingHeld || save.isPending}
            onClick={() => {
              if (nothingHeld || save.isPending) return;
              save.reset();
              held.clear();
            }}
          >
            Discard
          </Button>
          <Button
            type="button"
            aria-disabled={
              changed.length === 0 || problems > 0 || upToProblem !== null || save.isPending
            }
            aria-describedby={`${ids}-status`}
            onClick={submit}
          >
            {save.isPending ? 'Saving…' : 'Save update'}
          </Button>
        </div>
      </div>
    </section>
  );
}

function UpdateRow({
  activity,
  draft,
  context,
  isWorking,
  onDraft,
}: {
  activity: ActivitySummary;
  draft: RowDraft | undefined;
  context: RowContext;
  isWorking: (day: string) => boolean;
  onDraft: (id: string, draft: RowDraft | null) => void;
}): React.ReactElement {
  const problemId = useId();
  const values = draft?.values ?? storedValues(activity, context.hoursPerDay);
  const changed = draft !== undefined && isChanged(activity, values, context.hoursPerDay);
  const problem = draft && changed ? rowProblem(activity, draft, context) : null;
  const planned = barDatesFor(activity, 'visual');
  const milestone = isMilestone(activity);
  const filled = asPlanned(activity, context, isWorking);
  // Already as planned: a button that changed nothing would read as broken.
  const plannedRow =
    filled !== null && isChanged(activity, filled.values, context.hoursPerDay) ? filled : null;

  const field = (key: RowField, label: string, props: React.ComponentProps<typeof Input>) => (
    <Input
      aria-label={`${label}, ${activity.name}`}
      aria-describedby={problem === null ? undefined : problemId}
      aria-invalid={problem?.field === key}
      value={values[key]}
      onChange={(event) =>
        onDraft(activity.id, editRow(activity, draft, key, event.target.value, context))
      }
      {...props}
    />
  );

  return (
    <>
      <tr className={changed ? 'bg-accent text-accent-foreground' : 'border-border border-t'}>
        <th scope="row" className="py-1.5 pr-2 pl-4 text-left font-normal">
          <span className="block">{activity.name}</span>
          {activity.code ? (
            <span className="text-muted-foreground block text-xs">{activity.code}</span>
          ) : null}
        </th>
        <td className="text-muted-foreground px-2 whitespace-nowrap">
          {planned.start === null
            ? '—'
            : milestone || planned.finish === null
              ? shortDate(planned.start, context.upTo)
              : `${shortDate(planned.start, context.upTo)} – ${shortDate(planned.finish, context.upTo)}`}
        </td>
        {milestone ? (
          <td colSpan={3} className="text-muted-foreground px-2">
            Milestone
          </td>
        ) : (
          <>
            <td className="w-36 px-1">
              {field('start', 'Started', { type: 'date', max: context.upTo })}
            </td>
            <td className="w-20 px-1">
              <span className="flex items-center gap-1">
                {field('done', 'Percent done', { inputMode: 'numeric', className: 'px-2' })}
                <span aria-hidden="true">%</span>
              </span>
            </td>
            <td className="w-24 px-1">
              {field('left', 'Work left', {
                placeholder:
                  values.finish === ''
                    ? derivedLeft(activity, values.done, context.hoursPerDay)
                    : 'None',
              })}
            </td>
          </>
        )}
        <td className="w-36 px-1">
          {field('finish', 'Finished', { type: 'date', max: context.upTo })}
        </td>
        <td className="w-28 px-1 pr-4">
          {draft !== undefined && changed ? (
            <Button
              type="button"
              variant="ghost"
              aria-label={`Undo changes to ${activity.name}`}
              onClick={() => onDraft(activity.id, null)}
            >
              Undo
            </Button>
          ) : plannedRow !== null ? (
            <Button
              type="button"
              variant="outline"
              aria-label={`As planned, ${activity.name}`}
              onClick={() => onDraft(activity.id, plannedRow)}
            >
              As planned
            </Button>
          ) : null}
        </td>
      </tr>
      {problem === null ? null : (
        <tr className="bg-accent">
          <td
            id={problemId}
            colSpan={COLUMNS.length + 1}
            className="text-destructive-text px-4 pb-2 text-sm"
          >
            {problem.message}
          </td>
        </tr>
      )}
    </>
  );
}
