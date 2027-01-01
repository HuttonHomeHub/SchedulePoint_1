import type { InterchangeReport } from '@repo/interchange';
import { useId } from 'react';

import { FINDING_HEADINGS, groupFindings, type ReportLine } from '../lib/group-findings';

import { StatGrid } from '@/components/ui/page';

/**
 * The dry-run **review** surface: the mapped counts, then what was left out, changed and corrected,
 * rendered as accessible, labelled regions (a definition list for counts; a headed list per finding
 * kind) so a screen-reader user hears each section's name and item count. Every finding line reuses the
 * report's own human-readable `detail` (+ optional `reason`) — nothing is summarised away (spec §4).
 * Presentational only; the dialog owns fetching, actions and announcements.
 */
export function InterchangeReportTable({
  report,
}: {
  report: InterchangeReport;
}): React.ReactElement {
  const routine = [...report.drops, ...report.approximations, ...report.repairs].filter(
    (finding) => finding.routine === true,
  );
  return (
    <div className="flex flex-col gap-4">
      <StatGrid
        label="Mapped"
        columns={3}
        items={[
          { label: 'Activities', value: report.mapped.activities },
          { label: 'Relationships', value: report.mapped.relationships },
          { label: 'Calendars', value: report.mapped.calendars },
          // Only a file that carried a readable remark has a count (ADR-0046): a 0 on every other
          // import would describe a feature that file never used.
          ...(report.mapped.notes === undefined
            ? []
            : [{ label: 'Notes', value: report.mapped.notes }]),
          // Only a SchedulePoint XER carries a layout (layout-interchange), so these four appear only
          // for one: a figure reading 0 on every foreign import would describe a feature that file
          // could never have used.
          ...(report.mapped.placements === undefined
            ? []
            : [{ label: 'Placed starts', value: report.mapped.placements }]),
          ...(report.mapped.lanes === undefined
            ? []
            : [{ label: 'Lanes', value: report.mapped.lanes }]),
          ...(report.mapped.swimlanes === undefined
            ? []
            : [{ label: 'Swimlanes', value: report.mapped.swimlanes }]),
          ...(report.mapped.swimlaneMembers === undefined
            ? []
            : [{ label: 'In a swimlane', value: report.mapped.swimlaneMembers }]),
        ]}
      />

      <p className="text-muted-foreground text-xs">
        {report.detectedFormat.toUpperCase()}
        {report.sourceVersion ? ` · ${report.sourceVersion}` : ''}
        {report.sourceFilename ? ` · ${report.sourceFilename}` : ''}
      </p>

      <FindingSection
        heading={FINDING_HEADINGS.drops}
        emptyLabel="Nothing was left out."
        findings={report.drops.filter((finding) => finding.routine !== true)}
      />
      <FindingSection
        heading={FINDING_HEADINGS.approximations}
        emptyLabel="Nothing had to be changed."
        findings={report.approximations.filter((finding) => finding.routine !== true)}
      />
      <FindingSection
        heading={FINDING_HEADINGS.repairs}
        emptyLabel="Nothing needed correcting."
        findings={report.repairs.filter((finding) => finding.routine !== true)}
      />
      {/* Advisories (ADR-0162) are not a fourth finding kind: nothing was coerced, repaired or left
          out, so there is no "nothing to advise" line either. The section renders only when the
          report carries some, which keeps a report without the key exactly as it was. */}
      {report.advisories === undefined || report.advisories.length === 0 ? null : (
        <FindingSection heading="Worth checking" emptyLabel="" findings={report.advisories} />
      )}
      {routine.length === 0 ? null : (
        <details className="text-sm">
          <summary className="text-muted-foreground focus-visible:ring-ring cursor-pointer rounded-sm focus-visible:ring-2 focus-visible:outline-none">
            {FINDING_HEADINGS.routine} ({routine.length})
          </summary>
          <div className="mt-2">
            <FindingList findings={routine} />
          </div>
        </details>
      )}
    </div>
  );
}

/**
 * A labelled region for one finding kind: a heading carrying the count (announced by name) and either an
 * empty-state line or a list of human-readable finding lines. Each `<li>` names the entity, its optional
 * source ref, the detail, and the reason — never encoding meaning in colour alone.
 */
function FindingSection({
  heading,
  emptyLabel,
  findings,
}: {
  heading: string;
  emptyLabel: string;
  findings: readonly ReportLine[];
}): React.ReactElement {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-1.5">
      <h3 id={headingId} className="text-foreground text-sm font-medium">
        {heading} ({findings.length})
      </h3>
      {findings.length === 0 ? (
        <p className="text-muted-foreground text-sm">{emptyLabel}</p>
      ) : (
        <FindingList findings={findings} />
      )}
    </section>
  );
}

/** The lines of one section, with alike lines folded under the first of them. */
function FindingList({ findings }: { findings: readonly ReportLine[] }): React.ReactElement {
  return (
    // Explicit roles (ADR-0122): Tailwind's Preflight sets `list-style: none`, which WebKit and
    // VoiceOver read as "not a list", so the count in the heading would name a list nobody hears.
    // eslint-disable-next-line jsx-a11y/no-redundant-roles -- see above.
    <ul role="list" className="flex flex-col gap-1">
      {groupFindings(findings).map(({ first, lines }, index) => (
        // eslint-disable-next-line jsx-a11y/no-redundant-roles -- ADR-0122; see the list above.
        <li
          role="listitem"
          key={`${first.entity}-${first.sourceRef ?? 'n'}-${index}`}
          className="border-border bg-card text-card-foreground rounded-md border px-3 py-2 text-sm"
        >
          <FindingText line={first} />
          {lines.length === 1 ? null : (
            <details className="mt-1">
              <summary className="focus-visible:ring-ring cursor-pointer rounded-sm font-medium focus-visible:ring-2 focus-visible:outline-none">
                and {lines.length - 1} more like this
              </summary>
              {/* eslint-disable-next-line jsx-a11y/no-redundant-roles -- ADR-0122; see above. */}
              <ul role="list" className="mt-1 flex flex-col gap-1">
                {lines.slice(1).map((line, at) => (
                  // eslint-disable-next-line jsx-a11y/no-redundant-roles -- ADR-0122; see above.
                  <li role="listitem" key={`${line.sourceRef ?? 'n'}-${at}`}>
                    {labelFor(line) === null ? null : `${labelFor(line)}: `}
                    {line.detail}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </li>
      ))}
    </ul>
  );
}

/** What the line is about, unless its sentence already says so. */
function labelFor(line: ReportLine): string | null {
  if (line.sourceRef === null) return null;
  // An activity's label is its code, then its name; either one in the sentence is enough to know it.
  const space = line.sourceRef.indexOf(' ');
  const parts =
    space === -1
      ? [line.sourceRef]
      : [line.sourceRef.slice(0, space), line.sourceRef.slice(space + 1)];
  return parts.some((part) => line.detail.includes(part)) ? null : line.sourceRef;
}

/** One line: what it is about, what happened, and why. */
function FindingText({ line }: { line: ReportLine }): React.ReactElement {
  const label = labelFor(line);
  return (
    <>
      <span className="font-medium first-letter:uppercase">{line.entity}</span>
      {label === null ? null : <span className="text-muted-foreground"> ({label})</span>}
      <span>: {line.detail}</span>
      {line.reason ? <span className="text-muted-foreground">. Why: {line.reason}</span> : null}
    </>
  );
}
