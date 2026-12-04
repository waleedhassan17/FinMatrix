import { useEffect } from 'react';

import { locationService } from '../services/locationService';

/**
 * Every way out of a session — Sign out, an expired session, a locked seat, a
 * deactivated rider — ends rider location tracking. Tracking runs as a
 * foreground service that the rider screens start and stop for themselves;
 * once the signed-in navigator is gone nothing stopped it, so the "On
 * Delivery" notification and the location updates outlived the session.
 * Mounted once, by AppContainer.
 */
export const useStopTrackingOnSignOut = (isAuthenticated: boolean): void => {
  useEffect(() => {
    if (!isAuthenticated) void locationService.stopAll();
  }, [isAuthenticated]);
};
