import { ApiFetchError } from '@/lib/api/client';

/**
 * The client-side upload **size hint** — matches the API's authoritative 16 MiB boundary cap
 * (`INTERCHANGE_MAX_UPLOAD_BYTES`). The dialog uses it to fail fast with a friendly message before a
 * doomed upload; the server cap is the real gate (a race or a spoofed size still returns 413).
 */
export const MAX_UPLOAD_BYTES = 16 * 1024 * 1024;

/** Human label for {@link MAX_UPLOAD_BYTES}, for copy ("larger than the 16 MiB limit"). */
export const MAX_UPLOAD_LABEL = '16 MB';

/**
 * A classified, UI-ready import failure. `kind` lets the dialog react (e.g. keep the file picker
 * focused for a re-pick on `oversize`/`unparseable`), and `message` is always safe to render verbatim.
 */
export interface ImportError {
  kind:
    | 'oversize'
    | 'unparseable'
    | 'no-file'
    | 'name-taken'
    | 'unresolved-resources'
    | 'network'
    | 'unknown';
  message: string;
}

const EMPTY_FILE_MESSAGE = 'This file is empty. Export it again and choose the new file.';

/** What to tell a planner for each way a file can fail to be a schedule, by the server's own code. */
const UNPARSEABLE_MESSAGES: Readonly<Record<string, string>> = {
  EMPTY_FILE: EMPTY_FILE_MESSAGE,
  UNSUPPORTED_MPP:
    'SchedulePoint cannot open a .mpp file. In Microsoft Project, use Save As and choose XML, then import that file.',
  MALFORMED_STRUCTURE:
    'This file is incomplete or damaged. It may not have finished downloading. Export it again and choose the new file.',
  NO_PROJECT: 'This P6 file holds no project. Export the project itself from P6 and try again.',
  NO_DATA_DATE: 'This file does not say when its project starts, so it cannot be scheduled.',
};

const NOT_A_SCHEDULE_MESSAGE =
  'This is not a schedule file. Choose a Primavera P6 file (.xer), or a Microsoft Project file saved as XML (.xml).';

/**
 * The server always knows why it refused a file, and the dialog used to replace every reason with one
 * vague sentence. An unknown code (a newer server) shows the server's own message, which is user-safe;
 * only a file nothing recognised gets the general one.
 */
function unparseableMessage(error: ApiFetchError): string {
  const details: unknown = error.error.details;
  const code =
    details !== null && typeof details === 'object' && 'code' in details ? details.code : undefined;
  if (typeof code !== 'string' || code === 'UNRECOGNISED_FORMAT') return NOT_A_SCHEDULE_MESSAGE;
  return UNPARSEABLE_MESSAGES[code] ?? error.error.message;
}

/** Read `error.details.reason` (the domain reason code) defensively — `details` is typed `unknown`. */
function reasonOf(error: ApiFetchError): string | undefined {
  const details: unknown = error.error.details;
  if (details !== null && typeof details === 'object' && 'reason' in details) {
    const { reason } = details;
    return typeof reason === 'string' ? reason : undefined;
  }
  return undefined;
}

/**
 * Map any thrown value from the dry-run / commit mutations to a typed {@link ImportError} with
 * user-safe copy. Covers the two documented rejections (413 oversize, 422 `UNPARSEABLE_FILE`/`NO_FILE`),
 * a synthetic transport failure (status 0, from the multipart poster), and an unknown fallback — never
 * leaking a raw stack or an internal code to the planner.
 */
export function toImportError(error: unknown): ImportError {
  if (error instanceof ApiFetchError) {
    if (error.status === 413) {
      return {
        kind: 'oversize',
        message: `That file is larger than the ${MAX_UPLOAD_LABEL} limit. Choose a smaller file.`,
      };
    }
    if (error.status === 0) {
      return {
        kind: 'network',
        message: "Couldn't reach the server. Check your connection and try again.",
      };
    }
    if (error.status === 422) {
      const reason = reasonOf(error);
      if (reason === 'NO_FILE') {
        // The dialog never sends without a file, so the server saw one with nothing in it.
        return { kind: 'no-file', message: EMPTY_FILE_MESSAGE };
      }
      if (reason === 'UNRESOLVED_RESOURCE_COLLISIONS') {
        // The dialog answers these before it lets Confirm run, so reaching here means the library
        // CHANGED between the review and the commit — someone created a resource of that name
        // meanwhile. Re-parsing is the honest fix: the answers belong to the report that raised them.
        return {
          kind: 'unresolved-resources',
          message:
            'A resource in this file now clashes with one in your organisation that was not there when the report was made. Choose the file again to review the conflicts.',
        };
      }
      if (reason === 'UNPARSEABLE_FILE') {
        return { kind: 'unparseable', message: unparseableMessage(error) };
      }
      // A parseable-but-invalid case the server described itself — trust its message.
      return { kind: 'unparseable', message: error.error.message };
    }
    if (error.status === 409 && reasonOf(error) === 'NAME_TAKEN') {
      return {
        kind: 'name-taken',
        message: 'This project already has a plan with this name. Type a different name.',
      };
    }
    // Any other API error (403/404/409/500…) — the envelope message is already user-safe.
    return { kind: 'unknown', message: error.error.message };
  }
  return { kind: 'unknown', message: 'Something went wrong. Please try again.' };
}

/**
 * Client-side size guard used before the dry-run upload. Returns a friendly `oversize` error when the
 * file exceeds {@link MAX_UPLOAD_BYTES}, else `null`. Advisory only — the server cap is authoritative.
 */
export function checkUploadSize(file: File): ImportError | null {
  if (file.size === 0) return { kind: 'no-file', message: EMPTY_FILE_MESSAGE };
  // Caught here by name: nobody should wait for an upload to learn that Project's own format is not read.
  if (/\.mpp$/i.test(file.name)) {
    return { kind: 'unparseable', message: UNPARSEABLE_MESSAGES.UNSUPPORTED_MPP ?? '' };
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return {
      kind: 'oversize',
      message: `That file is larger than the ${MAX_UPLOAD_LABEL} limit. Choose a smaller file.`,
    };
  }
  return null;
}
