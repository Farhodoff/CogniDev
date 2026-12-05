import { describe, expect, it, beforeEach } from 'vitest';
import { keychainGet, keychainSet, keychainDelete, serializeVault } from '../lib/vault';

describe('frontend secret storage boundary', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('keeps browser secrets in session memory, not localStorage', async () => {
    await keychainSet('provider:gemini', 'AIza-secret');
    expect(await keychainGet('provider:gemini')).toBe('AIza-secret');
    expect(localStorage.getItem('provider:gemini')).toBeNull();
    await keychainDelete('provider:gemini');
    expect(await keychainGet('provider:gemini')).toBeNull();
  });

  it('serializes only the vault allowlist and strips nested credentials', () => {
    const json = serializeVault({
      version: 2,
      appName: 'CogniDev',
      exportedAt: '2026-01-01T00:00:00.000Z',
      tasks: [{ id: 'task-1', title: 'safe', apiKey: 'must-not-export' }],
      workspaces: [],
      userProfile: { name: 'Developer', githubToken: 'must-not-export' },
      apiKey: 'top-level-secret',
      unexpectedSecret: 'must-not-export',
    } as never);

    const parsed = JSON.parse(json) as Record<string, unknown>;
    expect(parsed).not.toHaveProperty('apiKey');
    expect(parsed).not.toHaveProperty('unexpectedSecret');
    expect(JSON.stringify(parsed)).not.toContain('must-not-export');
    expect(parsed.tasks).toEqual([{ id: 'task-1', title: 'safe' }]);
  });
});
