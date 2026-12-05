import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getAiMode, setAiMode, routeAi } from '../lib/aiRouter';
import { validateLoopbackHost } from '../lib/localAi';

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  vi.restoreAllMocks();
});

describe('local AI policy', () => {
  it('defaults new installations to local-only and rejects non-loopback hosts', () => {
    expect(getAiMode()).toBe('local_only');
    expect(() => validateLoopbackHost('http://192.168.1.10:11434')).toThrow(/faqat 127.0.0.1/);
    expect(validateLoopbackHost('http://[::1]:11434')).toBe('http://[::1]:11434');
  });

  it('never calls cloud in local-only mode when Ollama is unavailable', async () => {
    setAiMode('local_only');
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
    const result = await routeAi({ feature: 'standup', prompt: 'task nomi', cloudFields: ['task nomi'] });
    expect(result.source).toBe('fallback');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('requires consent before cloud fallback', async () => {
    setAiMode('local_then_cloud');
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));
    const consent = vi.fn().mockResolvedValue(false);
    const result = await routeAi({ feature: 'weekly_coach', prompt: 'tasks', cloudFields: ['task nomlari'], allowCloud: consent });
    expect(consent).toHaveBeenCalledOnce();
    expect(result.cloudUsed).toBe(false);
  });
});
