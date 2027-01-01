import type { DependencySummary, DependencyType } from '@repo/types';
import { Trash2, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';

import { LAG_NEEDS_WHOLE_DAYS, lagWriteFields, seedLagText } from '../model/lag-field';
import { linkSentence } from '../model/link-sentence';
import { DEPENDENCY_TYPES } from '../schemas/dependency-schemas';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { checkSignedDurationText, DURATION_PARSE_MESSAGE } from '@/lib/duration-text';
import type { ScopeGate } from '@/lib/scope-gate';

/** What the card changes: a type, or a lag in whichever unit the field could state. */
export type LinkChange = { type: DependencyType } | { lagDays: number } | { lagMinutes: number };
/** Null when it was done, otherwise the sentence to show. */
export type LinkWriteResult = string | null;

/**
 * **A link's type and lag beside the link itself** (the owner, 2027-01-01, from two drawings on the real
 * app; app review area 3, finding 4). Changing a lag took six steps, through a window on top of a window
 * that covered the plan.
 *
 * A type saves as it is chosen and a lag on Enter or on leaving the field, as the activity's quick card
 * does. Its lag calendar stays in the full editor, one press away.
 */
export function LinkCard({
  link,
  hoursPerDay,
  gate,
  onSave,
  onRemove,
  onAllDetails,
  onClose,
}: {
  link: DependencySummary;
  /** The hours in a day on the link's own lag calendar, or undefined when it is not known. */
  hoursPerDay: number | undefined;
  gate: ScopeGate;
  onSave: (link: DependencySummary, change: LinkChange) => Promise<LinkWriteResult>;
  onRemove: (link: DependencySummary) => Promise<LinkWriteResult>;
  onAllDetails: () => void;
  onClose: () => void;
}): React.ReactElement {
  const id = useId();
  const cardRef = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ on: 'lag' | 'card'; message: string } | null>(null);
  const stored = seedLagText(link, hoursPerDay);
  const shut = !gate.writable;

  // Into the lag, the field it is opened for; or the way out, for a reader.
  useEffect(() => {
    const card = cardRef.current;
    const field = card?.querySelector<HTMLInputElement>('input:not([readonly])');
    (field ?? card?.querySelector<HTMLElement>('button'))?.focus();
    field?.select();
  }, []);

  const write = async (
    run: () => Promise<LinkWriteResult>,
    on: 'lag' | 'card',
  ): Promise<boolean> => {
    setBusy(true);
    setError(null);
    const message = await run();
    setBusy(false);
    if (message !== null) setError({ on, message });
    return message === null;
  };

  const commitLag = async (): Promise<void> => {
    if (draft === null || busy) return;
    const text = draft.trim();
    if (text === stored) {
      setDraft(null);
      setError(null);
      return;
    }
    const reason = checkSignedDurationText(text);
    const fields = reason === null ? lagWriteFields(text, hoursPerDay) : null;
    if (fields === null) {
      setError({
        on: 'lag',
        message: reason === null ? LAG_NEEDS_WHOLE_DAYS : DURATION_PARSE_MESSAGE[reason],
      });
      return;
    }
    if (await write(() => onSave(link, fields), 'lag')) setDraft(null);
  };

  const note = error?.on === 'lag' ? error.message : shut ? gate.reason : null;
  return (
    // The one listener is Escape, for whatever inside the card holds the keyboard.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- see above
    <div
      ref={cardRef}
      role="group"
      aria-label={`Link from ${link.predecessor.name} to ${link.successor.name}`}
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
        <p className="min-w-0 flex-1 break-words">{linkSentence(link, stored.replace(/^-/, ''))}</p>
        <Button variant="ghost" size="icon-row" aria-label="Close" onClick={onClose}>
          <X aria-hidden="true" className="size-4" />
        </Button>
      </div>
      {shut ? null : (
        <SegmentedControl
          label="Link type"
          value={link.type}
          onChange={(type) => {
            if (type !== link.type && !busy) void write(() => onSave(link, { type }), 'card');
          }}
          options={DEPENDENCY_TYPES.map((type) => ({ value: type, label: type }))}
          className="w-full"
          optionClassName="flex-1"
        />
      )}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-lag`}>Lag</Label>
        <Input
          id={`${id}-lag`}
          className="w-28"
          value={draft ?? stored}
          readOnly={shut || busy}
          aria-invalid={error?.on === 'lag' ? true : undefined}
          aria-describedby={note ? `${id}-note` : undefined}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={() => void commitLag()}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            void commitLag();
          }}
        />
        {note ? (
          <p
            id={`${id}-note`}
            role={error?.on === 'lag' ? 'alert' : undefined}
            className={
              error?.on === 'lag'
                ? 'text-destructive-text text-xs'
                : 'text-muted-foreground text-xs'
            }
          >
            {note}
          </p>
        ) : null}
      </div>
      {error?.on === 'card' ? (
        <p role="alert" className="text-destructive-text text-sm">
          {error.message}
        </p>
      ) : null}
      <div className="flex items-center justify-between gap-2">
        <Button variant="outline" size="sm" onClick={onAllDetails}>
          All details…
        </Button>
        {shut ? null : (
          <Button
            variant="ghost"
            size="sm"
            className="text-destructive-text"
            aria-disabled={busy}
            onClick={() => {
              if (busy) return;
              void write(() => onRemove(link), 'card').then((done) => {
                if (done) onClose();
              });
            }}
          >
            <Trash2 aria-hidden="true" className="size-4" />
            Remove link
          </Button>
        )}
      </div>
    </div>
  );
}
