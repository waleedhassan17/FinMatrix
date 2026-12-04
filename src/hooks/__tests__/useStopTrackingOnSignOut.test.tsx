jest.mock('../../services/locationService', () => ({
  locationService: { stopAll: jest.fn(() => Promise.resolve()) },
}));

import React from 'react';
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer';

import { locationService } from '../../services/locationService';
import { useStopTrackingOnSignOut } from '../useStopTrackingOnSignOut';

const Probe: React.FC<{ signedIn: boolean }> = ({ signedIn }) => {
  useStopTrackingOnSignOut(signedIn);
  return null;
};

describe('useStopTrackingOnSignOut', () => {
  beforeEach(() => jest.clearAllMocks());

  it('leaves tracking alone while signed in, and stops it all on sign-out', () => {
    let tree!: ReactTestRenderer;
    act(() => { tree = renderer.create(<Probe signedIn />); });
    expect(locationService.stopAll).not.toHaveBeenCalled();

    act(() => tree.update(<Probe signedIn={false} />));
    expect(locationService.stopAll).toHaveBeenCalledTimes(1);
  });
});
