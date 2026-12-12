import { ThemePalette } from '../../src/theme/palettes';
import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { useSettings } from '../../src/context/SettingsContext';
import {
  createCustomRoutine,
  getExercises,
  getRoutineWithExercises,
  updateRoutine,
} from '../../src/db/database';
import { Exercise } from '../../src/types/workout';
import { formatRest } from '../../src/utils/units';

interface DraftExercise {
  exercise: Exercise;
  targetSets: number;
  targetReps: string;
  restSeconds: number;
}

export default function CreateOrEditRoutineScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const { editId } = useLocalSearchParams<{ editId?: string }>();
  const { settings, theme } = useSettings();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [catalog, setCatalog] = useState<Exercise[]>([]);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<DraftExercise[]>([]);

  useEffect(() => {
    navigation.setOptions({ title: editId ? 'Edit Routine' : 'Create Routine' });
    async function load() {
      const all = await getExercises();
      setCatalog(all);

      if (editId) {
        const existing = await getRoutineWithExercises(editId);
        if (existing) {
          setName(existing.name);
          setDescription(existing.description);
          const byId = new Map(all.map((e) => [e.id, e]));
          const mapped: DraftExercise[] = [];
          for (const item of existing.exercises ?? []) {
            const ex = byId.get(item.exerciseId);
            if (ex) {
              mapped.push({
                exercise: ex,
                targetSets: item.targetSets,
                targetReps: item.targetReps,
                restSeconds: item.restSeconds,
              });
            }
          }
          setSelected(mapped);
        }
      }
    }
    load().catch(console.error);
  }, [editId, navigation]);

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? catalog.filter(
          (e) =>
            e.name.toLowerCase().includes(q) ||
            e.muscleGroup.toLowerCase().includes(q)
        )
      : catalog;
    return list.slice(0, 40);
  }, [catalog, search]);

  const addExercise = (ex: Exercise) => {
    if (selected.some((s) => s.exercise.id === ex.id)) return;
    setSelected((prev) => [
      ...prev,
      { exercise: ex, targetSets: 3, targetReps: '8-12', restSeconds: 90 },
    ]);
  };

  const removeExercise = (id: string) => {
    setSelected((prev) => prev.filter((s) => s.exercise.id !== id));
  };

  const adjustSets = (id: string, delta: number) => {
    setSelected((prev) =>
      prev.map((s) =>
        s.exercise.id === id
          ? { ...s, targetSets: Math.max(1, Math.min(10, s.targetSets + delta)) }
          : s
      )
    );
  };

  const adjustRest = (id: string, deltaSec: number) => {
    setSelected((prev) =>
      prev.map((s) =>
        s.exercise.id === id
          ? { ...s, restSeconds: Math.max(15, Math.min(600, s.restSeconds + deltaSec)) }
          : s
      )
    );
  };

  const updateReps = (id: string, reps: string) => {
    setSelected((prev) =>
      prev.map((s) => (s.exercise.id === id ? { ...s, targetReps: reps } : s))
    );
  };

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert('Missing Name', 'Please enter a routine name.');
      return;
    }
    if (selected.length === 0) {
      Alert.alert('No Exercises', 'Add at least one exercise to your routine.');
      return;
    }

    const payload = {
      name,
      description,
      items: selected.map((s) => ({
        exerciseId: s.exercise.id,
        targetSets: s.targetSets,
        targetReps: s.targetReps.trim() || '8-12',
        restSeconds: s.restSeconds,
      })),
    };

    if (editId) {
      await updateRoutine(editId, payload);
    } else {
      await createCustomRoutine(payload);
    }

    router.back();
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: 40 }}>
      <Text style={styles.label}>Routine Name</Text>
      <TextInput
        style={styles.input}
        placeholder="e.g., Upper Body Hypertrophy"
        placeholderTextColor="#6B7280"
        value={name}
        onChangeText={setName}
      />

      <Text style={styles.label}>Description (Optional)</Text>
      <TextInput
        style={styles.input}
        placeholder="e.g., Focus on incline press and rows"
        placeholderTextColor="#6B7280"
        value={description}
        onChangeText={setDescription}
      />

      {selected.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.label}>Selected Exercises ({selected.length})</Text>
          {selected.map((item) => (
            <View key={item.exercise.id} style={styles.selectedCard}>
              <View style={styles.selectedHeader}>
                <Text style={styles.selectedName}>{item.exercise.name}</Text>
                <Pressable onPress={() => removeExercise(item.exercise.id)}>
                  <Text style={styles.removeText}>Remove</Text>
                </Pressable>
              </View>
              <View style={styles.controlsRow}>
                <View style={styles.stepper}>
                  <Text style={styles.ctrlLabel}>Sets</Text>
                  <Pressable style={styles.stepBtn} onPress={() => adjustSets(item.exercise.id, -1)}>
                    <Text style={styles.stepText}>-</Text>
                  </Pressable>
                  <Text style={styles.ctrlVal}>{item.targetSets}</Text>
                  <Pressable style={styles.stepBtn} onPress={() => adjustSets(item.exercise.id, 1)}>
                    <Text style={styles.stepText}>+</Text>
                  </Pressable>
                </View>

                <View style={styles.stepper}>
                  <Text style={styles.ctrlLabel}>Reps</Text>
                  <TextInput
                    style={styles.repsInput}
                    value={item.targetReps}
                    onChangeText={(val) => updateReps(item.exercise.id, val)}
                  />
                </View>

                <View style={styles.stepper}>
                  <Text style={styles.ctrlLabel}>Rest</Text>
                  <Pressable style={styles.stepBtn} onPress={() => adjustRest(item.exercise.id, -15)}>
                    <Text style={styles.stepText}>-</Text>
                  </Pressable>
                  <Text style={styles.ctrlVal}>
                    {formatRest(item.restSeconds, settings.restUnit)}
                  </Text>
                  <Pressable style={styles.stepBtn} onPress={() => adjustRest(item.exercise.id, 15)}>
                    <Text style={styles.stepText}>+</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          ))}
        </View>
      )}

      <Pressable style={styles.saveBtn} onPress={handleSave}>
        <Text style={styles.saveBtnText}>{editId ? 'Save Changes' : 'Save Routine'}</Text>
      </Pressable>

      <Text style={styles.label}>Add Exercises</Text>
      <TextInput
        style={styles.input}
        placeholder="Search exercises..."
        placeholderTextColor="#6B7280"
        value={search}
        onChangeText={setSearch}
      />

      <FlatList
        data={filteredCatalog}
        scrollEnabled={false}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => {
          const isAdded = selected.some((s) => s.exercise.id === item.id);
          return (
            <Pressable
              style={[styles.pickRow, isAdded && styles.pickRowAdded]}
              onPress={() => addExercise(item)}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.pickName}>{item.name}</Text>
                <Text style={styles.pickMeta}>
                  {item.muscleGroup} · {item.equipment}
                </Text>
              </View>
              <Text style={styles.addHint}>{isAdded ? 'Added' : '+ Add'}</Text>
            </Pressable>
          );
        }}
      />
    </ScrollView>
  );
}

function createStyles(theme: ThemePalette) {
  return StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: theme.bg },
  label: { color: theme.textSecondary, fontSize: 13, fontWeight: '600', marginTop: 14, marginBottom: 6 },
  input: {
    backgroundColor: theme.card,
    borderColor: theme.border,
    borderWidth: 1,
    borderRadius: 10,
    color: theme.text,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  section: { marginTop: 8 },
  selectedCard: {
    backgroundColor: theme.card,
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: theme.border,
  },
  selectedHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  selectedName: { color: theme.text, fontSize: 15, fontWeight: '600', flex: 1 },
  removeText: { color: theme.danger, fontSize: 12, fontWeight: '600' },
  controlsRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginTop: 10, gap: 10 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  ctrlLabel: { color: theme.textMuted, fontSize: 12 },
  stepBtn: {
    backgroundColor: theme.cardAlt,
    width: 26,
    height: 26,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepText: { color: theme.text, fontSize: 14, fontWeight: '700' },
  ctrlVal: { color: theme.text, fontSize: 12, fontWeight: '600', minWidth: 32, textAlign: 'center' },
  repsInput: {
    backgroundColor: theme.bg,
    borderColor: theme.border,
    borderWidth: 1,
    borderRadius: 6,
    color: theme.text,
    paddingHorizontal: 8,
    paddingVertical: 4,
    minWidth: 52,
    textAlign: 'center',
    fontSize: 12,
  },
  saveBtn: {
    backgroundColor: theme.success,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 18,
  },
  saveBtnText: { color: theme.successText, fontSize: 16, fontWeight: '700' },
  pickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.card,
    padding: 12,
    borderRadius: 10,
    marginTop: 8,
    borderWidth: 1,
    borderColor: theme.border,
  },
  pickRowAdded: { borderColor: theme.success },
  pickName: { color: theme.text, fontSize: 14, fontWeight: '600' },
  pickMeta: { color: theme.textMuted, fontSize: 12, marginTop: 2 },
  addHint: { color: theme.primarySoftText, fontSize: 13, fontWeight: '600' },
  });
}
