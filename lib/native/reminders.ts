import { LocalNotifications } from "@capacitor/local-notifications";

const REMINDER_ID = 1001;
const STORAGE_KEY = "lingua.dailyReminder";

export interface ReminderSetting {
  enabled: boolean;
  /** 24-hour local time, "HH:MM". */
  time: string;
}

export const DEFAULT_REMINDER: ReminderSetting = { enabled: false, time: "19:00" };

export function parseTime(time: string): { hour: number; minute: number } | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  return m ? { hour: Number(m[1]), minute: Number(m[2]) } : null;
}

export function loadReminder(): ReminderSetting {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_REMINDER;
    const value = JSON.parse(raw) as Partial<ReminderSetting>;
    return {
      enabled: value.enabled === true,
      time: typeof value.time === "string" && parseTime(value.time) ? value.time : DEFAULT_REMINDER.time,
    };
  } catch {
    return DEFAULT_REMINDER;
  }
}

/**
 * Schedules (or cancels) one repeating local notification. Local
 * notifications need no server or push certificate; iOS fires them on time
 * even when the app is closed.
 * Returns false when the user has refused notification permission.
 */
export async function applyReminder(setting: ReminderSetting): Promise<boolean> {
  await LocalNotifications.cancel({ notifications: [{ id: REMINDER_ID }] });
  localStorage.setItem(STORAGE_KEY, JSON.stringify(setting));
  if (!setting.enabled) return true;

  const at = parseTime(setting.time);
  if (!at) return false;

  let { display } = await LocalNotifications.checkPermissions();
  if (display !== "granted") ({ display } = await LocalNotifications.requestPermissions());
  if (display !== "granted") {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...setting, enabled: false }));
    return false;
  }

  await LocalNotifications.schedule({
    notifications: [
      {
        id: REMINDER_ID,
        title: "練習の時間 · Practice time",
        body: "A few minutes of writing keeps your kana sharp. Your reviews are waiting.",
        schedule: { on: { hour: at.hour, minute: at.minute }, allowWhileIdle: true },
      },
    ],
  });
  return true;
}
