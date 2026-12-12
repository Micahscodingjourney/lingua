"use client";

import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { applyReminder, loadReminder, type ReminderSetting } from "@/lib/native/reminders";

/** Daily practice reminder. Only rendered inside the iOS app. */
export function ReminderCard() {
  const [setting, setSetting] = useState<ReminderSetting | null>(null);
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    // localStorage and the native bridge exist only after hydration.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (Capacitor.isNativePlatform()) setSetting(loadReminder());
  }, []);

  if (!setting) return null;

  async function update(next: ReminderSetting) {
    setSetting(next);
    const ok = await applyReminder(next).catch(() => false);
    setDenied(!ok && next.enabled);
    if (!ok && next.enabled) setSetting({ ...next, enabled: false });
  }

  return (
    <div className="bg-white rounded-2xl px-4 py-3.5 shadow-sm space-y-2">
      <label className="flex items-center justify-between gap-3">
        <span>
          <span className="block text-sm font-semibold text-ink">Daily reminder</span>
          <span className="block text-xs text-ink-soft">A nudge to practice at the same time each day</span>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={setting.enabled}
          onChange={(e) => update({ ...setting, enabled: e.target.checked })}
          className="h-6 w-11 accent-forest-500"
        />
      </label>
      {setting.enabled && (
        <label className="flex items-center justify-between text-sm text-ink">
          Remind me at
          <input
            type="time"
            value={setting.time}
            onChange={(e) => e.target.value && update({ ...setting, time: e.target.value })}
            className="rounded-lg border border-rule bg-paper px-2 py-1"
          />
        </label>
      )}
      {denied && (
        <p role="alert" className="text-xs text-shu">
          Notifications are off for Lingua. Turn them on in Settings › Notifications › Lingua.
        </p>
      )}
    </div>
  );
}
