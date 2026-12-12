import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { DEFAULT_SETTINGS, getSettings, saveSetting } from '../db/database';
import { getThemeById, ThemePalette, THEMES } from '../theme/palettes';
import { AppSettings } from '../types/workout';

interface SettingsContextValue {
  settings: AppSettings;
  theme: ThemePalette;
  updateSetting: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => Promise<void>;
}

const SettingsContext = createContext<SettingsContextValue>({
  settings: DEFAULT_SETTINGS,
  theme: THEMES[0],
  updateSetting: async () => {},
});

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);

  useEffect(() => {
    getSettings().then(setSettings).catch(console.error);
  }, []);

  const updateSetting = async <K extends keyof AppSettings>(
    key: K,
    value: AppSettings[K]
  ) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
    await saveSetting(key, value);
  };

  const theme = useMemo(() => getThemeById(settings.themeId), [settings.themeId]);

  return (
    <SettingsContext.Provider value={{ settings, theme, updateSetting }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings(): SettingsContextValue {
  return useContext(SettingsContext);
}
