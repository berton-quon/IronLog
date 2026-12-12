import { ThemePalette } from '../../src/theme/palettes';
import { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useFocusEffect } from 'expo-router';
import { useSettings } from '../../src/context/SettingsContext';
import {
  addTrackedPrExercise,
  ExerciseProgressSummary,
  exportAllDataJson,
  exportHistoryCsv,
  getExerciseProgressSummaries,
  getExercises,
  getWorkoutHistory,
  importBackupJson,
  importHevyCsv,
  removeTrackedPrExercise,
} from '../../src/db/database';
import { Exercise, WorkoutSession } from '../../src/types/workout';
import { formatDuration, formatWeight, toDisplayWeight } from '../../src/utils/units';

export default function HistoryScreen() {
  const { settings, theme } = useSettings();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [tab, setTab] = useState<'logs' | 'progress'>('logs');
  const [sessions, setSessions] = useState<WorkoutSession[]>([]);
  const [progress, setProgress] = useState<ExerciseProgressSummary[]>([]);
  const [catalog, setCatalog] = useState<Exercise[]>([]);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');

  const loadAll = useCallback(() => {
    getWorkoutHistory().then(setSessions).catch(console.error);
    getExerciseProgressSummaries().then(setProgress).catch(console.error);
    getExercises().then(setCatalog).catch(console.error);
  }, []);

  useFocusEffect(loadAll);

  const trackedIds = useMemo(() => new Set(progress.map((p) => p.exerciseId)), [progress]);

  const filteredCatalog = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    const list = q
      ? catalog.filter(
          (e) =>
            e.name.toLowerCase().includes(q) ||
            e.muscleGroup.toLowerCase().includes(q) ||
            e.equipment.toLowerCase().includes(q)
        )
      : catalog;
    return list.slice(0, 60);
  }, [catalog, pickerSearch]);

  const handleAddTracked = async (ex: Exercise) => {
    await addTrackedPrExercise(ex.id);
    setPickerVisible(false);
    setPickerSearch('');
    loadAll();
  };

  const handleRemoveTracked = (item: ExerciseProgressSummary) => {
    Alert.alert(
      'Stop Tracking Exercise',
      `Remove "${item.exerciseName}" from your PR & 1RM Trends list? (Your workout logs remain saved.)`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            await removeTrackedPrExercise(item.exerciseId);
            loadAll();
          },
        },
      ]
    );
  };

  const handleExportJson = async () => {
    try {
      const json = await exportAllDataJson();
      const fileUri = `${FileSystem.cacheDirectory}ironlog-backup-${Date.now()}.json`;
      await FileSystem.writeAsStringAsync(fileUri, json);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(fileUri, { mimeType: 'application/json' });
      } else {
        Alert.alert('Backup Ready', `Saved to ${fileUri}`);
      }
    } catch (err) {
      Alert.alert('Export Failed', 'Could not export local workout data.');
      console.error(err);
    }
  };

  const handleExportCsv = async () => {
    try {
      const csv = await exportHistoryCsv();
      const fileUri = `${FileSystem.cacheDirectory}ironlog-history-${Date.now()}.csv`;
      await FileSystem.writeAsStringAsync(fileUri, csv);
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(fileUri, { mimeType: 'text/csv' });
      } else {
        Alert.alert('CSV Ready', `Saved to ${fileUri}`);
      }
    } catch (err) {
      Alert.alert('Export Failed', 'Could not export CSV.');
      console.error(err);
    }
  };

  const handleImportFile = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['application/json', 'text/csv', 'text/comma-separated-values', '*/*'],
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const file = res.assets[0];
      const content = await FileSystem.readAsStringAsync(file.uri);

      if (file.name.toLowerCase().endsWith('.csv')) {
        const count = await importHevyCsv(content);
        Alert.alert('CSV Imported', `Imported ${count} workouts.`);
      } else {
        const stats = await importBackupJson(content);
        Alert.alert(
          'Backup Restored',
          `Restored ${stats.routines} routines and ${stats.sessions} workouts.`
        );
      }
      loadAll();
    } catch (err) {
      Alert.alert('Import Failed', 'Could not parse the selected JSON backup or CSV.');
      console.error(err);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.ioRow}>
        <Pressable style={styles.ioBtn} onPress={handleExportJson}>
          <Text style={styles.ioBtnText}>Export JSON</Text>
        </Pressable>
        <Pressable style={styles.ioBtn} onPress={handleExportCsv}>
          <Text style={styles.ioBtnText}>Export CSV</Text>
        </Pressable>
        <Pressable style={styles.ioBtn} onPress={handleImportFile}>
          <Text style={styles.ioBtnText}>Import / Restore</Text>
        </Pressable>
      </View>

      <View style={styles.segmentRow}>
        <Pressable
          style={[styles.segmentBtn, tab === 'logs' && styles.segmentActive]}
          onPress={() => setTab('logs')}
        >
          <Text style={[styles.segmentText, tab === 'logs' && styles.segmentTextActive]}>
            Workout Logs
          </Text>
        </Pressable>
        <Pressable
          style={[styles.segmentBtn, tab === 'progress' && styles.segmentActive]}
          onPress={() => setTab('progress')}
        >
          <Text style={[styles.segmentText, tab === 'progress' && styles.segmentTextActive]}>
            PRs &amp; 1RM Trends
          </Text>
        </Pressable>
      </View>

      {tab === 'logs' ? (
        sessions.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle}>No workouts logged yet</Text>
            <Text style={styles.emptySub}>
              Complete a session on the Workouts tab or import a JSON/CSV backup.
            </Text>
          </View>
        ) : (
          <FlatList
            data={sessions}
            keyExtractor={(item) => item.id}
            renderItem={({ item }) => (
              <View style={styles.card}>
                <Text style={styles.title}>{item.routineName}</Text>
                <Text style={styles.meta}>
                  {new Date(item.finishedAt).toLocaleDateString()} ·{' '}
                  {formatDuration(item.durationSeconds, settings.durationUnit)} · {item.totalSets} sets ·{' '}
                  {formatWeight(item.totalVolumeKg, settings.weightUnit)} volume
                </Text>
              </View>
            )}
          />
        )
      ) : (
        <>
          <Pressable
            style={styles.trackAddBtn}
            onPress={() => {
              setPickerSearch('');
              setPickerVisible(true);
            }}
          >
            <Text style={styles.trackAddText}>+ Track Exercise in PRs</Text>
          </Pressable>

          {progress.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyTitle}>No tracked PR exercises</Text>
              <Text style={styles.emptySub}>
                Tap "+ Track Exercise in PRs" above to choose which lifts to follow.
              </Text>
            </View>
          ) : (
            <FlatList
              data={progress}
              keyExtractor={(item) => item.exerciseId}
              renderItem={({ item }) => {
                const maxBar = Math.max(...item.sessionPoints.map((p) => p.est1RMKg), 1);
                return (
                  <View style={styles.card}>
                    <View style={styles.prHeader}>
                      <Text style={styles.title}>{item.exerciseName}</Text>
                      <Pressable onPress={() => handleRemoveTracked(item)}>
                        <Text style={styles.removePrText}>Remove</Text>
                      </Pressable>
                    </View>
                    {item.sessionPoints.length === 0 ? (
                      <Text style={styles.meta}>No sets logged yet — log a workout to see your trend.</Text>
                    ) : (
                      <>
                        <Text style={styles.meta}>
                          Best Set: {formatWeight(item.bestWeightKg, settings.weightUnit)} · Best Est. 1RM:{' '}
                          {formatWeight(item.best1RMKg, settings.weightUnit)}
                        </Text>
                        <View style={styles.barChart}>
                          {item.sessionPoints.map((pt, idx) => {
                            const heightPct = Math.max(20, Math.round((pt.est1RMKg / maxBar) * 100));
                            const val = Math.round(toDisplayWeight(pt.est1RMKg, settings.weightUnit));
                            const d = new Date(pt.date);
                            const dateStr = `${d.getMonth() + 1}/${d.getDate()}`;
                            return (
                              <View key={idx} style={styles.barCol}>
                                <Text style={styles.barVal}>{val}</Text>
                                <View style={styles.barTrack}>
                                  <View style={[styles.barFill, { height: `${heightPct}%` }]} />
                                </View>
                                <Text style={styles.barDate}>{dateStr}</Text>
                              </View>
                            );
                          })}
                        </View>
                      </>
                    )}
                  </View>
                );
              }}
            />
          )}
        </>
      )}

      {/* Pick Exercise to Track in PRs Modal */}
      <Modal visible={pickerVisible} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Track Exercise in PRs</Text>
              <Pressable onPress={() => setPickerVisible(false)}>
                <Text style={styles.closeText}>Close</Text>
              </Pressable>
            </View>
            <TextInput
              style={styles.searchInput}
              placeholder="Search exercises (e.g., Front Squat)..."
              placeholderTextColor="#6B7280"
              value={pickerSearch}
              onChangeText={setPickerSearch}
            />
            <FlatList
              data={filteredCatalog}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => {
                const isTracked = trackedIds.has(item.id);
                return (
                  <Pressable
                    style={styles.pickerRow}
                    onPress={() => !isTracked && handleAddTracked(item)}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.pickerName}>{item.name}</Text>
                      <Text style={styles.pickerMeta}>
                        {item.muscleGroup} · {item.equipment}
                      </Text>
                    </View>
                    <Text style={isTracked ? styles.trackedHint : styles.addHint}>
                      {isTracked ? 'Tracked' : '+ Track'}
                    </Text>
                  </Pressable>
                );
              }}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

function createStyles(theme: ThemePalette) {
  return StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: theme.bg },
  ioRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  ioBtn: {
    flex: 1,
    backgroundColor: theme.cardAlt,
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.border,
  },
  ioBtnText: { color: theme.primarySoftText, fontWeight: '600', fontSize: 12 },
  segmentRow: {
    flexDirection: 'row',
    backgroundColor: theme.card,
    borderRadius: 10,
    padding: 4,
    marginBottom: 14,
  },
  segmentBtn: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center' },
  segmentActive: { backgroundColor: theme.primary },
  segmentText: { color: theme.textMuted, fontWeight: '600', fontSize: 13 },
  segmentTextActive: { color: '#FFFFFF' },
  trackAddBtn: {
    backgroundColor: theme.cardAlt,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.border,
    marginBottom: 12,
  },
  trackAddText: { color: theme.primarySoftText, fontWeight: '600', fontSize: 14 },
  emptyBox: { marginTop: 48, alignItems: 'center', paddingHorizontal: 24 },
  emptyTitle: { color: theme.text, fontSize: 17, fontWeight: '600' },
  emptySub: { color: theme.textMuted, fontSize: 14, textAlign: 'center', marginTop: 6 },
  card: {
    backgroundColor: theme.card,
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: theme.border,
  },
  prHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { color: theme.text, fontSize: 16, fontWeight: '600', flex: 1 },
  removePrText: { color: theme.danger, fontSize: 12, fontWeight: '600' },
  meta: { color: theme.textMuted, fontSize: 13, marginTop: 4 },
  barChart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 12,
    marginTop: 12,
  },
  barCol: { width: 38, alignItems: 'center' },
  barVal: { color: theme.primarySoftText, fontSize: 11, fontWeight: '600', marginBottom: 4 },
  barTrack: {
    width: 28,
    height: 46,
    justifyContent: 'flex-end',
    backgroundColor: theme.bg,
    borderRadius: 4,
    overflow: 'hidden',
  },
  barFill: { backgroundColor: theme.primary, borderRadius: 4, width: '100%' },
  barDate: { color: theme.textMuted, fontSize: 10, marginTop: 4 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    height: '78%',
    backgroundColor: theme.bg,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 16,
  },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  modalTitle: { color: theme.text, fontSize: 18, fontWeight: '700' },
  closeText: { color: theme.primarySoftText, fontSize: 14, fontWeight: '600' },
  searchInput: {
    backgroundColor: theme.card,
    borderColor: theme.border,
    borderWidth: 1,
    borderRadius: 10,
    color: theme.text,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 10,
  },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  pickerName: { color: theme.text, fontSize: 15, fontWeight: '600' },
  pickerMeta: { color: theme.textMuted, fontSize: 12, marginTop: 2 },
  addHint: { color: theme.primarySoftText, fontSize: 13, fontWeight: '600' },
  trackedHint: { color: '#10B981', fontSize: 12, fontWeight: '600' },
  });
}
