import { EquipmentType, Exercise, MuscleGroup } from '../types/workout';
import { PRESET_EXERCISES } from './presets';
import externalRaw from './external-exercises.json';

export const FREE_EXERCISE_DB_JSON_URL =
  'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/dist/exercises.json';
export const FREE_EXERCISE_DB_IMG_BASE =
  'https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/';

interface RawExternalExercise {
  id?: string;
  slug?: string;
  name?: string;
  primaryMuscles?: string[];
  secondaryMuscles?: string[];
  equipment?: string | string[] | null;
  instructions?: string[] | string;
  cues?: string[];
  description?: string;
  images?: string[];
}

function mapMuscleGroup(rawMuscles?: string[]): { group: MuscleGroup; primary: string } {
  const first = (rawMuscles?.[0] ?? '').toLowerCase().trim();
  if (!first) return { group: 'Core', primary: 'Full Body' };

  if (first.includes('chest') || first.includes('pec')) {
    return { group: 'Chest', primary: capitalize(first) };
  }
  if (
    first.includes('lat') ||
    first.includes('back') ||
    first.includes('trap') ||
    first.includes('rhomboid') ||
    first.includes('erector')
  ) {
    return { group: 'Back', primary: capitalize(first) };
  }
  if (
    first.includes('quad') ||
    first.includes('hamstring') ||
    first.includes('glute') ||
    first.includes('calv') ||
    first.includes('calf') ||
    first.includes('adductor') ||
    first.includes('abductor') ||
    first.includes('hip') ||
    first.includes('leg')
  ) {
    return { group: 'Legs', primary: capitalize(first) };
  }
  if (first.includes('shoulder') || first.includes('delt')) {
    return { group: 'Shoulders', primary: capitalize(first) };
  }
  if (
    first.includes('bicep') ||
    first.includes('tricep') ||
    first.includes('forearm') ||
    first.includes('arm') ||
    first.includes('brach')
  ) {
    return { group: 'Arms', primary: capitalize(first) };
  }
  return { group: 'Core', primary: capitalize(first) };
}

function mapEquipment(rawEq?: string | string[] | null): EquipmentType {
  const val = Array.isArray(rawEq) ? (rawEq[0] ?? '') : (rawEq ?? '');
  const eq = val.toLowerCase().trim();
  if (!eq || eq.includes('body') || eq === 'none') return 'Bodyweight';
  if (eq.includes('barbell') || eq.includes('e-z') || eq.includes('ez bar')) return 'Barbell';
  if (eq.includes('dumbbell')) return 'Dumbbell';
  if (eq.includes('cable')) return 'Cable';
  if (eq.includes('machine') || eq.includes('smith') || eq.includes('sled')) return 'Machine';
  if (eq.includes('kettlebell')) return 'Kettlebell';
  if (eq.includes('band')) return 'Bands';
  return 'Other';
}

function capitalize(str: string): string {
  return str
    .split(/\s+/)
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(' ');
}

function formatInstructions(raw: RawExternalExercise): string {
  if (Array.isArray(raw.instructions) && raw.instructions.length > 0) {
    return raw.instructions.map((s) => s.trim()).filter(Boolean).join('\n');
  }
  if (typeof raw.instructions === 'string' && raw.instructions.trim().length > 0) {
    return raw.instructions.trim();
  }
  if (Array.isArray(raw.cues) && raw.cues.length > 0) {
    return raw.cues.map((s) => s.trim()).filter(Boolean).join('\n');
  }
  if (typeof raw.description === 'string' && raw.description.trim().length > 0) {
    return raw.description.trim();
  }
  return 'Perform with controlled tempo and full range of motion.';
}

function normalizeImages(rawImages?: string[]): string[] {
  if (!Array.isArray(rawImages)) return [];
  return rawImages
    .filter((p) => typeof p === 'string' && p.trim().length > 0)
    .map((p) => {
      const clean = p.trim().replace(/^\/+/, '');
      if (clean.startsWith('http://') || clean.startsWith('https://')) {
        return clean;
      }
      return `${FREE_EXERCISE_DB_IMG_BASE}${clean}`;
    });
}

export function normalizeExternalExercises(rawInput: unknown): Exercise[] {
  let list: RawExternalExercise[] = [];
  if (Array.isArray(rawInput)) {
    list = rawInput as RawExternalExercise[];
  } else if (
    rawInput &&
    typeof rawInput === 'object' &&
    Array.isArray((rawInput as { exercises?: unknown }).exercises)
  ) {
    list = (rawInput as { exercises: RawExternalExercise[] }).exercises;
  }

  const out: Exercise[] = [];
  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    const name = (item.name ?? '').trim();
    if (!name) continue;

    const { group, primary } = mapMuscleGroup(item.primaryMuscles);
    const rawId = item.id ?? item.slug ?? `ext_${i}`;
    const safeId = `ext_${String(rawId).replace(/[^a-zA-Z0-9_-]/g, '_')}`;

    out.push({
      id: safeId,
      name,
      muscleGroup: group,
      primaryMuscle: primary,
      equipment: mapEquipment(item.equipment),
      instructions: formatInstructions(item),
      images: normalizeImages(item.images),
    });
  }
  return out;
}

export function getMergedExercises(): Exercise[] {
  const seenNames = new Set(PRESET_EXERCISES.map((ex) => ex.name.toLowerCase().trim()));
  const merged: Exercise[] = PRESET_EXERCISES.map((ex) => ({
    ...ex,
    primaryMuscle: ex.muscleGroup,
    images: ex.images ?? [],
  }));

  const externalList = normalizeExternalExercises(externalRaw);
  for (const item of externalList) {
    const normName = item.name.toLowerCase();
    if (seenNames.has(normName)) {
      const presetMatch = merged.find((m) => m.name.toLowerCase().trim() === normName);
      if (presetMatch && (!presetMatch.images || presetMatch.images.length === 0) && item.images?.length) {
        presetMatch.images = item.images;
      }
      continue;
    }
    seenNames.add(normName);
    merged.push(item);
  }

  return merged;
}
