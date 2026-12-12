import { DurationUnit, RestUnit, WeightUnit } from '../types/workout';

const KG_TO_LBS = 2.20462;

export function toDisplayWeight(kg: number, unit: WeightUnit): number {
  if (unit === 'lbs') {
    return Math.round(kg * KG_TO_LBS * 10) / 10;
  }
  return Math.round(kg * 10) / 10;
}

export function fromDisplayWeight(value: number, unit: WeightUnit): number {
  if (unit === 'lbs') {
    return value / KG_TO_LBS;
  }
  return value;
}

export function formatWeight(kg: number, unit: WeightUnit): string {
  const val = toDisplayWeight(kg, unit);
  return `${Math.round(val * 10) / 10} ${unit}`;
}

export function formatRest(seconds: number, unit: RestUnit): string {
  if (unit === 'min') {
    const mins = seconds / 60;
    return `${Number.isInteger(mins) ? mins : mins.toFixed(1)} min`;
  }
  return `${seconds}s`;
}

export function formatDuration(seconds: number, unit: DurationUnit): string {
  if (unit === 'sec') {
    return `${seconds}s`;
  }
  if (unit === 'min') {
    return `${(seconds / 60).toFixed(1)} min`;
  }
  if (unit === 'hr') {
    return `${(seconds / 3600).toFixed(2)} hr`;
  }
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.floor(seconds / 60);
  if (mins < 60) return `${mins}m ${seconds % 60}s`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return `${hrs}h ${remMins}m`;
}

export function estimate1RM(weightKg: number, reps: number): number {
  if (weightKg <= 0 || reps <= 0) return 0;
  if (reps === 1) return weightKg;
  return weightKg * (1 + reps / 30);
}

export function calculatePlatesPerSide(
  totalWeight: number,
  unit: WeightUnit,
  options?: { barbellWeightMode?: 'standard' | 'womens'; includeMicroplates?: boolean }
): { barWeight: number; perSide: Array<{ plate: number; count: number }>; remainder: number } {
  const isWomens = options?.barbellWeightMode === 'womens';
  const barWeight = unit === 'lbs' ? (isWomens ? 35 : 45) : (isWomens ? 15 : 20);
  const includeMicro = options?.includeMicroplates ?? true;
  const available =
    unit === 'lbs'
      ? includeMicro
        ? [45, 35, 25, 10, 5, 2.5]
        : [45, 35, 25, 10, 5]
      : includeMicro
      ? [25, 20, 15, 10, 5, 2.5, 1.25]
      : [25, 20, 15, 10, 5, 2.5];

  let remainingPerSide = Math.max(0, (totalWeight - barWeight) / 2);
  const perSide: Array<{ plate: number; count: number }> = [];

  for (const plate of available) {
    const count = Math.floor((remainingPerSide + 1e-6) / plate);
    if (count > 0) {
      perSide.push({ plate, count });
      remainingPerSide -= count * plate;
    }
  }

  return {
    barWeight,
    perSide,
    remainder: Math.round(remainingPerSide * 100) / 100,
  };
}
