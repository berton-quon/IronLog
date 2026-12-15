import { useSettings } from '../../src/context/SettingsContext';
import { ThemePalette } from '../../src/theme/palettes';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  FREE_EXERCISE_DB_JSON_URL,
  normalizeExternalExercises,
} from '../../src/data/exerciseLoader';
import { getExercises, upsertExercisesCatalog } from '../../src/db/database';
import { EquipmentType, Exercise, MuscleGroup } from '../../src/types/workout';

const GROUPS: Array<'All' | MuscleGroup> = ['All', 'Chest', 'Back', 'Legs', 'Shoulders', 'Arms', 'Core'];
const EQUIPMENT_FILTERS: Array<'All' | EquipmentType> = [
  'All',
  'Barbell',
  'Dumbbell',
  'Cable',
  'Machine',
  'Bodyweight',
  'Kettlebell',
  'Bands',
];

function formatInstructionSteps(raw: string): string[] {
  const cleaned = raw.trim();
  if (!cleaned) return [];
  const byLine = cleaned
    .split(/\r?\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (byLine.length > 1) return byLine;

  // Split single-paragraph blobs into clean sentences
  const bySentence = cleaned
    .split(/(?<=[.!?])\s+(?=[A-Z0-9])/)
    .map((s) => s.trim())
    .filter(Boolean);
  return bySentence.length > 0 ? bySentence : [cleaned];
}

function ExerciseImageGallery({
  images,
  styles,
}: {
  images: string[];
  styles: ReturnType<typeof createStyles>;
}) {
  const [failedUrls, setFailedUrls] = useState<Record<string, boolean>>({});
  const valid = images.filter((u) => !failedUrls[u]);
  if (valid.length === 0) return null;

  return (
    <View style={styles.galleryRow}>
      {valid.slice(0, 2).map((uri, idx) => (
        <View key={uri} style={styles.galleryCard}>
          <Image
            source={{ uri }}
            style={styles.exerciseImg}
            resizeMode="cover"
            onError={() => setFailedUrls((prev) => ({ ...prev, [uri]: true }))}
          />
          <Text style={styles.imgCaption}>{idx === 0 ? 'Start' : 'Finish'}</Text>
        </View>
      ))}
    </View>
  );
}

export default function ExercisesScreen() {
  const { theme } = useSettings();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<'All' | MuscleGroup>('All');
  const [equipment, setEquipment] = useState<'All' | EquipmentType>('All');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };
  const [syncing, setSyncing] = useState(false);

  const loadExercises = () => {
    getExercises().then(setExercises).catch(console.error);
  };

  useEffect(() => {
    loadExercises();
  }, []);

  const hasAnyImages = useMemo(
    () => exercises.some((e) => e.images && e.images.length > 0),
    [exercises]
  );

  const handleSyncCatalog = async () => {
    setSyncing(true);
    try {
      const res = await fetch(FREE_EXERCISE_DB_JSON_URL);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      const parsed = normalizeExternalExercises(json);
      const added = await upsertExercisesCatalog(parsed);
      loadExercises();
      Alert.alert(
        'Catalog Updated',
        `Loaded ${parsed.length} exercises with demonstration photos (${added} new added).`
      );
    } catch (err) {
      Alert.alert(
        'Sync Failed',
        'Could not download exercises from GitHub. Check your internet connection and try again.'
      );
      console.error(err);
    } finally {
      setSyncing(false);
    }
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return exercises.filter((ex) => {
      if (group !== 'All' && ex.muscleGroup !== group) return false;
      if (equipment !== 'All' && ex.equipment !== equipment) return false;
      if (!q) return true;
      return (
        ex.name.toLowerCase().includes(q) ||
        (ex.primaryMuscle ?? '').toLowerCase().includes(q) ||
        ex.equipment.toLowerCase().includes(q)
      );
    });
  }, [exercises, query, group, equipment]);

  return (
    <View style={styles.container}>
      <TextInput
        style={styles.search}
        placeholder="Search exercises, muscles, or equipment..."
        placeholderTextColor="#6B7280"
        value={query}
        onChangeText={setQuery}
      />

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterScroll}
        contentContainerStyle={styles.filterRow}
      >
        {GROUPS.map((g) => (
          <Pressable
            key={g}
            style={[styles.chip, group === g && styles.chipActive]}
            onPress={() => setGroup(g)}
          >
            <Text numberOfLines={1} style={[styles.chipText, group === g && styles.chipTextActive]}>
              {g}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.filterScroll}
        contentContainerStyle={styles.filterRow}
      >
        {EQUIPMENT_FILTERS.map((eq) => (
          <Pressable
            key={eq}
            style={[styles.eqChip, equipment === eq && styles.eqChipActive]}
            onPress={() => setEquipment(eq)}
          >
            <Text
              numberOfLines={1}
              style={[styles.eqChipText, equipment === eq && styles.eqChipTextActive]}
            >
              {eq === 'All' ? 'All Equipment' : eq}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      <View style={styles.countBar}>
        <Text style={styles.countText}>
          Showing {filtered.length} of {exercises.length} exercises
        </Text>
        <Pressable
          style={[styles.syncBtn, !hasAnyImages && styles.syncBtnHighlight]}
          onPress={handleSyncCatalog}
          disabled={syncing}
        >
          {syncing ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Text style={styles.syncBtnText}>
              {hasAnyImages ? 'Refresh Photos' : 'Load 870+ Photos'}
            </Text>
          )}
        </Pressable>
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        initialNumToRender={20}
        maxToRenderPerBatch={25}
        windowSize={7}
        maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
        renderItem={({ item }) => {
          const isOpen = Boolean(expandedIds[item.id]);
          const hasPhotos = Boolean(item.images && item.images.length > 0);
          return (
            <Pressable
              style={styles.row}
              onPress={() => toggleExpand(item.id)}
            >
              <View style={styles.rowHeader}>
                <Text style={styles.name}>{item.name}</Text>
                <View style={styles.badgeRow}>
                  {hasPhotos && <Text style={styles.photoBadge}>Photos</Text>}
                  <Text style={styles.expandHint}>{isOpen ? 'Hide' : 'Guide'}</Text>
                </View>
              </View>
              <Text style={styles.meta}>
                {item.primaryMuscle || item.muscleGroup} · {item.equipment}
              </Text>
              {isOpen && (
                <View style={styles.expandedContent}>
                  {hasPhotos && <ExerciseImageGallery images={item.images!} styles={styles} />}
                  <View style={styles.stepsList}>
                    {formatInstructionSteps(item.instructions).map((step, sIdx) => {
                      const isTip = /^(tip|caution|note):/i.test(step);
                      return (
                        <View key={sIdx} style={[styles.stepRow, isTip && styles.tipRow]}>
                          <Text style={[styles.stepNum, isTip && styles.tipNum]}>
                            {isTip ? '★' : `${sIdx + 1}.`}
                          </Text>
                          <Text style={[styles.stepText, isTip && styles.tipText]}>{step}</Text>
                        </View>
                      );
                    })}
                  </View>
                </View>
              )}
            </Pressable>
          );
        }}
      />
    </View>
  );
}

function createStyles(theme: ThemePalette) {
  return StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: theme.bg },
  search: {
    backgroundColor: theme.card,
    borderColor: theme.border,
    borderWidth: 1,
    borderRadius: 10,
    color: theme.text,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 10,
  },
  filterScroll: { flexGrow: 0, flexShrink: 0, marginBottom: 8 },
  filterRow: { flexDirection: 'row', gap: 8, alignItems: 'center', paddingVertical: 2, paddingRight: 16 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    minHeight: 36,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 999,
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border,
  },
  chipActive: { backgroundColor: theme.primaryDark, borderColor: theme.primary },
  chipText: { color: theme.textSecondary, fontSize: 13, lineHeight: 18 },
  chipTextActive: { color: '#FFFFFF', fontWeight: '600' },
  eqChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    minHeight: 32,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 8,
    backgroundColor: theme.cardAlt,
    borderWidth: 1,
    borderColor: theme.border,
  },
  eqChipActive: { backgroundColor: '#0F766E', borderColor: '#14B8A6' },
  eqChipText: { color: theme.textMuted, fontSize: 12, lineHeight: 16 },
  eqChipTextActive: { color: '#FFFFFF', fontWeight: '600' },
  countBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    marginTop: 2,
  },
  countText: { color: theme.textMuted, fontSize: 12 },
  syncBtn: {
    backgroundColor: theme.card,
    borderWidth: 1,
    borderColor: theme.border,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  syncBtnHighlight: {
    backgroundColor: theme.primaryDark,
    borderColor: theme.primary,
  },
  syncBtnText: { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
  row: {
    backgroundColor: theme.card,
    padding: 14,
    borderRadius: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: theme.border,
  },
  rowHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  name: { color: theme.text, fontSize: 15, fontWeight: '600', flex: 1 },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  photoBadge: {
    color: theme.success,
    fontSize: 11,
    fontWeight: '600',
    backgroundColor: theme.successBg,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  expandHint: { color: theme.primarySoftText, fontSize: 12, fontWeight: '500' },
  meta: { color: theme.textMuted, fontSize: 12, marginTop: 3 },
  expandedContent: { marginTop: 10 },
  galleryRow: { flexDirection: 'row', gap: 10, marginBottom: 10 },
  galleryCard: { flex: 1, alignItems: 'center' },
  exerciseImg: {
    width: '100%',
    height: 130,
    borderRadius: 10,
    backgroundColor: theme.bg,
    borderWidth: 1,
    borderColor: theme.border,
  },
  imgCaption: { color: theme.textMuted, fontSize: 11, marginTop: 4 },
  instructions: { color: theme.textSecondary, fontSize: 13, lineHeight: 18 },
  stepsList: { gap: 8, marginTop: 2 },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  stepNum: { color: theme.primarySoftText, fontSize: 13, fontWeight: '700', width: 20 },
  stepText: { color: theme.textSecondary, fontSize: 13, lineHeight: 19, flex: 1 },
  tipRow: {
    backgroundColor: theme.cardAlt,
    borderRadius: 8,
    padding: 8,
    borderWidth: 1,
    borderColor: theme.border,
  },
  tipNum: { color: theme.success },
  tipText: { color: theme.text, fontWeight: '500' },
  });
}
