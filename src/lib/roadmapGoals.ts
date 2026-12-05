import type { LearningGoal, RoadmapItem } from './types';

/** Creates the stable Learning Goal projection for legacy roadmaps without deleting roadmaps or logs. */
export function ensureRoadmapLearningGoals(
  roadmaps: readonly RoadmapItem[],
  existingGoals: readonly LearningGoal[],
): LearningGoal[] {
  const result = [...existingGoals];
  const known = new Set(result.map((goal) => goal.id));
  for (const roadmap of roadmaps) {
    const id = `goal-from-roadmap:${roadmap.id}`;
    if (known.has(id)) continue;
    result.push({
      id,
      title: roadmap.title,
      purpose: roadmap.description,
      status: 'active',
      progress: 0,
      progress_mode: 'manual',
      created_at: roadmap.created_at,
      updated_at: roadmap.updated_at,
    });
    known.add(id);
  }
  return result;
}
