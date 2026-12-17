import Dexie, { type EntityTable } from 'dexie';
import { LIBRARY, UPPER } from './library';
import type { Exercise, Session, Settings, Template } from './types';

export class GymDb extends Dexie {
  sessions!: EntityTable<Session, 'id'>;
  exercises!: EntityTable<Exercise, 'id'>;
  templates!: EntityTable<Template, 'id'>;
  settings!: EntityTable<Settings, 'id'>;

  constructor(name = 'gym-tracker') {
    super(name);
    // Never edit a released version. Add version(2) with an upgrade function instead.
    this.version(1).stores({
      sessions: 'id, status, date',
      exercises: 'id',
      templates: 'id',
      settings: 'id',
    });
    this.on('populate', (tx) => {
      tx.table('exercises').bulkAdd(LIBRARY);
      tx.table('templates').add(UPPER);
      tx.table('settings').add(DEFAULT_SETTINGS);
    });
  }
}

export const DEFAULT_SETTINGS: Settings = { id: 'settings', lastBackupAt: null, installHintDismissed: false };

export const db = new GymDb();

/** Ask the browser not to evict our data. Safe to call often. */
export async function requestPersistence(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}
