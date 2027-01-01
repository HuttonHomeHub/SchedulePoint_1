import type { InterchangeReport, ResourceCollisionResolution } from '@repo/interchange';
import { useNavigate } from '@tanstack/react-router';
import { useRef, useState } from 'react';

import { useCommitImport, useDryRunImport } from '../api/use-interchange';
import {
  checkUploadSize,
  toImportError,
  type ImportError,
  MAX_UPLOAD_LABEL,
} from '../lib/interchange-errors';
import { downloadReport } from '../lib/report-download';

import { InterchangeReportTable } from './InterchangeReportTable';
import { ResourceCollisionResolver } from './ResourceCollisionResolver';

import { useAnnounce } from '@/components/ui/announcer';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { CheckboxField, TextField } from '@/components/ui/form';
import { FormSection } from '@/components/ui/form-layout';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';

/**
 * The schedule-import **review dialog** (ADR-0050, Stage C2 M1). A two-phase flow over the shared
 * `Dialog` primitive: pick a `.xer` or `.xml` → the app dry-runs it (parse-only, no write) and renders the returned
 * `InterchangeReport` (mapped counts + approximation / repair / drop lists, downloadable) → **Confirm
 * import** commits it (creates the plan server-side, recalculates) and opens the new plan on the TSLD
 * canvas, announcing the outcome. The target project is fixed from the surface context (display-only).
 *
 * States: **idle** (file picker), **loading** (parsing / committing spinners), **success** (report +
 * enabled Confirm), and **error** (a client-side size guard, or the server's 422 reject / 413 oversize /
 * network failure mapped to friendly copy). Confirm is disabled until a report is shown and while a
 * commit is in flight. Focus/Escape/return-focus come from the native `<dialog>`; the shared polite
 * live region announces success (WCAG 2.2 AA).
 *
 * The stateful flow lives in {@link ImportFlow}, mounted only while the dialog is open (the `Dialog`
 * primitive renders its children only when `open`), so each open starts from a clean slate — no
 * reset-on-open effect, and the upload/report state is discarded on close.
 */
export function ImportScheduleDialog({
  orgSlug,
  projectId,
  projectName,
  open,
  onClose,
  canManageOrgCalendars = false,
}: {
  orgSlug: string;
  projectId: string;
  projectName: string;
  open: boolean;
  onClose: () => void;
  /**
   * The caller holds `calendar:manage_org` (ADR-0053 §2). Only then is the "add this file's global
   * calendars to the organisation library" option offered — it writes SHARED tenant state, so a
   * Contributor-level importer must not be able to grow the org library as a side effect.
   */
  canManageOrgCalendars?: boolean;
}): React.ReactElement {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="lg"
      title="Import schedule from file"
      description={`Importing always creates a new plan in “${projectName}”. It never changes a plan you already have. Review what will be imported before you confirm.`}
    >
      <ImportFlow
        orgSlug={orgSlug}
        projectId={projectId}
        projectName={projectName}
        onClose={onClose}
        canManageOrgCalendars={canManageOrgCalendars}
      />
    </Dialog>
  );
}

/** The upload → dry-run → confirm → commit flow. Mounted only while the dialog is open. */
/**
 * Whether the dry-run found a SchedulePoint layout to restore: placed starts, lanes or swimlanes. Each
 * count is omitted from a foreign file's report, so any of them being present means the file is ours.
 */
function carriesLayout(report: InterchangeReport): boolean {
  const { placements, lanes, swimlanes, swimlaneMembers } = report.mapped;
  return (
    placements !== undefined ||
    lanes !== undefined ||
    swimlanes !== undefined ||
    swimlaneMembers !== undefined
  );
}

function ImportFlow({
  orgSlug,
  projectId,
  projectName,
  onClose,
  canManageOrgCalendars,
}: {
  orgSlug: string;
  projectId: string;
  projectName: string;
  onClose: () => void;
  canManageOrgCalendars: boolean;
}): React.ReactElement {
  const navigate = useNavigate();
  const announce = useAnnounce();
  const dryRun = useDryRunImport(orgSlug, projectId);
  const commit = useCommitImport(orgSlug, projectId);

  const [file, setFile] = useState<File | null>(null);
  const [clientError, setClientError] = useState<ImportError | null>(null);
  // ADR-0053 §5: the source file's GLOBAL calendars land in this project by default. Ticking this
  // opts them into the shared organisation library instead. It shapes the MAPPING, so changing it
  // re-runs the dry-run — the report a planner confirms must describe the import they will get.
  const [globalCalendarsShared, setGlobalCalendarsShared] = useState(false);
  // The planner's answer to each resource-name collision the dry-run reported, keyed by `resourceKey`.
  // Cleared whenever the report is re-fetched: an answer belongs to the report that raised it, and a
  // stale one would be silently applied to a collision the planner never saw.
  const [resolutions, setResolutions] = useState<Record<string, ResourceCollisionResolution>>({});
  // A SchedulePoint XER carries its own layout (layout-interchange). The option exists only for a file
  // that has one — omitted, not shaded, for every other file (ADR-0082: it does not apply to them).
  // Learned from the first dry-run, which always restores; remembered for as long as that file stays
  // chosen, because the dry-run after unticking reports no layout counts by design.
  const [restoreLayout, setRestoreLayout] = useState(true);
  const [fileHasLayout, setFileHasLayout] = useState(false);
  // What the planner typed for the plan's name; null until they do, when the report's offer stands.
  const [typedName, setTypedName] = useState<string | null>(null);
  const planNameRef = useRef<HTMLInputElement>(null);

  const layoutOption = (restore: boolean) =>
    restore ? {} : ({ restoreLayout: 'IGNORE' } as const);

  const startDryRun = (picked: File, shared: boolean, restore: boolean): void => {
    setResolutions({});
    dryRun.mutate(
      {
        file: picked,
        ...(shared ? { globalCalendarScope: 'ORG' as const } : {}),
        ...layoutOption(restore),
      },
      {
        // Announce that the report resolved so a screen-reader user not focused on the mounting
        // report region still hears it — the Confirm button silently enabling otherwise (WCAG 4.1.3).
        onSuccess: (report) => {
          if (carriesLayout(report)) setFileHasLayout(true);
          const collisions = report.resourceCollisions?.length ?? 0;
          const layout = carriesLayout(report)
            ? ' The file carries a SchedulePoint layout, which will be restored.'
            : '';
          announce(
            `Report ready — ${report.mapped.activities} activities, ${report.mapped.relationships} relationships mapped.` +
              layout +
              (collisions > 0
                ? ` ${collisions} resource ${collisions === 1 ? 'name needs' : 'names need'} an answer before importing.`
                : ''),
          );
        },
      },
    );
  };

  const onPickFile = (event: React.ChangeEvent<HTMLInputElement>): void => {
    const picked = event.target.files?.[0] ?? null;
    setClientError(null);
    commit.reset();
    dryRun.reset();
    setFile(picked);
    // A new file starts from the default: its own first dry-run decides whether the option applies.
    setFileHasLayout(false);
    setRestoreLayout(true);
    setTypedName(null);
    if (!picked) return;
    const sizeError = checkUploadSize(picked);
    if (sizeError) {
      setClientError(sizeError);
      return;
    }
    startDryRun(picked, globalCalendarsShared, true);
  };

  const onToggleGlobalCalendars = (shared: boolean): void => {
    setGlobalCalendarsShared(shared);
    commit.reset();
    // A report already on screen described the OTHER choice — re-run rather than let a planner
    // confirm an import the report does not match.
    if (file && !clientError) startDryRun(file, shared, restoreLayout);
  };

  const onToggleRestoreLayout = (restore: boolean): void => {
    setRestoreLayout(restore);
    commit.reset();
    // Same rule as the calendar option: the report must describe the import being confirmed.
    if (file && !clientError) startDryRun(file, globalCalendarsShared, restore);
  };

  const onConfirm = (): void => {
    if (!file || !dryRun.isSuccess || commit.isPending || unansweredCount > 0) return;
    if (planName === '') {
      planNameRef.current?.focus();
      return;
    }
    commit.mutate(
      {
        file,
        ...(globalCalendarsShared ? { globalCalendarScope: 'ORG' as const } : {}),
        ...(collisions.length > 0 ? { resourceResolutions: resolutions } : {}),
        ...layoutOption(restoreLayout),
        ...(planName === null ? {} : { planName }),
      },
      {
        onError: (error) => {
          if (toImportError(error).kind === 'name-taken') planNameRef.current?.focus();
        },
        onSuccess: ({ planId, report }) => {
          announce(`Imported schedule — ${report.mapped.activities} activities. Opening the plan.`);
          onClose();
          void navigate({
            to: '/orgs/$orgSlug/plans/$planId',
            params: { orgSlug, planId },
          });
        },
      },
    );
  };

  const commitError = commit.isError ? toImportError(commit.error) : null;
  // Null for a server from before the name could be chosen: it would refuse the field, so none is sent.
  const offeredName = dryRun.isSuccess ? dryRun.data.planName : undefined;
  const planName = offeredName === undefined ? null : (typedName ?? offeredName).trim();
  const nameError =
    planName === ''
      ? 'Type a name for the plan.'
      : commitError?.kind === 'name-taken'
        ? commitError.message
        : undefined;
  const errorMessage =
    clientError?.message ??
    (dryRun.isError ? toImportError(dryRun.error).message : null) ??
    (commitError !== null && commitError.kind !== 'name-taken' ? commitError.message : null);

  const collisions = dryRun.isSuccess ? (dryRun.data.resourceCollisions ?? []) : [];
  const unansweredCount = collisions.filter(
    (collision) => resolutions[collision.resourceKey] === undefined,
  ).length;
  // Shaded, not hidden, and with the reason beside it: a Confirm that simply does nothing is the
  // dead end this whole feature exists to remove.
  const canConfirm =
    dryRun.isSuccess && !commit.isPending && unansweredCount === 0 && planName !== '';

  return (
    <div className="flex flex-col gap-5">
      {/* A real two-step process, numbered because the order is load-bearing (ADR-0061): you cannot
          review a report before choosing a file, and you should not confirm before reading one.
          Step 2 is always present, carrying its own empty/pending/result state — a step that
          appears only once it has content leaves the reader unsure whether there is more to do. */}
      <FormSection title="1 · Choose a file">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="interchange-file">Schedule file (.xer or .xml)</Label>
          <input
            id="interchange-file"
            type="file"
            accept=".xer,.xml"
            onChange={onPickFile}
            aria-invalid={!!errorMessage}
            // Point the control at the error text only while it shows, so a screen-reader user
            // moving onto the field hears the failure with it (WCAG 1.3.1 / 3.3.1 / 4.1.2) —
            // mirroring the PlanCalendarPicker hint+error pattern.
            aria-describedby={
              errorMessage
                ? 'interchange-file-hint interchange-file-error'
                : 'interchange-file-hint'
            }
            className="border-input bg-background text-foreground file:bg-secondary file:text-secondary-foreground focus-visible:ring-ring focus-visible:ring-offset-background block w-full rounded-md border text-sm file:mr-3 file:cursor-pointer file:border-0 file:px-3 file:py-2 file:text-sm file:font-medium focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
          />
          <p id="interchange-file-hint" className="text-muted-foreground text-xs">
            A Primavera P6 file (.xer), or a Microsoft Project file saved as XML (.xml), up to{' '}
            {MAX_UPLOAD_LABEL}.
          </p>
        </div>

        {/*
        ADR-0053 §5. Imported calendars are tiered to this project by default, so importing three
        P6 files can no longer quietly add a dozen shared "Standard 5 Day Workweek" calendars every
        other project has to scroll past. The opt-out writes SHARED tenant state, so it is offered
        only to a holder of `calendar:manage_org`.
      */}
        {canManageOrgCalendars ? (
          <CheckboxField
            label="Add this file’s global calendars to the organisation library"
            checked={globalCalendarsShared}
            onChange={(event) => onToggleGlobalCalendars(event.target.checked)}
            aria-busy={dryRun.isPending}
            hint={`Off (recommended): the file’s calendars belong to “${projectName}” alone. On: its global calendars join the shared library every project picks from.`}
          />
        ) : null}

        {fileHasLayout ? (
          <CheckboxField
            label="Restore the SchedulePoint layout"
            checked={restoreLayout}
            onChange={(event) => onToggleRestoreLayout(event.target.checked)}
            // Toggling re-runs the dry-run (TECH_DEBT #390): the control stays operable, as the
            // report's own busy row and the later announcement do the talking, but says it is working.
            aria-busy={dryRun.isPending}
            hint="This file came from SchedulePoint and carries where each bar was placed and which lane it sat in, as they were when the file was exported. Off: bars are drawn where the logic puts them and packed into lanes afresh. The logic, early dates and critical path are the same either way."
          />
        ) : null}

        {errorMessage ? (
          <p id="interchange-file-error" role="alert" className="text-destructive-text text-sm">
            {errorMessage}
          </p>
        ) : null}
      </FormSection>

      <FormSection
        title="2 · Review what will be imported"
        description="Everything that will change or be left out is listed. Nothing is saved until you confirm."
      >
        {dryRun.isPending ? (
          <div className="text-muted-foreground flex items-center gap-2 text-sm">
            <Spinner label="Parsing the file…" />
            <span>Parsing the file…</span>
          </div>
        ) : dryRun.isSuccess ? (
          <div className="flex flex-col gap-3">
            {planName === null ? null : (
              <TextField
                ref={planNameRef}
                label="Plan name"
                value={typedName ?? offeredName ?? ''}
                maxLength={200}
                onChange={(event) => {
                  setTypedName(event.target.value);
                  if (commitError?.kind === 'name-taken') commit.reset();
                }}
                {...(nameError === undefined ? {} : { error: nameError })}
              />
            )}
            <InterchangeReportTable report={dryRun.data} />
            <div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => downloadReport(dryRun.data)}
              >
                Download report
              </Button>
            </div>
          </div>
        ) : (
          // **Prose, not a framed empty state** (`docs/TECH_DEBT.md` #236, decided 2026-09-01).
          // The reader has not chosen a file yet; nothing is absent. This is an instruction
          // pointing at a control above it, and framing it would report a fault where the dialog
          // is working exactly as designed — the same reasoning the step-3 comment below applies.
          <p className="text-muted-foreground text-sm">
            Choose a file above and its report appears here.
          </p>
        )}
      </FormSection>

      {/* Step 3 exists only when there is something to answer — unlike step 2, an empty version of it
          would describe a decision this import does not have. A resource whose CODE matches a library
          row never appears: a code is an identifier, so matching one is not a guess. */}
      {collisions.length > 0 ? (
        <FormSection
          title="3 · Resolve resource names"
          description="These resources share a name with one already in your organisation, but nothing identifies them as the same row. Choose for each — there is no safe default, so nothing is imported until you do."
        >
          <ResourceCollisionResolver
            collisions={collisions}
            resolutions={resolutions}
            onChange={(resourceKey, resolution) => {
              commit.reset();
              setResolutions((previous) => ({ ...previous, [resourceKey]: resolution }));
            }}
          />
          <p className="text-muted-foreground text-xs">
            <strong className="font-medium">Use the existing one</strong> links this import to the
            resource already in your library — the file’s own rate and calendar for it are not
            imported. <strong className="font-medium">Import a copy</strong> keeps them, as a second
            resource under a new name; levelling and Earned Value then see the two as separate.
          </p>
        </FormSection>
      ) : null}

      {commit.isPending ? (
        <div className="text-muted-foreground flex items-center gap-2 text-sm">
          <Spinner label="Importing the schedule…" />
          <span>Importing the schedule…</span>
        </div>
      ) : null}

      <div className="border-border flex flex-wrap items-center justify-end gap-2 border-t pt-4">
        {unansweredCount > 0 ? (
          <p id="interchange-confirm-blocked" className="text-muted-foreground mr-auto text-sm">
            {unansweredCount === 1
              ? 'Answer the resource above to import.'
              : `Answer the ${unansweredCount} resources above to import.`}
          </p>
        ) : null}
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button
          type="button"
          onClick={onConfirm}
          // `aria-disabled`, not the native attribute: a natively-disabled button drops focus to
          // <body> the moment the last answer lands, and the reason must stay announceable.
          aria-disabled={!canConfirm}
          aria-describedby={unansweredCount > 0 ? 'interchange-confirm-blocked' : undefined}
          aria-busy={commit.isPending}
          className={canConfirm ? undefined : 'cursor-not-allowed opacity-50'}
        >
          {commit.isPending ? 'Importing…' : 'Confirm import'}
        </Button>
      </div>
    </div>
  );
}
