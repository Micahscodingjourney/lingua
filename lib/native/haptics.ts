import { Capacitor } from "@capacitor/core";
import { Haptics, ImpactStyle, NotificationType } from "@capacitor/haptics";

export type HapticKind = "tick" | "success" | "error";

/** Fallback vibration lengths for browsers that support navigator.vibrate (Android). */
const WEB_PATTERN: Record<HapticKind, number | number[]> = {
  tick: 8,
  success: 20,
  error: [12, 40, 12],
};

/**
 * Taptic Engine feedback in the iOS app; a short vibration on Android Chrome;
 * nothing in iOS Safari, which has no vibration API.
 */
export function haptic(kind: HapticKind) {
  if (Capacitor.isNativePlatform()) {
    const done =
      kind === "tick"
        ? Haptics.impact({ style: ImpactStyle.Light })
        : Haptics.notification({ type: kind === "success" ? NotificationType.Success : NotificationType.Error });
    done.catch(() => {});
    return;
  }
  if (typeof navigator !== "undefined" && "vibrate" in navigator) {
    try {
      navigator.vibrate(WEB_PATTERN[kind]);
    } catch {
      /* ignore */
    }
  }
}
