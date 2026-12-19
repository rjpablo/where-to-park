/**
 * Activity logging switches (migration 0123). No row means every known type is
 * recorded. A type listed under `disabled` is not stored.
 */

export function parseDisabledActivityTypes(data: unknown, known: readonly string[]): string[] {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return [];
  const raw = (data as { disabled?: unknown }).disabled;
  if (!Array.isArray(raw)) return [];
  const allowed = new Set(known);
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string' || !allowed.has(item) || out.includes(item)) continue;
    out.push(item);
  }
  return out;
}

/** True when this type should be stored. An empty disabled list enables every type. */
export function isActivityLoggingEnabled(type: string, disabled: readonly string[]): boolean {
  return !disabled.includes(type);
}

/** Switches in alphabetical order of the label a person reads. */
export function activityLoggingOrder(
  types: readonly string[],
  labelFor: (type: string) => string
): string[] {
  return [...types].sort((a, b) =>
    labelFor(a).localeCompare(labelFor(b), undefined, { sensitivity: 'base' })
  );
}

/** Main-screen line: how many known types are still recorded. */
export function activityLoggingSummary(disabledCount: number, total: number): string {
  const off = Math.max(0, Math.min(disabledCount, Math.max(0, total)));
  return `${total - off} of ${total} enabled`;
}

/** Known types that are still recorded, in the master list's order. */
export function enabledActivityTypes(
  all: readonly string[],
  disabled: readonly string[]
): string[] {
  const off = new Set(disabled);
  return all.filter((type) => !off.has(type));
}

/** Disabled list after one switch. Enabling a type that is already on leaves the list unchanged. */
export function withActivityLogging(
  disabled: readonly string[],
  type: string,
  enabled: boolean
): string[] {
  const next = disabled.filter((item) => item !== type);
  if (!enabled) next.push(type);
  return next;
}

/** True when the server stored the event. A skipped (turned-off) type is not stored. */
export function activityLogStored(data: unknown): boolean {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return false;
  const row = data as { ok?: boolean; skipped?: boolean };
  return row.ok === true && row.skipped !== true;
}
