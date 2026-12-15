import { ThemePalette } from '../../src/theme/palettes';
import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  Vibration,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSettings } from '../../src/context/SettingsContext';
import {
  getBest1RMMap,
  getExercises,
  getLastSetsMap,
  getRoutineWithExercises,
  saveWorkoutSession,
} from '../../src/db/database';
import { Exercise, LoggedSet } from '../../src/types/workout';
import {
  calculatePlatesPerSide,
  estimate1RM,
  formatDuration,
  formatRest,
  formatWeight,
  fromDisplayWeight,
  toDisplayWeight,
} from '../../src/utils/units';

function formatInstructionSteps(raw: string): string[] {
  const cleaned = raw.trim();
  if (!cleaned) return [];
  const byLine = cleaned
    .split(/\r?\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (byLine.length > 1) return byLine;
  const bySentence = cleaned
    .split(/(?<=[.!?])\s+(?=[A-Z0-9])/)
    .map((s) => s.trim())
    .filter(Boolean);
  return bySentence.length > 0 ? bySentence : [cleaned];
}

interface SetRowState {
  id: string;
  weight: string;
  reps: string;
  prevLabel: string;
  completed: boolean;
}

interface ExerciseBlock {
  exerciseId: string;
  exerciseName: string;
  restSeconds: number;
  sets: SetRowState[];
}

export default function ActiveWorkoutScreen() {
  const { routineId } = useLocalSearchParams<{ routineId: string }>();
  const router = useRouter();
  const { settings, theme } = useSettings();
  const styles = useMemo(() => createStyles(theme), [theme]);

  const defaultWeight = settings.weightUnit === 'lbs' ? '45' : '20';
  const [routineName, setRoutineName] = useState('Quick Workout');
  const [blocks, setBlocks] = useState<ExerciseBlock[]>([]);
  const [catalog, setCatalog] = useState<Exercise[]>([]);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [restRemaining, setRestRemaining] = useState(0);
  const [startedAt] = useState(() => new Date().toISOString());

  // Exercise Picker Modal (Add or Swap)
  const [pickerVisible, setPickerVisible] = useState(false);
  const [swapBlockIdx, setSwapBlockIdx] = useState<number | null>(null);
  const [pickerSearch, setPickerSearch] = useState('');

  // Inline Exercise Guide expand/collapse state
  const [expandedGuides, setExpandedGuides] = useState<Record<string, boolean>>({});
  const [failedImgUrls, setFailedImgUrls] = useState<Record<string, boolean>>({});

  // Plate Calculator Modal
  const [plateModalVisible, setPlateModalVisible] = useState(false);
  const [plateWeightInput, setPlateWeightInput] = useState(
    settings.weightUnit === 'lbs' ? '135' : '60'
  );

  useEffect(() => {
    const timer = setInterval(() => {
      setElapsedSec((prev) => prev + 1);
      setRestRemaining((prev) => {
        if (prev === 1 && settings.vibrateOnRestEnd) {
          Vibration.vibrate(400);
        }
        return prev > 0 ? prev - 1 : 0;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [settings.vibrateOnRestEnd]);

  useEffect(() => {
    async function load() {
      const all = await getExercises();
      setCatalog(all);

      if (routineId && routineId !== 'empty') {
        const routine = await getRoutineWithExercises(routineId);
        if (routine) {
          setRoutineName(routine.name);
          const exIds = (routine.exercises ?? []).map((e) => e.exerciseId);
          const lastMap = await getLastSetsMap(exIds);

          setBlocks(
            (routine.exercises ?? []).map((ex) => {
              const prevSets = lastMap[ex.exerciseId] ?? [];
              return {
                exerciseId: ex.exerciseId,
                exerciseName: ex.exerciseName,
                restSeconds: ex.restSeconds || 90,
                sets: Array.from({ length: ex.targetSets }, (_, i) => {
                  const prev = prevSets[i];
                  const prevW = prev ? toDisplayWeight(prev.weightKg, settings.weightUnit) : null;
                  return {
                    id: `${ex.exerciseId}_${i}_${Date.now()}`,
                    weight: prevW !== null ? String(prevW) : defaultWeight,
                    reps: prev ? String(prev.reps) : '10',
                    prevLabel: prev ? `${prevW} × ${prev.reps}` : '—',
                    completed: false,
                  };
                }),
              };
            })
          );
          return;
        }
      }

      // Quick Workout starts empty so the user can pick their own exercises
      setRoutineName('Quick Workout');
      setBlocks([]);
    }
    load().catch(console.error);
  }, [routineId, defaultWeight, settings.weightUnit]);

  const catalogById = useMemo(() => new Map(catalog.map((e) => [e.id, e])), [catalog]);

  const getExerciseInfo = (exerciseId: string, fallbackName: string): Exercise | undefined =>
    catalogById.get(exerciseId) ??
    catalog.find((e) => e.name.toLowerCase().trim() === fallbackName.toLowerCase().trim());

  const toggleGuide = (blockKey: string) => {
    setExpandedGuides((prev) => ({ ...prev, [blockKey]: !prev[blockKey] }));
  };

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

  const plateBreakdown = useMemo(() => {
    const val = parseFloat(plateWeightInput) || 0;
    return calculatePlatesPerSide(val, settings.weightUnit, {
      barbellWeightMode: settings.barbellWeightMode,
      includeMicroplates: settings.includeMicroplates,
    });
  }, [
    plateWeightInput,
    settings.weightUnit,
    settings.barbellWeightMode,
    settings.includeMicroplates,
  ]);

  const openPickerForAdd = () => {
    setSwapBlockIdx(null);
    setPickerSearch('');
    setPickerVisible(true);
  };

  const openPickerForSwap = (bIdx: number) => {
    setSwapBlockIdx(bIdx);
    setPickerSearch('');
    setPickerVisible(true);
  };

  const handleSelectExercise = async (ex: Exercise) => {
    const lastMap = await getLastSetsMap([ex.id]);
    const prevSets = lastMap[ex.id] ?? [];

    setBlocks((prev) => {
      if (swapBlockIdx !== null && prev[swapBlockIdx]) {
        const targetCount = prev[swapBlockIdx].sets.length;
        const newBlock: ExerciseBlock = {
          exerciseId: ex.id,
          exerciseName: ex.name,
          restSeconds: prev[swapBlockIdx].restSeconds,
          sets: Array.from({ length: targetCount }, (_, i) => {
            const p = prevSets[i];
            const pw = p ? toDisplayWeight(p.weightKg, settings.weightUnit) : null;
            return {
              id: `${ex.id}_${i}_${Date.now()}`,
              weight: pw !== null ? String(pw) : defaultWeight,
              reps: p ? String(p.reps) : '10',
              prevLabel: p ? `${pw} × ${p.reps}` : '—',
              completed: false,
            };
          }),
        };
        return prev.map((b, idx) => (idx === swapBlockIdx ? newBlock : b));
      }

      const firstPrev = prevSets[0];
      const firstW = firstPrev ? toDisplayWeight(firstPrev.weightKg, settings.weightUnit) : null;
      return [
        ...prev,
        {
          exerciseId: ex.id,
          exerciseName: ex.name,
          restSeconds: settings.defaultRestSeconds,
          sets: [
            {
              id: `${ex.id}_0_${Date.now()}`,
              weight: firstW !== null ? String(firstW) : defaultWeight,
              reps: firstPrev ? String(firstPrev.reps) : '10',
              prevLabel: firstPrev ? `${firstW} × ${firstPrev.reps}` : '—',
              completed: false,
            },
          ],
        },
      ];
    });

    setPickerVisible(false);
  };

  const toggleSet = (blockIdx: number, setIdx: number) => {
    setBlocks((prev) =>
      prev.map((b, bI) =>
        bI !== blockIdx
          ? b
          : {
              ...b,
              sets: b.sets.map((s, sI) => {
                if (sI !== setIdx) return s;
                const next = !s.completed;
                if (next && settings.autoStartRest) setRestRemaining(b.restSeconds || settings.defaultRestSeconds);
                return { ...s, completed: next };
              }),
            }
      )
    );
  };

  const updateField = (blockIdx: number, setIdx: number, field: 'weight' | 'reps', val: string) => {
    setBlocks((prev) =>
      prev.map((b, bI) =>
        bI !== blockIdx
          ? b
          : {
              ...b,
              sets: b.sets.map((s, sI) => (sI === setIdx ? { ...s, [field]: val } : s)),
            }
      )
    );
  };

  const addSet = (blockIdx: number) => {
    setBlocks((prev) =>
      prev.map((b, bI) =>
        bI !== blockIdx
          ? b
          : {
              ...b,
              sets: [
                ...b.sets,
                {
                  id: `${b.exerciseId}_${b.sets.length}_${Date.now()}`,
                  weight: b.sets[b.sets.length - 1]?.weight ?? defaultWeight,
                  reps: b.sets[b.sets.length - 1]?.reps ?? '10',
                  prevLabel: '—',
                  completed: false,
                },
              ],
            }
      )
    );
  };

  const moveBlock = (blockIdx: number, direction: -1 | 1) => {
    const targetIdx = blockIdx + direction;
    setBlocks((prev) => {
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const next = [...prev];
      const temp = next[blockIdx];
      next[blockIdx] = next[targetIdx];
      next[targetIdx] = temp;
      return next;
    });
  };

  const removeBlock = (blockIdx: number) => {
    const target = blocks[blockIdx];
    if (!target) return;
    const hasCompleted = target.sets.some((s) => s.completed);
    if (!hasCompleted) {
      setBlocks((prev) => prev.filter((_, idx) => idx !== blockIdx));
      return;
    }
    Alert.alert(
      'Remove Exercise',
      `Remove "${target.exerciseName}" from this workout? Completed sets for it won't be saved.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => setBlocks((prev) => prev.filter((_, idx) => idx !== blockIdx)),
        },
      ]
    );
  };

  const handleFinish = async () => {
    const logged: LoggedSet[] = [];
    let totalVolumeKg = 0;
    const sessionBest1RM: Record<string, { name: string; best: number }> = {};

    blocks.forEach((b) => {
      b.sets.forEach((s, idx) => {
        if (!s.completed) return;
        const enteredWeight = parseFloat(s.weight) || 0;
        const weightKg = fromDisplayWeight(enteredWeight, settings.weightUnit);
        const r = parseInt(s.reps, 10) || 0;
        totalVolumeKg += weightKg * r;

        const est = estimate1RM(weightKg, r);
        if (!sessionBest1RM[b.exerciseId] || est > sessionBest1RM[b.exerciseId].best) {
          sessionBest1RM[b.exerciseId] = { name: b.exerciseName, best: est };
        }

        logged.push({
          id: s.id,
          exerciseId: b.exerciseId,
          exerciseName: b.exerciseName,
          setNumber: idx + 1,
          weightKg,
          reps: r,
          completed: true,
        });
      });
    });

    if (logged.length === 0) {
      Alert.alert('No Completed Sets', 'Check off at least one set before finishing.');
      return;
    }

    const oldBestMap = await getBest1RMMap(Object.keys(sessionBest1RM));
    const prs: string[] = [];
    for (const [exId, info] of Object.entries(sessionBest1RM)) {
      if (info.best > 0 && info.best > (oldBestMap[exId] ?? 0)) {
        prs.push(`${info.name}: ${formatWeight(info.best, settings.weightUnit)} est. 1RM`);
      }
    }

    await saveWorkoutSession({
      routineId: routineId && routineId !== 'empty' ? routineId : null,
      routineName,
      startedAt,
      finishedAt: new Date().toISOString(),
      durationSeconds: elapsedSec,
      totalVolumeKg,
      totalSets: logged.length,
      sets: logged,
    });

    if (prs.length > 0) {
      Alert.alert(
        'New Personal Records!',
        prs.join('\n'),
        [{ text: 'Awesome', onPress: () => router.back() }]
      );
    } else {
      router.back();
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.topBar}>
        <View style={{ flex: 1 }}>
          <Text style={styles.title} numberOfLines={1}>{routineName}</Text>
          <Text style={styles.timer}>
            Elapsed: {formatDuration(elapsedSec, settings.durationUnit)}
          </Text>
        </View>
        <Pressable style={styles.addTopBtn} onPress={openPickerForAdd}>
          <Text style={styles.addTopBtnText}>+ Exercise</Text>
        </Pressable>
        <Pressable
          style={styles.platesBtn}
          onPress={() => setPlateModalVisible(true)}
        >
          <Text style={styles.platesBtnText}>Plates</Text>
        </Pressable>
        <Pressable style={styles.finishBtn} onPress={handleFinish}>
          <Text style={styles.finishBtnText}>Finish</Text>
        </Pressable>
      </View>

      {restRemaining > 0 && (
        <View style={styles.restBanner}>
          <Text style={styles.restText}>
            Rest Timer: {formatRest(restRemaining, settings.restUnit)}
          </Text>
          <Pressable onPress={() => setRestRemaining(0)}>
            <Text style={styles.skipText}>Skip</Text>
          </Pressable>
        </View>
      )}

      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        {blocks.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyTitle}>No exercises added yet</Text>
            <Text style={styles.emptySub}>
              Tap below to pick exercises from your library and start logging sets.
            </Text>
            <Pressable style={styles.emptyAddBtn} onPress={openPickerForAdd}>
              <Text style={styles.emptyAddText}>+ Add First Exercise</Text>
            </Pressable>
          </View>
        ) : (
          <>
            {blocks.map((block, bIdx) => {
              const blockKey = block.sets[0]?.id ?? `${block.exerciseId}_${bIdx}`;
              const isGuideOpen = Boolean(expandedGuides[blockKey]);
              const exInfo = isGuideOpen ? getExerciseInfo(block.exerciseId, block.exerciseName) : undefined;
              const validImgs =
                exInfo?.images?.filter((u) => !failedImgUrls[u]).slice(0, 2) ?? [];

              return (
              <View key={blockKey} style={styles.block}>
                <View style={styles.blockHeader}>
                  <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={styles.exTitle} numberOfLines={2}>
                      {block.exerciseName}
                    </Text>
                    <Pressable
                      style={[styles.guideBtn, isGuideOpen && styles.guideBtnActive]}
                      onPress={() => toggleGuide(blockKey)}
                    >
                      <Text style={[styles.guideBtnText, isGuideOpen && styles.guideBtnTextActive]}>
                        {isGuideOpen ? 'Hide' : 'Guide'}
                      </Text>
                    </Pressable>
                  </View>
                  <View style={styles.blockActions}>
                    <Pressable
                      style={[styles.orderBtn, bIdx === 0 && styles.orderBtnDisabled]}
                      disabled={bIdx === 0}
                      onPress={() => moveBlock(bIdx, -1)}
                    >
                      <Text style={styles.orderBtnText}>↑</Text>
                    </Pressable>
                    <Pressable
                      style={[styles.orderBtn, bIdx === blocks.length - 1 && styles.orderBtnDisabled]}
                      disabled={bIdx === blocks.length - 1}
                      onPress={() => moveBlock(bIdx, 1)}
                    >
                      <Text style={styles.orderBtnText}>↓</Text>
                    </Pressable>
                    <Pressable style={styles.swapBtn} onPress={() => openPickerForSwap(bIdx)}>
                      <Text style={styles.swapText}>Swap</Text>
                    </Pressable>
                    <Pressable style={styles.removeExBtn} onPress={() => removeBlock(bIdx)}>
                      <Text style={styles.removeExText}>✕</Text>
                    </Pressable>
                  </View>
                </View>

                {isGuideOpen && (
                  <ScrollView
                    style={styles.inlineGuideBox}
                    contentContainerStyle={{ paddingBottom: 10 }}
                    nestedScrollEnabled
                    showsVerticalScrollIndicator
                  >
                    {exInfo ? (
                      <>
                        <Text style={styles.guideMeta}>
                          {exInfo.primaryMuscle || exInfo.muscleGroup} · {exInfo.equipment}
                        </Text>
                        {validImgs.length > 0 && (
                          <View style={styles.guideGalleryRow}>
                            {validImgs.map((uri, idx) => (
                              <View key={uri} style={styles.guideGalleryCard}>
                                <Image
                                  source={{ uri }}
                                  style={styles.guideImg}
                                  resizeMode="cover"
                                  onError={() =>
                                    setFailedImgUrls((prev) => ({ ...prev, [uri]: true }))
                                  }
                                />
                                <Text style={styles.guideImgCaption}>
                                  {idx === 0 ? 'Start' : 'Finish'}
                                </Text>
                              </View>
                            ))}
                          </View>
                        )}
                        <View style={styles.guideStepsList}>
                          {formatInstructionSteps(exInfo.instructions).map((step, sIdx) => {
                            const isTip = /^(tip|caution|note):/i.test(step);
                            return (
                              <View
                                key={sIdx}
                                style={[styles.guideStepRow, isTip && styles.guideTipRow]}
                              >
                                <Text style={[styles.guideStepNum, isTip && styles.guideTipNum]}>
                                  {isTip ? '★' : `${sIdx + 1}.`}
                                </Text>
                                <Text style={[styles.guideStepText, isTip && styles.guideTipText]}>
                                  {step}
                                </Text>
                              </View>
                            );
                          })}
                        </View>
                      </>
                    ) : (
                      <Text style={styles.guideMeta}>
                        No instructions found in the local library for this exercise.
                      </Text>
                    )}
                  </ScrollView>
                )}
                <View style={styles.setHeader}>
                  <Text style={[styles.colHeader, { width: 28 }]}>Set</Text>
                  <Text style={[styles.colHeader, { width: 68 }]}>Prev</Text>
                  <Text style={[styles.colHeader, { flex: 1, textAlign: 'center' }]}>
                    {settings.weightUnit}
                  </Text>
                  <Text style={[styles.colHeader, { flex: 1, textAlign: 'center' }]}>Reps</Text>
                  <Text style={[styles.colHeader, { width: 48, textAlign: 'center' }]}>Done</Text>
                </View>

                {block.sets.map((s, sIdx) => (
                  <View key={s.id} style={styles.setRow}>
                    <Text style={[styles.setNum, { width: 28 }]}>{sIdx + 1}</Text>
                    <Text style={[styles.prevText, { width: 68 }]} numberOfLines={1}>
                      {s.prevLabel}
                    </Text>
                    <TextInput
                      style={styles.numInput}
                      keyboardType="numeric"
                      value={s.weight}
                      onChangeText={(val) => updateField(bIdx, sIdx, 'weight', val)}
                    />
                    <TextInput
                      style={styles.numInput}
                      keyboardType="numeric"
                      value={s.reps}
                      onChangeText={(val) => updateField(bIdx, sIdx, 'reps', val)}
                    />
                    <Pressable
                      style={[styles.checkBtn, s.completed && styles.checkBtnDone]}
                      onPress={() => toggleSet(bIdx, sIdx)}
                    >
                      <Text style={styles.checkText}>{s.completed ? 'OK' : '-'}</Text>
                    </Pressable>
                  </View>
                ))}

                <Pressable style={styles.addSetBtn} onPress={() => addSet(bIdx)}>
                  <Text style={styles.addSetText}>+ Add Set</Text>
                </Pressable>
              </View>
              );
            })}

            <Pressable style={styles.addExBtn} onPress={openPickerForAdd}>
              <Text style={styles.addExText}>+ Add Exercise</Text>
            </Pressable>
          </>
        )}
      </ScrollView>

      {/* Add / Swap Exercise Modal */}
      <Modal visible={pickerVisible} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {swapBlockIdx !== null ? 'Swap Exercise' : 'Add Exercise'}
              </Text>
              <Pressable onPress={() => setPickerVisible(false)}>
                <Text style={styles.closeText}>Close</Text>
              </Pressable>
            </View>
            <TextInput
              style={styles.searchInput}
              placeholder="Search exercises..."
              placeholderTextColor="#6B7280"
              value={pickerSearch}
              onChangeText={setPickerSearch}
            />
            <FlatList
              data={filteredCatalog}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => (
                <Pressable
                  style={styles.pickerRow}
                  onPress={() => handleSelectExercise(item)}
                >
                  <Text style={styles.pickerName}>{item.name}</Text>
                  <Text style={styles.pickerMeta}>
                    {item.muscleGroup} · {item.equipment}
                  </Text>
                </Pressable>
              )}
            />
          </View>
        </View>
      </Modal>

      {/* Barbell Plate Calculator Modal */}
      <Modal visible={plateModalVisible} animationType="fade" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.plateCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Barbell Plate Calculator</Text>
              <Pressable onPress={() => setPlateModalVisible(false)}>
                <Text style={styles.closeText}>Close</Text>
              </Pressable>
            </View>
            <Text style={styles.plateSub}>
              Target total weight ({settings.weightUnit}) — assumes {plateBreakdown.barWeight}{' '}
              {settings.weightUnit} bar:
            </Text>
            <TextInput
              style={styles.searchInput}
              keyboardType="numeric"
              value={plateWeightInput}
              onChangeText={setPlateWeightInput}
            />
            <Text style={styles.plateSideHeading}>Load on EACH side:</Text>
            {plateBreakdown.perSide.length === 0 ? (
              <Text style={styles.plateEmpty}>Just the bar (no plates needed).</Text>
            ) : (
              plateBreakdown.perSide.map((p) => (
                <Text key={p.plate} style={styles.plateLine}>
                  • {p.count} × {p.plate} {settings.weightUnit}
                </Text>
              ))
            )}
            {plateBreakdown.remainder > 0 && (
              <Text style={styles.plateWarn}>
                Remaining {plateBreakdown.remainder} {settings.weightUnit} per side not matched by standard plates.
              </Text>
            )}
          </View>
        </View>
      </Modal>

    </View>
  );
}

function createStyles(theme: ThemePalette) {
  return StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: theme.bg },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    gap: 6,
  },
  title: { color: theme.text, fontSize: 17, fontWeight: '700' },
  timer: { color: theme.textMuted, fontSize: 12, marginTop: 2 },
  addTopBtn: {
    backgroundColor: theme.primary,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 10,
  },
  addTopBtnText: { color: '#FFFFFF', fontWeight: '600', fontSize: 12 },
  platesBtn: {
    backgroundColor: theme.cardAlt,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 10,
  },
  platesBtnText: { color: theme.primarySoftText, fontWeight: '600', fontSize: 12 },
  finishBtn: {
    backgroundColor: theme.success,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 10,
  },
  finishBtnText: { color: theme.successText, fontWeight: '700', fontSize: 13 },
  restBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#1E3A8A',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    marginBottom: 12,
  },
  restText: { color: '#DBEAFE', fontWeight: '600' },
  skipText: { color: theme.primarySoftText, fontWeight: '700' },
  emptyBox: {
    backgroundColor: theme.card,
    borderRadius: 14,
    padding: 24,
    marginTop: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.border,
  },
  emptyTitle: { color: theme.text, fontSize: 17, fontWeight: '700' },
  emptySub: { color: theme.textMuted, fontSize: 14, textAlign: 'center', marginTop: 6, lineHeight: 20 },
  emptyAddBtn: {
    backgroundColor: theme.primary,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 10,
    marginTop: 16,
  },
  emptyAddText: { color: '#FFFFFF', fontWeight: '600', fontSize: 15 },
  block: {
    backgroundColor: theme.card,
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: theme.border,
  },
  blockHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  exTitle: { color: theme.primarySoftText, fontSize: 16, fontWeight: '600', flex: 1 },
  blockActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  orderBtn: {
    width: 28,
    height: 28,
    borderRadius: 7,
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  orderBtnDisabled: { opacity: 0.3 },
  orderBtnText: { color: theme.textSecondary, fontSize: 14, fontWeight: '700' },
  swapBtn: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 7,
    backgroundColor: theme.cardAlt,
    borderWidth: 1,
    borderColor: theme.border,
  },
  removeExBtn: {
    width: 28,
    height: 28,
    borderRadius: 7,
    backgroundColor: theme.dangerBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  removeExText: { color: theme.danger, fontSize: 13, fontWeight: '700' },
  guideBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: theme.cardAlt,
    borderWidth: 1,
    borderColor: theme.primary,
  },
  guideBtnActive: {
    backgroundColor: theme.primaryDark,
  },
  guideBtnText: { color: theme.primarySoftText, fontSize: 11, fontWeight: '700' },
  guideBtnTextActive: { color: theme.primaryText },
  inlineGuideBox: {
    backgroundColor: theme.bg,
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: theme.border,
    maxHeight: 230,
  },
  guideMeta: { color: theme.textMuted, fontSize: 12, marginTop: 2 },
  guideGalleryRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  guideGalleryCard: { flex: 1, alignItems: 'center' },
  guideImg: {
    width: '100%',
    height: 130,
    borderRadius: 10,
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.border,
  },
  guideImgCaption: { color: theme.textMuted, fontSize: 11, marginTop: 4 },
  guideStepsList: { gap: 8 },
  guideStepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  guideStepNum: { color: theme.primarySoftText, fontSize: 13, fontWeight: '700', width: 20 },
  guideStepText: { color: theme.textSecondary, fontSize: 13, lineHeight: 19, flex: 1 },
  guideTipRow: {
    backgroundColor: theme.cardAlt,
    borderRadius: 8,
    padding: 8,
    borderWidth: 1,
    borderColor: theme.border,
  },
  guideTipNum: { color: theme.success },
  guideTipText: { color: theme.text, fontWeight: '500' },
  swapText: { color: '#FBBF24', fontSize: 13, fontWeight: '600' },
  setHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 6, gap: 6 },
  colHeader: { color: theme.textMuted, fontSize: 12, fontWeight: '600' },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  setNum: { color: theme.textSecondary, fontSize: 14, fontWeight: '600' },
  prevText: { color: theme.textMuted, fontSize: 12 },
  numInput: {
    flex: 1,
    backgroundColor: theme.bg,
    borderColor: theme.border,
    borderWidth: 1,
    borderRadius: 8,
    color: theme.text,
    paddingVertical: 8,
    paddingHorizontal: 6,
    textAlign: 'center',
  },
  checkBtn: {
    width: 48,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#1F2937',
    alignItems: 'center',
  },
  checkBtnDone: { backgroundColor: theme.success },
  checkText: { color: theme.text, fontWeight: '700', fontSize: 12 },
  addSetBtn: { marginTop: 4, paddingVertical: 8, alignItems: 'center' },
  addSetText: { color: theme.primarySoftText, fontWeight: '600', fontSize: 13 },
  addExBtn: {
    backgroundColor: theme.cardAlt,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.border,
    marginTop: 4,
  },
  addExText: { color: theme.primarySoftText, fontSize: 15, fontWeight: '600' },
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
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  pickerName: { color: theme.text, fontSize: 15, fontWeight: '600' },
  pickerMeta: { color: theme.textMuted, fontSize: 12, marginTop: 2 },
  plateCard: {
    backgroundColor: theme.card,
    margin: 20,
    marginBottom: 120,
    borderRadius: 16,
    padding: 18,
    borderWidth: 1,
    borderColor: theme.border,
  },
  plateSub: { color: theme.textMuted, fontSize: 13, marginBottom: 10 },
  plateSideHeading: { color: theme.text, fontSize: 14, fontWeight: '600', marginTop: 6, marginBottom: 6 },
  plateEmpty: { color: theme.textMuted, fontSize: 13 },
  plateLine: { color: theme.primarySoftText, fontSize: 15, fontWeight: '600', marginTop: 4 },
  plateWarn: { color: '#FBBF24', fontSize: 12, marginTop: 8 },
  });
}
