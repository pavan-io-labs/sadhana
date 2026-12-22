/**
 * Settings — location, anchors, timing guardrails, chronotype questionnaire,
 * rule muting, calendar sync, and data backup/import/wipe.
 */

import { SettingsForm, type SettingsFormState } from "@/components/settings/settings-form";
import { customLocation, type LocationDraft } from "@/components/onboarding/draft";
import { INDIAN_CITIES } from "@/data/cities-in";
import { renderSettings } from "@/lib/settings";

export const metadata = {
  title: "Settings",
  description: "Location, muhurta mode, sleep target, guardrails, and data controls.",
};

export default async function SettingsPage() {
  const settings = await renderSettings();

  const listed = INDIAN_CITIES.find(
    (city) => city.name === settings.city && city.region === settings.region,
  );
  const location: LocationDraft = listed
    ? { kind: "city", cityId: listed.id }
    : customLocation(settings.latitude, settings.longitude, settings.timeZone);

  const initial: SettingsFormState = {
    location,
    chronotype: settings.chronotype,
    wakeOffsetMinutes: settings.wakeOffsetMinutes,
    sleepTargetMinutes: settings.sleepTargetMinutes,
    activeTrack: settings.activeTrack,
    muhurtaMode: settings.muhurtaMode,
    theme: settings.theme,
    clock24h: settings.clock24h,
    doshaAccent: settings.doshaAccent,
    reduceMotion: settings.reduceMotion,
    caffeineCutoffHours: settings.caffeineCutoffHours,
    dinnerGapTargetMinutes: settings.dinnerGapTargetMinutes,
    notifyEnabled: settings.notifyEnabled,
    mutedRules: settings.mutedRules ?? [],
  };

  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-xl font-semibold tracking-tight text-text-1">Settings</h1>
        <p className="mt-1 text-sm text-text-3">
          Stored in a local SQLite file. Changing your location recomputes every time in the app
          for the new latitude; nothing is cached against the old one.
        </p>
      </header>

      <SettingsForm initial={initial} chronotypeScore={settings.chronotypeScore} />
    </div>
  );
}
