// ═══════════════════════════════════════════════════════
// FinMatrix — How documents print, on this device
// ═══════════════════════════════════════════════════════
// Two things, both kept by company id and both persisted:
//
//   company  the company's print preferences as last read from the server
//            (company_settings.print_preferences, GET /settings), so a
//            document opened offline still prints at the company's size
//   device   this phone's last size per kind of document. A rider's phone
//            paired with a 58 mm printer and the owner's phone that shares
//            A4 PDFs each keep their own.
//
// Neither holds anything private, so both survive sign-out (store.ts).

import type { PayloadAction } from '@reduxjs/toolkit';
import { createAppSlice } from '@store/createAppSlice';

import { getSettingsAPI, updateSettingsAPI } from '../networks/settings/settingsNetwork';
import {
  mapPrintPreferences,
  type DocumentSize,
  type PrintPreferences,
} from '../utils/documentPaper';

export interface PrintState {
  company: Record<string, PrintPreferences>;
  device: Record<string, DocumentSize>;
}

const initialState: PrintState = { company: {}, device: {} };

/** The device-memory key: one size per company and kind of document. */
export const deviceKey = (companyId: string | null | undefined, kind: string): string =>
  `${companyId ?? 'none'}:${kind.trim().toLowerCase()}`;

/** GET /settings answers `{ data: settings }` or the settings themselves. */
const printPreferencesOf = (res: unknown): PrintPreferences => {
  const body = (res ?? {}) as { data?: { printPreferences?: unknown }; printPreferences?: unknown };
  return mapPrintPreferences((body.data ?? body).printPreferences);
};

export const printSlice = createAppSlice({
  name: 'print',
  initialState,
  reducers: create => ({
    chooseDeviceSize: create.reducer(
      (state, action: PayloadAction<{ companyId: string | null; kind: string; size: DocumentSize }>) => {
        const { companyId, kind, size } = action.payload;
        state.device[deviceKey(companyId, kind)] = size;
      },
    ),
    /** Read the company's choices; a staff member reads them too (GET /settings is open to staff). */
    loadCompanyPrintPreferences: create.asyncThunk(
      async (companyId: string) => ({ companyId, prefs: printPreferencesOf(await getSettingsAPI()) }),
      {
        fulfilled: (state, action) => {
          state.company[action.payload.companyId] = action.payload.prefs;
        },
        // Offline, or no access: the last copy (or the defaults) stays.
      },
    ),
    /** Owner only. Sends just what changed; the server merges it into the rest. */
    saveCompanyPrintPreferences: create.asyncThunk(
      async ({ companyId, changes }: { companyId: string; changes: PrintPreferences }) => ({
        companyId,
        prefs: printPreferencesOf(await updateSettingsAPI({ printPreferences: changes })),
      }),
      {
        pending: (state, action) => {
          // Shown at once; the server's answer replaces it.
          const { companyId, changes } = action.meta.arg;
          state.company[companyId] = { ...(state.company[companyId] ?? {}), ...changes };
        },
        fulfilled: (state, action) => {
          state.company[action.payload.companyId] = action.payload.prefs;
        },
      },
    ),
  }),
  selectors: {
    selectCompanyPrintPreferences: (state, companyId: string | null | undefined): PrintPreferences =>
      (companyId ? state.company[companyId] : undefined) ?? EMPTY,
    selectDeviceSize: (state, companyId: string | null | undefined, kind: string): DocumentSize | null =>
      state.device[deviceKey(companyId, kind)] ?? null,
  },
});

const EMPTY: PrintPreferences = {};

export const { chooseDeviceSize, loadCompanyPrintPreferences, saveCompanyPrintPreferences } =
  printSlice.actions;
export const { selectCompanyPrintPreferences, selectDeviceSize } = printSlice.selectors;

export default printSlice.reducer;
