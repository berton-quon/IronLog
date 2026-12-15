import * as SQLite from 'expo-sqlite';
import { getMergedExercises } from '../data/exerciseLoader';
import { PRESET_ROUTINES } from '../data/presets';
import {
  AppSettings,
  BodyWeightEntry,
  CalendarWorkoutSummary,
  Exercise,
  GeneratedPlanDay,
  LoggedSet,
  Routine,
  RoutineExercise,
  UserTrainingContext,
  WeightUnit,
  WorkoutSession,
} from '../types/workout';
import { estimate1RM } from '../utils/units';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export const DEFAULT_SETTINGS: AppSettings = {
  weightUnit: 'kg',
  restUnit: 'sec',
  durationUnit: 'auto',
  themeId: 'iron_blue',
  defaultRestSeconds: 90,
  autoStartRest: true,
  vibrateOnRestEnd: true,
  barbellWeightMode: 'standard',
  includeMicroplates: true,
  geminiApiKey: '',
  coachProfileBio: '',
};

export async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = SQLite.openDatabaseAsync('ironlog_v1.db');
  }
  return dbPromise;
}

export async function initDatabase(): Promise<void> {
  const db = await getDb();

  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS exercises (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      muscle_group TEXT NOT NULL,
      primary_muscle TEXT NOT NULL DEFAULT '',
      equipment TEXT NOT NULL,
      instructions TEXT NOT NULL,
      images_json TEXT NOT NULL DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS routines (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      source TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS routine_exercises (
      id TEXT PRIMARY KEY NOT NULL,
      routine_id TEXT NOT NULL,
      exercise_id TEXT NOT NULL,
      target_sets INTEGER NOT NULL,
      target_reps TEXT NOT NULL,
      rest_seconds INTEGER NOT NULL,
      sort_order INTEGER NOT NULL,
      FOREIGN KEY (routine_id) REFERENCES routines(id) ON DELETE CASCADE,
      FOREIGN KEY (exercise_id) REFERENCES exercises(id)
    );

    CREATE TABLE IF NOT EXISTS workout_sessions (
      id TEXT PRIMARY KEY NOT NULL,
      routine_id TEXT,
      routine_name TEXT NOT NULL,
      started_at TEXT NOT NULL,
      finished_at TEXT NOT NULL,
      duration_seconds INTEGER NOT NULL,
      total_volume_kg REAL NOT NULL,
      total_sets INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS logged_sets (
      id TEXT PRIMARY KEY NOT NULL,
      session_id TEXT NOT NULL,
      exercise_id TEXT NOT NULL,
      exercise_name TEXT NOT NULL,
      set_number INTEGER NOT NULL,
      weight_kg REAL NOT NULL,
      reps INTEGER NOT NULL,
      completed INTEGER NOT NULL,
      FOREIGN KEY (session_id) REFERENCES workout_sessions(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS tracked_pr_exercises (
      exercise_id TEXT PRIMARY KEY NOT NULL
    );

    CREATE TABLE IF NOT EXISTS body_weight_logs (
      id TEXT PRIMARY KEY NOT NULL,
      weight_kg REAL NOT NULL,
      recorded_at TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT ''
    );
  `);

  const cols = await db.getAllAsync<{ name: string }>('PRAGMA table_info(exercises)');
  if (!cols.some((c) => c.name === 'primary_muscle')) {
    await db.execAsync("ALTER TABLE exercises ADD COLUMN primary_muscle TEXT NOT NULL DEFAULT ''");
  }
  if (!cols.some((c) => c.name === 'images_json')) {
    await db.execAsync("ALTER TABLE exercises ADD COLUMN images_json TEXT NOT NULL DEFAULT '[]'");
  }

  const allExercises = getMergedExercises();
  const existingCount = await db.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) as count FROM exercises'
  );

  if (!existingCount || existingCount.count < allExercises.length) {
    await db.withTransactionAsync(async () => {
      for (const ex of allExercises) {
        await db.runAsync(
          'INSERT OR IGNORE INTO exercises (id, name, muscle_group, primary_muscle, equipment, instructions, images_json) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [
            ex.id,
            ex.name,
            ex.muscleGroup,
            ex.primaryMuscle ?? ex.muscleGroup,
            ex.equipment,
            ex.instructions,
            JSON.stringify(ex.images ?? []),
          ]
        );
      }

      const routineCount = await db.getFirstAsync<{ count: number }>(
        'SELECT COUNT(*) as count FROM routines'
      );
      if (!routineCount || routineCount.count === 0) {
        for (const routine of PRESET_ROUTINES) {
          await db.runAsync(
            'INSERT OR IGNORE INTO routines (id, name, description, source, created_at) VALUES (?, ?, ?, ?, ?)',
            [routine.id, routine.name, routine.description, routine.source, routine.createdAt]
          );
          for (let i = 0; i < routine.items.length; i++) {
            const item = routine.items[i];
            await db.runAsync(
              'INSERT OR IGNORE INTO routine_exercises (id, routine_id, exercise_id, target_sets, target_reps, rest_seconds, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)',
              [
                `${routine.id}_item_${i}`,
                routine.id,
                item.exerciseId,
                item.targetSets,
                item.targetReps,
                item.restSeconds,
                i,
              ]
            );
          }
        }
      }
    });
  }
}

export async function getSettings(): Promise<AppSettings> {
  const db = await getDb();
  const rows = await db.getAllAsync<{ key: string; value: string }>(
    'SELECT key, value FROM app_settings'
  );
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const rawRest = Number(map.get('defaultRestSeconds'));
  const defaultRestSeconds = ([60, 90, 120, 180].includes(rawRest)
    ? rawRest
    : DEFAULT_SETTINGS.defaultRestSeconds) as AppSettings['defaultRestSeconds'];

  return {
    weightUnit: (map.get('weightUnit') as AppSettings['weightUnit']) ?? DEFAULT_SETTINGS.weightUnit,
    restUnit: (map.get('restUnit') as AppSettings['restUnit']) ?? DEFAULT_SETTINGS.restUnit,
    durationUnit:
      (map.get('durationUnit') as AppSettings['durationUnit']) ?? DEFAULT_SETTINGS.durationUnit,
    themeId: (map.get('themeId') as AppSettings['themeId']) ?? DEFAULT_SETTINGS.themeId,
    defaultRestSeconds,
    autoStartRest: map.has('autoStartRest')
      ? map.get('autoStartRest') === '1'
      : DEFAULT_SETTINGS.autoStartRest,
    vibrateOnRestEnd: map.has('vibrateOnRestEnd')
      ? map.get('vibrateOnRestEnd') === '1'
      : DEFAULT_SETTINGS.vibrateOnRestEnd,
    barbellWeightMode:
      (map.get('barbellWeightMode') as AppSettings['barbellWeightMode']) ??
      DEFAULT_SETTINGS.barbellWeightMode,
    includeMicroplates: map.has('includeMicroplates')
      ? map.get('includeMicroplates') === '1'
      : DEFAULT_SETTINGS.includeMicroplates,
    geminiApiKey: map.get('geminiApiKey') ?? DEFAULT_SETTINGS.geminiApiKey,
    coachProfileBio: map.get('coachProfileBio') ?? DEFAULT_SETTINGS.coachProfileBio,
  };
}

export async function saveSetting<K extends keyof AppSettings>(
  key: K,
  value: AppSettings[K]
): Promise<void> {
  const db = await getDb();
  const serialized = typeof value === 'boolean' ? (value ? '1' : '0') : String(value);
  await db.runAsync(
    'INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)',
    [key, serialized]
  );
}

export async function resetPresetRoutines(): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    for (const routine of PRESET_ROUTINES) {
      await db.runAsync(
        'INSERT OR REPLACE INTO routines (id, name, description, source, created_at) VALUES (?, ?, ?, ?, ?)',
        [routine.id, routine.name, routine.description, routine.source, routine.createdAt]
      );
      await db.runAsync('DELETE FROM routine_exercises WHERE routine_id = ?', [routine.id]);
      for (let i = 0; i < routine.items.length; i++) {
        const item = routine.items[i];
        await db.runAsync(
          'INSERT INTO routine_exercises (id, routine_id, exercise_id, target_sets, target_reps, rest_seconds, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [
            `${routine.id}_item_${i}`,
            routine.id,
            item.exerciseId,
            item.targetSets,
            item.targetReps,
            item.restSeconds,
            i,
          ]
        );
      }
    }
  });
}

export async function clearAllWorkoutData(): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM logged_sets');
    await db.runAsync('DELETE FROM workout_sessions');
    await db.runAsync('DELETE FROM body_weight_logs');
    await db.runAsync('DELETE FROM tracked_pr_exercises');
    await db.runAsync("DELETE FROM app_settings WHERE key = 'pr_tracking_customized'");
  });
}

function parseImagesJson(raw?: string): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export async function getExercises(): Promise<Exercise[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{
    id: string;
    name: string;
    muscle_group: Exercise['muscleGroup'];
    primary_muscle: string;
    equipment: Exercise['equipment'];
    instructions: string;
    images_json?: string;
  }>('SELECT * FROM exercises ORDER BY muscle_group, name');

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    muscleGroup: r.muscle_group,
    primaryMuscle: r.primary_muscle || r.muscle_group,
    equipment: r.equipment,
    instructions: r.instructions,
    images: parseImagesJson(r.images_json),
  }));
}

const PRESET_IMAGE_ALIASES: Record<string, string> = {
  'barbell bench press - medium grip': 'Barbell Bench Press',
  'incline dumbbell press': 'Incline Dumbbell Press',
  'cable crossover': 'Cable Chest Fly',
  'pushups': 'Push-Up',
  'barbell deadlift': 'Conventional Deadlift',
  'pullups': 'Pull-Up',
  'wide-grip lat pulldown': 'Lat Pulldown',
  'one-arm dumbbell row': 'Single-Arm Dumbbell Row',
  'seated cable rows': 'Seated Cable Row',
  'barbell full squat': 'Barbell Back Squat',
  'romanian deadlift': 'Romanian Deadlift',
  'goblet squat': 'Dumbbell Goblet Squat',
  'leg press': 'Leg Press',
  'dumbbell lunges': 'Dumbbell Walking Lunge',
  'standing calf raises': 'Standing Calf Raise',
  'standing military press': 'Overhead Barbell Press',
  'dumbbell shoulder press': 'Seated Dumbbell Shoulder Press',
  'side lateral raise': 'Dumbbell Lateral Raise',
  'face pull': 'Cable Face Pull',
  'barbell curl': 'Barbell Bicep Curl',
  'hammer curls': 'Dumbbell Hammer Curl',
  'triceps pushdown': 'Cable Tricep Pushdown',
  'standing dumbbell triceps extension': 'Overhead Dumbbell Tricep Extension',
  'plank': 'Forearm Plank',
  'hanging leg raise': 'Hanging Leg Raise',
};

export async function upsertExercisesCatalog(items: Exercise[]): Promise<number> {
  const db = await getDb();
  const existing = await db.getAllAsync<{ id: string; name: string }>('SELECT id, name FROM exercises');
  const byName = new Map(existing.map((e) => [e.name.toLowerCase().trim(), e.id]));

  let count = 0;
  await db.withTransactionAsync(async () => {
    for (const ex of items) {
      const imagesJson = JSON.stringify(ex.images ?? []);
      const norm = ex.name.toLowerCase().trim();
      const aliasTarget = PRESET_IMAGE_ALIASES[norm]?.toLowerCase();
      const existingId = byName.get(norm) ?? (aliasTarget ? byName.get(aliasTarget) : undefined);

      if (existingId) {
        if (ex.images && ex.images.length > 0) {
          await db.runAsync(
            'UPDATE exercises SET images_json = ?, instructions = CASE WHEN length(?) > length(instructions) THEN ? ELSE instructions END WHERE id = ?',
            [imagesJson, ex.instructions, ex.instructions, existingId]
          );
        }
      } else {
        await db.runAsync(
          'INSERT OR IGNORE INTO exercises (id, name, muscle_group, primary_muscle, equipment, instructions, images_json) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [
            ex.id,
            ex.name,
            ex.muscleGroup,
            ex.primaryMuscle ?? ex.muscleGroup,
            ex.equipment,
            ex.instructions,
            imagesJson,
          ]
        );
        byName.set(norm, ex.id);
        count++;
      }
    }
  });
  return count;
}

export async function getRoutines(): Promise<Routine[]> {
  const db = await getDb();
  const routines = await db.getAllAsync<{
    id: string;
    name: string;
    description: string;
    source: Routine['source'];
    created_at: string;
  }>('SELECT * FROM routines ORDER BY created_at DESC, name ASC');

  const results: Routine[] = [];
  for (const r of routines) {
    const items = await getRoutineExercises(r.id);
    results.push({
      id: r.id,
      name: r.name,
      description: r.description,
      source: r.source,
      createdAt: r.created_at,
      exercises: items,
    });
  }
  return results;
}

export async function getRoutineWithExercises(routineId: string): Promise<Routine | null> {
  const db = await getDb();
  const row = await db.getFirstAsync<{
    id: string;
    name: string;
    description: string;
    source: Routine['source'];
    created_at: string;
  }>('SELECT * FROM routines WHERE id = ?', [routineId]);

  if (!row) return null;
  const exercises = await getRoutineExercises(row.id);
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    source: row.source,
    createdAt: row.created_at,
    exercises,
  };
}

async function getRoutineExercises(routineId: string): Promise<RoutineExercise[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{
    id: string;
    routine_id: string;
    exercise_id: string;
    exercise_name: string;
    muscle_group: RoutineExercise['muscleGroup'];
    target_sets: number;
    target_reps: string;
    rest_seconds: number;
    sort_order: number;
  }>(
    `SELECT re.*, e.name as exercise_name, e.muscle_group as muscle_group
     FROM routine_exercises re
     JOIN exercises e ON e.id = re.exercise_id
     WHERE re.routine_id = ?
     ORDER BY re.sort_order ASC`,
    [routineId]
  );

  return rows.map((row) => ({
    id: row.id,
    routineId: row.routine_id,
    exerciseId: row.exercise_id,
    exerciseName: row.exercise_name,
    muscleGroup: row.muscle_group,
    targetSets: row.target_sets,
    targetReps: row.target_reps,
    restSeconds: row.rest_seconds,
    sortOrder: row.sort_order,
  }));
}

export async function createCustomRoutine(input: {
  name: string;
  description: string;
  items: Array<{
    exerciseId: string;
    targetSets: number;
    targetReps: string;
    restSeconds: number;
  }>;
}): Promise<string> {
  const db = await getDb();
  const routineId = `routine_custom_${Date.now()}`;
  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      'INSERT INTO routines (id, name, description, source, created_at) VALUES (?, ?, ?, ?, ?)',
      [routineId, input.name.trim(), input.description.trim() || 'Custom routine', 'custom', now]
    );

    for (let i = 0; i < input.items.length; i++) {
      const item = input.items[i];
      await db.runAsync(
        'INSERT INTO routine_exercises (id, routine_id, exercise_id, target_sets, target_reps, rest_seconds, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [
          `${routineId}_ex_${i}`,
          routineId,
          item.exerciseId,
          item.targetSets,
          item.targetReps,
          item.restSeconds,
          i,
        ]
      );
    }
  });

  return routineId;
}

export async function updateRoutine(
  routineId: string,
  input: {
    name: string;
    description: string;
    items: Array<{
      exerciseId: string;
      targetSets: number;
      targetReps: string;
      restSeconds: number;
    }>;
  }
): Promise<void> {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      'UPDATE routines SET name = ?, description = ? WHERE id = ?',
      [input.name.trim(), input.description.trim() || 'Custom routine', routineId]
    );
    await db.runAsync('DELETE FROM routine_exercises WHERE routine_id = ?', [routineId]);

    for (let i = 0; i < input.items.length; i++) {
      const item = input.items[i];
      await db.runAsync(
        'INSERT INTO routine_exercises (id, routine_id, exercise_id, target_sets, target_reps, rest_seconds, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [
          `${routineId}_ex_${i}_${Date.now()}`,
          routineId,
          item.exerciseId,
          item.targetSets,
          item.targetReps,
          item.restSeconds,
          i,
        ]
      );
    }
  });
}

export async function saveGeneratedDaysAsRoutines(
  planTitle: string,
  days: GeneratedPlanDay[]
): Promise<void> {
  const db = await getDb();
  const now = new Date().toISOString();

  await db.withTransactionAsync(async () => {
    for (let d = 0; d < days.length; d++) {
      const day = days[d];
      const routineId = `routine_ai_${Date.now()}_${d}`;
      await db.runAsync(
        'INSERT INTO routines (id, name, description, source, created_at) VALUES (?, ?, ?, ?, ?)',
        [routineId, `${planTitle}: ${day.dayName}`, day.focus, 'ai', now]
      );

      for (let i = 0; i < day.exercises.length; i++) {
        const ex = day.exercises[i];
        await db.runAsync(
          'INSERT INTO routine_exercises (id, routine_id, exercise_id, target_sets, target_reps, rest_seconds, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [
            `${routineId}_ex_${i}`,
            routineId,
            ex.exerciseId,
            ex.targetSets,
            ex.targetReps,
            ex.restSeconds,
            i,
          ]
        );
      }
    }
  });
}

export async function deleteRoutine(routineId: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM routines WHERE id = ?', [routineId]);
}

export async function getLastSetsMap(
  exerciseIds: string[]
): Promise<Record<string, Array<{ setNumber: number; weightKg: number; reps: number }>>> {
  if (exerciseIds.length === 0) return {};
  const db = await getDb();
  const result: Record<string, Array<{ setNumber: number; weightKg: number; reps: number }>> = {};

  for (const exId of exerciseIds) {
    const latestSession = await db.getFirstAsync<{ session_id: string }>(
      `SELECT ls.session_id
       FROM logged_sets ls
       JOIN workout_sessions ws ON ws.id = ls.session_id
       WHERE ls.exercise_id = ? AND ls.completed = 1
       ORDER BY ws.finished_at DESC
       LIMIT 1`,
      [exId]
    );

    if (!latestSession) continue;
    const rows = await db.getAllAsync<{
      set_number: number;
      weight_kg: number;
      reps: number;
    }>(
      `SELECT set_number, weight_kg, reps
       FROM logged_sets
       WHERE session_id = ? AND exercise_id = ? AND completed = 1
       ORDER BY set_number ASC`,
      [latestSession.session_id, exId]
    );
    result[exId] = rows.map((r) => ({
      setNumber: r.set_number,
      weightKg: r.weight_kg,
      reps: r.reps,
    }));
  }

  return result;
}

export async function getBest1RMMap(exerciseIds: string[]): Promise<Record<string, number>> {
  if (exerciseIds.length === 0) return {};
  const db = await getDb();
  const bestMap: Record<string, number> = {};

  for (const exId of exerciseIds) {
    const rows = await db.getAllAsync<{ weight_kg: number; reps: number }>(
      'SELECT weight_kg, reps FROM logged_sets WHERE exercise_id = ? AND completed = 1',
      [exId]
    );
    let best = 0;
    for (const r of rows) {
      const est = estimate1RM(r.weight_kg, r.reps);
      if (est > best) best = est;
    }
    bestMap[exId] = best;
  }

  return bestMap;
}

export interface ExerciseProgressSummary {
  exerciseId: string;
  exerciseName: string;
  bestWeightKg: number;
  best1RMKg: number;
  sessionPoints: Array<{ date: string; est1RMKg: number }>;
}

async function ensurePrTrackingInitialized(): Promise<boolean> {
  const db = await getDb();
  const flag = await db.getFirstAsync<{ value: string }>(
    "SELECT value FROM app_settings WHERE key = 'pr_tracking_customized'"
  );
  if (flag?.value === '1') return true;

  // Seed tracked_pr_exercises once with already-logged exercises so existing data stays visible
  const logged = await db.getAllAsync<{ exercise_id: string }>(
    'SELECT DISTINCT exercise_id FROM logged_sets WHERE completed = 1'
  );
  if (logged.length > 0) {
    await db.withTransactionAsync(async () => {
      for (const row of logged) {
        await db.runAsync(
          'INSERT OR IGNORE INTO tracked_pr_exercises (exercise_id) VALUES (?)',
          [row.exercise_id]
        );
      }
      await db.runAsync(
        "INSERT OR REPLACE INTO app_settings (key, value) VALUES ('pr_tracking_customized', '1')"
      );
    });
  }
  return false;
}

export async function addTrackedPrExercise(exerciseId: string): Promise<void> {
  const db = await getDb();
  await ensurePrTrackingInitialized();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      'INSERT OR IGNORE INTO tracked_pr_exercises (exercise_id) VALUES (?)',
      [exerciseId]
    );
    await db.runAsync(
      "INSERT OR REPLACE INTO app_settings (key, value) VALUES ('pr_tracking_customized', '1')"
    );
  });
}

export async function removeTrackedPrExercise(exerciseId: string): Promise<void> {
  const db = await getDb();
  await ensurePrTrackingInitialized();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM tracked_pr_exercises WHERE exercise_id = ?', [exerciseId]);
    await db.runAsync(
      "INSERT OR REPLACE INTO app_settings (key, value) VALUES ('pr_tracking_customized', '1')"
    );
  });
}

export async function getExerciseProgressSummaries(): Promise<ExerciseProgressSummary[]> {
  const db = await getDb();
  await ensurePrTrackingInitialized();

  const trackedRows = await db.getAllAsync<{ exercise_id: string; name: string }>(
    `SELECT t.exercise_id, COALESCE(e.name, t.exercise_id) as name
     FROM tracked_pr_exercises t
     LEFT JOIN exercises e ON e.id = t.exercise_id
     ORDER BY name ASC`
  );

  if (trackedRows.length === 0) return [];

  const rows = await db.getAllAsync<{
    exercise_id: string;
    exercise_name: string;
    weight_kg: number;
    reps: number;
    finished_at: string;
    session_id: string;
  }>(
    `SELECT ls.exercise_id, ls.exercise_name, ls.weight_kg, ls.reps, ws.finished_at, ls.session_id
     FROM logged_sets ls
     JOIN workout_sessions ws ON ws.id = ls.session_id
     JOIN tracked_pr_exercises t ON t.exercise_id = ls.exercise_id
     WHERE ls.completed = 1
     ORDER BY ws.finished_at ASC`
  );

  const byExercise = new Map<
    string,
    {
      exerciseName: string;
      bestWeightKg: number;
      best1RMKg: number;
      bySession: Map<string, { date: string; est1RMKg: number }>;
    }
  >();

  for (const tr of trackedRows) {
    byExercise.set(tr.exercise_id, {
      exerciseName: tr.name,
      bestWeightKg: 0,
      best1RMKg: 0,
      bySession: new Map(),
    });
  }

  for (const r of rows) {
    const entry = byExercise.get(r.exercise_id);
    if (!entry) continue;
    if (r.exercise_name) entry.exerciseName = r.exercise_name;

    const est = estimate1RM(r.weight_kg, r.reps);
    if (r.weight_kg > entry.bestWeightKg) entry.bestWeightKg = r.weight_kg;
    if (est > entry.best1RMKg) entry.best1RMKg = est;

    const prevSess = entry.bySession.get(r.session_id);
    if (!prevSess || est > prevSess.est1RMKg) {
      entry.bySession.set(r.session_id, { date: r.finished_at, est1RMKg: est });
    }
  }

  return Array.from(byExercise.entries())
    .map(([exerciseId, val]) => ({
      exerciseId,
      exerciseName: val.exerciseName,
      bestWeightKg: val.bestWeightKg,
      best1RMKg: val.best1RMKg,
      sessionPoints: Array.from(val.bySession.values()).slice(-6),
    }))
    .sort((a, b) => b.best1RMKg - a.best1RMKg || a.exerciseName.localeCompare(b.exerciseName));
}

export async function saveWorkoutSession(session: Omit<WorkoutSession, 'id'>): Promise<string> {
  const db = await getDb();
  const sessionId = `session_${Date.now()}`;

  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `INSERT INTO workout_sessions
       (id, routine_id, routine_name, started_at, finished_at, duration_seconds, total_volume_kg, total_sets)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        sessionId,
        session.routineId,
        session.routineName,
        session.startedAt,
        session.finishedAt,
        session.durationSeconds,
        session.totalVolumeKg,
        session.totalSets,
      ]
    );

    for (const set of session.sets) {
      await db.runAsync(
        `INSERT INTO logged_sets
         (id, session_id, exercise_id, exercise_name, set_number, weight_kg, reps, completed)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          set.id,
          sessionId,
          set.exerciseId,
          set.exerciseName,
          set.setNumber,
          set.weightKg,
          set.reps,
          set.completed ? 1 : 0,
        ]
      );
    }
  });

  return sessionId;
}

export async function getWorkoutHistory(): Promise<WorkoutSession[]> {
  const db = await getDb();
  const sessions = await db.getAllAsync<{
    id: string;
    routine_id: string | null;
    routine_name: string;
    started_at: string;
    finished_at: string;
    duration_seconds: number;
    total_volume_kg: number;
    total_sets: number;
  }>('SELECT * FROM workout_sessions ORDER BY finished_at DESC LIMIT 50');

  const results: WorkoutSession[] = [];
  for (const s of sessions) {
    const setRows = await db.getAllAsync<{
      id: string;
      exercise_id: string;
      exercise_name: string;
      set_number: number;
      weight_kg: number;
      reps: number;
      completed: number;
    }>('SELECT * FROM logged_sets WHERE session_id = ? ORDER BY set_number ASC', [s.id]);

    const sets: LoggedSet[] = setRows.map((r) => ({
      id: r.id,
      exerciseId: r.exercise_id,
      exerciseName: r.exercise_name,
      setNumber: r.set_number,
      weightKg: r.weight_kg,
      reps: r.reps,
      completed: r.completed === 1,
    }));

    results.push({
      id: s.id,
      routineId: s.routine_id,
      routineName: s.routine_name,
      startedAt: s.started_at,
      finishedAt: s.finished_at,
      durationSeconds: s.duration_seconds,
      totalVolumeKg: s.total_volume_kg,
      totalSets: s.total_sets,
      sets,
    });
  }

  return results;
}

export async function getBodyWeightLogs(): Promise<BodyWeightEntry[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{
    id: string;
    weight_kg: number;
    recorded_at: string;
    note: string;
  }>('SELECT id, weight_kg, recorded_at, note FROM body_weight_logs ORDER BY recorded_at DESC');

  return rows.map((r) => ({
    id: r.id,
    weightKg: r.weight_kg,
    recordedAt: r.recorded_at,
    note: r.note ?? '',
  }));
}

export async function addBodyWeightLog(
  weightKg: number,
  note = '',
  recordedAt?: string
): Promise<string> {
  const db = await getDb();
  const id = `bw_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  const ts = recordedAt ?? new Date().toISOString();
  await db.runAsync(
    'INSERT INTO body_weight_logs (id, weight_kg, recorded_at, note) VALUES (?, ?, ?, ?)',
    [id, weightKg, ts, note.trim()]
  );
  return id;
}

export async function deleteBodyWeightLog(id: string): Promise<void> {
  const db = await getDb();
  await db.runAsync('DELETE FROM body_weight_logs WHERE id = ?', [id]);
}

export async function getCalendarWorkouts(): Promise<CalendarWorkoutSummary[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{
    id: string;
    routine_name: string;
    finished_at: string;
    duration_seconds: number;
    total_volume_kg: number;
    total_sets: number;
  }>(
    'SELECT id, routine_name, finished_at, duration_seconds, total_volume_kg, total_sets FROM workout_sessions ORDER BY finished_at DESC'
  );

  return rows.map((r) => ({
    id: r.id,
    routineName: r.routine_name,
    finishedAt: r.finished_at,
    durationSeconds: r.duration_seconds,
    totalVolumeKg: r.total_volume_kg,
    totalSets: r.total_sets,
  }));
}

export async function getUserTrainingContext(
  weightUnit: WeightUnit
): Promise<UserTrainingContext> {
  const db = await getDb();
  const cutoffIso = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();

  const recentRow = await db.getFirstAsync<{ count: number }>(
    'SELECT COUNT(*) as count FROM workout_sessions WHERE finished_at >= ?',
    [cutoffIso]
  );

  const bwRow = await db.getFirstAsync<{ weight_kg: number }>(
    'SELECT weight_kg FROM body_weight_logs ORDER BY recorded_at DESC LIMIT 1'
  );

  const setRows = await db.getAllAsync<{
    exercise_id: string;
    exercise_name: string;
    weight_kg: number;
    reps: number;
  }>(
    'SELECT exercise_id, exercise_name, weight_kg, reps FROM logged_sets WHERE completed = 1 AND weight_kg > 0'
  );

  const bestByEx = new Map<string, { exerciseName: string; best1RMKg: number }>();
  for (const r of setRows) {
    const est = estimate1RM(r.weight_kg, r.reps);
    const prev = bestByEx.get(r.exercise_id);
    if (!prev || est > prev.best1RMKg) {
      bestByEx.set(r.exercise_id, {
        exerciseName: r.exercise_name,
        best1RMKg: est,
      });
    }
  }

  const topPrs = Array.from(bestByEx.entries())
    .map(([exerciseId, val]) => ({
      exerciseId,
      exerciseName: val.exerciseName,
      best1RMKg: val.best1RMKg,
    }))
    .sort((a, b) => b.best1RMKg - a.best1RMKg)
    .slice(0, 10);

  const bioRow = await db.getFirstAsync<{ value: string }>("SELECT value FROM app_settings WHERE key = 'coachProfileBio'");
  return {
    recentSessions30d: recentRow?.count ?? 0,
    latestBodyWeightKg: bwRow?.weight_kg ?? null,
    weightUnit,
    coachProfileBio: bioRow?.value ?? '',
    topPrs,
  };
}

export async function exportAllDataJson(): Promise<string> {
  const [routines, history, settings, bodyWeightLogs] = await Promise.all([
    getRoutines(),
    getWorkoutHistory(),
    getSettings(),
    getBodyWeightLogs(),
  ]);
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      app: 'IronLog v1.6',
      settings,
      routines,
      workoutHistory: history,
      bodyWeightLogs,
    },
    null,
    2
  );
}

export async function exportHistoryCsv(): Promise<string> {
  const history = await getWorkoutHistory();
  const lines = ['session_id,routine_name,finished_at,exercise_name,set_number,weight_kg,reps'];
  for (const s of history) {
    for (const set of s.sets) {
      const safeRoutine = `"${s.routineName.replace(/"/g, '""')}"`;
      const safeEx = `"${set.exerciseName.replace(/"/g, '""')}"`;
      lines.push(
        `${s.id},${safeRoutine},${s.finishedAt},${safeEx},${set.setNumber},${set.weightKg.toFixed(2)},${set.reps}`
      );
    }
  }
  return lines.join('\n');
}

export async function importBackupJson(jsonText: string): Promise<{ routines: number; sessions: number }> {
  const parsed = JSON.parse(jsonText) as {
    settings?: Partial<AppSettings>;
    routines?: Routine[];
    workoutHistory?: WorkoutSession[];
    bodyWeightLogs?: BodyWeightEntry[];
  };
  const db = await getDb();
  let routinesAdded = 0;
  let sessionsAdded = 0;

  await db.withTransactionAsync(async () => {
    if (parsed.settings) {
      if (parsed.settings.weightUnit) {
        await db.runAsync('INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)', [
          'weightUnit',
          parsed.settings.weightUnit,
        ]);
      }
      if (parsed.settings.restUnit) {
        await db.runAsync('INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)', [
          'restUnit',
          parsed.settings.restUnit,
        ]);
      }
      if (parsed.settings.durationUnit) {
        await db.runAsync('INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)', [
          'durationUnit',
          parsed.settings.durationUnit,
        ]);
      }
      if (parsed.settings.themeId) {
        await db.runAsync('INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)', [
          'themeId',
          parsed.settings.themeId,
        ]);
      }
    }

    for (const r of parsed.routines ?? []) {
      await db.runAsync(
        'INSERT OR IGNORE INTO routines (id, name, description, source, created_at) VALUES (?, ?, ?, ?, ?)',
        [r.id, r.name, r.description ?? '', r.source ?? 'custom', r.createdAt ?? new Date().toISOString()]
      );
      for (let i = 0; i < (r.exercises ?? []).length; i++) {
        const ex = r.exercises![i];
        await db.runAsync(
          'INSERT OR IGNORE INTO routine_exercises (id, routine_id, exercise_id, target_sets, target_reps, rest_seconds, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)',
          [
            ex.id ?? `${r.id}_ex_${i}`,
            r.id,
            ex.exerciseId,
            ex.targetSets,
            ex.targetReps,
            ex.restSeconds,
            ex.sortOrder ?? i,
          ]
        );
      }
      routinesAdded++;
    }

    for (const s of parsed.workoutHistory ?? []) {
      await db.runAsync(
        `INSERT OR IGNORE INTO workout_sessions
         (id, routine_id, routine_name, started_at, finished_at, duration_seconds, total_volume_kg, total_sets)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          s.id,
          s.routineId,
          s.routineName,
          s.startedAt,
          s.finishedAt,
          s.durationSeconds,
          s.totalVolumeKg,
          s.totalSets,
        ]
      );
      for (const set of s.sets ?? []) {
        await db.runAsync(
          `INSERT OR IGNORE INTO logged_sets
           (id, session_id, exercise_id, exercise_name, set_number, weight_kg, reps, completed)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            set.id,
            s.id,
            set.exerciseId,
            set.exerciseName,
            set.setNumber,
            set.weightKg,
            set.reps,
            set.completed ? 1 : 0,
          ]
        );
      }
      sessionsAdded++;
    }

    for (const bw of parsed.bodyWeightLogs ?? []) {
      await db.runAsync(
        'INSERT OR IGNORE INTO body_weight_logs (id, weight_kg, recorded_at, note) VALUES (?, ?, ?, ?)',
        [bw.id, bw.weightKg, bw.recordedAt, bw.note ?? '']
      );
    }
  });

  return { routines: routinesAdded, sessions: sessionsAdded };
}

function parseCsvRow(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

export async function importHevyCsv(csvText: string): Promise<number> {
  const lines = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) return 0;

  const headers = parseCsvRow(lines[0]).map((h) => h.toLowerCase());
  const idxTitle = headers.indexOf('title');
  const idxStart = headers.indexOf('start_time');
  const idxEnd = headers.indexOf('end_time');
  const idxEx = headers.indexOf('exercise_title');
  const idxSet = headers.indexOf('set_index');
  const idxWeight = headers.indexOf('weight_kg');
  const idxReps = headers.indexOf('reps');

  if (idxTitle === -1 || idxEx === -1) {
    throw new Error('Unrecognized CSV format. Expected workout CSV headers.');
  }

  const grouped = new Map<
    string,
    {
      routineName: string;
      startedAt: string;
      finishedAt: string;
      sets: LoggedSet[];
    }
  >();

  for (let i = 1; i < lines.length; i++) {
    const cols = parseCsvRow(lines[i]);
    const title = cols[idxTitle] || 'Imported Workout';
    const startRaw = idxStart !== -1 ? cols[idxStart] : new Date().toISOString();
    const endRaw = idxEnd !== -1 ? cols[idxEnd] : startRaw;
    const key = `${title}__${startRaw}`;

    const exName = cols[idxEx] || 'Unknown Exercise';
    const setNum = (idxSet !== -1 ? parseInt(cols[idxSet], 10) : 0) + 1;
    const weightKg = idxWeight !== -1 ? parseFloat(cols[idxWeight]) || 0 : 0;
    const reps = idxReps !== -1 ? parseInt(cols[idxReps], 10) || 0 : 0;

    let sess = grouped.get(key);
    if (!sess) {
      sess = {
        routineName: title,
        startedAt: new Date(startRaw).toISOString(),
        finishedAt: new Date(endRaw).toISOString(),
        sets: [],
      };
      grouped.set(key, sess);
    }

    sess.sets.push({
      id: `hevy_${i}_${Date.now()}`,
      exerciseId: `hevy_${exName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
      exerciseName: exName,
      setNumber: setNum,
      weightKg,
      reps,
      completed: true,
    });
  }

  let count = 0;
  for (const sess of grouped.values()) {
    const totalVolumeKg = sess.sets.reduce((sum, s) => sum + s.weightKg * s.reps, 0);
    const durationSeconds = Math.max(
      60,
      Math.round((new Date(sess.finishedAt).getTime() - new Date(sess.startedAt).getTime()) / 1000) || 1800
    );
    await saveWorkoutSession({
      routineId: null,
      routineName: sess.routineName,
      startedAt: sess.startedAt,
      finishedAt: sess.finishedAt,
      durationSeconds,
      totalVolumeKg,
      totalSets: sess.sets.length,
      sets: sess.sets,
    });
    count++;
  }

  return count;
}
