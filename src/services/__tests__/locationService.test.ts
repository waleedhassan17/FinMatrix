// A rider allowing location must see the system's own dialog and nothing
// after it. Asking for background location ("Allow all the time") on Android
// 11+ cannot be a dialog: the rider was sent to the Location settings page
// straight after allowing, on every duty start. Tracking runs as a foreground
// service, which needs only "While using the app".
jest.mock('expo-location', () => ({
  requestForegroundPermissionsAsync: jest.fn(),
  requestBackgroundPermissionsAsync: jest.fn(),
  getForegroundPermissionsAsync: jest.fn(),
  getCurrentPositionAsync: jest.fn(),
  hasStartedLocationUpdatesAsync: jest.fn(),
  startLocationUpdatesAsync: jest.fn(),
  stopLocationUpdatesAsync: jest.fn(),
  Accuracy: { High: 4 },
  ActivityType: { AutomotiveNavigation: 2 },
}));
jest.mock('expo-task-manager', () => ({ defineTask: jest.fn() }));
jest.mock('../../networks/delivery/deliveryNetwork', () => ({
  updateLocationAPI: jest.fn(() => Promise.resolve()),
}));

import * as Location from 'expo-location';

import { locationService } from '../locationService';

const L = Location as jest.Mocked<typeof Location>;
type Permission = Awaited<ReturnType<typeof Location.requestForegroundPermissionsAsync>>;
const answer = (status: 'granted' | 'denied', canAskAgain = true) =>
  ({ status, canAskAgain, granted: status === 'granted', expires: 'never' }) as unknown as Permission;

/** Whether the OS location task is running, as the service sees it. */
let osTaskRunning = false;

beforeEach(async () => {
  jest.clearAllMocks();
  osTaskRunning = false;
  L.requestForegroundPermissionsAsync.mockResolvedValue(answer('granted'));
  L.getForegroundPermissionsAsync.mockResolvedValue(answer('granted'));
  L.getCurrentPositionAsync.mockResolvedValue({
    coords: { latitude: 31.52, longitude: 74.35, altitude: null, accuracy: 5, altitudeAccuracy: null, heading: null, speed: 0 },
    timestamp: 1,
  });
  L.hasStartedLocationUpdatesAsync.mockImplementation(async () => osTaskRunning);
  L.startLocationUpdatesAsync.mockImplementation(async () => { osTaskRunning = true; });
  L.stopLocationUpdatesAsync.mockImplementation(async () => { osTaskRunning = false; });
});

// The service is one instance for the app; leave it signed out between tests.
afterEach(() => locationService.stopAll());

describe('locationService — asking for location', () => {
  it('asks for "while using the app" and never for "all the time"', async () => {
    await expect(locationService.requestPermission()).resolves.toBe(true);
    expect(L.requestForegroundPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(L.requestBackgroundPermissionsAsync).not.toHaveBeenCalled();
  });

  it('tracks as a foreground service on that permission alone', async () => {
    await locationService.startTracking();

    expect(locationService.isTracking).toBe(true);
    expect(L.requestBackgroundPermissionsAsync).not.toHaveBeenCalled();
    expect(L.startLocationUpdatesAsync).toHaveBeenCalledWith(
      'finmatrix-background-location',
      expect.objectContaining({
        foregroundService: expect.objectContaining({ notificationTitle: 'FinMatrix — On Delivery' }),
      }),
    );
  });

  it('remembers a refusal for good, so the screen can point to Settings', async () => {
    L.requestForegroundPermissionsAsync.mockResolvedValue(answer('denied', false));

    await expect(locationService.requestPermission()).resolves.toBe(false);
    expect(locationService.canAskAgain).toBe(false);

    await locationService.startTracking();
    expect(locationService.isTracking).toBe(false);
    expect(L.startLocationUpdatesAsync).not.toHaveBeenCalled();
  });

  it('checks on return from Settings without showing a dialog', async () => {
    await expect(locationService.hasPermission()).resolves.toBe(true);
    expect(L.getForegroundPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(L.requestForegroundPermissionsAsync).not.toHaveBeenCalled();
  });
});

// Android 13+ hides a foreground service's notification from the shade unless
// the app holds POST_NOTIFICATIONS. The rider saw "GPS Active" and no "On
// Delivery" notification, and Play's foreground-service review needs it seen.
describe('locationService — the "On Delivery" notification', () => {
  const RN = jest.requireActual('react-native') as typeof import('react-native');
  const { PermissionsAndroid, Platform } = RN;
  const POST = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
  const original = {
    OS: Object.getOwnPropertyDescriptor(Platform, 'OS')!,
    Version: Object.getOwnPropertyDescriptor(Platform, 'Version')!,
  };
  const onAndroid = (version: number) => {
    Object.defineProperty(Platform, 'OS', { get: () => 'android', configurable: true });
    Object.defineProperty(Platform, 'Version', { get: () => version, configurable: true });
  };
  let check: jest.SpyInstance;
  let request: jest.SpyInstance;

  beforeEach(() => {
    onAndroid(34);
    (locationService as unknown as { _notificationsAsked: boolean })._notificationsAsked = false;
    check = jest.spyOn(PermissionsAndroid, 'check').mockResolvedValue(false);
    request = jest.spyOn(PermissionsAndroid, 'request').mockResolvedValue('granted');
  });
  afterEach(() => {
    Object.defineProperty(Platform, 'OS', original.OS);
    Object.defineProperty(Platform, 'Version', original.Version);
    check.mockRestore();
    request.mockRestore();
    jest.useRealTimers();
  });

  it('asks to show notifications after location and before the service starts', async () => {
    await locationService.startTracking();

    expect(request).toHaveBeenCalledWith(POST);
    const askedLocation = L.requestForegroundPermissionsAsync.mock.invocationCallOrder[0];
    const askedNotifications = request.mock.invocationCallOrder[0];
    const startedService = L.startLocationUpdatesAsync.mock.invocationCallOrder[0];
    expect(askedLocation).toBeLessThan(askedNotifications);
    expect(askedNotifications).toBeLessThan(startedService);
    expect(locationService.serviceRunning).toBe(true);
  });

  it('does not ask when notifications are already allowed, or before Android 13', async () => {
    check.mockResolvedValue(true);
    await locationService.startTracking();
    await locationService.stopAll();

    onAndroid(32);
    check.mockResolvedValue(false);
    await locationService.startTracking();

    expect(request).not.toHaveBeenCalled();
    expect(L.startLocationUpdatesAsync).toHaveBeenCalledTimes(2);
  });

  it('still shares location when notifications are refused, and asks once per run', async () => {
    request.mockResolvedValue('denied');

    await locationService.startTracking();
    expect(locationService.isTracking).toBe(true);
    expect(L.startLocationUpdatesAsync).toHaveBeenCalledTimes(1);

    await locationService.stopAll();
    await locationService.startTracking();
    expect(request).toHaveBeenCalledTimes(1);
  });

  it('tries the service again when the first start is refused', async () => {
    jest.useFakeTimers();
    L.startLocationUpdatesAsync
      .mockImplementationOnce(async () => { throw new Error('ForegroundServiceStartNotAllowed'); })
      .mockImplementation(async () => { osTaskRunning = true; });
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});

    const starting = locationService.startTracking();
    await jest.advanceTimersByTimeAsync(5_000);
    await starting;

    expect(L.startLocationUpdatesAsync).toHaveBeenCalledTimes(2);
    expect(osTaskRunning).toBe(true);
    expect(locationService.serviceRunning).toBe(true);
    warn.mockRestore();
  });
});

describe('locationService — going off duty', () => {
  it('leaves nothing running when duty ends while the service is starting', async () => {
    let finish!: () => void;
    L.startLocationUpdatesAsync.mockImplementation(
      () => new Promise<void>(resolve => { finish = () => { osTaskRunning = true; resolve(); }; }),
    );

    const starting = locationService.startTracking();
    for (let i = 0; i < 50 && !L.startLocationUpdatesAsync.mock.calls.length; i++) {
      await Promise.resolve();
    }
    expect(L.startLocationUpdatesAsync).toHaveBeenCalled();

    await locationService.stopTracking(); // the rider taps Off duty
    finish();
    await starting;

    expect(osTaskRunning).toBe(false);
    expect(locationService.isTracking).toBe(false);
    expect(locationService.serviceRunning).toBe(false);
  });

  it('a delivery opened after going off duty still starts its own tracking', async () => {
    let allow!: (p: Permission) => void;
    L.requestForegroundPermissionsAsync.mockImplementationOnce(
      () => new Promise<Permission>(resolve => { allow = resolve; }),
    );

    const dashboard = locationService.startTracking(); // on duty: dialog open
    await locationService.stopTracking(); // off duty before answering
    const delivery = locationService.startTracking(); // then opens a job
    allow(answer('granted'));
    await Promise.all([dashboard, delivery]);

    expect(locationService.isTracking).toBe(true);
    expect(osTaskRunning).toBe(true);
  });
});

describe('locationService — signing out', () => {
  it('stops tracking however many screens hold it', async () => {
    // The dashboard (on duty) and an open delivery each hold the tracker.
    await locationService.startTracking();
    await locationService.startTracking();
    await locationService.stopTracking();
    expect(osTaskRunning).toBe(true); // one holder left

    await locationService.stopAll();
    expect(locationService.isTracking).toBe(false);
    expect(osTaskRunning).toBe(false);

    // The next session starts from nothing: one hold, one release.
    await locationService.startTracking();
    await locationService.stopTracking();
    expect(osTaskRunning).toBe(false);
  });

  it('does not start once the session has ended under an open permission dialog', async () => {
    let allow!: (p: Permission) => void;
    L.requestForegroundPermissionsAsync.mockImplementation(
      () => new Promise<Permission>(resolve => { allow = resolve; }),
    );

    const starting = locationService.startTracking();
    await locationService.stopAll(); // e.g. the owner reset the password meanwhile
    allow(answer('granted'));
    await starting;

    expect(locationService.isTracking).toBe(false);
    expect(L.startLocationUpdatesAsync).not.toHaveBeenCalled();
  });
});
