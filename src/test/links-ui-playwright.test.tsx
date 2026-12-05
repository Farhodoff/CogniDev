import { describe, expect, it } from 'vitest';
import { migrateDevLinksToNotes } from '../lib/simplificationMigrations';
import type { DevLinkItem } from '../lib/types';

const links: DevLinkItem[] = [
  {
    id: 'test-1',
    title: 'Official React Documentation',
    url: 'https://react.dev',
    category: 'docs',
    description: 'The library for web and native user interfaces',
    tags: ['react', 'frontend'],
    space_id: null,
    pinned: true,
    created_at: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'test-2',
    title: 'Docker Engine Docs',
    url: 'https://docs.docker.com',
    category: 'tools',
    description: 'Containerization platform',
    tags: ['docker', 'devops'],
    space_id: null,
    pinned: false,
    created_at: '2026-01-02T00:00:00.000Z',
  },
];

describe('Dev bookmarks migration', () => {
  it('converts legacy links into searchable tagged notes', () => {
    const notes = migrateDevLinksToNotes(links);

    expect(notes).toHaveLength(2);
    expect(notes.map((note) => note.title)).toEqual([
      'Official React Documentation',
      'Docker Engine Docs',
    ]);
    expect(notes[0].tags).toEqual(['#link', 'react', 'frontend']);
    expect(notes[0].content).toContain('https://react.dev');
    expect(notes[0].content).toContain('Category: docs');
    expect(notes[1].content).toContain('Containerization platform');
  });

  it('preserves existing notes and does not duplicate imported links', () => {
    const existing = [
      {
        id: 'note-1',
        workspace_id: 'ws-1',
        title: 'Existing note',
        content: 'Keep this note',
        icon: '📝',
        tags: [],
        created_at: '2026-01-01T00:00:00.000Z',
        updated_at: '2026-01-01T00:00:00.000Z',
      },
    ];
    const first = migrateDevLinksToNotes(links, existing);
    const second = migrateDevLinksToNotes(links, first);

    expect(first).toHaveLength(3);
    expect(second).toEqual(first);
    expect(second[0]).toEqual(existing[0]);
  });
});
