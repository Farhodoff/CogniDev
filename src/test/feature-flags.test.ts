import { beforeEach, describe, expect, it } from 'vitest';
import { isTeamCockpitEnabled, setTeamCockpitEnabled } from '../lib/featureFlags';

beforeEach(() => localStorage.clear());

describe('Team Cockpit experimental flag', () => {
  it('hides the feature when the flag is off by default', () => {
    expect(isTeamCockpitEnabled()).toBe(false);
  });

  it('persists only the explicit experimental opt-in', () => {
    setTeamCockpitEnabled(true);
    expect(localStorage.getItem('cognidev.experimental.teamCockpit')).toBe('true');
    expect(isTeamCockpitEnabled()).toBe(true);

    setTeamCockpitEnabled(false);
    expect(isTeamCockpitEnabled()).toBe(false);
  });
});
