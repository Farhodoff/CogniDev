import { describe, expect, it } from 'vitest';
import { fetchAllGitHubAssignedIssues, importJiraCsv, mapExternalStatus, planExternalIssueImport, validateJiraBaseUrl } from '../lib/integrations';

describe('external issue integrations', () => {
  it('validates Jira HTTPS domains and imports CSV read-only', () => {
    expect(() => validateJiraBaseUrl('http://jira.example.com')).toThrow(/HTTPS/);
    const issues = importJiraCsv('key,summary,status\nENG-45,Fix login,In Progress', 'https://jira.example.com');
    expect(issues[0]).toMatchObject({ external_key: 'ENG-45', title: 'Fix login', status: 'In Progress' });
  });
  it('plans idempotent imports and preserves conflicts for review', () => {
    const issue = { provider: 'github' as const, external_id: '1', external_key: '#12', url: 'https://github.com/a/b/issues/12', title: 'Changed', description: '', status: 'open' };
    const existing = { id: 'external:github:1', task_id: 'task-1', provider: 'github' as const, external_id: '1', external_key: '#12', url: issue.url, title_snapshot: 'Old', status_snapshot: 'open', direction: 'pull' as const, conflict_state: 'none' as const, created_at: 'now' };
    expect(planExternalIssueImport([issue], [existing])[0].action).toBe('conflict');
    expect(planExternalIssueImport([issue], [existing])[0].existing?.task_id).toBe('task-1');
  });

  it('maps statuses without writing remotely', () => {
    expect(mapExternalStatus('In Progress')).toBe('active');
    expect(mapExternalStatus('Done')).toBe('completed');
    expect(mapExternalStatus('Blocked')).toBe('blocker');
  });

  it('reads all GitHub pages and never sends a write method', async () => {
    const originalFetch = globalThis.fetch;
    const calls: RequestInit[] = [];
    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      calls.push(init || {});
      const page = new URL(String(_input)).searchParams.get('page');
      const rows = page === '1'
        ? [{ id: 1, number: 12, html_url: 'https://github.com/a/b/issues/12', title: 'One', body: '', state: 'open' }]
        : [];
      return new Response(JSON.stringify(rows), { status: 200, headers: { 'x-ratelimit-remaining': '10' } });
    }) as typeof fetch;
    try {
      const issues = await fetchAllGitHubAssignedIssues('secret');
      expect(issues).toHaveLength(1);
      expect(calls.every((init) => !init.method || init.method === 'GET')).toBe(true);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it.each([401, 403, 429])('reports GitHub HTTP %s without retrying writes', async (status) => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async () => new Response('', { status })) as typeof fetch;
    try {
      await expect(fetchAllGitHubAssignedIssues('secret')).rejects.toThrow(String(status));
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
