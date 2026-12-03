// ═══════════════════════════════════════════════════════
// FinMatrix — How a document prints on this phone
// ═══════════════════════════════════════════════════════

import { useCallback, useEffect, useMemo } from 'react';

import { useAppDispatch, useAppSelector } from './useReduxHooks';
import { selectActiveCompany } from '../screens/Auth/companySlice';
import {
  chooseDeviceSize,
  loadCompanyPrintPreferences,
  selectCompanyPrintPreferences,
  selectDeviceSize,
} from '../store/printSlice';
import { resolvePrintSetup, type DocumentSize, type PrintSetup } from '../utils/documentPaper';

/** Companies whose print preferences were read this session — once is enough. */
const loaded = new Set<string>();

/**
 * How a document of `kind` prints here: this phone's last size for it, else
 * the company's sales default (invoices, receipts, credit memos), else a full
 * page — on the company's sheet. `choose` changes and remembers the size.
 */
export function usePrintSetup({
  kind,
  allowed,
  salesDocument = false,
}: {
  kind: string;
  allowed: readonly DocumentSize[];
  salesDocument?: boolean;
}): { setup: PrintSetup; choose: (size: DocumentSize) => void } {
  const dispatch = useAppDispatch();
  const company = useAppSelector(selectActiveCompany);
  const companyId = company?.companyId ?? null;
  const prefs = useAppSelector(s => selectCompanyPrintPreferences(s, companyId));
  const device = useAppSelector(s => selectDeviceSize(s, companyId, kind));

  useEffect(() => {
    if (!companyId || loaded.has(companyId)) return;
    loaded.add(companyId);
    dispatch(loadCompanyPrintPreferences(companyId));
  }, [companyId, dispatch]);

  const setup = useMemo(
    () => resolvePrintSetup({ allowed, device, company: prefs, salesDocument, country: company?.country }),
    [allowed, device, prefs, salesDocument, company?.country],
  );
  const choose = useCallback(
    (size: DocumentSize) => dispatch(chooseDeviceSize({ companyId, kind, size })),
    [companyId, kind, dispatch],
  );
  return { setup, choose };
}
