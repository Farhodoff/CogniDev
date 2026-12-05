import { describe, expect, it } from 'vitest';
import { ensureRoadmapLearningGoals } from '../lib/roadmapGoals';
import type { RoadmapItem } from '../lib/types';

const roadmap: RoadmapItem = {
  id: 'roadmap-1',
  title: 'Backend roadmap',
  stack: 'Rust',
  description: 'Become production-ready.',
  milestones: [],
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-02T00:00:00.000Z',
};

describe('roadmap learning goal projection', () => {
  it('does not create goals for empty roadmaps', () => {
    expect(ensureRoadmapLearningGoals([], [])).toEqual([]);
  });

  it('creates an exact stable goal ID and is idempotent', () => {
    const first = ensureRoadmapLearningGoals([roadmap], []);
    const second = ensureRoadmapLearningGoals([roadmap], first);

    expect(first).toEqual([{
      id: 'goal-from-roadmap:roadmap-1',
      title: roadmap.title,
      purpose: roadmap.description,
      status: 'active',
      progress: 0,
      progress_mode: 'manual',
      created_at: roadmap.created_at,
      updated_at: roadmap.updated_at,
    }]);
    expect(second).toEqual(first);
  });
});
