/** List Your Space rates. A rate is linked to areas; its vehicles are those areas' vehicles. */

const VEHICLE_TYPES = ['car', 'suv', 'van', 'motorcycle', 'truck'] as const;

const DAY_SHORT: { value: number; short: string }[] = [
  { value: 1, short: 'Mon' },
  { value: 2, short: 'Tue' },
  { value: 3, short: 'Wed' },
  { value: 4, short: 'Thu' },
  { value: 5, short: 'Fri' },
  { value: 6, short: 'Sat' },
  { value: 0, short: 'Sun' },
];

const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
const WEEKDAYS = [1, 2, 3, 4, 5];
const WEEKENDS = [0, 6];

export const REGULAR_RATE_NAME = 'Regular Rate';

export const RATES_STEP_NOTE =
  'Configure rates for all the areas from the previous step.';

export const RATES_FEES_NOTE =
  "Discounts and other fees can be added later on the listing's menu.";

export type ListingRateType = 'hourly' | 'daily' | 'flat_then_hourly' | 'monthly';

export type ListingRateField =
  | 'rateName'
  | 'hourly'
  | 'daily'
  | 'monthly'
  | 'firstHours'
  | 'firstAmount'
  | 'succeeding';

export type ListingRateDraft = {
  key: string;
  name: string;
  rateType: ListingRateType;
  hourly: string;
  daily: string;
  monthly: string;
  firstHours: string;
  firstAmount: string;
  succeeding: string;
  /** Selected weekdays (0 = Sunday … 6 = Saturday). At least one is required. */
  days: number[];
  areaKeys: string[];
};

export type ListingRateIssue = { field: ListingRateField; message: string };

/** Text fields on the Edit rate sheet, in keyboard order. */
export type ListingRateInput =
  | 'name'
  | 'hourly'
  | 'daily'
  | 'monthly'
  | 'firstHours'
  | 'firstAmount'
  | 'succeeding';

/** The field Next focuses, or null on the last amount field (that key is Done). */
export function nextListingRateInput(
  rateType: ListingRateType,
  field: ListingRateInput
): ListingRateInput | null {
  const order: ListingRateInput[] =
    rateType === 'hourly'
      ? ['name', 'hourly']
      : rateType === 'daily'
        ? ['name', 'daily']
        : rateType === 'monthly'
          ? ['name', 'monthly']
          : ['name', 'firstHours', 'firstAmount', 'succeeding'];
  const index = order.indexOf(field);
  if (index < 0 || index === order.length - 1) return null;
  return order[index + 1];
}

type AreaRef = { key: string; name: string; vehicleTypes: readonly string[] };

export function regularListingRate(areaKeys: readonly string[]): ListingRateDraft {
  return {
    key: 'regular',
    name: REGULAR_RATE_NAME,
    rateType: 'flat_then_hourly',
    hourly: '',
    daily: '',
    monthly: '',
    firstHours: '',
    firstAmount: '',
    succeeding: '',
    days: [0, 1, 2, 3, 4, 5, 6],
    areaKeys: [...areaKeys],
  };
}

export function newListingRate(key: string, areaKeys: readonly string[]): ListingRateDraft {
  return { ...regularListingRate(areaKeys), key, name: 'Custom Rate' };
}

/** Drop area keys that were removed. New areas are not added to a rate. */
export function syncListingRateAreas(
  rates: readonly ListingRateDraft[],
  nextKeys: readonly string[]
): ListingRateDraft[] {
  const next = new Set(nextKeys);
  return rates.map((rate) => ({
    ...rate,
    areaKeys: rate.areaKeys.filter((key) => next.has(key)),
  }));
}

/** Links Regular Rate to every area. Other rates stay as they are. */
export function assignAreasToRegularRate(
  rates: readonly ListingRateDraft[],
  areaKeys: readonly string[]
): ListingRateDraft[] {
  const keys = [...areaKeys];
  return rates.map((rate) => (rate.key === 'regular' ? { ...rate, areaKeys: keys } : rate));
}

/** Vehicle types of the linked areas, in the standard order. */
export function rateVehicleTypes(
  areaKeys: readonly string[],
  areas: readonly { key: string; vehicleTypes: readonly string[] }[]
): string[] {
  const selected = new Set(areaKeys);
  const union = new Set<string>();
  for (const area of areas) {
    if (!selected.has(area.key)) continue;
    for (const type of area.vehicleTypes) union.add(type);
  }
  return VEHICLE_TYPES.filter((type) => union.has(type));
}

export function listingRateIssue(
  rate: ListingRateDraft,
  areaKeys: readonly string[]
): ListingRateIssue | null {
  const name = rate.name.trim() || 'This rate';
  if (!rate.name.trim()) return { field: 'rateName', message: 'Give the rate a name.' };
  const known = new Set(areaKeys);
  if (!rate.areaKeys.some((key) => known.has(key))) {
    return { field: 'rateName', message: `Choose at least one area for ${name}.` };
  }
  if (daysOf(rate.days).length === 0) {
    return { field: 'rateName', message: `Choose at least one day for ${name}.` };
  }
  const amountIssue = amountIssueFor(rate);
  if (amountIssue) return { field: amountIssue.field, message: `${name}: ${amountIssue.message}` };
  return null;
}

/** 'Any day', 'Weekdays', or 'Weekends' when the selection is exactly that set. */
export function listingRateDaysLabel(days: readonly number[]): string {
  const set = new Set(daysOf(days));
  if (sameDays(set, ALL_DAYS)) return 'Any day';
  if (sameDays(set, WEEKDAYS)) return 'Weekdays';
  if (sameDays(set, WEEKENDS)) return 'Weekends';
  return DAY_SHORT.filter((day) => set.has(day.value))
    .map((day) => day.short)
    .join(', ');
}

/** Problems that block leaving the Rates step. Coverage is one line per area. */
export function listingRateIssues(
  rates: readonly ListingRateDraft[],
  areas: readonly AreaRef[]
): ListingRateIssue[] {
  const keys = areas.map((area) => area.key);
  const issues: ListingRateIssue[] = [];
  for (const rate of rates) {
    const issue = listingRateIssue(rate, keys);
    if (issue) issues.push(issue);
  }
  const gaps = areas
    .map((area) => areaCoverageLine(area, rates))
    .filter((line): line is string => line != null);
  if (gaps.length) issues.push({ field: 'rateName', message: gaps.join('\n') });
  return issues;
}

function areaCoverageLine(
  area: AreaRef,
  rates: readonly ListingRateDraft[]
): string | null {
  const assigned = rates.some((rate) => rate.areaKeys.includes(area.key));
  if (!assigned) return `${area.name} doesn't have a rate.`;
  const missing = missingDays(area.key, rates);
  if (missing.length === 0) return null;
  const days = DAY_SHORT.filter((day) => missing.includes(day.value))
    .map((day) => day.short)
    .join(', ');
  return `${area.name} has no rate on ${days}.`;
}

function sameDays(selected: ReadonlySet<number>, expected: readonly number[]): boolean {
  return selected.size === expected.length && expected.every((day) => selected.has(day));
}

function missingDays(areaKey: string, rates: readonly ListingRateDraft[]): number[] {
  const covered = new Set<number>();
  for (const rate of rates) {
    if (!rate.areaKeys.includes(areaKey)) continue;
    for (const day of daysOf(rate.days)) covered.add(day);
  }
  return ALL_DAYS.filter((day) => !covered.has(day));
}

function daysOf(days: readonly number[]): number[] {
  return days.filter((day) => Number.isInteger(day) && day >= 0 && day <= 6);
}

function amountIssueFor(
  rate: ListingRateDraft
): { field: ListingRateField; message: string } | null {
  switch (rate.rateType) {
    case 'hourly':
      return amount(rate.hourly) == null
        ? { field: 'hourly', message: 'Hourly rate is required' }
        : null;
    case 'daily':
      return amount(rate.daily) == null
        ? { field: 'daily', message: 'Daily rate is required' }
        : null;
    case 'monthly':
      return amount(rate.monthly) == null
        ? { field: 'monthly', message: 'Monthly rate is required' }
        : null;
    case 'flat_then_hourly': {
      const hours = Number(rate.firstHours);
      if (!Number.isInteger(hours) || hours < 1) {
        return { field: 'firstHours', message: 'First hours must be a whole number of 1 or more' };
      }
      if (amount(rate.firstAmount) == null) {
        return { field: 'firstAmount', message: 'Flat amount is required' };
      }
      if (amount(rate.succeeding) == null) {
        return { field: 'succeeding', message: 'Succeeding hourly rate is required' };
      }
      return null;
    }
    default:
      return null;
  }
}

function amount(value: string): number | null {
  if (value.trim() === '') return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}
