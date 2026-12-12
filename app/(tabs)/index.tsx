import { useSettings } from '../../src/context/SettingsContext';
import { ThemePalette } from '../../src/theme/palettes';
import { useCallback, useState, useMemo } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { deleteRoutine, getRoutines } from '../../src/db/database';
import { Routine } from '../../src/types/workout';

export default function WorkoutsScreen() {
  const { theme } = useSettings();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const router = useRouter();
  const [routines, setRoutines] = useState<Routine[]>([]);

  const load = useCallback(() => {
    getRoutines().then(setRoutines).catch(console.error);
  }, []);

  useFocusEffect(load);

  const handleDelete = (routine: Routine) => {
    Alert.alert('Delete Routine', `Remove "${routine.name}" from your device?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await deleteRoutine(routine.id);
          load();
        },
      },
    ]);
  };

  return (
    <View style={styles.container}>
      <View style={styles.actionRow}>
        <Pressable
          style={styles.quickStartBtn}
          onPress={() => router.push('/workout/empty')}
        >
          <Text style={styles.quickStartText}>+ Quick Workout</Text>
        </Pressable>
        <Pressable
          style={styles.newRoutineBtn}
          onPress={() => router.push('/routine/create')}
        >
          <Text style={styles.newRoutineText}>+ New Routine</Text>
        </Pressable>
      </View>

      <Text style={styles.sectionTitle}>My Routines (Stored Locally)</Text>

      <FlatList
        data={routines}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{ paddingBottom: 32 }}
        ListEmptyComponent={
          <Text style={styles.emptyText}>
            No routines yet. Tap "+ New Routine" or generate one in AI Coach.
          </Text>
        }
        renderItem={({ item }) => (
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>{item.name}</Text>
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{item.source.toUpperCase()}</Text>
              </View>
            </View>
            <Text style={styles.cardDesc}>{item.description}</Text>
            <Text style={styles.exerciseSummary}>
              {(item.exercises ?? []).map((e) => e.exerciseName).join(' · ') || 'No exercises'}
            </Text>
            <View style={styles.cardActions}>
              <Pressable
                style={styles.startBtn}
                onPress={() => router.push(`/workout/${item.id}`)}
              >
                <Text style={styles.startBtnText}>Start</Text>
              </Pressable>
              <Pressable
                style={styles.editBtn}
                onPress={() => router.push(`/routine/create?editId=${item.id}`)}
              >
                <Text style={styles.editBtnText}>Edit</Text>
              </Pressable>
              <Pressable
                style={styles.deleteBtn}
                onPress={() => handleDelete(item)}
              >
                <Text style={styles.deleteBtnText}>Delete</Text>
              </Pressable>
            </View>
          </View>
        )}
      />
    </View>
  );
}

function createStyles(theme: ThemePalette) {
  return StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: theme.bg },
  actionRow: { flexDirection: 'row', gap: 10, marginBottom: 20 },
  quickStartBtn: {
    flex: 1,
    backgroundColor: theme.primary,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  quickStartText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  newRoutineBtn: {
    flex: 1,
    backgroundColor: theme.cardAlt,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.border,
  },
  newRoutineText: { color: theme.primarySoftText, fontSize: 15, fontWeight: '600' },
  sectionTitle: {
    color: theme.textMuted,
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 10,
    textTransform: 'uppercase',
  },
  emptyText: { color: theme.textMuted, fontSize: 14, marginTop: 20, textAlign: 'center' },
  card: {
    backgroundColor: theme.card,
    borderRadius: 14,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: theme.border,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  cardTitle: { color: theme.text, fontSize: 17, fontWeight: '600', flex: 1 },
  badge: { backgroundColor: theme.cardAlt, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  badgeText: { color: theme.primarySoftText, fontSize: 11, fontWeight: '600' },
  cardDesc: { color: theme.textMuted, fontSize: 13, marginTop: 4 },
  exerciseSummary: { color: theme.textSecondary, fontSize: 13, marginTop: 10, lineHeight: 18 },
  cardActions: { flexDirection: 'row', gap: 8, marginTop: 14 },
  startBtn: {
    flex: 1,
    backgroundColor: theme.primary,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  startBtnText: { color: '#FFFFFF', fontWeight: '600', fontSize: 14 },
  editBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: theme.cardAlt,
    justifyContent: 'center',
  },
  editBtnText: { color: theme.primarySoftText, fontWeight: '600', fontSize: 13 },
  deleteBtn: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: theme.dangerBg,
    justifyContent: 'center',
  },
  deleteBtnText: { color: theme.danger, fontWeight: '600', fontSize: 13 },
  });
}
