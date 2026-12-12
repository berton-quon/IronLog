import { ThemePalette } from '../../src/theme/palettes';
import { useCallback, useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useSettings } from '../../src/context/SettingsContext';
import {
  addBodyWeightLog,
  deleteBodyWeightLog,
  getBodyWeightLogs,
  getCalendarWorkouts,
} from '../../src/db/database';
import { BodyWeightEntry, CalendarWorkoutSummary } from '../../src/types/workout';
import {
  formatDuration,
  formatWeight,
  fromDisplayWeight,
  toDisplayWeight,
} from '../../src/utils/units';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function buildMonthWeeks(year: number, month: number): Array<Array<Date | null>> {
  const firstDay = new Date(year, month, 1);
  const startDow = firstDay.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells: Array<Date | null> = [];
  for (let i = 0; i < startDow; i++) {
    cells.push(null);
  }
  for (let day = 1; day <= daysInMonth; day++) {
    cells.push(new Date(year, month, day));
  }
  while (cells.length % 7 !== 0) {
    cells.push(null);
  }

  const weeks: Array<Array<Date | null>> = [];
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7));
  }
  return weeks;
}

export default function ProfileScreen() {
  const { settings, theme, updateSetting } = useSettings();
  const [bioDraft, setBioDraft] = useState(settings.coachProfileBio);
  const styles = useMemo(() => createStyles(theme), [theme]);
  const today = useMemo(() => new Date(), []);
  const todayKey = useMemo(() => toLocalDateKey(today), [today]);

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedDateKey, setSelectedDateKey] = useState<string>(todayKey);

  const [workouts, setWorkouts] = useState<CalendarWorkoutSummary[]>([]);
  const [weightLogs, setWeightLogs] = useState<BodyWeightEntry[]>([]);
  const [weightInput, setWeightInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [showAllWeights, setShowAllWeights] = useState(false);

  const loadData = useCallback(() => {
    getCalendarWorkouts().then(setWorkouts).catch(console.error);
    getBodyWeightLogs().then(setWeightLogs).catch(console.error);
  }, []);

  useFocusEffect(loadData);

  const handleSaveBio = async () => {
    await updateSetting('coachProfileBio', bioDraft.trim());
    Alert.alert('Profile Saved', 'Your AI Coach will use this profile context for future plans.');
  };

  const workoutsByDay = useMemo(() => {
    const map = new Map<string, CalendarWorkoutSummary[]>();
    for (const w of workouts) {
      const key = toLocalDateKey(new Date(w.finishedAt));
      const existing = map.get(key);
      if (existing) {
        existing.push(w);
      } else {
        map.set(key, [w]);
      }
    }
    return map;
  }, [workouts]);

  const weeks = useMemo(() => buildMonthWeeks(viewYear, viewMonth), [viewYear, viewMonth]);

  const monthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-`;
  const monthStats = useMemo(() => {
    let workoutCount = 0;
    let activeDays = 0;
    for (const [key, list] of workoutsByDay.entries()) {
      if (key.startsWith(monthPrefix)) {
        workoutCount += list.length;
        activeDays += 1;
      }
    }
    return { workoutCount, activeDays };
  }, [workoutsByDay, monthPrefix]);

  const selectedWorkouts = workoutsByDay.get(selectedDateKey) ?? [];

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    setSelectedDateKey(toLocalDateKey(now));
  };

  const handleLogWeight = async () => {
    const parsed = parseFloat(weightInput.replace(',', '.'));
    if (isNaN(parsed) || parsed <= 0 || parsed > 1000) {
      Alert.alert('Invalid Weight', `Enter a valid weight in ${settings.weightUnit}.`);
      return;
    }
    const kg = fromDisplayWeight(parsed, settings.weightUnit);
    await addBodyWeightLog(kg, noteInput);
    setWeightInput('');
    setNoteInput('');
    loadData();
  };

  const handleDeleteWeight = (entry: BodyWeightEntry) => {
    Alert.alert(
      'Delete Weight Entry',
      `Remove ${formatWeight(entry.weightKg, settings.weightUnit)} from ${new Date(
        entry.recordedAt
      ).toLocaleDateString()}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await deleteBodyWeightLog(entry.id);
            loadData();
          },
        },
      ]
    );
  };

  const latestWeight = weightLogs[0];
  const prevWeight = weightLogs[1];
  const weightDeltaDisplay =
    latestWeight && prevWeight
      ? Math.round(
          (toDisplayWeight(latestWeight.weightKg, settings.weightUnit) -
            toDisplayWeight(prevWeight.weightKg, settings.weightUnit)) *
            10
        ) / 10
      : null;

  const chartPoints = useMemo(() => [...weightLogs].slice(0, 7).reverse(), [weightLogs]);
  const chartBounds = useMemo(() => {
    if (chartPoints.length === 0) return { min: 0, max: 1 };
    const vals = chartPoints.map((p) => toDisplayWeight(p.weightKg, settings.weightUnit));
    const minVal = Math.min(...vals);
    const maxVal = Math.max(...vals);
    const pad = Math.max(2, (maxVal - minVal) * 0.25);
    return { min: Math.max(0, minVal - pad), max: maxVal + pad };
  }, [chartPoints, settings.weightUnit]);

  const visibleWeightLogs = showAllWeights ? weightLogs : weightLogs.slice(0, 5);
  const isCurrentMonth = viewYear === today.getFullYear() && viewMonth === today.getMonth();

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Workout Calendar Tracker */}
      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <View>
            <Text style={styles.sectionTitle}>Workout Calendar</Text>
            <Text style={styles.sectionSub}>Tap any day to inspect logged sessions</Text>
          </View>
          {!isCurrentMonth && (
            <Pressable style={styles.todayBtn} onPress={goToday}>
              <Text style={styles.todayBtnText}>Today</Text>
            </Pressable>
          )}
        </View>

        <View style={styles.statsStrip}>
          <View style={styles.statBox}>
            <Text style={styles.statValue}>{monthStats.activeDays}</Text>
            <Text style={styles.statLabel}>Active Days</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statValue}>{monthStats.workoutCount}</Text>
            <Text style={styles.statLabel}>Month Workouts</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statValue}>{workouts.length}</Text>
            <Text style={styles.statLabel}>All-Time</Text>
          </View>
        </View>

        <View style={styles.monthNav}>
          <Pressable style={styles.navBtn} onPress={goPrevMonth}>
            <Text style={styles.navBtnText}>‹</Text>
          </Pressable>
          <Text style={styles.monthTitle}>
            {MONTH_NAMES[viewMonth]} {viewYear}
          </Text>
          <Pressable style={styles.navBtn} onPress={goNextMonth}>
            <Text style={styles.navBtnText}>›</Text>
          </Pressable>
        </View>

        <View style={styles.weekdayRow}>
          {WEEKDAYS.map((day) => (
            <Text key={day} style={styles.weekdayLabel}>
              {day}
            </Text>
          ))}
        </View>

        {weeks.map((week, wIdx) => (
          <View key={wIdx} style={styles.weekRow}>
            {week.map((dateObj, dIdx) => {
              if (!dateObj) {
                return <View key={dIdx} style={styles.dayCellEmpty} />;
              }
              const key = toLocalDateKey(dateObj);
              const dayWorkouts = workoutsByDay.get(key);
              const hasWorkout = Boolean(dayWorkouts && dayWorkouts.length > 0);
              const isSelected = key === selectedDateKey;
              const isToday = key === todayKey;

              return (
                <Pressable
                  key={key}
                  style={[
                    styles.dayCell,
                    hasWorkout && styles.dayCellWorked,
                    isToday && styles.dayCellToday,
                    isSelected && styles.dayCellSelected,
                  ]}
                  onPress={() => setSelectedDateKey(key)}
                >
                  <Text
                    style={[
                      styles.dayText,
                      hasWorkout && styles.dayTextWorked,
                      isSelected && styles.dayTextSelected,
                    ]}
                  >
                    {dateObj.getDate()}
                  </Text>
                  {hasWorkout && (
                    <View style={styles.workoutDotRow}>
                      <View style={styles.workoutDot} />
                      {dayWorkouts!.length > 1 && (
                        <Text style={styles.multiBadge}>{dayWorkouts!.length}</Text>
                      )}
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
        ))}

        <View style={styles.selectedDayPanel}>
          <Text style={styles.selectedDayTitle}>
            {selectedDateKey === todayKey ? `Today (${selectedDateKey})` : selectedDateKey}
          </Text>
          {selectedWorkouts.length === 0 ? (
            <Text style={styles.restDayText}>Rest day — no workouts logged</Text>
          ) : (
            selectedWorkouts.map((w) => (
              <View key={w.id} style={styles.dayWorkoutItem}>
                <Text style={styles.dayWorkoutName}>{w.routineName}</Text>
                <Text style={styles.dayWorkoutMeta}>
                  {formatDuration(w.durationSeconds, settings.durationUnit)} · {w.totalSets} sets ·{' '}
                  {formatWeight(w.totalVolumeKg, settings.weightUnit)} volume
                </Text>
              </View>
            ))
          )}
        </View>
      </View>

      {/* Body Weight Tracker (Optional) */}
      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <View>
            <Text style={styles.sectionTitle}>Body Weight Tracker</Text>
            <Text style={styles.sectionSub}>Optional — log whenever you want to track trends</Text>
          </View>
          {latestWeight ? (
            <View style={styles.currentWeightBadge}>
              <Text style={styles.currentWeightText}>
                {formatWeight(latestWeight.weightKg, settings.weightUnit)}
              </Text>
            </View>
          ) : null}
        </View>

        {weightDeltaDisplay !== null && (
          <Text style={styles.deltaText}>
            {weightDeltaDisplay > 0 ? '+' : ''}
            {weightDeltaDisplay} {settings.weightUnit} since previous entry
          </Text>
        )}

        <View style={styles.inputRow}>
          <TextInput
            style={styles.weightInput}
            placeholder={`Weight (${settings.weightUnit})`}
            placeholderTextColor="#6B7280"
            keyboardType="decimal-pad"
            value={weightInput}
            onChangeText={setWeightInput}
          />
          <TextInput
            style={styles.noteInput}
            placeholder="Note (optional)"
            placeholderTextColor="#6B7280"
            value={noteInput}
            onChangeText={setNoteInput}
          />
          <Pressable style={styles.logBtn} onPress={handleLogWeight}>
            <Text style={styles.logBtnText}>Log</Text>
          </Pressable>
        </View>

        {chartPoints.length > 0 && (
          <View style={styles.barChart}>
            {chartPoints.map((pt) => {
              const val = toDisplayWeight(pt.weightKg, settings.weightUnit);
              const span = Math.max(chartBounds.max - chartBounds.min, 1);
              const heightPct = Math.max(
                22,
                Math.min(100, Math.round(((val - chartBounds.min) / span) * 100))
              );
              const d = new Date(pt.recordedAt);
              const dateLabel = `${d.getMonth() + 1}/${d.getDate()}`;
              return (
                <View key={pt.id} style={styles.barCol}>
                  <Text style={styles.barVal}>{val}</Text>
                  <View style={styles.barTrack}>
                    <View style={[styles.barFill, { height: `${heightPct}%` }]} />
                  </View>
                  <Text style={styles.barDate}>{dateLabel}</Text>
                </View>
              );
            })}
          </View>
        )}

        {weightLogs.length === 0 ? (
          <Text style={styles.emptyWeightText}>
            No body weight entries yet. Input a weight above if you'd like to track it.
          </Text>
        ) : (
          <View style={styles.weightList}>
            {visibleWeightLogs.map((entry) => (
              <View key={entry.id} style={styles.weightRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.weightRowVal}>
                    {formatWeight(entry.weightKg, settings.weightUnit)}
                    {entry.note ? ` · ${entry.note}` : ''}
                  </Text>
                  <Text style={styles.weightRowDate}>
                    {new Date(entry.recordedAt).toLocaleDateString()}
                  </Text>
                </View>
                <Pressable onPress={() => handleDeleteWeight(entry)}>
                  <Text style={styles.deleteText}>Delete</Text>
                </Pressable>
              </View>
            ))}
            {weightLogs.length > 5 && (
              <Pressable
                style={styles.showMoreBtn}
                onPress={() => setShowAllWeights((prev) => !prev)}
              >
                <Text style={styles.showMoreText}>
                  {showAllWeights ? 'Show Recent 5' : `Show All (${weightLogs.length})`}
                </Text>
              </Pressable>
            )}
          </View>
        )}
      </View>

      {/* Training Profile for AI Coach */}
      <View style={styles.card}>
        <Text style={styles.sectionTitle}>AI Coach Profile Context</Text>
        <Text style={styles.sectionSub}>
          Optional — tell the AI Coach about your fitness background, age, sports, favorite/disliked lifts, or recovery needs.
        </Text>
        <TextInput
          style={[styles.bioInput, { marginTop: 12 }]}
          placeholder="e.g., 34yo runner lifting 3x/week, prefer dumbbells & machines, avoid barbell back squats"
          placeholderTextColor={theme.textMuted}
          value={bioDraft}
          onChangeText={setBioDraft}
          multiline
        />
        <Pressable style={styles.saveBioBtn} onPress={handleSaveBio}>
          <Text style={styles.saveBioText}>Save Profile Context</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

function createStyles(theme: ThemePalette) {
  return StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.bg },
  content: { padding: 16, paddingBottom: 40, gap: 16 },
  card: {
    backgroundColor: theme.card,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: theme.border,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
  },
  sectionTitle: { color: theme.text, fontSize: 18, fontWeight: '700' },
  sectionSub: { color: theme.textMuted, fontSize: 12, marginTop: 2 },
  todayBtn: {
    backgroundColor: theme.primaryDark,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  todayBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
  statsStrip: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 14,
  },
  statBox: {
    flex: 1,
    backgroundColor: theme.bg,
    borderRadius: 10,
    paddingVertical: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.border,
  },
  statValue: { color: theme.text, fontSize: 18, fontWeight: '700' },
  statLabel: { color: theme.textMuted, fontSize: 11, marginTop: 2 },
  monthNav: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    marginBottom: 8,
  },
  navBtn: {
    width: 34,
    height: 34,
    borderRadius: 8,
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navBtnText: { color: theme.text, fontSize: 20, fontWeight: '600', lineHeight: 22 },
  monthTitle: { color: theme.text, fontSize: 15, fontWeight: '700' },
  weekdayRow: { flexDirection: 'row', marginBottom: 6 },
  weekdayLabel: {
    flex: 1,
    textAlign: 'center',
    color: theme.textMuted,
    fontSize: 11,
    fontWeight: '600',
  },
  weekRow: { flexDirection: 'row', gap: 4, marginBottom: 4 },
  dayCellEmpty: { flex: 1, height: 42 },
  dayCell: {
    flex: 1,
    height: 42,
    borderRadius: 8,
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCellWorked: {
    backgroundColor: theme.successBg,
    borderColor: theme.success,
  },
  dayCellToday: {
    borderColor: '#9CA3AF',
  },
  dayCellSelected: {
    borderColor: theme.primary,
    borderWidth: 2,
  },
  dayText: { color: theme.textSecondary, fontSize: 13, fontWeight: '600' },
  dayTextWorked: { color: '#ECFDF5', fontWeight: '700' },
  dayTextSelected: { color: '#FFFFFF' },
  workoutDotRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    marginTop: 2,
  },
  workoutDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#34D399',
  },
  multiBadge: { color: '#A7F3D0', fontSize: 9, fontWeight: '700' },
  selectedDayPanel: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: theme.border,
  },
  selectedDayTitle: { color: theme.primarySoftText, fontSize: 13, fontWeight: '700', marginBottom: 6 },
  restDayText: { color: theme.textMuted, fontSize: 13 },
  dayWorkoutItem: {
    backgroundColor: theme.bg,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: theme.border,
    marginTop: 6,
  },
  dayWorkoutName: { color: theme.text, fontSize: 14, fontWeight: '600' },
  dayWorkoutMeta: { color: theme.textMuted, fontSize: 12, marginTop: 2 },
  currentWeightBadge: {
    backgroundColor: theme.primaryDark,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  currentWeightText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  deltaText: { color: theme.primarySoftText, fontSize: 12, marginTop: 8 },
  inputRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
    alignItems: 'center',
  },
  weightInput: {
    flex: 1,
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: theme.text,
    fontSize: 14,
  },
  noteInput: {
    flex: 1.2,
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: theme.text,
    fontSize: 14,
  },
  logBtn: {
    backgroundColor: theme.success,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 10,
  },
  logBtnText: { color: theme.successText, fontSize: 14, fontWeight: '700' },
  barChart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    marginTop: 16,
    paddingTop: 8,
  },
  barCol: { width: 34, alignItems: 'center' },
  barVal: { color: theme.textMuted, fontSize: 10, marginBottom: 4 },
  barTrack: {
    width: 24,
    height: 64,
    backgroundColor: theme.bg,
    borderRadius: 6,
    justifyContent: 'flex-end',
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: theme.border,
  },
  barFill: { width: '100%', backgroundColor: theme.primary, borderRadius: 4 },
  barDate: { color: theme.textMuted, fontSize: 10, marginTop: 4 },
  emptyWeightText: { color: theme.textMuted, fontSize: 13, marginTop: 12 },
  weightList: { marginTop: 14, borderTopWidth: 1, borderTopColor: theme.border, paddingTop: 10 },
  weightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  weightRowVal: { color: theme.text, fontSize: 14, fontWeight: '600' },
  weightRowDate: { color: theme.textMuted, fontSize: 12, marginTop: 2 },
  deleteText: { color: theme.danger, fontSize: 12, fontWeight: '600', paddingHorizontal: 6 },
  showMoreBtn: { marginTop: 10, alignItems: 'center', paddingVertical: 6 },
  showMoreText: { color: theme.primary, fontSize: 13, fontWeight: '600' },
  bioInput: {
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: 10,
    padding: 12,
    color: theme.text,
    fontSize: 13,
    minHeight: 74,
    textAlignVertical: 'top',
  },
  saveBioBtn: {
    backgroundColor: theme.primary,
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 10,
  },
  saveBioText: { color: theme.primaryText, fontSize: 14, fontWeight: '600' },
  });
}
