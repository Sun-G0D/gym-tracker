import type { Exercise } from '../lib/types';
import template from './instructions.md?raw';

/** The text behind "Copy instructions for AI". */
export function aiInstructions(exercises: Pick<Exercise, 'name' | 'equipment'>[]): string {
  const list = exercises.map((e) => `  - ${e.name} (${e.equipment})`).join('\n');
  return template.replace('{{EXERCISES}}', list);
}
