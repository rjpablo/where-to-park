/** Dropdown value for typing a vehicle instead of picking a saved one. */
export const INPUT_VEHICLE = 'input';

/** Schedule label when the reservation starts as soon as possible. */
export const RESERVATION_ASAP_LABEL = 'ASAP';

export function reservationStartLabel(
  startAsap: boolean,
  formattedStart: string | null | undefined
): string {
  if (startAsap) return RESERVATION_ASAP_LABEL;
  return formattedStart || '—';
}

export type DriverSessionKind =
  | 'waiting'
  | 'approved'
  | 'payment_submitted'
  | 'ready'
  | 'active'
  | 'previous'
  | 'rejected'
  | 'cancelled';

export const DRIVER_SESSION_SECTIONS: { kind: DriverSessionKind; title: string }[] = [
  { kind: 'waiting', title: 'Waiting for approval' },
  { kind: 'approved', title: 'Approved for payment' },
  { kind: 'payment_submitted', title: 'Payment submitted' },
  { kind: 'ready', title: 'Ready to check in' },
  { kind: 'active', title: 'Active' },
  { kind: 'previous', title: 'Previous' },
  { kind: 'rejected', title: 'Rejected' },
  { kind: 'cancelled', title: 'Cancelled' },
];

type PolicyRow = { reservations_enabled?: boolean | null };

/** PostgREST may hand back the one policy row as an object or a one-element array. */
function onePolicy(policies: unknown): PolicyRow | null {
  if (Array.isArray(policies)) return (policies[0] as PolicyRow) ?? null;
  if (policies && typeof policies === 'object') return policies as PolicyRow;
  return null;
}

/** True only when the listing policy explicitly allows driver requests. */
export function reservationsAllowed(policies: unknown): boolean {
  return onePolicy(policies)?.reservations_enabled === true;
}

/** Shown on Sessions and Reservations when the listing is not taking requests. */
export function reservationsDisabledNote(policies: unknown): string | null {
  if (reservationsAllowed(policies)) return null;
  return (
    'This listing is not accepting reservations. ' +
    'To start accepting them, turn on reservation requests in Edit details.'
  );
}

/** A saved vehicle with no plate cannot be used on a reservation. */
export function savedVehicleNoPlateError(plate: string | null | undefined): string | null {
  if (String(plate || '').trim()) return null;
  return (
    'The selected vehicle has no plate number. ' +
    'Edit the vehicle\'s plate number in "Saved Vehicles" or select another option'
  );
}

/** Operator note shown to a driver after they request a spot. */
export const RESERVATION_NOTE_MAX = 500;

/** Blank becomes null. The text is otherwise unchanged, including when it is too long. */
export function normalizeReservationNote(raw: string | null | undefined): string | null {
  const text = raw?.trim() ?? '';
  return text ? text : null;
}

/** Why a note cannot be saved, or null when it is empty or short enough. */
export function reservationNoteError(raw: string | null | undefined): string | null {
  const text = normalizeReservationNote(raw);
  if (text && text.length > RESERVATION_NOTE_MAX) {
    return `Keep the note to ${RESERVATION_NOTE_MAX} characters.`;
  }
  return null;
}

/** The note to show the driver, or null when the listing left none. */
export function reservationDriverNote(note: unknown): string | null {
  if (typeof note !== 'string') return null;
  return normalizeReservationNote(note);
}

type AreaPick = {
  is_main?: boolean | null;
  name?: string | null;
  sort_order?: number | null;
  vehicle_types?: string[] | null;
};

/** The area a driver request is assigned: main when it takes the vehicle, else the next. */
export function areaForVehicle<T extends AreaPick>(
  areas: T[],
  vehicle: string | null | undefined
): T | null {
  if (!vehicle) return null;
  const takes = (area: AreaPick) => {
    const types = area.vehicle_types;
    return !types || types.length === 0 || types.includes(vehicle);
  };
  return (
    [...areas]
      .sort(
        (a, b) =>
          Number(!!b.is_main) - Number(!!a.is_main) ||
          (a.sort_order ?? 0) - (b.sort_order ?? 0) ||
          String(a.name ?? '').localeCompare(String(b.name ?? ''))
      )
      .find(takes) ?? null
  );
}

type KindInput = {
  approval_status?: string | null;
  cancelled_at?: string | null;
  status?: string | null;
  started_at?: string | null;
  is_reservation?: boolean | null;
  payment_submitted_at?: string | null;
  payment_confirmed_at?: string | null;
  auto_cancelled_at?: string | null;
};

/** Driver may attach or replace proof until the owner confirms payment. */
export function canDriverPayReservation(s: KindInput): boolean {
  if (s.approval_status !== 'approved' || s.payment_confirmed_at) return false;
  if (s.cancelled_at || s.auto_cancelled_at) return false;
  return s.is_reservation !== false;
}

/** After a new request, leave the form so Back does not reopen it. */
export function reservationAfterSubmitNav(locationId: string, sessionId: string) {
  return {
    leaveFormTo: `/location/${locationId}`,
    session: `/sessions/${sessionId}`,
  };
}

/** Staff may cancel an approved reservation only before the driver pays the fee. */
export function canStaffCancelReservation(s: KindInput): boolean {
  if (s.cancelled_at || s.approval_status === 'rejected' || s.approval_status === 'pending') {
    return false;
  }
  if (s.status && !['active', 'overdue'].includes(s.status)) return false;
  if (s.is_reservation !== true) return false;
  if (s.payment_submitted_at || s.payment_confirmed_at) return false;
  return true;
}

/** Driver may cancel any reservation that has not been converted. */
export function canDriverCancelReservation(s: KindInput): boolean {
  if (s.cancelled_at || s.approval_status === 'rejected') return false;
  if (s.status && !['active', 'overdue'].includes(s.status)) return false;
  if (s.is_reservation === false) return false;
  if (s.is_reservation === true) return true;
  const start = s.started_at ? new Date(s.started_at).getTime() : NaN;
  return Number.isFinite(start) && start > Date.now();
}

/** How a driver's own session is grouped. Rejected stays distinct from cancelled. */
export function driverSessionKind(s: KindInput, now = Date.now()): DriverSessionKind {
  if (s.approval_status === 'rejected') return 'rejected';
  if (s.cancelled_at && !s.auto_cancelled_at) return 'cancelled';
  const flagged = s.is_reservation === true;
  const start = s.started_at ? new Date(s.started_at).getTime() : NaN;
  const future = Number.isFinite(start) && start > now;
  const reservation = flagged || (s.is_reservation !== false && future);
  if (reservation && s.status !== 'ended') {
    if (s.approval_status === 'pending') return 'waiting';
    if (s.payment_confirmed_at) return 'ready';
    if (s.payment_submitted_at) return 'payment_submitted';
    return 'approved';
  }
  if (s.auto_cancelled_at) return 'cancelled';
  if (s.status === 'active' || s.status === 'overdue') return 'active';
  return 'previous';
}

const ERRORS: Record<string, string> = {
  reservations_disabled: 'This listing is not taking reservation requests.',
  start_required: 'Enter a start date and time.',
  start_not_future: 'The start has to be in the future.',
  end_required: 'Enter an end date and time.',
  end_before_start: 'End must be after the start.',
  no_applicable_rate: 'No rate applies to this vehicle for that stay.',
  no_area: 'No area at this listing takes this vehicle type.',
  nickname_required: 'Enter a name to save this vehicle.',
  vehicle_not_found: 'That saved vehicle is no longer available.',
  plate_required: 'Enter a plate number.',
  vehicle_required: 'Choose a vehicle type.',
  not_pending: 'This reservation can no longer be changed.',
  same_plate_overlap:
    'This reservation overlaps another reservation for the same plate, so it cannot be approved.',
  note_too_long: `Keep the note to ${RESERVATION_NOTE_MAX} characters.`,
  not_authenticated: 'Sign in to reserve a spot.',
  not_found: 'That listing or reservation could not be found.',
  'Permission denied': "You don't have access to do that.",
  already_started: 'This reservation has already started.',
  reservation_fee_required: 'Enter a reservation fee of at least ₱1.',
  reservation_window_invalid: 'Enter at least 1 minute for each reservation window.',
  free_no_reservations: 'Free parking cannot take reservation requests.',
  reservations_block_free: 'Turn reservation requests off before turning free parking on.',
  payment_window_closed: 'The payment window for this reservation has ended.',
  payment_confirmed: 'This payment has already been confirmed.',
  fee_already_paid:
    'The reservation fee has already been paid, so this reservation cannot be cancelled.',
  payment_required: 'Confirm the reservation payment first.',
  not_approved: 'Approve the reservation first.',
  session_not_active: 'This reservation is already closed.',
  area_not_found: 'That area no longer exists.',
  vehicle_not_allowed: "This vehicle type isn't allowed in that area.",
};

export function reservationErrorMessage(code: unknown): string {
  const c = String(code ?? '');
  return ERRORS[c] || c || 'Something went wrong';
}

export type PlannedPriceLine = { label: string; amount: number };

/** What to show under the total: billed time, the sentence that explains it, and each rate. */
export type PlannedPriceDetail = {
  amount: number | null;
  summary: string | null;
  note: string | null;
  lines: PlannedPriceLine[];
};

function finite(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/** One rate in a price breakdown. A flat rate becomes the flat window plus succeeding hours. */
function pricePartLines(part: Record<string, unknown>, named: boolean): PlannedPriceLine[] {
  const amount = finite(part.amount);
  if (amount == null) return [];
  const name = String(part.rate_name || 'Rate');
  const months = finite(part.months);
  if (months != null && months > 0) return [{ label: `${name}: ${months} mo`, amount }];

  if (part.rate_type === 'free') return [{ label: 'Free', amount: 0 }];

  if (part.rate_type === 'overnight') {
    const nights = finite(part.nights);
    const n = nights != null && nights > 0 ? nights : 1;
    return [{ label: `Overnight: ${n} ${n === 1 ? 'night' : 'nights'}`, amount }];
  }

  const firstHours = finite(part.first_hours);
  const firstAmount = finite(part.first_amount);
  if (
    part.rate_type === 'flat_then_hourly' &&
    firstHours != null &&
    firstHours > 0 &&
    firstAmount != null
  ) {
    const prefix = named ? `${name} · ` : '';
    const lines: PlannedPriceLine[] = [
      { label: `${prefix}Flat for first ${firstHours}h`, amount: firstAmount },
    ];
    const succeedingHours = finite(part.succeeding_hours);
    const succeedingAmount = finite(part.succeeding_amount);
    if (succeedingHours != null && succeedingHours > 0 && succeedingAmount != null) {
      lines.push({
        label: `${prefix}${succeedingHours} succeeding ${succeedingHours === 1 ? 'hour' : 'hours'}`,
        amount: succeedingAmount,
      });
    }
    return lines;
  }

  const hours = finite(part.hours);
  if (hours != null) return [{ label: `${name}: ${hours}h`, amount }];
  return [{ label: name, amount }];
}

/** Reads a session_price / reservation quote object. Null when it has nothing to show. */
export function plannedPriceDetail(price: unknown): PlannedPriceDetail | null {
  if (!price || typeof price !== 'object') return null;
  const row = price as Record<string, unknown>;
  const amount = finite(row.amount);
  const parts = Array.isArray(row.breakdown) ? row.breakdown : [];
  const named = parts.length > 1;
  const lines: PlannedPriceLine[] = [];
  let monthly = false;
  for (const part of parts) {
    if (!part || typeof part !== 'object') continue;
    const p = part as Record<string, unknown>;
    if (finite(p.months) != null && finite(p.months)! > 0) monthly = true;
    lines.push(...pricePartLines(p, named));
  }
  const billedMonths = finite(row.billed_months);
  const billedHours = finite(row.billed_hours);
  let summary: string | null = null;
  if (monthly || (billedMonths != null && billedMonths > 0)) {
    const n = billedMonths != null && billedMonths > 0 ? billedMonths : null;
    summary =
      n == null ? 'Billed in started months' : `${n} ${n === 1 ? 'month' : 'months'} billed`;
  } else if (billedHours != null && billedHours > 0) {
    summary = `${billedHours} ${billedHours === 1 ? 'hour' : 'hours'} billed`;
  }
  if (amount == null && lines.length === 0 && !summary) return null;
  return { amount, summary, note: null, lines };
}

function peso(n: unknown): string {
  const num = Number(n ?? 0);
  const fixed = (Number.isFinite(num) ? num : 0).toFixed(2);
  return `₱${fixed.endsWith('.00') ? fixed.slice(0, -3) : fixed}`;
}

/** Rate name and amounts, used when a reservation has no End and no stay total. */
export function reservationRateLine(price: unknown): string | null {
  if (!price || typeof price !== 'object') return null;
  const row = price as Record<string, unknown>;
  const name = String(row.rate_name || '').trim();
  let detail = '';
  switch (row.rate_type) {
    case 'hourly':
      if (row.hourly_amount != null) detail = `${peso(row.hourly_amount)}/h`;
      break;
    case 'daily':
      if (row.daily_amount != null) detail = `${peso(row.daily_amount)}/day`;
      break;
    case 'monthly':
      if (row.monthly_amount != null) detail = `${peso(row.monthly_amount)}/month`;
      break;
    case 'flat_then_hourly':
      if (row.first_amount != null && row.first_hours != null) {
        detail =
          `${peso(row.first_amount)} first ${row.first_hours}h, then ` +
          `${peso(row.succeeding_hourly_amount)}/h`;
      }
      break;
    case 'free':
      detail = 'Free';
      break;
  }
  if (name && detail) return `${name} (${detail})`;
  return name || detail || null;
}

/** Header title before a reservation is converted to a session. */
export function sessionScreenTitle(isReservation: boolean): string {
  return isReservation ? 'Reservation Detail' : 'Session';
}

const VALIDITY_DEFAULT_MINUTES = 30;

/** Listing validity as minutes, hours, or days, matching the operator setting. */
function validityPhrase(minutes: number | null | undefined): string {
  const n = Number(minutes);
  const total = Number.isFinite(n) && n >= 1 ? n : VALIDITY_DEFAULT_MINUTES;
  if (total % 1440 === 0) {
    const days = total / 1440;
    return `${days} ${days === 1 ? 'day' : 'days'}`;
  }
  if (total % 60 === 0) {
    const hours = total / 60;
    return `${hours} ${hours === 1 ? 'hour' : 'hours'}`;
  }
  return `${total} ${total === 1 ? 'minute' : 'minutes'}`;
}

/** Review details note: non-refundable fee, arrival window, then how the fee is paid. */
export function reservationReviewFeeNote(
  skipApproval: boolean,
  validityMinutes: number | null | undefined
): string {
  const pay = skipApproval
    ? 'The reservation fee is paid online now. The rest is paid at the parking location.'
    : 'The reservation fee is paid online after the reservation is approved. The rest is paid at the parking location.';
  return (
    'PLEASE READ: The reservation fee is non-refundable. You will have ' +
    `${validityPhrase(validityMinutes)} to arrive at the location once the reservation fee has been confirmed. ` +
    'If you do not arrive on time, the reservation fee is forfeited. ' +
    pay
  );
}
