export type MuscleGroup =
  | 'Chest'
  | 'Back'
  | 'Legs'
  | 'Shoulders'
  | 'Arms'
  | 'Core';

export type EquipmentType =
  | 'Barbell'
  | 'Dumbbell'
  | 'Machine'
  | 'Cable'
  | 'Bodyweight'
  | 'Kettlebell'
  | 'Bands'
  | 'Other';

import type { ThemeId } from '../theme/palettes';

export type WeightUnit = 'kg' | 'lbs';
export type RestUnit = 'sec' | 'min';
export type DurationUnit = 'auto' | 'sec' | 'min' | 'hr';

export interface AppSettings {
  weightUnit: WeightUnit;
  restUnit: RestUnit;
  durationUnit: DurationUnit;
  themeId: ThemeId;
  defaultRestSeconds: 60 | 90 | 120 | 180;
  autoStartRest: boolean;
  vibrateOnRestEnd: boolean;
  barbellWeightMode: 'standard' | 'womens';
  includeMicroplates: boolean;
  geminiApiKey: string;
  coachProfileBio: string;
}

export interface Exercise {
  id: string;
  name: string;
  muscleGroup: MuscleGroup;
  primaryMuscle?: string;
  equipment: EquipmentType;
  instructions: string;
  images?: string[];
}

export interface RoutineExercise {
  id: string;
  routineId: string;
  exerciseId: string;
  exerciseName: string;
  muscleGroup: MuscleGroup;
  targetSets: number;
  targetReps: string;
  restSeconds: number;
  sortOrder: number;
}

export interface Routine {
  id: string;
  name: string;
  description: string;
  source: 'preset' | 'ai' | 'custom';
  createdAt: string;
  exercises?: RoutineExercise[];
}

export interface LoggedSet {
  id: string;
  exerciseId: string;
  exerciseName: string;
  setNumber: number;
  weightKg: number;
  reps: number;
  completed: boolean;
}

export interface WorkoutSession {
  id: string;
  routineId: string | null;
  routineName: string;
  startedAt: string;
  finishedAt: string;
  durationSeconds: number;
  totalVolumeKg: number;
  totalSets: number;
  sets: LoggedSet[];
}

export interface BodyWeightEntry {
  id: string;
  weightKg: number;
  recordedAt: string;
  note: string;
}

export interface CalendarWorkoutSummary {
  id: string;
  routineName: string;
  finishedAt: string;
  durationSeconds: number;
  totalVolumeKg: number;
  totalSets: number;
}

export type JointConstraint =
  | 'knee_friendly'
  | 'lower_back_safe'
  | 'shoulder_safe'
  | 'no_impact'
  | 'wrist_friendly';

export type CoachGoal =
  | 'hypertrophy'
  | 'strength'
  | 'powerlifting'
  | 'fat_loss'
  | 'athletic'
  | 'longevity'
  | 'general_fitness';

export interface PlanQuestionnaire {
  goal: CoachGoal;
  experience: 'beginner' | 'intermediate' | 'advanced';
  daysPerWeek: 2 | 3 | 4 | 5 | 6;
  equipment?: 'full_gym' | 'dumbbells_only' | 'bodyweight';
  equipmentList: EquipmentType[];
  sessionMinutes: 20 | 30 | 45 | 60 | 75 | 90;
  priorityMuscles: MuscleGroup[];
  jointConstraints: JointConstraint[];
  notes: string;
}

export interface UserTrainingContext {
  recentSessions30d: number;
  latestBodyWeightKg: number | null;
  weightUnit: WeightUnit;
  coachProfileBio?: string;
  topPrs: Array<{ exerciseId: string; exerciseName: string; best1RMKg: number }>;
}

export interface GeneratedPlanDay {
  dayName: string;
  focus: string;
  exercises: Array<{
    exerciseId: string;
    exerciseName: string;
    targetSets: number;
    targetReps: string;
    restSeconds: number;
    suggestedWeightNote?: string;
  }>;
}

export interface GeneratedPlanResult {
  planTitle: string;
  rationale: string;
  days: GeneratedPlanDay[];
  usedCloudGemini: boolean;
}
