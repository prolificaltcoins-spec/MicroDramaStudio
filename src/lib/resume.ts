import type { SectionId } from '../types';

// Ordered production stages, matching App's PRODUCTION_STAGES.
const STAGE_ORDER: { id: SectionId; label: string }[] = [
  { id: 'story', label: 'Story' },
  { id: 'episodes', label: 'Episodes' },
  { id: 'characters', label: 'Characters' },
  { id: 'locations', label: 'Locations' },
  { id: 'scenes', label: 'Scenes' },
  { id: 'image', label: 'Image' },
  { id: 'animation', label: 'Animation' },
  { id: 'audio', label: 'Audio' },
];

export interface ResumeInfo {
  stage: SectionId;
  completed: boolean;
}

export function computeResumeStage(
  format: 'recap' | 'dialogue' | undefined,
  approvals: Record<string, boolean> | undefined,
  lastStage: string | null | undefined,
): ResumeInfo {
  const stages = STAGE_ORDER.filter((s) => !(format === 'recap' && s.id === 'episodes'));
  const done = (id: SectionId) => !!approvals?.[id];

  // Resume the last stage the user had open, as long as it is a real stage of this format
  if (lastStage && stages.some((s) => s.id === lastStage)) {
    return { stage: lastStage as SectionId, completed: false };
  }

  // Otherwise the first incomplete stage
  const firstIncomplete = stages.find((s) => !done(s.id));
  if (firstIncomplete) return { stage: firstIncomplete.id, completed: false };

  // Everything approved — open the final workspace
  return { stage: 'gallery', completed: true };
}
