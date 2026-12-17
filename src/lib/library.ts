import type { Equipment, Exercise, Template } from './types';

/** The user's own estimate for Planet Fitness. Editable per exercise. */
export const DEFAULT_BAR = 10;

export function makeExercise(
  id: string,
  name: string,
  equipment: Equipment,
  group: Exercise['group'] = 'any',
  swapId?: string,
): Exercise {
  return { id, name, equipment, group, barWeight: DEFAULT_BAR, step: 5, ...(swapId ? { swapId } : {}) };
}

export const LIBRARY: Exercise[] = [
  makeExercise('smith-bench', 'Smith bench press', 'smith', 'upper'),
  makeExercise('lat-pulldown', 'Lat pulldown', 'cable', 'upper'),
  makeExercise('chest-supported-row', 'Chest-supported row', 'machine', 'upper'),
  makeExercise('db-shoulder-press', 'Dumbbell shoulder press', 'dumbbell', 'upper', 'machine-shoulder-press'),
  makeExercise('machine-shoulder-press', 'Machine shoulder press', 'machine', 'upper', 'db-shoulder-press'),
  makeExercise('lateral-raise', 'Lateral raise', 'cable', 'upper'),
  makeExercise('triceps-cable', 'Triceps cable', 'cable', 'upper'),
  makeExercise('db-curl', 'Dumbbell curl', 'dumbbell', 'upper'),
  makeExercise('smith-incline', 'Smith incline press', 'smith', 'upper'),
  makeExercise('db-bench', 'Dumbbell bench press', 'dumbbell', 'upper'),
  makeExercise('chest-fly', 'Chest fly machine', 'machine', 'upper'),
  makeExercise('cable-row', 'Seated cable row', 'cable', 'upper'),
  makeExercise('face-pull', 'Face pull', 'cable', 'upper'),
  makeExercise('cable-curl', 'Cable curl', 'cable', 'upper'),
  makeExercise('smith-squat', 'Smith squat', 'smith', 'lower'),
  makeExercise('leg-press', 'Leg press', 'machine', 'lower'),
  makeExercise('leg-extension', 'Leg extension', 'machine', 'lower'),
  makeExercise('leg-curl', 'Leg curl', 'machine', 'lower'),
  makeExercise('db-rdl', 'Dumbbell Romanian deadlift', 'dumbbell', 'lower'),
  makeExercise('smith-rdl', 'Smith Romanian deadlift', 'smith', 'lower'),
  makeExercise('smith-hip-thrust', 'Smith hip thrust', 'smith', 'lower'),
  makeExercise('db-lunge', 'Dumbbell lunge', 'dumbbell', 'lower'),
  makeExercise('calf-raise', 'Calf raise machine', 'machine', 'lower'),
  makeExercise('hip-abduction', 'Hip abduction', 'machine', 'lower'),
  makeExercise('hip-adduction', 'Hip adduction', 'machine', 'lower'),
];

export const UPPER: Template = {
  id: 'upper',
  name: 'Upper',
  type: 'upper',
  exercises: [
    'smith-bench',
    'lat-pulldown',
    'chest-supported-row',
    'db-shoulder-press',
    'lateral-raise',
    'triceps-cable',
    'db-curl',
  ].map((exerciseId) => ({ exerciseId, sets: 3 })),
};

export const equipmentName: Record<Equipment, string> = {
  smith: 'Smith machine',
  dumbbell: 'Dumbbell',
  cable: 'Cable',
  machine: 'Machine',
};
