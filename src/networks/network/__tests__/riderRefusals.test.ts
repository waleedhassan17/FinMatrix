// A rider the owner deactivates is refused on their next request and signed
// out with the reason. A refusal AT sign-in is different: there is no session
// to end, and the sign-in screen shows the server's message — signing "out"
// there threw the rider back to the onboarding slides instead.
// axios ships ESM that this Jest setup does not transform; the interceptor is
// all that is needed, so it is captured from the mocked client.
jest.mock('expo/virtual/env', () => ({ env: process.env }));
jest.mock('axios', () => {
  const client = { interceptors: { request: { use: jest.fn() }, response: { use: jest.fn() } } };
  const axios = { create: jest.fn(() => client), post: jest.fn(), isAxiosError: jest.fn(() => false) };
  return { __esModule: true, default: axios, ...axios };
});
jest.mock('../../../utils/storageUtils', () => ({
  setTokens: jest.fn(),
  getAccessToken: jest.fn(),
  getRefreshToken: jest.fn(),
  setStoredCompanyId: jest.fn(),
  getStoredCompanyId: jest.fn().mockResolvedValue('co-1'),
  clearTokens: jest.fn(),
}));
jest.mock('../../../utils/authEvents', () => ({
  emitSessionExpired: jest.fn(),
  emitCompanyStatusStale: jest.fn(),
  emitRiderSeatLocked: jest.fn(),
  isIntentionalSignOut: jest.fn(() => false),
}));

import axios from 'axios';
import '../apiHelpers';
import { emitRiderSeatLocked, emitSessionExpired } from '../../../utils/authEvents';

// Captured before any clearAllMocks: the interceptor is installed at import.
const client = (axios.create as jest.Mock).mock.results[0].value;
const onError = client.interceptors.response.use.mock.calls[0][1] as (e: unknown) => Promise<unknown>;

const refused = (url: string, code: string, message?: string) => ({
  config: { url, headers: {} },
  response: { status: 403, data: { success: false, error: { code, ...(message ? { message } : {}) } } },
});

beforeEach(() => jest.clearAllMocks());

describe('api — a rider refused by the server', () => {
  it('signs a deactivated rider out, in the server’s words', async () => {
    const err = refused('/delivery-personnel/location', 'RIDER_DEACTIVATED', 'Your rider account has been deactivated. Ask your manager to reactivate it.');
    await expect(onError(err)).rejects.toBe(err);
    expect(emitRiderSeatLocked).toHaveBeenCalledWith(
      'Your rider account has been deactivated. Ask your manager to reactivate it.',
    );
  });

  it('says why in its own words when the server gives none', async () => {
    await expect(onError(refused('/deliveries', 'RIDER_DEACTIVATED'))).rejects.toBeDefined();
    expect(emitRiderSeatLocked).toHaveBeenCalledWith(expect.stringContaining('deactivated'));
  });

  it('still signs out a rider whose seat the plan no longer covers', async () => {
    await expect(onError(refused('/deliveries', 'RIDER_SEAT_LOCKED'))).rejects.toBeDefined();
    expect(emitRiderSeatLocked).toHaveBeenCalledTimes(1);
  });

  it.each(['RIDER_DEACTIVATED', 'RIDER_SEAT_LOCKED'])(
    'leaves a %s refusal at sign-in to the sign-in screen',
    async code => {
      const err = refused('/auth/signin', code, 'Refused.');
      // The error still reaches the caller, which shows its message.
      await expect(onError(err)).rejects.toBe(err);
      expect(emitRiderSeatLocked).not.toHaveBeenCalled();
      expect(emitSessionExpired).not.toHaveBeenCalled();
    },
  );
});
