// ═══════════════════════════════════════════════════════
// FinMatrix — No rider password on the phone
// ═══════════════════════════════════════════════════════
// The add-rider screen used to put the password it set into the `company`
// slice, which redux-persist writes to AsyncStorage: every rider an owner made
// left their password in plain text on the owner's phone, outliving the screen
// and any reason to keep it. Nothing read it back. The screen no longer stores
// it; this transform removes any copy an older build saved, on the way in and
// on the way out. The server keeps the one copy, encrypted, and shows it to
// the owner on request (Rider details → Show password).

import { createTransform } from 'redux-persist';
import type { CompanyState } from '../screens/Auth/companySlice';

/** The company state with no `password` on any rider. */
export const withoutRiderPasswords = (state: CompanyState): CompanyState => {
  const hasOne = state?.companies?.some(c =>
    (c.deliveryPersonnel ?? []).some(p => p && typeof p === 'object' && 'password' in p),
  );
  if (!hasOne) return state;
  return {
    ...state,
    companies: state.companies.map(c => ({
      ...c,
      deliveryPersonnel: (c.deliveryPersonnel ?? []).map(p => {
        const { password: _dropped, ...rest } = p as typeof p & { password?: unknown };
        return rest;
      }),
    })),
  };
};

export const stripRiderPasswords = createTransform<CompanyState, CompanyState>(
  inbound => withoutRiderPasswords(inbound),
  outbound => withoutRiderPasswords(outbound),
  { whitelist: ['company'] },
);
