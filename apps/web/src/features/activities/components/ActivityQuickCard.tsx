import type { ActivitySummary } from '@repo/types';
import { X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';

import { seedDurationText } from '../model/duration-field';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { formatCalendarDate } from '@/lib/format-date';
import type { ScopeGate } from '@/lib/scope-gate';

/** What a save answers: nothing, or the sentence to show beside the field. */
export type QuickSaveResult = { ok: true } | { ok: false; message: string };

/** The writes behind the card, supplied by the workspace so they are the ones it already makes. */
export interface ActivityQuickEdit {
  hoursPerDayFor: (activity: ActivitySummary) => number | undefined;
  duration: ScopeGate;
  progress: ScopeGate;
  saveDuration: (activity: ActivitySummary, text: string) => Promise<QuickSaveResult>;
  saveProgress: (activity: ActivitySummary, percent: number) => Promise<QuickSaveResult>;
}

/** Work with a length: the kinds a duration and a percentage both mean something for. */
export function isQuickEditable(activity: ActivitySummary): boolean {
  return activity.type === 'TASK' || activity.type === 'RESOURCE_DEPENDENT';
}

type Field = 'duration' | 'progress';

export interface ActivityQuickCardProps {
  activity: ActivitySummary;
  edit: ActivityQuickEdit;
  /** The dates the bar is drawn at. */
  dates: { start: string | null; finish: string | null };
  projectFinish: string | null;
  /** The plan's recalculation: how many have settled, and whether the last one failed. */
  recalc: { settled: number; failed: boolean };
  /** Whether this reader's edits recalculate the plan; without it the card only says "Saved." */
  recalculates: boolean;
  onUndo?: (() => void) | undefined;
  onAllDetails: () => void;
  onClose: () => void;
}

/**
 * **The two edits a planner makes most, beside the bar they are making them to** (owner, 2026-12-30,
 * chosen from three drawn options). The editor is a modal that covers the plan, so the effect of a
 * longer duration was only visible after closing it. This card leaves the plan in view and says how
 * its finish moved.
 *
 * It is deliberately two fields. Everything else is one press away in the editor, which is unchanged:
 * ADR-0101 found that a form squeezed beside the diagram is worse than one that covers it.
 *
 * A field saves on Enter or on leaving it, and keeps what was typed when a save is refused.
 */
export function ActivityQuickCard({
  activity,
  edit,
  dates,
  projectFinish,
  recalc,
  recalculates,
  onUndo,
  onAllDetails,
  onClose,
}: ActivityQuickCardProps): React.ReactElement {
  const id = useId();
  const cardRef = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<{ field: Field; text: string } | null>(null);
  const [saving, setSaving] = useState<Field | null>(null);
  const [error, setError] = useState<{ field: Field; message: string } | null>(null);
  /** The last save: the finish before it, and the recalculation count it was made at. */
  const [saved, setSaved] = useState<{
    before: string | null;
    settledAt: number;
    undoable: boolean;
  } | null>(null);
  const waiting = saved !== null && recalculates && recalc.settled === saved.settledAt;

  // Into the first field the reader can use, or the way out.
  useEffect(() => {
    const card = cardRef.current;
    (
      card?.querySelector<HTMLElement>('input:not([readonly])') ??
      card?.querySelector<HTMLElement>('button')
    )?.focus();
  }, []);

  // Read after an awaited save, by which time a run made for an earlier edit may have settled.
  const settledRef = useRef(recalc.settled);
  useEffect(() => {
    settledRef.current = recalc.settled;
  }, [recalc.settled]);

  const seeds: Record<Field, string> = {
    duration: seedDurationText(activity, edit.hoursPerDayFor(activity)),
    progress: String(activity.percentComplete),
  };

  const commit = async (field: Field): Promise<void> => {
    if (draft?.field !== field || saving !== null) return;
    const text = draft.text.trim();
    if (text === seeds[field]) {
      setDraft(null);
      setError(null);
      return;
    }
    const percent = Number(text.replace(/\s*%$/, ''));
    if (
      field === 'progress' &&
      !(text !== '' && Number.isInteger(percent) && percent >= 0 && percent <= 100)
    ) {
      setError({ field, message: 'Enter a whole percentage from 0 to 100.' });
      return;
    }
    setSaving(field);
    setError(null);
    // Two quick saves are one movement: measured from the finish before the first.
    const before = waiting ? saved.before : projectFinish;
    const result =
      field === 'duration'
        ? await edit.saveDuration(activity, text)
        : await edit.saveProgress(activity, percent);
    setSaving(null);
    if (!result.ok) {
      setError({ field, message: result.message });
      return;
    }
    setDraft(null);
    setSaved({
      before,
      settledAt: settledRef.current,
      // Progress is a report, not a plan edit, and has no undo record.
      undoable: field === 'duration',
    });
  };

  const input = (field: Field, label: string, gate: ScopeGate): React.ReactElement => {
    const noteId = `${id}-${field}-note`;
    const note = error?.field === field ? error.message : gate.writable ? null : gate.reason;
    return (
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <Label htmlFor={`${id}-${field}`}>{label}</Label>
        <Input
          id={`${id}-${field}`}
          value={draft?.field === field ? draft.text : seeds[field]}
          readOnly={!gate.writable || saving !== null}
          aria-invalid={error?.field === field ? true : undefined}
          aria-describedby={note ? noteId : undefined}
          onChange={(event) => setDraft({ field, text: event.target.value })}
          onBlur={() => void commit(field)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              void commit(field);
            }
          }}
        />
        {note ? (
          <p
            id={noteId}
            role={error?.field === field ? 'alert' : undefined}
            className={
              error?.field === field
                ? 'text-destructive-text text-xs'
                : 'text-muted-foreground text-xs'
            }
          >
            {note}
          </p>
        ) : null}
      </div>
    );
  };

  const settled = saved !== null && !waiting && saving === null;
  const moved = settled && recalculates && saved.before !== projectFinish;
  // ISO dates, so the later one sorts after.
  const later = moved && (projectFinish ?? '') > (saved.before ?? '');
  const result = (): string | null => {
    if (saving !== null) return 'Saving…';
    if (saved === null) return null;
    if (!recalculates) return 'Saved.';
    if (waiting) {
      return recalc.failed
        ? 'Saved, but the dates could not be worked out. Use Recalculate to try again.'
        : 'Working out the dates…';
    }
    if (!moved || projectFinish === null) return 'Saved. The plan’s finish has not moved.';
    const was = saved.before === null ? '' : `, was ${formatCalendarDate(saved.before)}`;
    return `Plan now finishes ${formatCalendarDate(projectFinish)}${was}.`;
  };

  return (
    // The one listener is Escape, for whatever inside the card holds the keyboard.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- see above
    <div
      ref={cardRef}
      role="group"
      aria-label={`Edit ${activity.name}`}
      // Not a `<dialog>`: read by the workspace key scope so Ctrl+Z in a field is the field's
      // (ADR-0218 D2), as the new-activity form is.
      data-key-scope-block=""
      className="border-border bg-card text-card-foreground flex flex-col gap-3 rounded-lg border p-3 shadow-lg"
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }}
    >
      <div className="flex items-start gap-2">
        <p className="min-w-0 flex-1 font-semibold break-words">{activity.name}</p>
        {activity.isCritical ? <Badge variant="critical">Critical</Badge> : null}
        <Button variant="ghost" size="icon-row" aria-label="Close" onClick={onClose}>
          <X aria-hidden="true" className="size-4" />
        </Button>
      </div>
      <p className="text-muted-foreground text-sm tabular-nums">
        {dates.start === null || dates.finish === null
          ? 'Not calculated yet'
          : `${formatCalendarDate(dates.start)} to ${formatCalendarDate(dates.finish)}`}
      </p>
      <div className="flex gap-3">
        {input('duration', 'Duration', edit.duration)}
        {input('progress', 'Progress, %', edit.progress)}
      </div>
      <div className="flex min-h-8 items-center gap-2 text-sm">
        <p role="status" className={later ? 'text-warning-text min-w-0 flex-1' : 'min-w-0 flex-1'}>
          {result()}
        </p>
        {settled && saved.undoable && onUndo ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              onUndo();
              setSaved(null);
              // The press removes this button; keep the keyboard in the card.
              cardRef.current?.querySelector<HTMLElement>('input')?.focus();
            }}
          >
            Undo
          </Button>
        ) : null}
      </div>
      <Button variant="outline" size="sm" className="self-start" onClick={onAllDetails}>
        All details…
      </Button>
    </div>
  );
}
