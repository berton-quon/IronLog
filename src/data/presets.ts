import { Exercise, Routine } from '../types/workout';

export const PRESET_EXERCISES: Exercise[] = [
  { id: 'ex_bench_barbell', name: 'Barbell Bench Press', muscleGroup: 'Chest', equipment: 'Barbell', instructions: 'Lower bar to mid-chest with elbows at 45 degrees, press explosively.' },
  { id: 'ex_incline_db', name: 'Incline Dumbbell Press', muscleGroup: 'Chest', equipment: 'Dumbbell', instructions: 'Set bench to 30 degrees, control the descent for 2 seconds.' },
  { id: 'ex_cable_fly', name: 'Cable Chest Fly', muscleGroup: 'Chest', equipment: 'Cable', instructions: 'Keep a slight bend in elbows and squeeze at the midline.' },
  { id: 'ex_pushup', name: 'Push-Up', muscleGroup: 'Chest', equipment: 'Bodyweight', instructions: 'Maintain a rigid plank line from head to heels.' },

  { id: 'ex_deadlift', name: 'Conventional Deadlift', muscleGroup: 'Back', equipment: 'Barbell', instructions: 'Brace core, keep bar close to shins, drive floor away.' },
  { id: 'ex_pullup', name: 'Pull-Up', muscleGroup: 'Back', equipment: 'Bodyweight', instructions: 'Pull chest toward bar, control the negative.' },
  { id: 'ex_lat_pulldown', name: 'Lat Pulldown', muscleGroup: 'Back', equipment: 'Cable', instructions: 'Drive elbows down toward hips without excessive torso swing.' },
  { id: 'ex_db_row', name: 'Single-Arm Dumbbell Row', muscleGroup: 'Back', equipment: 'Dumbbell', instructions: 'Pull dumbbell toward hip pocket and pause at the top.' },
  { id: 'ex_cable_row', name: 'Seated Cable Row', muscleGroup: 'Back', equipment: 'Cable', instructions: 'Keep chest tall and retract shoulder blades smoothly.' },

  { id: 'ex_squat', name: 'Barbell Back Squat', muscleGroup: 'Legs', equipment: 'Barbell', instructions: 'Brace, sit between hips to parallel, drive up evenly.' },
  { id: 'ex_rdl', name: 'Romanian Deadlift', muscleGroup: 'Legs', equipment: 'Barbell', instructions: 'Hinge at the hips with soft knees until hamstrings stretch.' },
  { id: 'ex_goblet_squat', name: 'Dumbbell Goblet Squat', muscleGroup: 'Legs', equipment: 'Dumbbell', instructions: 'Hold dumbbell at chest and keep torso upright.' },
  { id: 'ex_leg_press', name: 'Leg Press', muscleGroup: 'Legs', equipment: 'Machine', instructions: 'Lower sled under control without lifting lower back off pad.' },
  { id: 'ex_lunge_db', name: 'Dumbbell Walking Lunge', muscleGroup: 'Legs', equipment: 'Dumbbell', instructions: 'Step into a 90/90 knee angle and push through front heel.' },
  { id: 'ex_calf_raise', name: 'Standing Calf Raise', muscleGroup: 'Legs', equipment: 'Machine', instructions: 'Pause 1 second at full stretch and 1 second at peak contraction.' },

  { id: 'ex_ohp', name: 'Overhead Barbell Press', muscleGroup: 'Shoulders', equipment: 'Barbell', instructions: 'Squeeze glutes and press bar straight overhead.' },
  { id: 'ex_db_shoulder', name: 'Seated Dumbbell Shoulder Press', muscleGroup: 'Shoulders', equipment: 'Dumbbell', instructions: 'Press dumbbells smoothly without flaring ribs.' },
  { id: 'ex_lat_raise', name: 'Dumbbell Lateral Raise', muscleGroup: 'Shoulders', equipment: 'Dumbbell', instructions: 'Lead with elbows to shoulder height, control the lowering.' },
  { id: 'ex_face_pull', name: 'Cable Face Pull', muscleGroup: 'Shoulders', equipment: 'Cable', instructions: 'Pull rope toward forehead with external rotation.' },

  { id: 'ex_barbell_curl', name: 'Barbell Bicep Curl', muscleGroup: 'Arms', equipment: 'Barbell', instructions: 'Keep elbows pinned at your sides.' },
  { id: 'ex_hammer_curl', name: 'Dumbbell Hammer Curl', muscleGroup: 'Arms', equipment: 'Dumbbell', instructions: 'Neutral grip, avoid swinging torso.' },
  { id: 'ex_tricep_pushdown', name: 'Cable Tricep Pushdown', muscleGroup: 'Arms', equipment: 'Cable', instructions: 'Lock upper arms in place and extend fully.' },
  { id: 'ex_overhead_ext', name: 'Overhead Dumbbell Tricep Extension', muscleGroup: 'Arms', equipment: 'Dumbbell', instructions: 'Lower dumbbell behind head for a deep tricep stretch.' },

  { id: 'ex_plank', name: 'Forearm Plank', muscleGroup: 'Core', equipment: 'Bodyweight', instructions: 'Brace abs and glutes; breathe steadily.' },
  { id: 'ex_hanging_leg_raise', name: 'Hanging Leg Raise', muscleGroup: 'Core', equipment: 'Bodyweight', instructions: 'Curl pelvis upward without swinging.' }
];

export const PRESET_ROUTINES: Array<Routine & { items: Array<{ exerciseId: string; targetSets: number; targetReps: string; restSeconds: number }> }> = [
  {
    id: 'routine_ppl_push',
    name: 'Push Day (Chest, Shoulders, Triceps)',
    description: 'Classic hypertrophy push session with compound and isolation work.',
    source: 'preset',
    createdAt: '2026-01-01T00:00:00.000Z',
    items: [
      { exerciseId: 'ex_bench_barbell', targetSets: 4, targetReps: '6-8', restSeconds: 120 },
      { exerciseId: 'ex_incline_db', targetSets: 3, targetReps: '8-10', restSeconds: 90 },
      { exerciseId: 'ex_db_shoulder', targetSets: 3, targetReps: '8-10', restSeconds: 90 },
      { exerciseId: 'ex_lat_raise', targetSets: 3, targetReps: '12-15', restSeconds: 60 },
      { exerciseId: 'ex_tricep_pushdown', targetSets: 3, targetReps: '10-12', restSeconds: 60 }
    ]
  },
  {
    id: 'routine_ppl_pull',
    name: 'Pull Day (Back, Rear Delts, Biceps)',
    description: 'Balanced vertical and horizontal pulling for width and thickness.',
    source: 'preset',
    createdAt: '2026-01-01T00:00:00.000Z',
    items: [
      { exerciseId: 'ex_lat_pulldown', targetSets: 4, targetReps: '8-10', restSeconds: 90 },
      { exerciseId: 'ex_cable_row', targetSets: 4, targetReps: '8-12', restSeconds: 90 },
      { exerciseId: 'ex_face_pull', targetSets: 3, targetReps: '12-15', restSeconds: 60 },
      { exerciseId: 'ex_barbell_curl', targetSets: 3, targetReps: '8-10', restSeconds: 60 },
      { exerciseId: 'ex_hammer_curl', targetSets: 3, targetReps: '10-12', restSeconds: 60 }
    ]
  },
  {
    id: 'routine_ppl_legs',
    name: 'Leg Day (Quads, Hamstrings, Calves)',
    description: 'Lower body strength and hypertrophy staple.',
    source: 'preset',
    createdAt: '2026-01-01T00:00:00.000Z',
    items: [
      { exerciseId: 'ex_squat', targetSets: 4, targetReps: '5-8', restSeconds: 150 },
      { exerciseId: 'ex_rdl', targetSets: 3, targetReps: '8-10', restSeconds: 120 },
      { exerciseId: 'ex_leg_press', targetSets: 3, targetReps: '10-12', restSeconds: 90 },
      { exerciseId: 'ex_calf_raise', targetSets: 4, targetReps: '12-15', restSeconds: 60 },
      { exerciseId: 'ex_hanging_leg_raise', targetSets: 3, targetReps: '10-15', restSeconds: 60 }
    ]
  }
];
