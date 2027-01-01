import { useCallback, useMemo, useState } from 'react';

import type { Drafts, RowDraft } from './update-rows';

import { useRegisterUnsavedWork } from '@/components/layout/unsaved-work/unsaved-work-provider';
import type { UnsavedWorkReport } from '@/lib/unsaved-work/report';

/** What somebody has typed on the sheet, held by the workspace so a look at the diagram keeps it. */
export interface UpdateDrafts {
  /** The day being reported up to, or null for the plan's own data date. */
  upTo: string | null;
  setUpTo: (day: string | null) => void;
  drafts: Drafts;
  /** Set a row's draft, or with null put the row back as the plan has it. */
  setDraft: (id: string, draft: RowDraft | null) => void;
  clear: () => void;
}

export function useUpdateDrafts(): UpdateDrafts {
  const [upTo, setUpTo] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Drafts>({});
  const setDraft = useCallback((id: string, draft: RowDraft | null): void => {
    setDrafts((now) => {
      const { [id]: _old, ...rest } = now;
      return draft === null ? rest : { ...rest, [id]: draft };
    });
  }, []);
  const clear = useCallback((): void => {
    setDrafts({});
    setUpTo(null);
  }, []);
  const held = Object.keys(drafts).length > 0;
  useRegisterUnsavedWork(
    useMemo<UnsavedWorkReport | null>(
      () =>
        held
          ? {
              subject: 'The weekly update',
              scopes: [{ key: 'weekly-update', label: 'The weekly update', savable: true }],
            }
          : null,
      [held],
    ),
  );
  return { upTo, setUpTo, drafts, setDraft, clear };
}
