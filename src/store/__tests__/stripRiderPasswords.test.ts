// An owner's phone used to keep, in plain text in AsyncStorage, the password
// of every rider they had added. Nothing read it back; the server keeps the one
// copy, encrypted. Builds before this one may still have saved some.
import type { CompanyState } from '../../screens/Auth/companySlice';
import { withoutRiderPasswords } from '../stripRiderPasswords';

const company = (deliveryPersonnel: unknown[]) =>
  ({ id: 'c1', name: 'Warehouse Co', deliveryPersonnel }) as unknown;

const state = (...companies: unknown[]) =>
  ({ companies, activeCompanyId: 'c1' }) as unknown as CompanyState;

describe('withoutRiderPasswords', () => {
  it('drops every saved rider password and keeps the rest of the rider', () => {
    const saved = state(
      company([
        { id: 'r1', name: 'Saim', username: 'mpqyjn.saim', password: 'Del@4821' },
        { id: 'r2', name: 'Munawar', password: 'Del@1093' },
      ]),
      company([{ id: 'r3', name: 'Ali', password: 'Del@7777' }]),
    );

    const clean = withoutRiderPasswords(saved);

    expect(JSON.stringify(clean)).not.toContain('Del@');
    expect(clean.companies[0].deliveryPersonnel[0]).toEqual({ id: 'r1', name: 'Saim', username: 'mpqyjn.saim' });
    expect(clean.companies).toHaveLength(2);
    expect((clean as unknown as { activeCompanyId: string }).activeCompanyId).toBe('c1');
  });

  it('hands back the same state when there is nothing to drop', () => {
    const saved = state(company([{ id: 'r1', name: 'Saim' }]), company([]));
    expect(withoutRiderPasswords(saved)).toBe(saved);
  });

  it('copes with a company saved before riders were kept on it', () => {
    const saved = state({ id: 'c2', name: 'Older Co' });
    expect(() => withoutRiderPasswords(saved)).not.toThrow();
  });
});
