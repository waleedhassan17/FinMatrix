import * as Location from 'expo-location';
import * as TaskManager from 'expo-task-manager';
import { AppState, PermissionsAndroid, Platform } from 'react-native';
import { updateLocationAPI } from '../networks/delivery/deliveryNetwork';

export interface LocationData {
  lat: number;
  lng: number;
  heading: number | null;
  speed: number | null;
  accuracy: number | null;
  timestamp: number;
}

type LocationListener = (data: LocationData) => void;

// Background task identifier registered with the OS.
export const BACKGROUND_LOCATION_TASK = 'finmatrix-background-location';

// Master kill-switch for online location tracking. When false, the service
// requests no permission, starts no foreground/background tracking, and
// sends no GPS to the backend. Re-enabled for phase3 Chunk 1 (delivery
// module production-ready); tracking runs only while the rider is on duty
// or actively working a delivery, and stops off-shift.
// NOTE: background tracking needs a dev/standalone build — Expo Go and web
// fall back to foreground-only updates (handled below).
const TRACKING_ENABLED = true;

// Minimum movement in meters before we POST a new fix (saves battery + rows).
const MIN_DISTANCE_METERS = 10;
// Deliver an update at least this often even when stationary (online heartbeat).
const TRACKING_INTERVAL_MS = 15_000;
// OS-level distance filter for delivering updates to the task.
const DISTANCE_FILTER_METERS = 20;
/**
 * How often a stationary rider still reports in.
 *
 * DISTANCE_FILTER_METERS is enforced by the OS, so a parked phone receives no
 * callbacks at all and `ingest` is never reached — the "heartbeat" promised by
 * TRACKING_INTERVAL_MS above never fired, and a rider waiting at the warehouse
 * dropped off the monitor two minutes after their last movement. This timer is
 * the heartbeat. It goes through sendImmediateUpdate, which forces the POST
 * past the in-app distance gate by design.
 *
 * Well inside the server's two-minute window, and a quarter the wake-ups of the
 * 15s figure. Note this is a JS timer: reliable in the foreground, not when the
 * app is backgrounded — the OS task remains the channel for a MOVING rider.
 */
const HEARTBEAT_MS = 60_000;

/**
 * Starting the foreground service can fail for a moment and then succeed:
 * expo-location refuses unless the app is on screen, and a permission dialog
 * that has just closed leaves the app paused for an instant. That failure used
 * to be swallowed, so the rider saw "GPS Active" with no "On Delivery"
 * notification and no sharing once the phone was locked.
 */
const SERVICE_START_ATTEMPTS = 3;
const SERVICE_RETRY_MS = 700;
/** Longest wait for the app to come back on screen before trying anyway. */
const ACTIVE_WAIT_MS = 5_000;

const delay = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

/** Resolves once the app is on screen (Android reports 'background' under a system dialog). */
function waitUntilActive(timeoutMs: number): Promise<void> {
  const state = AppState.currentState;
  if (state !== 'background' && state !== 'inactive') return Promise.resolve();
  return new Promise(resolve => {
    const done = () => {
      clearTimeout(timer);
      sub.remove();
      resolve();
    };
    const sub = AppState.addEventListener('change', next => {
      if (next === 'active') done();
    });
    const timer = setTimeout(done, timeoutMs);
  });
}

function haversineDistance(
  lat1: number, lng1: number,
  lat2: number, lng2: number,
): number {
  const R = 6371e3;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function toLocationData(pos: Location.LocationObject): LocationData {
  return {
    lat: pos.coords.latitude,
    lng: pos.coords.longitude,
    heading: pos.coords.heading ?? null,
    speed: pos.coords.speed != null ? Math.max(0, pos.coords.speed) : null,
    accuracy: pos.coords.accuracy ?? null,
    timestamp: pos.timestamp,
  };
}

class LocationService {
  private _isTracking = false;
  /** How many screens currently want tracking. See startTracking. */
  private _trackers = 0;
  private _heartbeat: ReturnType<typeof setInterval> | null = null;
  private _lastPosition: LocationData | null = null;
  private _lastSentPosition: LocationData | null = null;
  private _permissionGranted = false;
  /** False once the rider has refused for good: only Settings can turn it on. */
  private _canAskAgain = true;
  /**
   * Bumped whenever tracking halts (off duty, sign-out), so a start begun
   * before that cannot finish after it.
   */
  private _session = 0;
  /** A start in progress, shared by a second screen that asks meanwhile. */
  private _starting: Promise<void> | null = null;
  /** Whether the OS foreground service (and its notification) is running. */
  private _serviceRunning = false;
  /** Ask for notifications at most once per app run; Android stops asking after two refusals anyway. */
  private _notificationsAsked = false;
  private _listeners: Set<LocationListener> = new Set();

  get isTracking() { return this._isTracking; }
  get serviceRunning() { return this._serviceRunning; }
  get lastPosition() { return this._lastPosition; }
  get permissionGranted() { return this._permissionGranted; }
  get canAskAgain() { return this._canAskAgain; }

  addListener(fn: LocationListener): () => void {
    this._listeners.add(fn);
    return () => { this._listeners.delete(fn); };
  }

  private notifyListeners(data: LocationData): void {
    this._listeners.forEach(fn => fn(data));
  }

  /**
   * Ask for location "while using the app" — all that tracking needs.
   *
   * Tracking runs as a foreground service with a notification ("FinMatrix — On
   * Delivery"), started while the app is on screen. Android lets such a
   * service keep reading location with the phone locked or the app in the
   * background on the while-in-use permission alone (expo-location's
   * startLocationUpdatesAsync requires background permission only WITHOUT a
   * foreground service).
   *
   * This used to ask for background location ("Allow all the time") straight
   * after. On Android 11+ that cannot be a dialog: the system sent the rider to
   * its Location permission settings page right after they had allowed
   * location, on every duty start and every delivery opened. It also made
   * Google Play demand a background-location declaration with a video.
   * ACCESS_BACKGROUND_LOCATION is no longer in the manifest.
   */
  async requestPermission(): Promise<boolean> {
    if (!TRACKING_ENABLED) return true; // no prompt while tracking is disabled
    try {
      const fg = await Location.requestForegroundPermissionsAsync();
      this._permissionGranted = fg.status === 'granted';
      this._canAskAgain = fg.canAskAgain !== false;
      return this._permissionGranted;
    } catch {
      this._permissionGranted = false;
      return false;
    }
  }

  /**
   * Android 13+: let the "FinMatrix — On Delivery" notification be seen.
   *
   * Without POST_NOTIFICATIONS, Android still runs the location service but
   * hides its notification from the shade (it appears only under "Active
   * apps"). The rider then had no sign that their location was being shared,
   * and the notification Google Play's foreground-service review looks for
   * never showed. Asked straight after location, so both dialogs come from
   * the rider's own tap on "On duty". Refusing does not stop sharing.
   */
  private async ensureNotificationPermission(): Promise<void> {
    if (Platform.OS !== 'android' || Number(Platform.Version) < 33) return;
    try {
      const permission = PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS;
      if (await PermissionsAndroid.check(permission)) return;
      if (this._notificationsAsked) return;
      this._notificationsAsked = true;
      await PermissionsAndroid.request(permission);
    } catch {
      // Sharing works without it; Android lists the service under Active apps.
    }
  }

  /** Whether location is allowed right now. Never shows a prompt. */
  async hasPermission(): Promise<boolean> {
    if (!TRACKING_ENABLED) return true;
    try {
      const fg = await Location.getForegroundPermissionsAsync();
      this._permissionGranted = fg.status === 'granted';
      this._canAskAgain = fg.canAskAgain !== false;
      return this._permissionGranted;
    } catch {
      return false;
    }
  }

  async getCurrentPosition(): Promise<LocationData | null> {
    try {
      if (!this._permissionGranted) {
        const granted = await this.requestPermission();
        if (!granted) return null;
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const data = toLocationData(pos);
      this._lastPosition = data;
      this.notifyListeners(data);
      return data;
    } catch {
      return null;
    }
  }

  /**
   * Called by the background task (and the immediate-send path) with a fresh
   * fix. Updates the in-app UI and POSTs to the backend when we've moved far
   * enough (or when forced).
   */
  async ingest(data: LocationData, force = false): Promise<void> {
    this._lastPosition = data;
    this.notifyListeners(data);
    if (!force && this._lastSentPosition) {
      const moved = haversineDistance(
        this._lastSentPosition.lat, this._lastSentPosition.lng,
        data.lat, data.lng,
      );
      if (moved < MIN_DISTANCE_METERS) return;
    }
    try {
      await updateLocationAPI(data.lat, data.lng, {
        heading: data.heading,
        speed: data.speed,
        accuracy: data.accuracy,
        timestamp: data.timestamp,
      });
      this._lastSentPosition = data;
    } catch {
      // Silent — the OS will deliver another fix shortly.
    }
  }

  /** Send an immediate update (e.g. on a status transition). */
  async sendImmediateUpdate(): Promise<LocationData | null> {
    if (!TRACKING_ENABLED) return null;
    const data = await this.getCurrentPosition();
    if (data) await this.ingest(data, true);
    return data;
  }

  /**
   * Begin continuous tracking. Uses an OS background task so location keeps
   * flowing when the app is backgrounded or the phone is locked, with an
   * Android foreground-service notification (required on modern Android).
   */
  async startTracking(intervalMs = TRACKING_INTERVAL_MS): Promise<void> {
    if (!TRACKING_ENABLED) return; // online tracking disabled
    // Refcounted. The dashboard tracks while the rider is on duty and the
    // delivery screen tracks while a job is open, so the two overlap — and the
    // delivery screen stopping on unmount used to kill the dashboard's tracker
    // with it, silently taking the rider off the monitor.
    this._trackers += 1;
    // A second screen asking while the first is still behind a permission
    // dialog waits for that start instead of opening a dialog of its own.
    while (this._starting) {
      await this._starting;
      // A refusal stands. A start ended by going off duty does not hold for
      // a screen that asked after it, so that screen starts its own below.
      if (this._isTracking || !this._permissionGranted) return;
    }
    if (this._isTracking || this._trackers === 0) return;
    this._starting = this.begin(intervalMs).finally(() => {
      this._starting = null;
    });
    await this._starting;
  }

  private async begin(intervalMs: number): Promise<void> {
    // The permission dialog can still be open when the rider goes off duty or
    // is signed out (a reset or a deactivation ends the session from the
    // server's side). What follows must not run for a session that has ended.
    const session = this._session;
    const granted = await this.requestPermission();
    if (!granted || session !== this._session) return;
    await this.ensureNotificationPermission();
    if (session !== this._session) return;
    this._isTracking = true;

    // Immediate first fix so the map populates and admin sees us online.
    void this.sendImmediateUpdate();

    // …and keep reporting even when the rider does not move. See HEARTBEAT_MS.
    if (!this._heartbeat) {
      this._heartbeat = setInterval(() => {
        void this.sendImmediateUpdate();
      }, HEARTBEAT_MS);
    }

    // If this still fails, the immediate send above and the heartbeat keep
    // the rider on the monitor while the app is open.
    this._serviceRunning = await this.startService(intervalMs, session);
  }

  /** Start the OS location task as a foreground service. See SERVICE_START_ATTEMPTS. */
  private async startService(intervalMs: number, session: number): Promise<boolean> {
    for (let attempt = 1; attempt <= SERVICE_START_ATTEMPTS; attempt++) {
      await waitUntilActive(ACTIVE_WAIT_MS);
      if (session !== this._session) return false;
      try {
        const already = await Location.hasStartedLocationUpdatesAsync(BACKGROUND_LOCATION_TASK).catch(() => false);
        if (!already) {
          await Location.startLocationUpdatesAsync(BACKGROUND_LOCATION_TASK, {
            accuracy: Location.Accuracy.High,
            timeInterval: intervalMs,
            distanceInterval: DISTANCE_FILTER_METERS,
            pausesUpdatesAutomatically: false,
            showsBackgroundLocationIndicator: true,
            activityType: Location.ActivityType.AutomotiveNavigation,
            foregroundService: {
              notificationTitle: 'FinMatrix — On Delivery',
              notificationBody: 'Sharing your live location with dispatch.',
              notificationColor: '#0A1628',
            },
          });
        }
        if (session !== this._session) {
          // Went off duty (or signed out) while this was starting. Stop it
          // unless a newer start is already tracking.
          if (!this._isTracking) await this.stopService();
          return false;
        }
        return true;
      } catch (e) {
        if (__DEV__) console.warn(`[location] foreground service did not start (attempt ${attempt})`, e);
        if (attempt < SERVICE_START_ATTEMPTS) await delay(SERVICE_RETRY_MS * attempt);
      }
    }
    return false;
  }

  private async stopService(): Promise<void> {
    try {
      const started = await Location.hasStartedLocationUpdatesAsync(BACKGROUND_LOCATION_TASK).catch(() => false);
      if (started) await Location.stopLocationUpdatesAsync(BACKGROUND_LOCATION_TASK);
    } catch {
      // ignore
    }
  }

  async stopTracking(): Promise<void> {
    // Only the last holder actually stops it. See startTracking.
    this._trackers = Math.max(0, this._trackers - 1);
    if (this._trackers > 0) return;
    await this.halt();
  }

  /**
   * Stop tracking whoever holds it: the rider is signing out. Screens stop only
   * what they started, and a tab root is never unmounted while signed in, so
   * without this the notification and the location updates outlived the
   * session — and the next fix went out with no one signed in.
   */
  async stopAll(): Promise<void> {
    this._trackers = 0;
    this._lastSentPosition = null;
    await this.halt();
  }

  private async halt(): Promise<void> {
    // Ends the session for any start still in flight (see begin), so going
    // off duty under an open dialog cannot leave the service running.
    this._session += 1;
    this._isTracking = false;
    this._serviceRunning = false;
    if (this._heartbeat) {
      clearInterval(this._heartbeat);
      this._heartbeat = null;
    }
    await this.stopService();
  }
}

export const locationService = new LocationService();

// ──────────────────────────────────────────────────────────────────────────
// Background task — defined at module scope so the OS can invoke it even after
// the app is relaunched. Import this module from the app entry point so the
// registration runs on every cold start.
// ──────────────────────────────────────────────────────────────────────────
TaskManager.defineTask(BACKGROUND_LOCATION_TASK, async ({ data, error }) => {
  if (error) return;
  const locations = (data as { locations?: Location.LocationObject[] } | undefined)?.locations;
  if (!locations || !locations.length) return;
  // Use the freshest fix in the batch.
  const latest = locations[locations.length - 1];
  await locationService.ingest(toLocationData(latest));
});
