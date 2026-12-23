/** Rate types supported by the `rate_type` enum in the database. */
export const RATE_TYPES = ['hourly', 'daily', 'flat_then_hourly', 'monthly'] as const;
export type RateType = (typeof RATE_TYPES)[number];

/** List Your Space starts on flat then hourly and lists it first. */
export const LISTING_RATE_TYPES: RateType[] = ['flat_then_hourly', 'hourly', 'daily', 'monthly'];

export const RATE_TYPE_LABELS: Record<RateType, string> = {
  hourly: 'Hourly',
  daily: 'Daily',
  flat_then_hourly: 'Flat then hourly',
  monthly: 'Monthly',
};

export type DefaultRateInput = {
  rateType: RateType;
  hourly: string;
  daily: string;
  monthly: string;
  firstHours: string;
  firstAmount: string;
  succeeding: string;
};

function amount(value: string): number | null {
  if (value.trim() === '') return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export type DefaultRateField =
  'hourly' | 'daily' | 'monthly' | 'firstHours' | 'firstAmount' | 'succeeding';

const RATE_FIELD_MESSAGE: Record<DefaultRateField, string> = {
  hourly: 'Hourly rate is required',
  daily: 'Daily rate is required',
  monthly: 'Monthly rate is required',
  firstHours: 'First hours must be a whole number of 1 or more',
  firstAmount: 'Flat amount is required',
  succeeding: 'Succeeding hourly rate is required',
};

/** The first rate input that cannot be saved, or null when the chosen type is complete. */
export function invalidDefaultRateField(input: DefaultRateInput): DefaultRateField | null {
  switch (input.rateType) {
    case 'hourly':
      return amount(input.hourly) == null ? 'hourly' : null;
    case 'daily':
      return amount(input.daily) == null ? 'daily' : null;
    case 'monthly':
      return amount(input.monthly) == null ? 'monthly' : null;
    case 'flat_then_hourly': {
      const hours = Number(input.firstHours);
      if (!Number.isInteger(hours) || hours < 1) return 'firstHours';
      if (amount(input.firstAmount) == null) return 'firstAmount';
      if (amount(input.succeeding) == null) return 'succeeding';
      return null;
    }
    default:
      return null;
  }
}

/** Returns an error message, or null when the rate fields are valid for the chosen type. */
export function validateDefaultRate(input: DefaultRateInput): string | null {
  const field = invalidDefaultRateField(input);
  return field ? RATE_FIELD_MESSAGE[field] : null;
}

/** upsert_rate amount params for the chosen type; other amounts are null. */
export function defaultRateParams(input: DefaultRateInput) {
  const t = input.rateType;
  return {
    p_rate_type: t,
    p_hourly_amount: t === 'hourly' ? amount(input.hourly) : null,
    p_daily_amount: t === 'daily' ? amount(input.daily) : null,
    p_monthly_amount: t === 'monthly' ? amount(input.monthly) : null,
    p_first_hours: t === 'flat_then_hourly' ? Number(input.firstHours) : null,
    p_first_amount: t === 'flat_then_hourly' ? amount(input.firstAmount) : null,
    p_succeeding_hourly_amount: t === 'flat_then_hourly' ? amount(input.succeeding) : null,
  };
}

export function describeDefaultRate(input: DefaultRateInput): string {
  switch (input.rateType) {
    case 'hourly':
      return `₱${input.hourly}/hour`;
    case 'daily':
      return `₱${input.daily}/day`;
    case 'monthly':
      return `₱${input.monthly}/month`;
    case 'flat_then_hourly':
      return `₱${input.firstAmount} for the first ${input.firstHours}h, then ₱${input.succeeding}/hour`;
    default:
      return '';
  }
}

/** Search filter dropdown: 'All' (no rate-type filter) plus every rate type. */
export const RATE_FILTER_OPTIONS: { value: RateType | null; label: string }[] = [
  { value: null, label: 'All rate types' },
  ...RATE_TYPES.map((r) => ({ value: r, label: RATE_TYPE_LABELS[r] })),
];

export function isRateType(value: unknown): value is RateType {
  return typeof value === 'string' && (RATE_TYPES as readonly string[]).includes(value);
}

export type DefaultCandidate = {
  is_default?: boolean | null;
  rate_type: string;
  active?: boolean | null;
  effective_from?: string | null;
  effective_to?: string | null;
  days_of_week?: number[] | null;
  vehicle_type?: string | null;
  area_id?: string | null;
  slot_id?: string | null;
};

/** Whether 'Set as default' is offered for a rate. Mirrors set_default_rate (0042): any
 *  rate type (monthly too), but the default applies every day with no dates, and must be
 *  active. */
export function canBeDefault(rate: DefaultCandidate): boolean {
  if (rate.is_default) return false;
  if (rate.effective_from || rate.effective_to) return false;
  if (Array.isArray(rate.days_of_week) && rate.days_of_week.length > 0) return false;
  // The default is always applicable (0047): all vehicles, no area or spot.
  if (rate.vehicle_type || rate.area_id || rate.slot_id) return false;
  return rate.active !== false;
}

const RATE_ERRORS: Record<string, string> = {
  // PAD-6 (0096): rates belong to areas.
  area_required: 'Pick the area this rate is for.',
  area_not_found: 'That area no longer exists. Refresh the list.',
  vehicle_not_in_area: "This rate's area doesn't take that vehicle type.",
  rate_deleted: "This rate's area was deleted, so the rate can't be used again.",
  default_exists: 'This listing already has a default rate. Edit it instead.',
  cannot_delete_default:
    "The default rate can't be deleted. Make another rate the default first, then delete this one.",
  not_found: 'That rate no longer exists. Refresh the list.',
  cannot_deactivate_default:
    "The default rate can't be deactivated. Make another rate the default first.",
  cannot_archive_default: "The default rate can't be archived.",
  archive_needs_inactive: 'Deactivate the rate before archiving it.',
  rate_archived: 'That rate is archived. Restore it first (Show archived).',
  rate_assigned:
    "This rate is assigned to an area. Change that area's rates before deactivating or archiving it.",
  rate_in_use:
    'An open session uses this rate. End it or switch it to another rate, then deactivate.',
  rate_has_sessions: 'Past sessions use this rate, so it can only be archived.',
  not_authenticated: 'Sign in again to change rates.',
  'Permission denied': 'Only the listing owner or a manager can change rates.',
  name_required: 'Give the rate a name.',
  hourly_amount_required: 'Enter the hourly amount.',
  daily_amount_required: 'Enter the daily amount.',
  monthly_amount_required: 'Enter the monthly amount.',
  flat_then_hourly_fields_required:
    'Enter the first hours, their amount and the hourly amount after.',
  days_of_week_invalid: 'Pick days from Monday to Sunday.',
  default_cannot_have_dates: "The default rate can't have effective dates.",
  default_cannot_have_days: "The default rate can't be limited to days of the week.",
  default_must_be_active: 'Only an active rate can be the default.',
  default_cannot_have_vehicle:
    'The default rate applies to every vehicle. Remove its vehicle type, or use another rate.',
  default_cannot_have_area: "The default rate can't be limited to an area or spot.",
  'No rate found':
    'No rate covers this stay. Monthly rates never price a stay, so add an hourly, daily or flat rate for this time.',
};

/** Friendly text for a rate RPC error code (unknown messages pass through). */
/** set_rate_active / archive_rate error, with the open-session count for rate_in_use (0048). */
export function rateStatusErrorMessage(
  data: { error?: unknown; sessions?: unknown } | null
): string {
  const n = Number(data?.sessions);
  if (data?.error === 'rate_in_use' && Number.isFinite(n) && n > 0) {
    // 0054: sessions whose set rate is this one (Automatic is resolved and stored).
    return `${n} open session${n === 1 ? '' : 's'} (active or upcoming) use${n === 1 ? 's' : ''} this rate. End ${n === 1 ? 'it' : 'them'} or pick another rate for ${n === 1 ? 'it' : 'them'}, then deactivate.`;
  }
  return rateErrorMessage(data?.error);
}

export function rateErrorMessage(code: unknown): string {
  const key = String(code ?? '').trim();
  return RATE_ERRORS[key] ?? (key || 'Something went wrong. Try again.');
}

/** A rate's amount fields as stored (numeric columns may arrive as strings). */
export type RateAmounts = {
  rate_type: string;
  hourly_amount?: number | string | null;
  daily_amount?: number | string | null;
  monthly_amount?: number | string | null;
  first_hours?: number | string | null;
  first_amount?: number | string | null;
  succeeding_hourly_amount?: number | string | null;
};

const present = (v: unknown) => v != null && v !== '' && Number.isFinite(Number(v));

/**
 * Short price of a rate, the wording used on the Rates screen, e.g. '₱50/h',
 * '₱300/day', '₱3,000/mo', '₱100 first 3h then ₱40/h'. Null when the
 * amounts for its type are missing (callers then show 'Contact for rates').
 * `peso` formats an amount (formatPeso in the app).
 */
export function rateSummary(
  rate: RateAmounts,
  peso: (n: number | string) => string
): string | null {
  switch (rate.rate_type) {
    case 'hourly':
      return present(rate.hourly_amount) ? `${peso(rate.hourly_amount!)}/h` : null;
    case 'daily':
      return present(rate.daily_amount) ? `${peso(rate.daily_amount!)}/day` : null;
    case 'monthly':
      return present(rate.monthly_amount) ? `${peso(rate.monthly_amount!)}/mo` : null;
    case 'free':
      return 'Free';
    case 'flat_then_hourly':
      return present(rate.first_hours) &&
        present(rate.first_amount) &&
        present(rate.succeeding_hourly_amount)
        ? `${peso(rate.first_amount!)} first ${Number(rate.first_hours)}h then ${peso(rate.succeeding_hourly_amount!)}/h`
        : null;
    default:
      return null;
  }
}

export type ResultRateParts = { base: string; extra: string | null };

type ResultRateItem = {
  is_free?: boolean | null;
  starting_rate?: number | string | null;
  starting_rate_info?: RateAmounts | null;
  overnight_active?: boolean | null;
  overnight_amount?: number | string | null;
};

/** Base price for the green box, and the follow-on text that sits after it. */
function flatThenHourlyParts(
  rate: RateAmounts,
  peso: (n: number | string) => string
): ResultRateParts | null {
  if (
    rate.rate_type !== 'flat_then_hourly' ||
    !present(rate.first_hours) ||
    !present(rate.first_amount) ||
    !present(rate.succeeding_hourly_amount)
  ) {
    return null;
  }
  return {
    base: `${peso(rate.first_amount!)} for ${Number(rate.first_hours)}h`,
    extra: `then ${peso(rate.succeeding_hourly_amount!)} per succ. hour`,
  };
}

/**
 * Result row rate. Hourly still wins when a starting hourly amount is present.
 * Otherwise the listing's other rate is split into the base price and any
 * follow-on text. Missing amounts read See rates.
 */
export function resultRateParts(
  item: ResultRateItem,
  peso: (n: number | string) => string
): ResultRateParts {
  if (item.is_free || item.starting_rate_info?.rate_type === 'free') {
    return { base: 'Free', extra: null };
  }
  if (item.overnight_active && present(item.overnight_amount)) {
    return { base: `${peso(item.overnight_amount!)} overnight`, extra: null };
  }
  if (present(item.starting_rate)) return { base: `${peso(item.starting_rate!)}/h`, extra: null };
  const info = item.starting_rate_info;
  if (info) {
    const flat = flatThenHourlyParts(info, peso);
    if (flat) return flat;
    const summary = rateSummary(info, peso);
    if (summary) return { base: summary, extra: null };
  }
  return { base: 'See rates', extra: null };
}

/** Result card price: the hourly starting rate as before, else the listing's other rate
 *  (search_nearby.starting_rate_info, 0061: flat then hourly, daily, monthly), else 'See rates'. */
export function cardRateText(item: ResultRateItem, peso: (n: number | string) => string): string {
  const { base, extra } = resultRateParts(item, peso);
  return extra ? `${base} ${extra}` : base;
}
