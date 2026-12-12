import { getAI, getGenerativeModel, GoogleAIBackend } from 'firebase/ai';
import { PRESET_EXERCISES } from '../data/presets';
import {
  CoachGoal,
  Exercise,
  GeneratedPlanDay,
  GeneratedPlanResult,
  JointConstraint,
  MuscleGroup,
  PlanQuestionnaire,
  UserTrainingContext,
} from '../types/workout';
import { formatWeight, toDisplayWeight } from '../utils/units';
import { getFirebaseApp } from './firebaseConfig';

const CONSTRAINT_EXCLUSIONS: Record<JointConstraint, string[]> = {
  knee_friendly: [
    'squat',
    'lunge',
    'split squat',
    'leg extension',
    'jump',
    'plyo',
    'pistol',
    'step-up',
  ],
  lower_back_safe: [
    'deadlift',
    'good morning',
    'barbell row',
    'bent-over',
    'back squat',
    't-bar',
    'hyperextension',
  ],
  shoulder_safe: [
    'overhead press',
    'military press',
    'arnold press',
    'upright row',
    'behind the neck',
    'dip',
  ],
  no_impact: ['jump', 'burpee', 'plyo', 'box jump', 'sprint', 'mountain climber', 'skipping'],
  wrist_friendly: ['wrist', 'barbell curl', 'clean', 'snatch', 'push-up', 'pushup'],
};

function isExerciseSafe(ex: Exercise, constraints: JointConstraint[]): boolean {
  if (constraints.length === 0) return true;
  const text = `${ex.name} ${ex.instructions}`.toLowerCase();
  for (const c of constraints) {
    const blocked = CONSTRAINT_EXCLUSIONS[c] ?? [];
    for (const kw of blocked) {
      if (text.includes(kw)) {
        // Allow glute bridges / wall sits even if they mention knee/squat in instructions
        if (c === 'knee_friendly' && (text.includes('glute bridge') || text.includes('hip thrust'))) {
          continue;
        }
        return false;
      }
    }
  }
  return true;
}

export function filterSafeCatalog(q: PlanQuestionnaire, catalog: Exercise[]): Exercise[] {
  const allowedEquip = new Set(q.equipmentList);
  const equipFiltered = catalog.filter((ex) => {
    if (allowedEquip.size > 0) {
      return allowedEquip.has(ex.equipment);
    }
    if (q.equipment === 'bodyweight') return ex.equipment === 'Bodyweight';
    if (q.equipment === 'dumbbells_only') {
      return ex.equipment === 'Dumbbell' || ex.equipment === 'Bodyweight';
    }
    return true;
  });

  const safe = equipFiltered.filter((ex) => isExerciseSafe(ex, q.jointConstraints));
  // If overly strict filters leave almost nothing, fall back to equipment-filtered list
  return safe.length >= 4 ? safe : equipFiltered;
}

function selectPromptCatalog(
  q: PlanQuestionnaire,
  safeCatalog: Exercise[],
  userContext?: UserTrainingContext
): Exercise[] {
  const prioritySet = new Set(q.priorityMuscles);
  const prIds = new Set((userContext?.topPrs ?? []).map((p) => p.exerciseId));
  const groups: MuscleGroup[] = ['Chest', 'Back', 'Legs', 'Shoulders', 'Arms', 'Core'];

  const sampled: Exercise[] = [];
  const seen = new Set<string>();

  // Always include PR-logged exercises that pass equipment/safety filters
  for (const ex of safeCatalog) {
    if (prIds.has(ex.id) && !seen.has(ex.id)) {
      sampled.push(ex);
      seen.add(ex.id);
    }
  }

  for (const g of groups) {
    const cap = prioritySet.has(g) ? 22 : 12;
    const matches = safeCatalog.filter((e) => e.muscleGroup === g && !seen.has(e.id)).slice(0, cap);
    for (const m of matches) {
      sampled.push(m);
      seen.add(m.id);
    }
  }

  return sampled;
}

function formatUserContextBlock(userContext?: UserTrainingContext): string {
  if (!userContext) return '';
  const lines: string[] = [
    `- Workouts completed in last 30 days: ${userContext.recentSessions30d}`,
    `- Preferred display unit: ${userContext.weightUnit}`,
  ];
  if (userContext.coachProfileBio?.trim()) {
    lines.push(`- User Profile & Background: ${userContext.coachProfileBio.trim()}`);
  }
  if (userContext.latestBodyWeightKg) {
    lines.push(
      `- Latest body weight: ${formatWeight(userContext.latestBodyWeightKg, userContext.weightUnit)}`
    );
  }
  if (userContext.topPrs.length > 0) {
    const prText = userContext.topPrs
      .slice(0, 6)
      .map((p) => `${p.exerciseName} (~1RM ${formatWeight(p.best1RMKg, userContext.weightUnit)})`)
      .join('; ');
    lines.push(`- Recent estimated 1RMs: ${prText}`);
  }
  return `\nUser Training Context:\n${lines.join('\n')}\n`;
}

function buildPrompt(
  q: PlanQuestionnaire,
  safeCatalog: Exercise[],
  userContext?: UserTrainingContext,
  options?: { previousPlan?: GeneratedPlanResult; tweakRequest?: string }
): string {
  const available = selectPromptCatalog(q, safeCatalog, userContext);
  const exerciseList = available
    .map((e) => `${e.id} | ${e.name} | ${e.muscleGroup} | ${e.equipment}`)
    .join('\n');

  const equipText =
    q.equipmentList.length > 0 ? q.equipmentList.join(', ') : q.equipment ?? 'full_gym';
  const priorityText =
    q.priorityMuscles.length > 0 ? q.priorityMuscles.join(', ') : 'Balanced full-body development';
  const safetyText =
    q.jointConstraints.length > 0 ? q.jointConstraints.join(', ') : 'None specified';

  const tweakBlock =
    options?.tweakRequest && options?.previousPlan
      ? `\nExisting Plan to Modify:\n${JSON.stringify({
          planTitle: options.previousPlan.planTitle,
          days: options.previousPlan.days,
        })}\nUser Tweak Request: "${options.tweakRequest}"\nApply the user's tweak while keeping everything else cohesive.\n`
      : '';

  return `You are an elite, adaptable strength, conditioning, and longevity coach who designs ultra-specific programs for every type of person (beginners, seniors, powerlifters, bodybuilders, hybrid athletes, and joint-sensitive lifters).
Build a ${q.daysPerWeek}-day weekly workout split tailored to this exact profile:
- Training Goal / Style: ${q.goal}
- Experience Level: ${q.experience}
- Available Equipment: ${equipText}
- Max Session Duration: ${q.sessionMinutes} minutes
- Priority Muscle Groups: ${priorityText}
- Joint & Safety Constraints (STRICTLY respect these): ${safetyText}
- Additional Notes: ${q.notes || 'None'}
${formatUserContextBlock(userContext)}${tweakBlock}
Use ONLY exerciseId values from this exact pre-filtered catalog:
${exerciseList}

If the user has an estimated 1RM for an exercise (or close variation), include a practical "suggestedWeightNote" in ${
    userContext?.weightUnit ?? 'kg'
  } (e.g., "~135 lbs" or "~60 kg"); otherwise omit "suggestedWeightNote" or use a short effort cue like "RPE 7-8".

Return valid JSON only matching this exact shape (no markdown fences):
{
  "planTitle": "Short descriptive title",
  "rationale": "2-3 sentence explanation referencing their constraints, priority muscles, and progression approach",
  "days": [
    {
      "dayName": "Day 1 - Upper Body",
      "focus": "Chest, Back, Shoulders",
      "exercises": [
        {
          "exerciseId": "ex_bench_barbell",
          "exerciseName": "Barbell Bench Press",
          "targetSets": 4,
          "targetReps": "6-8",
          "restSeconds": 120,
          "suggestedWeightNote": "~135 lbs"
        }
      ]
    }
  ]
}`;
}

function sanitizePlanDays(
  days: GeneratedPlanDay[],
  fullCatalog: Exercise[],
  safeCatalog: Exercise[]
): GeneratedPlanDay[] {
  const byId = new Map(fullCatalog.map((e) => [e.id, e]));
  const byName = new Map(fullCatalog.map((e) => [e.name.toLowerCase().trim(), e]));
  const fallbackPool = safeCatalog.length > 0 ? safeCatalog : fullCatalog;
  let fallbackIdx = 0;

  return days
    .map((day) => {
      const validExercises: GeneratedPlanDay['exercises'] = [];
      const seenIds = new Set<string>();

      for (const item of day.exercises ?? []) {
        let matched = item.exerciseId ? byId.get(item.exerciseId) : undefined;
        if (!matched && item.exerciseName) {
          const norm = item.exerciseName.toLowerCase().trim();
          matched =
            byName.get(norm) ??
            fullCatalog.find(
              (c) => c.name.toLowerCase().includes(norm) || norm.includes(c.name.toLowerCase())
            );
        }
        if (!matched && fallbackPool.length > 0) {
          matched = fallbackPool[fallbackIdx % fallbackPool.length];
          fallbackIdx++;
        }
        if (!matched || seenIds.has(matched.id)) continue;
        seenIds.add(matched.id);

        validExercises.push({
          exerciseId: matched.id,
          exerciseName: matched.name,
          targetSets: Math.max(1, Math.min(8, Number(item.targetSets) || 3)),
          targetReps: item.targetReps || '8-12',
          restSeconds: Math.max(30, Math.min(300, Number(item.restSeconds) || 90)),
          suggestedWeightNote: item.suggestedWeightNote,
        });
      }

      return {
        dayName: day.dayName || 'Workout Day',
        focus: day.focus || 'Strength & Conditioning',
        exercises: validExercises,
      };
    })
    .filter((d) => d.exercises.length > 0);
}

export async function generateWorkoutPlan(
  questionnaire: PlanQuestionnaire,
  catalog: Exercise[] = PRESET_EXERCISES,
  userContext?: UserTrainingContext,
  options?: { previousPlan?: GeneratedPlanResult; tweakRequest?: string; userApiKey?: string }
): Promise<GeneratedPlanResult> {
  const safeCatalog = filterSafeCatalog(questionnaire, catalog);
  const promptText = buildPrompt(questionnaire, safeCatalog, userContext, options);
  const app = getFirebaseApp();

  if (app) {
    try {
      const ai = getAI(app, { backend: new GoogleAIBackend() });
      const model = getGenerativeModel(ai, {
        model: 'gemini-2.5-flash',
        generationConfig: { responseMimeType: 'application/json' },
      });

      const response = await model.generateContent(promptText);
      const rawText = response.response.text();
      const parsed = JSON.parse(rawText) as {
        planTitle: string;
        rationale: string;
        days: GeneratedPlanDay[];
      };

      if (parsed?.days?.length > 0) {
        const cleanDays = sanitizePlanDays(parsed.days, catalog, safeCatalog);
        if (cleanDays.length > 0) {
          return {
            planTitle: parsed.planTitle,
            rationale: parsed.rationale,
            days: cleanDays,
            usedCloudGemini: true,
          };
        }
      }
    } catch (err) {
      console.warn('Gemini via Firebase AI Logic failed, checking fallback:', err);
    }
  }

  const byok = options?.userApiKey?.trim();
  if (byok) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(
          byok
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: promptText }] }],
            generationConfig: { responseMimeType: 'application/json' },
          }),
        }
      );
      if (res.ok) {
        const data = (await res.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
        if (rawText) {
          const parsed = JSON.parse(rawText) as {
            planTitle: string;
            rationale: string;
            days: GeneratedPlanDay[];
          };
          if (parsed?.days?.length > 0) {
            const cleanDays = sanitizePlanDays(parsed.days, catalog, safeCatalog);
            if (cleanDays.length > 0) {
              return {
                planTitle: parsed.planTitle,
                rationale: parsed.rationale,
                days: cleanDays,
                usedCloudGemini: true,
              };
            }
          }
        }
      }
    } catch (err) {
      console.warn('BYOK Gemini call failed, falling back to local builder:', err);
    }
  }

  return buildLocalFallbackPlan(questionnaire, safeCatalog, userContext, options?.tweakRequest);
}

function getSchemeForGoal(goal: CoachGoal, experience: PlanQuestionnaire['experience']) {
  const baseSets = experience === 'beginner' ? 3 : experience === 'advanced' ? 4 : 3;
  switch (goal) {
    case 'powerlifting':
      return { reps: '3-5', sets: baseSets + 1, rest: 180, intensityPct: 0.85, label: 'Powerlifting' };
    case 'strength':
      return { reps: '4-6', sets: baseSets + 1, rest: 150, intensityPct: 0.82, label: 'Strength' };
    case 'hypertrophy':
      return { reps: '8-12', sets: baseSets, rest: 90, intensityPct: 0.72, label: 'Hypertrophy' };
    case 'fat_loss':
      return { reps: '12-15', sets: baseSets, rest: 45, intensityPct: 0.62, label: 'Fat Loss Circuit' };
    case 'athletic':
      return { reps: '6-10', sets: baseSets, rest: 90, intensityPct: 0.75, label: 'Athletic Hybrid' };
    case 'longevity':
      return { reps: '10-15', sets: 3, rest: 75, intensityPct: 0.6, label: 'Low-Impact Longevity' };
    default:
      return { reps: '8-12', sets: baseSets, rest: 75, intensityPct: 0.7, label: 'Balanced Fitness' };
  }
}

function buildLocalFallbackPlan(
  q: PlanQuestionnaire,
  safeCatalog: Exercise[],
  userContext?: UserTrainingContext,
  tweakRequest?: string
): GeneratedPlanResult {
  const scheme = getSchemeForGoal(q.goal, q.experience);
  const prioritySet = new Set(q.priorityMuscles);
  const prMap = new Map((userContext?.topPrs ?? []).map((p) => [p.exerciseId, p.best1RMKg]));

  const maxPerDay =
    q.sessionMinutes <= 20
      ? 3
      : q.sessionMinutes <= 30
      ? 4
      : q.sessionMinutes <= 45
      ? 5
      : q.sessionMinutes >= 75
      ? 7
      : 6;

  // Slightly adjust sets if user requested shorter/lighter tweak offline
  const tweakLower = (tweakRequest ?? '').toLowerCase();
  const effectiveMax = tweakLower.includes('short') || tweakLower.includes('fewer')
    ? Math.max(3, maxPerDay - 1)
    : maxPerDay;

  const pickFrom = (group: MuscleGroup, count: number, offset = 0): Exercise[] => {
    const pool = safeCatalog.filter((e) => e.muscleGroup === group);
    if (pool.length === 0) return [];
    const out: Exercise[] = [];
    for (let i = 0; i < count && i < pool.length; i++) {
      out.push(pool[(i + offset) % pool.length]);
    }
    return out;
  };

  const toEntry = (e: Exercise) => {
    const isPriority = prioritySet.has(e.muscleGroup);
    const pr1RM = prMap.get(e.id);
    const unit = userContext?.weightUnit ?? 'kg';
    let suggestedWeightNote: string | undefined;
    if (pr1RM && pr1RM > 0) {
      const targetKg = pr1RM * scheme.intensityPct;
      const disp = toDisplayWeight(targetKg, unit);
      suggestedWeightNote = `~${Math.round(disp / 2.5) * 2.5} ${unit}`;
    } else if (q.goal === 'longevity') {
      suggestedWeightNote = 'RPE 6-7 (controlled)';
    }
    return {
      exerciseId: e.id,
      exerciseName: e.name,
      targetSets: isPriority ? scheme.sets + 1 : scheme.sets,
      targetReps: scheme.reps,
      restSeconds: scheme.rest,
      suggestedWeightNote,
    };
  };

  const buildDayExercises = (groups: Array<[MuscleGroup, number]>, offset: number) => {
    const chosen: Exercise[] = [];
    const usedIds = new Set<string>();
    for (const [g, cnt] of groups) {
      const extra = prioritySet.has(g) ? 1 : 0;
      for (const ex of pickFrom(g, cnt + extra, offset)) {
        if (!usedIds.has(ex.id)) {
          chosen.push(ex);
          usedIds.add(ex.id);
        }
      }
    }
    if (chosen.length < effectiveMax) {
      for (const ex of safeCatalog) {
        if (chosen.length >= effectiveMax) break;
        if (!usedIds.has(ex.id)) {
          chosen.push(ex);
          usedIds.add(ex.id);
        }
      }
    }
    return chosen.slice(0, effectiveMax).map(toEntry);
  };

  const days: GeneratedPlanDay[] = [];
  if (q.daysPerWeek <= 3) {
    for (let i = 1; i <= q.daysPerWeek; i++) {
      days.push({
        dayName: `Day ${i} - Full Body`,
        focus:
          q.priorityMuscles.length > 0
            ? `Full Body (${q.priorityMuscles.join(', ')} emphasis)`
            : 'Balanced full-body session',
        exercises: buildDayExercises(
          [
            ['Legs', 2],
            ['Chest', 1],
            ['Back', 1],
            ['Shoulders', 1],
            ['Core', 1],
          ],
          i - 1
        ),
      });
    }
  } else if (q.daysPerWeek === 4) {
    for (let i = 1; i <= 4; i++) {
      const isUpper = i % 2 === 1;
      days.push({
        dayName: `Day ${i} - ${isUpper ? 'Upper Body' : 'Lower Body'}`,
        focus: isUpper ? 'Chest, Back, Shoulders & Arms' : 'Legs & Core',
        exercises: buildDayExercises(
          isUpper
            ? [
                ['Chest', 2],
                ['Back', 2],
                ['Shoulders', 1],
                ['Arms', 1],
              ]
            : [
                ['Legs', 4],
                ['Core', 2],
              ],
          Math.floor((i - 1) / 2)
        ),
      });
    }
  } else {
    const templates: Array<{ title: string; focus: string; groups: Array<[MuscleGroup, number]> }> = [
      {
        title: 'Push',
        focus: 'Chest, Shoulders & Triceps',
        groups: [
          ['Chest', 2],
          ['Shoulders', 2],
          ['Arms', 2],
        ],
      },
      {
        title: 'Pull',
        focus: 'Back & Biceps',
        groups: [
          ['Back', 3],
          ['Arms', 2],
          ['Core', 1],
        ],
      },
      {
        title: 'Legs & Core',
        focus: 'Lower Body & Stability',
        groups: [
          ['Legs', 4],
          ['Core', 2],
        ],
      },
    ];
    for (let i = 0; i < q.daysPerWeek; i++) {
      const tpl = templates[i % templates.length];
      days.push({
        dayName: `Day ${i + 1} - ${tpl.title}`,
        focus: tpl.focus,
        exercises: buildDayExercises(tpl.groups, Math.floor(i / 3)),
      });
    }
  }

  const constraintNote =
    q.jointConstraints.length > 0
      ? ` Filtered for ${q.jointConstraints.map((c) => c.replace(/_/g, ' ')).join(', ')}.`
      : '';
  const priorityNote =
    q.priorityMuscles.length > 0 ? ` Extra volume assigned to ${q.priorityMuscles.join(', ')}.` : '';

  return {
    planTitle: `${q.daysPerWeek}-Day ${scheme.label} Plan`,
    rationale: `Built locally for ${q.experience} ${scheme.label.toLowerCase()} (~${q.sessionMinutes} min/session).${constraintNote}${priorityNote} Connect Firebase AI Logic for conversational Gemini coaching.`,
    days,
    usedCloudGemini: false,
  };
}
