const activityEvents = ["pointerdown", "pointermove", "keydown", "touchstart", "wheel"] as const;

export function listenForSessionActivity(target: EventTarget, onActivity: () => void) {
  for (const event of activityEvents) {
    target.addEventListener(event, onActivity, { passive: true });
  }
  return () => {
    for (const event of activityEvents) target.removeEventListener(event, onActivity);
  };
}
