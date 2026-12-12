import { ThemePalette } from '../../src/theme/palettes';
import { useState, useMemo } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSettings } from '../../src/context/SettingsContext';
import {
  getExercises,
  getUserTrainingContext,
  saveGeneratedDaysAsRoutines,
} from '../../src/db/database';
import { generateWorkoutPlan } from '../../src/services/geminiPlanner';
import {
  CoachGoal,
  EquipmentType,
  GeneratedPlanResult,
  JointConstraint,
  MuscleGroup,
  PlanQuestionnaire,
} from '../../src/types/workout';
import { formatRest } from '../../src/utils/units';

const GOALS: Array<{ key: CoachGoal; label: string }> = [
  { key: 'hypertrophy', label: 'Build Muscle' },
  { key: 'strength', label: 'Get Stronger' },
  { key: 'powerlifting', label: 'Powerlifting' },
  { key: 'fat_loss', label: 'Fat Loss' },
  { key: 'athletic', label: 'Athletic / Hybrid' },
  { key: 'longevity', label: 'Low-Impact / Longevity' },
  { key: 'general_fitness', label: 'General' },
];

const EQUIPMENT_OPTIONS: EquipmentType[] = [
  'Barbell',
  'Dumbbell',
  'Machine',
  'Cable',
  'Bodyweight',
  'Kettlebell',
  'Bands',
];

const MUSCLE_OPTIONS: MuscleGroup[] = ['Chest', 'Back', 'Legs', 'Shoulders', 'Arms', 'Core'];

const JOINT_FILTERS: Array<{ key: JointConstraint; label: string }> = [
  { key: 'knee_friendly', label: 'Knee-Friendly' },
  { key: 'lower_back_safe', label: 'Lower-Back Safe' },
  { key: 'shoulder_safe', label: 'Shoulder-Safe' },
  { key: 'no_impact', label: 'No Jumping' },
  { key: 'wrist_friendly', label: 'Wrist-Friendly' },
];

export default function AiCoachScreen() {
  const router = useRouter();
  const { settings, theme } = useSettings();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const [goal, setGoal] = useState<CoachGoal>('hypertrophy');
  const [experience, setExperience] = useState<PlanQuestionnaire['experience']>('intermediate');
  const [daysPerWeek, setDaysPerWeek] = useState<PlanQuestionnaire['daysPerWeek']>(4);
  const [sessionMinutes, setSessionMinutes] = useState<PlanQuestionnaire['sessionMinutes']>(60);
  const [equipmentList, setEquipmentList] = useState<EquipmentType[]>([
    'Barbell',
    'Dumbbell',
    'Machine',
    'Cable',
    'Bodyweight',
  ]);
  const [priorityMuscles, setPriorityMuscles] = useState<MuscleGroup[]>([]);
  const [jointConstraints, setJointConstraints] = useState<JointConstraint[]>([]);
  const [notes, setNotes] = useState('');

  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<GeneratedPlanResult | null>(null);
  const [tweakText, setTweakText] = useState('');

  const toggleEquipment = (eq: EquipmentType) => {
    setEquipmentList((prev) =>
      prev.includes(eq) ? prev.filter((item) => item !== eq) : [...prev, eq]
    );
  };

  const toggleMuscle = (m: MuscleGroup) => {
    setPriorityMuscles((prev) =>
      prev.includes(m) ? prev.filter((item) => item !== m) : [...prev, m]
    );
  };

  const toggleConstraint = (c: JointConstraint) => {
    setJointConstraints((prev) =>
      prev.includes(c) ? prev.filter((item) => item !== c) : [...prev, c]
    );
  };

  const applyEquipmentPreset = (preset: 'full' | 'db' | 'bw') => {
    if (preset === 'full') {
      setEquipmentList(['Barbell', 'Dumbbell', 'Machine', 'Cable', 'Bodyweight', 'Kettlebell']);
    } else if (preset === 'db') {
      setEquipmentList(['Dumbbell', 'Bodyweight', 'Bands']);
    } else {
      setEquipmentList(['Bodyweight']);
    }
  };

  const runGenerator = async (tweakRequest?: string) => {
    if (equipmentList.length === 0) {
      Alert.alert('Select Equipment', 'Choose at least one equipment option (or Bodyweight).');
      return;
    }

    setLoading(true);
    try {
      const [catalog, userContext] = await Promise.all([
        getExercises(),
        getUserTrainingContext(settings.weightUnit),
      ]);
      const plan = await generateWorkoutPlan(
        {
          goal,
          experience,
          daysPerWeek,
          equipmentList,
          sessionMinutes,
          priorityMuscles,
          jointConstraints,
          notes,
        },
        catalog,
        userContext,
        {
          ...(tweakRequest && result ? { previousPlan: result, tweakRequest } : {}),
          userApiKey: settings.geminiApiKey,
        }
      );
      setResult(plan);
      if (tweakRequest) setTweakText('');
    } catch (err) {
      Alert.alert('Error', 'Could not generate workout plan.');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const handleSavePlan = async () => {
    if (!result) return;
    await saveGeneratedDaysAsRoutines(result.planTitle, result.days);
    Alert.alert('Saved Locally', 'Your new routines are ready on the Workouts tab.', [
      { text: 'View Workouts', onPress: () => router.push('/(tabs)') },
    ]);
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 40 }}>
      <Text style={styles.heading}>Build an Ultra-Specific Plan</Text>
      <Text style={styles.subtext}>
        Tailored to your training style, exact equipment, joint constraints, priority muscles, and logged PRs.
      </Text>

      <Text style={styles.label}>Training Style / Goal</Text>
      <View style={styles.chipRow}>
        {GOALS.map((g) => (
          <Pressable
            key={g.key}
            style={[styles.chip, goal === g.key && styles.chipActive]}
            onPress={() => setGoal(g.key)}
          >
            <Text style={[styles.chipText, goal === g.key && styles.chipTextActive]}>{g.label}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.label}>Experience Level</Text>
      <View style={styles.chipRow}>
        {(['beginner', 'intermediate', 'advanced'] as const).map((lvl) => (
          <Pressable
            key={lvl}
            style={[styles.chip, experience === lvl && styles.chipActive]}
            onPress={() => setExperience(lvl)}
          >
            <Text style={[styles.chipText, experience === lvl && styles.chipTextActive]}>
              {lvl.charAt(0).toUpperCase() + lvl.slice(1)}
            </Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.label}>Days Per Week</Text>
      <View style={styles.chipRow}>
        {([2, 3, 4, 5, 6] as const).map((d) => (
          <Pressable
            key={d}
            style={[styles.chip, daysPerWeek === d && styles.chipActive]}
            onPress={() => setDaysPerWeek(d)}
          >
            <Text style={[styles.chipText, daysPerWeek === d && styles.chipTextActive]}>{d} Days</Text>
          </Pressable>
        ))}
      </View>

      <Text style={styles.label}>Session Length</Text>
      <View style={styles.chipRow}>
        {([20, 30, 45, 60, 75, 90] as const).map((mins) => (
          <Pressable
            key={mins}
            style={[styles.chip, sessionMinutes === mins && styles.chipActive]}
            onPress={() => setSessionMinutes(mins)}
          >
            <Text style={[styles.chipText, sessionMinutes === mins && styles.chipTextActive]}>
              {mins}m
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.labelRow}>
        <Text style={styles.label}>Available Equipment</Text>
        <View style={styles.presetLinks}>
          <Pressable onPress={() => applyEquipmentPreset('full')}>
            <Text style={styles.presetLink}>Full Gym</Text>
          </Pressable>
          <Pressable onPress={() => applyEquipmentPreset('db')}>
            <Text style={styles.presetLink}>Home DB</Text>
          </Pressable>
          <Pressable onPress={() => applyEquipmentPreset('bw')}>
            <Text style={styles.presetLink}>Bodyweight</Text>
          </Pressable>
        </View>
      </View>
      <View style={styles.chipRow}>
        {EQUIPMENT_OPTIONS.map((eq) => {
          const active = equipmentList.includes(eq);
          return (
            <Pressable
              key={eq}
              style={[styles.chip, active && styles.chipActive]}
              onPress={() => toggleEquipment(eq)}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{eq}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.label}>Priority Muscles (Optional)</Text>
      <View style={styles.chipRow}>
        {MUSCLE_OPTIONS.map((m) => {
          const active = priorityMuscles.includes(m);
          return (
            <Pressable
              key={m}
              style={[styles.chip, active && styles.chipActive]}
              onPress={() => toggleMuscle(m)}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{m}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.label}>Joint &amp; Safety Filters (Optional)</Text>
      <View style={styles.chipRow}>
        {JOINT_FILTERS.map((jf) => {
          const active = jointConstraints.includes(jf.key);
          return (
            <Pressable
              key={jf.key}
              style={[styles.chip, active && styles.chipSafeActive]}
              onPress={() => toggleConstraint(jf.key)}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{jf.label}</Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={styles.label}>Extra Notes or Limitations (Optional)</Text>
      <TextInput
        style={styles.input}
        placeholder="e.g., Training for a half marathon, want quiet apartment workouts, or recovering from ankle sprain"
        placeholderTextColor="#6B7280"
        value={notes}
        onChangeText={setNotes}
        multiline
      />

      <Pressable style={styles.generateBtn} onPress={() => runGenerator()} disabled={loading}>
        {loading ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text style={styles.generateBtnText}>Generate Workout Plan</Text>
        )}
      </Pressable>

      {result && (
        <View style={styles.resultBox}>
          <Text style={styles.resultTitle}>{result.planTitle}</Text>
          <Text style={styles.resultMeta}>
            {result.usedCloudGemini ? 'Generated with Gemini' : 'Generated offline (smart local builder)'}
          </Text>
          <Text style={styles.rationale}>{result.rationale}</Text>

          {result.days.map((day, idx) => (
            <View key={idx} style={styles.dayCard}>
              <Text style={styles.dayTitle}>{day.dayName}</Text>
              <Text style={styles.dayFocus}>{day.focus}</Text>
              {day.exercises.map((ex, eIdx) => (
                <Text key={eIdx} style={styles.dayEx}>
                  • {ex.exerciseName} — {ex.targetSets} × {ex.targetReps} (
                  {formatRest(ex.restSeconds, settings.restUnit)} rest)
                  {ex.suggestedWeightNote ? ` · ${ex.suggestedWeightNote}` : ''}
                </Text>
              ))}
            </View>
          ))}

          <View style={styles.tweakBox}>
            <Text style={styles.tweakLabel}>Tweak This Plan</Text>
            <View style={styles.tweakRow}>
              <TextInput
                style={styles.tweakInput}
                placeholder="e.g., Make Day 2 shorter, swap lunges"
                placeholderTextColor="#6B7280"
                value={tweakText}
                onChangeText={setTweakText}
              />
              <Pressable
                style={[styles.tweakBtn, !tweakText.trim() && styles.tweakBtnDisabled]}
                disabled={!tweakText.trim() || loading}
                onPress={() => runGenerator(tweakText.trim())}
              >
                <Text style={styles.tweakBtnText}>Apply</Text>
              </Pressable>
            </View>
          </View>

          <Pressable style={styles.saveBtn} onPress={handleSavePlan}>
            <Text style={styles.saveBtnText}>Save All Days to My Routines</Text>
          </Pressable>
        </View>
      )}
    </ScrollView>
  );
}

function createStyles(theme: ThemePalette) {
  return StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: theme.bg },
  heading: { color: theme.text, fontSize: 22, fontWeight: '700' },
  subtext: { color: theme.textMuted, fontSize: 14, marginTop: 6, lineHeight: 20 },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginTop: 18,
    marginBottom: 8,
  },
  presetLinks: { flexDirection: 'row', gap: 12 },
  presetLink: { color: theme.primarySoftText, fontSize: 12, fontWeight: '600' },
  label: { color: theme.textSecondary, fontSize: 13, fontWeight: '600', marginTop: 18, marginBottom: 8 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border,
  },
  chipActive: { backgroundColor: theme.primaryDark, borderColor: theme.primary },
  chipSafeActive: { backgroundColor: '#065F46', borderColor: theme.success },
  chipText: { color: theme.textSecondary, fontSize: 13, fontWeight: '500' },
  chipTextActive: { color: '#FFFFFF' },
  input: {
    backgroundColor: theme.card,
    borderColor: theme.border,
    borderWidth: 1,
    borderRadius: 12,
    color: theme.text,
    padding: 12,
    minHeight: 72,
    textAlignVertical: 'top',
  },
  generateBtn: {
    backgroundColor: theme.primary,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 20,
  },
  generateBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  resultBox: {
    marginTop: 24,
    backgroundColor: theme.card,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.border,
  },
  resultTitle: { color: theme.text, fontSize: 18, fontWeight: '700' },
  resultMeta: { color: theme.primarySoftText, fontSize: 12, marginTop: 2 },
  rationale: { color: theme.textSecondary, fontSize: 13, marginTop: 8, lineHeight: 19 },
  dayCard: { marginTop: 14, paddingTop: 12, borderTopWidth: 1, borderTopColor: theme.border },
  dayTitle: { color: theme.text, fontSize: 15, fontWeight: '600' },
  dayFocus: { color: theme.textMuted, fontSize: 12, marginBottom: 6 },
  dayEx: { color: theme.textSecondary, fontSize: 13, marginTop: 4, lineHeight: 19 },
  tweakBox: {
    marginTop: 18,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: theme.border,
  },
  tweakLabel: { color: theme.textSecondary, fontSize: 13, fontWeight: '600', marginBottom: 8 },
  tweakRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  tweakInput: {
    flex: 1,
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: theme.text,
    fontSize: 13,
  },
  tweakBtn: {
    backgroundColor: theme.primaryDark,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
  },
  tweakBtnDisabled: { opacity: 0.45 },
  tweakBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  saveBtn: {
    backgroundColor: theme.success,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 16,
  },
  saveBtnText: { color: theme.successText, fontSize: 15, fontWeight: '700' },
  });
}
