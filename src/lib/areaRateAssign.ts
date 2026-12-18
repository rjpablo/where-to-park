/** Assigning listing rates to one area. A rate row still belongs to one area. */

const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
const RATE_TYPES = ['hourly', 'daily', 'flat_then_hourly', 'monthly'] as const;

export type AreaRateType = (typeof RATE_TYPES)[number];

export type StoredAreaRate = {
  id: string;
  name: string;
  area_id?: string | null;
  is_default?: boolean | null;
  active?: boolean | null;
  rate_type: string;
  days_of_week?: number[] | null;
  hourly_amount?: number | string | null;
  daily_amount?: number | string | null;
  monthly_amount?: number | string | null;
  first_hours?: number | string | null;
  first_amount?: number | string | null;
  succeeding_hourly_amount?: number | string | null;
  effective_from?: string | null;
  effective_to?: string | null;
};

/** One rate on the area being edited. rateId is set once it is stored. */
export type AreaAssignedRate = {
  key: string;
  rateId?: string;
  sourceRateId?: string;
  name: string;
  rateType: AreaRateType;
  hourly: string;
  daily: string;
  monthly: string;
  firstHours: string;
  firstAmount: string;
  succeeding: string;
  days: number[];
  areaKeys: string[];
  active: boolean;
  effectiveFrom: string | null;
  effectiveTo: string | null;
};

export type AreaRateChoice = {
  key: string;
  selected: boolean;
  fromArea: string | null;
  inactive: boolean;
  draft: AreaAssignedRate;
};

export type AreaEditorSnapshot = {
  name: string;
  monitored: boolean;
  capacity: string;
  vehicleTypes: readonly string[];
  rates: readonly AreaAssignedRate[];
};

type Session = {
  areaId: string;
  saved: AreaAssignedRate[];
  selected: AreaAssignedRate[];
  done: boolean;
};

let session: Session | null = null;

function text(value: unknown): string {
  if (value == null || value === '') return '';
  return String(value);
}

function asType(value: string): AreaRateType {
  return (RATE_TYPES as readonly string[]).includes(value) ? (value as AreaRateType) : 'hourly';
}

/** Null or empty days are every day, matching a rate that is not limited. */
function daysOf(days: number[] | null | undefined): number[] {
  if (!Array.isArray(days) || days.length === 0) return [...ALL_DAYS];
  const ok = [...new Set(days.filter((day) => Number.isInteger(day) && day >= 0 && day <= 6))];
  return ok.length ? ok : [...ALL_DAYS];
}

function cloneRate(rate: AreaAssignedRate): AreaAssignedRate {
  return { ...rate, days: [...rate.days], areaKeys: [...rate.areaKeys] };
}

function cloneList(rates: readonly AreaAssignedRate[]): AreaAssignedRate[] {
  return rates.map(cloneRate);
}

export function draftFromStoredRate(
  rate: StoredAreaRate,
  areaKey: string,
  copy = false
): AreaAssignedRate {
  return {
    key: copy ? `copy-${rate.id}` : rate.id,
    rateId: copy ? undefined : rate.id,
    sourceRateId: copy ? rate.id : undefined,
    name: rate.name,
    rateType: asType(rate.rate_type),
    hourly: text(rate.hourly_amount),
    daily: text(rate.daily_amount),
    monthly: text(rate.monthly_amount),
    firstHours: text(rate.first_hours),
    firstAmount: text(rate.first_amount),
    succeeding: text(rate.succeeding_hourly_amount),
    days: daysOf(rate.days_of_week),
    areaKeys: [areaKey],
    active: rate.active !== false,
    effectiveFrom: rate.effective_from ?? null,
    effectiveTo: rate.effective_to ?? null,
  };
}

export function ratesOnArea(rates: readonly StoredAreaRate[], areaId: string): AreaAssignedRate[] {
  return rates
    .filter((rate) => !rate.is_default && rate.area_id === areaId)
    .map((rate) => draftFromStoredRate(rate, areaId));
}

/** Active rates are the ones that cover a day. */
export function activeAreaRates(rates: readonly AreaAssignedRate[]): AreaAssignedRate[] {
  return rates.filter((rate) => rate.active);
}

export function buildAreaRateChoices(input: {
  areaKey: string;
  saved: readonly AreaAssignedRate[];
  selected: readonly AreaAssignedRate[];
  catalog: readonly StoredAreaRate[];
  areaNames: Readonly<Record<string, string>>;
}): AreaRateChoice[] {
  const selectedIds = new Set(
    input.selected.flatMap((rate) => (rate.rateId ? [rate.rateId] : []))
  );
  const choices: AreaRateChoice[] = input.saved.map((rate) => ({
    key: rate.key,
    selected: rate.rateId ? selectedIds.has(rate.rateId) : false,
    fromArea: null,
    inactive: !rate.active,
    draft: cloneRate(rate),
  }));
  for (const rate of input.selected) {
    if (rate.rateId || rate.sourceRateId) continue;
    choices.push({
      key: rate.key,
      selected: true,
      fromArea: null,
      inactive: !rate.active,
      draft: cloneRate(rate),
    });
  }
  for (const rate of input.catalog) {
    if (
      !rate.area_id ||
      rate.area_id === input.areaKey ||
      rate.is_default ||
      rate.active === false
    ) {
      continue;
    }
    const copy = input.selected.find((item) => item.sourceRateId === rate.id);
    choices.push({
      key: copy?.key ?? `copy-${rate.id}`,
      selected: Boolean(copy),
      fromArea: input.areaNames[rate.area_id] ?? null,
      inactive: false,
      draft: copy ? cloneRate(copy) : draftFromStoredRate(rate, input.areaKey, true),
    });
  }
  return choices;
}

export function toggleAreaRateChoice(
  choices: readonly AreaRateChoice[],
  key: string
): AreaRateChoice[] {
  return choices.flatMap((choice) => {
    if (choice.key !== key) return [choice];
    // A rate already stored on this area stays. Unchecking must not archive it.
    if (choice.draft.rateId) return [choice];
    const selected = !choice.selected;
    if (!selected && !choice.draft.sourceRateId) return [];
    return [{ ...choice, selected }];
  });
}

export function addAreaRateChoice(
  choices: readonly AreaRateChoice[],
  draft: AreaAssignedRate
): AreaRateChoice[] {
  return [
    ...choices,
    {
      key: draft.key,
      selected: true,
      fromArea: null,
      inactive: !draft.active,
      draft: cloneRate(draft),
    },
  ];
}

export function selectedAreaRates(choices: readonly AreaRateChoice[]): AreaAssignedRate[] {
  return choices.filter((choice) => choice.selected).map((choice) => cloneRate(choice.draft));
}

/** Stored rates stay. Selected new rates are added. Unselected rates are left alone. */
export function assignedAfterEdit(
  saved: readonly AreaAssignedRate[],
  choices: readonly AreaRateChoice[]
): AreaAssignedRate[] {
  const storedIds = new Set(saved.flatMap((rate) => (rate.rateId ? [rate.rateId] : [])));
  const kept = saved.map(cloneRate);
  for (const choice of choices) {
    if (!choice.selected) continue;
    if (choice.draft.rateId) {
      if (storedIds.has(choice.draft.rateId)) continue;
      kept.push(cloneRate(choice.draft));
      storedIds.add(choice.draft.rateId);
      continue;
    }
    if (choice.draft.sourceRateId && storedIds.has(choice.draft.sourceRateId)) continue;
    kept.push(cloneRate(choice.draft));
  }
  return kept;
}

/** Rates to insert for this area. Nothing is archived because it was left unselected. */
export function areaRateSavePlan(
  saved: readonly AreaAssignedRate[],
  selected: readonly AreaAssignedRate[]
): { create: AreaAssignedRate[] } {
  const storedIds = new Set(saved.flatMap((rate) => (rate.rateId ? [rate.rateId] : [])));
  return {
    create: selected
      .filter((rate) => !rate.rateId && !(rate.sourceRateId && storedIds.has(rate.sourceRateId)))
      .map(cloneRate),
  };
}

function rateSignature(rate: AreaAssignedRate): string {
  return [
    rate.rateId ?? '',
    rate.sourceRateId ?? '',
    rate.key,
    rate.name,
    rate.rateType,
    rate.hourly,
    rate.daily,
    rate.monthly,
    rate.firstHours,
    rate.firstAmount,
    rate.succeeding,
    [...rate.days].sort((a, b) => a - b).join(','),
    rate.active ? '1' : '0',
    rate.effectiveFrom ?? '',
    rate.effectiveTo ?? '',
  ].join('|');
}

export function areaEditorDirty(saved: AreaEditorSnapshot, current: AreaEditorSnapshot): boolean {
  if (saved.name !== current.name || saved.monitored !== current.monitored) return true;
  if (saved.capacity !== current.capacity) return true;
  const types = (list: readonly string[]) => [...list].sort().join(',');
  if (types(saved.vehicleTypes) !== types(current.vehicleTypes)) return true;
  const rates = (list: readonly AreaAssignedRate[]) => list.map(rateSignature).sort().join('\n');
  return rates(saved.rates) !== rates(current.rates);
}

/** Why Deactivate and Archive are refused, or null when the rate is not on an area. */
export function assignedRateBlock(
  rate: { area_id?: string | null; is_default?: boolean | null },
  areaName?: string | null
): string | null {
  if (rate.is_default || !rate.area_id) return null;
  const where = areaName?.trim() ? ` to ${areaName.trim()}` : ' to an area';
  return (
    `This rate is assigned${where}. ` +
    "Change that area's rates before deactivating or archiving it."
  );
}

export function beginAreaRateEdit(
  areaId: string,
  saved: readonly AreaAssignedRate[],
  selected: readonly AreaAssignedRate[]
) {
  session = {
    areaId,
    saved: cloneList(saved),
    selected: cloneList(selected),
    done: false,
  };
}

export function readAreaRateEdit(areaId: string): {
  saved: AreaAssignedRate[];
  selected: AreaAssignedRate[];
} | null {
  if (!session || session.areaId !== areaId) return null;
  return { saved: cloneList(session.saved), selected: cloneList(session.selected) };
}

export function finishAreaRateEdit(areaId: string, selected: readonly AreaAssignedRate[]) {
  if (!session || session.areaId !== areaId) {
    session = { areaId, saved: [], selected: cloneList(selected), done: true };
    return;
  }
  session = { ...session, selected: cloneList(selected), done: true };
}

export function takeAreaRateEdit(areaId: string): AreaAssignedRate[] | null {
  if (!session || session.areaId !== areaId || !session.done) return null;
  const selected = cloneList(session.selected);
  session = { ...session, done: false };
  return selected;
}
