import { useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useSettings } from '../../src/context/SettingsContext';
import {
  clearAllWorkoutData,
  exportAllDataJson,
  exportHistoryCsv,
  importBackupJson,
  importHevyCsv,
  resetPresetRoutines,
} from '../../src/db/database';
import { THEMES } from '../../src/theme/palettes';
import { DurationUnit, RestUnit, WeightUnit } from '../../src/types/workout';

const WEIGHT_OPTIONS: Array<{ key: WeightUnit; label: string }> = [
  { key: 'kg', label: 'Kilograms (kg)' },
  { key: 'lbs', label: 'Pounds (lbs)' },
];

const REST_OPTIONS: Array<{ key: RestUnit; label: string }> = [
  { key: 'sec', label: 'Seconds (sec)' },
  { key: 'min', label: 'Minutes (min)' },
];

const DURATION_OPTIONS: Array<{ key: DurationUnit; label: string }> = [
  { key: 'auto', label: 'Auto (h / m / s)' },
  { key: 'sec', label: 'Seconds' },
  { key: 'min', label: 'Minutes' },
  { key: 'hr', label: 'Hours' },
];

const DEFAULT_REST_CHOICES: Array<60 | 90 | 120 | 180> = [60, 90, 120, 180];

export default function SettingsScreen() {
  const { settings, theme, updateSetting } = useSettings();
  const [apiKeyDraft, setApiKeyDraft] = useState(settings.geminiApiKey);

  useEffect(() => {
    setApiKeyDraft(settings.geminiApiKey);
  }, [settings.geminiApiKey]);

  const handleSaveApiKey = async () => {
    await updateSetting('geminiApiKey', apiKeyDraft.trim());
    Alert.alert(
      'Saved Locally',
      apiKeyDraft.trim()
        ? 'Your Gemini API key is saved on this device for AI Coach.'
        : 'Gemini API key cleared.'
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
    } catch (err) {
      Alert.alert('Import Failed', 'Could not parse the selected JSON backup or CSV.');
      console.error(err);
    }
  };

  const handleResetPresets = () => {
    Alert.alert(
      'Restore Preset Routines',
      'Restore the default Push, Pull, and Leg routines? Your custom routines and workout history will stay untouched.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Restore',
          onPress: async () => {
            await resetPresetRoutines();
            Alert.alert('Restored', 'Default Push, Pull, and Leg routines are back on Workouts.');
          },
        },
      ]
    );
  };

  const handleClearHistory = () => {
    Alert.alert(
      'Clear Workout & Weight History',
      'Permanently delete all logged workouts, PR trends, and body weight entries? Your routines and settings will stay.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete All',
          style: 'destructive',
          onPress: async () => {
            await clearAllWorkoutData();
            Alert.alert('Cleared', 'Workout history and body weight logs have been cleared.');
          },
        },
      ]
    );
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.bg }]}
      contentContainerStyle={{ paddingBottom: 48 }}
    >
      {/* 1. Color Palettes */}
      <Text style={[styles.heading, { color: theme.text }]}>Color Palette</Text>
      <Text style={[styles.subtext, { color: theme.textMuted }]}>
        Choose from 10 built-in themes. Changes apply across the entire app immediately.
      </Text>

      <View style={styles.paletteGrid}>
        {THEMES.map((pal) => {
          const active = settings.themeId === pal.id;
          return (
            <Pressable
              key={pal.id}
              style={[
                styles.paletteCard,
                {
                  backgroundColor: pal.card,
                  borderColor: active ? pal.primary : theme.border,
                  borderWidth: active ? 2 : 1,
                },
              ]}
              onPress={() => updateSetting('themeId', pal.id)}
            >
              <View style={styles.swatchRow}>
                <View style={[styles.swatch, { backgroundColor: pal.bg, borderColor: pal.border }]} />
                <View style={[styles.swatch, { backgroundColor: pal.primary, borderColor: pal.primary }]} />
                <View style={[styles.swatch, { backgroundColor: pal.success, borderColor: pal.success }]} />
              </View>
              <Text style={[styles.paletteName, { color: pal.text }]}>{pal.name}</Text>
              {active && (
                <Text style={[styles.activeTag, { color: pal.primarySoftText }]}>Active</Text>
              )}
            </Pressable>
          );
        })}
      </View>

      {/* 2. Units & Preferences */}
      <Text style={[styles.heading, { color: theme.text, marginTop: 28 }]}>
        Units &amp; Preferences
      </Text>
      <Text style={[styles.subtext, { color: theme.textMuted }]}>
        Saved locally on your device. Historical logs automatically convert without losing precision.
      </Text>

      <Text style={[styles.label, { color: theme.textSecondary }]}>Weight Unit</Text>
      <View style={styles.row}>
        {WEIGHT_OPTIONS.map((opt) => {
          const active = settings.weightUnit === opt.key;
          return (
            <Pressable
              key={opt.key}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? theme.primaryDark : theme.card,
                  borderColor: active ? theme.primary : theme.border,
                },
              ]}
              onPress={() => updateSetting('weightUnit', opt.key)}
            >
              <Text
                style={[
                  styles.chipText,
                  {
                    color: active ? theme.primaryText : theme.textSecondary,
                    fontWeight: active ? '600' : '500',
                  },
                ]}
              >
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={[styles.label, { color: theme.textSecondary }]}>Rest Timer Unit</Text>
      <View style={styles.row}>
        {REST_OPTIONS.map((opt) => {
          const active = settings.restUnit === opt.key;
          return (
            <Pressable
              key={opt.key}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? theme.primaryDark : theme.card,
                  borderColor: active ? theme.primary : theme.border,
                },
              ]}
              onPress={() => updateSetting('restUnit', opt.key)}
            >
              <Text
                style={[
                  styles.chipText,
                  {
                    color: active ? theme.primaryText : theme.textSecondary,
                    fontWeight: active ? '600' : '500',
                  },
                ]}
              >
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Text style={[styles.label, { color: theme.textSecondary }]}>Workout Duration Display</Text>
      <View style={styles.row}>
        {DURATION_OPTIONS.map((opt) => {
          const active = settings.durationUnit === opt.key;
          return (
            <Pressable
              key={opt.key}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? theme.primaryDark : theme.card,
                  borderColor: active ? theme.primary : theme.border,
                },
              ]}
              onPress={() => updateSetting('durationUnit', opt.key)}
            >
              <Text
                style={[
                  styles.chipText,
                  {
                    color: active ? theme.primaryText : theme.textSecondary,
                    fontWeight: active ? '600' : '500',
                  },
                ]}
              >
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* 3. Rest Timer & Workout */}
      <Text style={[styles.heading, { color: theme.text, marginTop: 28 }]}>
        Rest Timer &amp; Workout
      </Text>
      <Text style={[styles.label, { color: theme.textSecondary }]}>Default Rest Duration</Text>
      <View style={styles.row}>
        {DEFAULT_REST_CHOICES.map((sec) => {
          const active = settings.defaultRestSeconds === sec;
          return (
            <Pressable
              key={sec}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? theme.primaryDark : theme.card,
                  borderColor: active ? theme.primary : theme.border,
                },
              ]}
              onPress={() => updateSetting('defaultRestSeconds', sec)}
            >
              <Text
                style={[
                  styles.chipText,
                  {
                    color: active ? theme.primaryText : theme.textSecondary,
                    fontWeight: active ? '600' : '500',
                  },
                ]}
              >
                {sec}s
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={[styles.toggleCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <View style={{ flex: 1, paddingRight: 12 }}>
          <Text style={[styles.toggleTitle, { color: theme.text }]}>Auto-Start Rest Timer</Text>
          <Text style={[styles.toggleSub, { color: theme.textMuted }]}>
            Automatically start the countdown whenever you check off a set
          </Text>
        </View>
        <Switch
          value={settings.autoStartRest}
          onValueChange={(val) => updateSetting('autoStartRest', val)}
          trackColor={{ false: theme.border, true: theme.primary }}
          thumbColor="#FFFFFF"
        />
      </View>

      <View style={[styles.toggleCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <View style={{ flex: 1, paddingRight: 12 }}>
          <Text style={[styles.toggleTitle, { color: theme.text }]}>Vibrate When Rest Ends</Text>
          <Text style={[styles.toggleSub, { color: theme.textMuted }]}>
            Buzz your phone when the rest timer hits 0
          </Text>
        </View>
        <Switch
          value={settings.vibrateOnRestEnd}
          onValueChange={(val) => updateSetting('vibrateOnRestEnd', val)}
          trackColor={{ false: theme.border, true: theme.primary }}
          thumbColor="#FFFFFF"
        />
      </View>

      {/* 4. Barbell & Plate Setup */}
      <Text style={[styles.heading, { color: theme.text, marginTop: 28 }]}>
        Barbell &amp; Plate Setup
      </Text>
      <Text style={[styles.label, { color: theme.textSecondary }]}>Bar Weight</Text>
      <View style={styles.row}>
        {[
          { key: 'standard' as const, label: 'Standard (20 kg / 45 lbs)' },
          { key: 'womens' as const, label: 'Light / Womens (15 kg / 35 lbs)' },
        ].map((opt) => {
          const active = settings.barbellWeightMode === opt.key;
          return (
            <Pressable
              key={opt.key}
              style={[
                styles.chip,
                {
                  backgroundColor: active ? theme.primaryDark : theme.card,
                  borderColor: active ? theme.primary : theme.border,
                },
              ]}
              onPress={() => updateSetting('barbellWeightMode', opt.key)}
            >
              <Text
                style={[
                  styles.chipText,
                  {
                    color: active ? theme.primaryText : theme.textSecondary,
                    fontWeight: active ? '600' : '500',
                  },
                ]}
              >
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={[styles.toggleCard, { backgroundColor: theme.card, borderColor: theme.border }]}>
        <View style={{ flex: 1, paddingRight: 12 }}>
          <Text style={[styles.toggleTitle, { color: theme.text }]}>Include Microplates</Text>
          <Text style={[styles.toggleSub, { color: theme.textMuted }]}>
            Include 1.25 kg / 2.5 lb plates in the active workout plate calculator
          </Text>
        </View>
        <Switch
          value={settings.includeMicroplates}
          onValueChange={(val) => updateSetting('includeMicroplates', val)}
          trackColor={{ false: theme.border, true: theme.primary }}
          thumbColor="#FFFFFF"
        />
      </View>

      {/* 5. Optional Gemini API Key (BYOK) */}
      <Text style={[styles.heading, { color: theme.text, marginTop: 28 }]}>
        AI Coach API Key (Optional)
      </Text>
      <Text style={[styles.subtext, { color: theme.textMuted }]}>
        Paste your own Google AI Studio Gemini key to run live cloud AI Coach plans. Stored strictly on this device.
      </Text>
      <View style={styles.keyRow}>
        <TextInput
          style={[
            styles.keyInput,
            { backgroundColor: theme.card, borderColor: theme.border, color: theme.text },
          ]}
          placeholder="AIza..."
          placeholderTextColor={theme.textMuted}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          value={apiKeyDraft}
          onChangeText={setApiKeyDraft}
        />
        <Pressable
          style={[styles.saveKeyBtn, { backgroundColor: theme.primary }]}
          onPress={handleSaveApiKey}
        >
          <Text style={[styles.saveKeyText, { color: theme.primaryText }]}>Save</Text>
        </Pressable>
      </View>

      {/* 6. Data Backup & Reset */}
      <Text style={[styles.heading, { color: theme.text, marginTop: 28 }]}>
        Data Backup &amp; Reset
      </Text>
      <Text style={[styles.subtext, { color: theme.textMuted }]}>
        Export your workouts, routines, and body weight logs, or restore from JSON / CSV.
      </Text>

      <View style={styles.actionGrid}>
        <Pressable
          style={[styles.actionBtn, { backgroundColor: theme.card, borderColor: theme.border }]}
          onPress={handleExportJson}
        >
          <Text style={[styles.actionBtnText, { color: theme.text }]}>Export JSON Backup</Text>
        </Pressable>
        <Pressable
          style={[styles.actionBtn, { backgroundColor: theme.card, borderColor: theme.border }]}
          onPress={handleExportCsv}
        >
          <Text style={[styles.actionBtnText, { color: theme.text }]}>Export CSV</Text>
        </Pressable>
        <Pressable
          style={[styles.actionBtn, { backgroundColor: theme.card, borderColor: theme.border }]}
          onPress={handleImportFile}
        >
          <Text style={[styles.actionBtnText, { color: theme.primarySoftText }]}>
            Import JSON / CSV
          </Text>
        </Pressable>
        <Pressable
          style={[styles.actionBtn, { backgroundColor: theme.card, borderColor: theme.border }]}
          onPress={handleResetPresets}
        >
          <Text style={[styles.actionBtnText, { color: theme.textSecondary }]}>
            Restore Preset Routines
          </Text>
        </Pressable>
        <Pressable
          style={[
            styles.actionBtn,
            { backgroundColor: theme.dangerBg, borderColor: theme.border },
          ]}
          onPress={handleClearHistory}
        >
          <Text style={[styles.actionBtnText, { color: theme.danger }]}>
            Clear Workout &amp; Weight History
          </Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 16 },
  heading: { fontSize: 20, fontWeight: '700' },
  subtext: { fontSize: 13, marginTop: 4, lineHeight: 19 },
  paletteGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginTop: 14,
  },
  paletteCard: {
    width: '48%',
    borderRadius: 12,
    padding: 12,
  },
  swatchRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 8,
  },
  swatch: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1,
  },
  paletteName: { fontSize: 14, fontWeight: '700' },
  activeTag: { fontSize: 11, fontWeight: '600', marginTop: 2 },
  label: { fontSize: 13, fontWeight: '600', marginTop: 18, marginBottom: 8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  chipText: { fontSize: 13 },
  toggleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    marginTop: 12,
  },
  toggleTitle: { fontSize: 14, fontWeight: '600' },
  toggleSub: { fontSize: 12, marginTop: 2, lineHeight: 17 },
  keyRow: { flexDirection: 'row', gap: 8, marginTop: 12, alignItems: 'center' },
  keyInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  saveKeyBtn: {
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: 10,
  },
  saveKeyText: { fontSize: 14, fontWeight: '600' },
  actionGrid: { gap: 8, marginTop: 12 },
  actionBtn: {
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1,
  },
  actionBtnText: { fontSize: 14, fontWeight: '600' },
});
