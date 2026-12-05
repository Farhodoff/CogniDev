const TEAM_COCKPIT_KEY = 'cognidev.experimental.teamCockpit';

export function isTeamCockpitEnabled(): boolean {
  try { return localStorage.getItem(TEAM_COCKPIT_KEY) === 'true'; } catch { return false; }
}

export function setTeamCockpitEnabled(enabled: boolean): void {
  try { localStorage.setItem(TEAM_COCKPIT_KEY, String(enabled)); } catch { /* storage unavailable */ }
}
