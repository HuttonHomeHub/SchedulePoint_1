import { useEffect, useId, useRef, useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export interface CreateActivityPopoverProps {
  /** Container-relative screen position (px) to anchor the popover at the dropped ghost. */
  x: number;
  y: number;
  saving: boolean;
  error: string | null;
  /** An example of a good name for what is being made. */
  placeholder?: string;
  onCommit: (name: string) => void;
  onCancel: () => void;
}

/**
 * The inline name-capture popover for create-by-drag (M2 Slice 2.1, OQ1). It appears at the
 * dropped ghost so no unnamed junk row is ever persisted: `Enter` (submit) commits the name
 * and fires the create + recalc, `Esc` cancels with no write. While saving it echoes "Saving…";
 * a server error shows inline, is linked to the field via `aria-describedby`, and moves focus back
 * to the input so it can be corrected without hunting for it.
 *
 * Three things it does deliberately (ADR-0064 T8), each of which it previously did not:
 *
 * - **A visible `Name` label**, not an `aria-label` alone. The field had an accessible name, so an
 *   axe run was clean and the gap was invisible to the tools — but a sighted user met a bare box
 *   whose only clue was a placeholder that vanishes the moment they type (WCAG 3.3.2).
 * - **A submit called "Add to plan"**, because the toolbar's Add split-button is on screen at the
 *   same time and was also called "Add". Two controls sharing an accessible name is ambiguous by
 *   voice and in a screen reader's controls list, and it made every test locator guess. The obvious
 *   rename — "Add activity" — collides with the *flag-off* legacy toolbar's button of that name,
 *   which is why the wording names the destination rather than the object.
 * - **`aria-disabled`, not the native attribute** (the `ScopeSaveBar` precedent). This submit flips
 *   on every commit and again on the first keystroke; a natively disabled button under focus is
 *   blurred to `<body>`, which is SC 2.4.3 on the happy path. The reason is `aria-describedby`-linked
 *   rather than merely adjacent — proximity is not association.
 */
export function CreateActivityPopover({
  x,
  y,
  saving,
  error,
  placeholder = 'e.g. Excavate footings',
  onCommit,
  onCancel,
}: CreateActivityPopoverProps): React.ReactElement {
  const [name, setName] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const nameId = useId();
  const errorId = useId();
  const reasonId = useId();
  const trimmed = name.trim();
  const blocked = saving || !trimmed;
  // Why the submit cannot be used, or null when it can. An unexplained inert control is the dead
  // end this epic exists to remove, so the empty-name case says so rather than just greying.
  const reason = saving ? 'Saving…' : trimmed ? null : 'Enter a name to add this activity.';

  // The popover opens on an explicit drop gesture; focus its sole input so typing the name is
  // immediate (done via a ref effect rather than autoFocus, per the a11y lint rule).
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // On a submit failure, bring focus back to the field that needs correcting (WCAG 3.3.1).
  useEffect(() => {
    if (error) inputRef.current?.focus();
  }, [error]);

  return (
    <form
      aria-label="Name the new activity"
      // Read by the workspace key scope's document fallback (ADR-0218 D2): this form is not a
      // `<dialog>`, so without the marker a press on its label would hand Ctrl+Z to the plan.
      data-key-scope-block=""
      style={{ left: x, top: y }}
      className="border-border bg-card absolute z-10 flex w-56 flex-col gap-2 rounded-lg border p-2 shadow-md"
      onSubmit={(event) => {
        event.preventDefault();
        // The same expression the button is shaded by: Enter in the name field submits whatever the
        // button looks like, and `saving` with a name typed would otherwise commit a second time.
        if (blocked) return;
        onCommit(trimmed);
      }}
    >
      <Label htmlFor={nameId}>Name</Label>
      <Input
        ref={inputRef}
        id={nameId}
        value={name}
        onChange={(event) => setName(event.target.value)}
        onKeyDown={(event) => {
          // Guarded on `saving` for the same reason as the Cancel button below. Previously the
          // input was natively `disabled` while saving, which suppressed keydown entirely; moving
          // it to `readOnly` (to keep focus, SC 2.4.3) re-opened Escape as a route to a cancel that
          // cannot actually stop the in-flight write.
          if (event.key === 'Escape' && !saving) {
            event.preventDefault();
            onCancel();
          }
        }}
        placeholder={placeholder}
        aria-required="true"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        // `readOnly`, not `disabled`, for the same reason as the submit below: a disabled input is
        // removed from the tab order mid-save, taking the user's focus with it.
        readOnly={saving}
      />
      {error ? (
        <p id={errorId} role="alert" className="text-destructive-text text-xs">
          {error}
        </p>
      ) : null}
      {reason ? (
        <p id={reasonId} className="text-muted-foreground text-xs">
          {reason}
        </p>
      ) : null}
      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-disabled={saving}
          // The same guard + shading the submit carries, and for a sharper reason: the create
          // promise is already in flight and cannot be aborted, so a Cancel that "worked" would
          // close the popover and then let the activity appear anyway — the control would be
          // lying. It previously had the `aria-disabled` attribute alone, which announced
          // "unavailable" to a screen-reader user while staying fully lit and fully clickable
          // for everyone else.
          onClick={(event) => {
            if (saving) {
              event.preventDefault();
              return;
            }
            onCancel();
          }}
          className="aria-disabled:pointer-events-none"
        >
          Cancel
        </Button>
        <Button
          type="submit"
          size="sm"
          aria-disabled={blocked}
          aria-busy={saving}
          {...(reason ? { 'aria-describedby': reasonId } : {})}
          // Refuses the click while blocked, so a press on the shaded button (it takes the pointer
          // at rest, to show its reason) never submits. `aria-busy` is the pointer-inert half, for
          // the save in flight only.
          onClick={(event) => {
            if (blocked) event.preventDefault();
          }}
          className="aria-busy:pointer-events-none"
        >
          {saving ? 'Saving…' : 'Add to plan'}
        </Button>
      </div>
    </form>
  );
}
