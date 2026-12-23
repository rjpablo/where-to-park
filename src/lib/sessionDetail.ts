/** Amount due, section titles, and labels for Reservation Detail and Session. */

export function sessionDetailInfoTitle(reservation: boolean): string {
  return reservation ? 'Reservation info' : 'Session info';
}

export function sessionReservedByTitle(): string {
  return 'Customer Info';
}

export function sessionParkingFeeLabel(): string {
  return 'Parking fee';
}

export function sessionAppliedRateLabel(): string {
  return 'Applied rate';
}

export function sessionOtherFeesLabel(): string {
  return 'Other fees';
}

/** Other fees is listed only when the stay has at least one extra charge. */
export function showOtherFees(charges: unknown[] | null | undefined): boolean {
  return (charges || []).length > 0;
}

/** Valid until belongs on Reservation info, and only while the stay is still a reservation. */
export function showReservationValidUntil(
  isReservation: boolean | null | undefined,
  validUntil: string | null | undefined
): boolean {
  return isReservation === true && !!validUntil;
}

/** Under Amount due while the stay is still a reservation. */
export function reservationParkingFeeNote(
  reservation: boolean | null | undefined
): string | null {
  return reservation === true ? 'Parking fee will be added upon check-in' : null;
}

export function sessionUserLabel(name: string | null | undefined, walkIn: boolean): string {
  const trimmed = name?.trim();
  if (trimmed) return trimmed;
  return walkIn ? 'Walk-in' : 'Driver';
}

/** Staff status text. Dates stay on Start, End, and the cancel copy. */
export function staffSessionStatusLabel(input: {
  reservation?: boolean | null;
  approvalStatus?: string | null;
  cancelledAt?: string | null;
  paymentConfirmedAt?: string | null;
  paymentSubmittedAt?: string | null;
  status?: string | null;
}): string {
  if (input.approvalStatus === 'rejected') return 'Reservation rejected';
  if (input.cancelledAt) return 'Reservation cancelled';
  if (input.reservation === true && input.approvalStatus === 'pending') return 'For approval';
  if (input.reservation === true && input.paymentConfirmedAt) return 'Ready to check in';
  if (input.reservation === true && input.paymentSubmittedAt) return 'Payment submitted';
  if (input.reservation === true && input.approvalStatus === 'approved') {
    return 'Approved for payment';
  }
  if (input.reservation === true) return 'Reservation';
  if (input.status === 'overdue') return 'Overdue';
  if (input.status === 'ended') return 'Ended';
  return 'Active';
}

export type SessionStatusTone =
  'waiting' | 'approved' | 'submitted' | 'ready' | 'active' | 'overdue' | 'ended' | 'cancelled';

/** Shown while a reservation is waiting, and again when staff approve it for payment. */
export function staffPaymentReviewNote(): string {
  return (
    'The driver will have 5 minutes to submit a payment. Once they do, you will have 5 minutes ' +
    'to confirm or reject it, or it will be automatically confirmed and the driver will be ' +
    'allowed to check in.'
  );
}

/** Driver instruction under the status on Reservation Detail and Session. */
export function driverStayInstruction(input: {
  kind?: string | null;
  paymentDueText?: string | null;
}): string | null {
  if (input.kind === 'waiting') {
    return 'You can pay the reservation fee once the operator has approved the reservation.';
  }
  if (input.kind === 'approved' && input.paymentDueText) {
    return (
      `Pay the reservation fee by ${input.paymentDueText}. ` +
      'The rest is paid at the parking location.'
    );
  }
  if (input.kind === 'payment_submitted') {
    return (
      'Proof of payment was sent. The listing can confirm or reject it. ' +
      'If they do neither, it is confirmed automatically within 5 minutes.'
    );
  }
  return null;
}

/** Staff instructions under the status on Reservation Detail and Session. */
export function staffStayInstructions(input: {
  pendingApproval?: boolean | null;
  paymentDueText?: string | null;
  paymentSubmittedAt?: string | null;
  autoCancelled?: boolean | null;
  paymentConfirmedAt?: string | null;
}): string[] {
  const lines: string[] = [];
  if (input.pendingApproval) lines.push(staffPaymentReviewNote());
  if (input.paymentDueText && !input.paymentSubmittedAt && !input.pendingApproval) {
    lines.push(`Pay by ${input.paymentDueText}`);
  }
  if (input.paymentSubmittedAt && !input.paymentConfirmedAt && !input.autoCancelled) {
    lines.push(
      'Confirm or reject this payment within 5 minutes, or it is confirmed automatically.'
    );
  }
  if (input.autoCancelled) {
    lines.push(
      input.paymentConfirmedAt
        ? 'This reservation was cancelled automatically. Check in to start the session.'
        : 'This reservation was cancelled automatically. ' +
            'The fee was not confirmed, so it cannot be checked in.'
    );
  }
  return lines;
}

/** Color group for the status value on Reservation Detail and Session. */
export function sessionStatusTone(input: {
  reservation?: boolean | null;
  approvalStatus?: string | null;
  cancelledAt?: string | null;
  paymentConfirmedAt?: string | null;
  paymentSubmittedAt?: string | null;
  status?: string | null;
}): SessionStatusTone {
  if (input.approvalStatus === 'rejected') return 'cancelled';
  if (input.cancelledAt) return 'cancelled';
  if (input.reservation === true && input.approvalStatus === 'pending') return 'waiting';
  if (input.reservation === true && input.paymentConfirmedAt) return 'ready';
  if (input.reservation === true && input.paymentSubmittedAt) return 'submitted';
  if (input.reservation === true && input.approvalStatus === 'approved') return 'approved';
  if (input.reservation === true) return 'approved';
  if (input.status === 'overdue') return 'overdue';
  if (input.status === 'ended') return 'ended';
  return 'active';
}

export function paymentProofPath(path: unknown): string | null {
  if (typeof path !== 'string') return null;
  const trimmed = path.trim();
  return trimmed ? trimmed : null;
}

export function reservationFeeListedInCharges(
  charges: { type?: string | null }[] | null | undefined
): boolean {
  return (charges || []).some((charge) => charge.type === 'reservation_fee');
}

/** Open stay that has started and has no End. Reservations stay off until convert. */
export function sessionStayRunning(input: {
  reservation?: boolean | null;
  status?: string | null;
  startedAt?: string | null;
  endAt?: string | null;
  endedAt?: string | null;
  cancelledAt?: string | null;
  now?: number;
}): boolean {
  if (input.reservation === true) return false;
  if (input.cancelledAt || input.endedAt) return false;
  if (input.status === 'ended') return false;
  if (input.endAt) return false;
  if (input.status !== 'active' && input.status !== 'overdue') return false;
  const start = input.startedAt ? Date.parse(input.startedAt) : NaN;
  const now = input.now ?? Date.now();
  if (Number.isFinite(start) && start > now) return false;
  return true;
}

export function runningAmountLabel(amountText: string, running: boolean): string {
  return running ? `${amountText} (running)` : amountText;
}

function peso(amount: unknown): string {
  const num = Number(amount);
  const fixed = (Number.isFinite(num) ? num : 0).toFixed(2);
  return `₱${fixed.endsWith('.00') ? fixed.slice(0, -3) : fixed}`;
}

export type AppliedRateAmounts = {
  rate_type?: string | null;
  hourly_amount?: unknown;
  daily_amount?: unknown;
  monthly_amount?: unknown;
  first_hours?: unknown;
  first_amount?: unknown;
  succeeding_hourly_amount?: unknown;
};

/** Rate card text, e.g. '₱50/h' or '₱50 first 3h, then ₱20/h'. */
export function appliedRateAmount(rate: AppliedRateAmounts | null | undefined): string | null {
  if (!rate) return null;
  switch (rate.rate_type) {
    case 'hourly':
      return rate.hourly_amount != null && rate.hourly_amount !== ''
        ? `${peso(rate.hourly_amount)}/h`
        : null;
    case 'daily':
      return rate.daily_amount != null && rate.daily_amount !== ''
        ? `${peso(rate.daily_amount)}/day`
        : null;
    case 'monthly':
      return rate.monthly_amount != null && rate.monthly_amount !== ''
        ? `${peso(rate.monthly_amount)}/month`
        : null;
    case 'flat_then_hourly':
      return rate.first_amount != null &&
        rate.first_amount !== '' &&
        rate.first_hours != null &&
        rate.first_hours !== ''
        ? `${peso(rate.first_amount)} first ${rate.first_hours}h, then ${peso(rate.succeeding_hourly_amount)}/h`
        : null;
    case 'free':
      return 'Free';
    default:
      return null;
  }
}

/** 'Standard Rate (₱50/h)'. Name or amount alone when the other is missing. */
export function appliedRateLabel(input: {
  name?: string | null;
  rate?: AppliedRateAmounts | null;
}): string {
  const name = input.name?.trim() || '';
  const amount = appliedRateAmount(input.rate);
  if (name && amount) return `${name} (${amount})`;
  return name || amount || '';
}

/** Prefer the set rate card, then the price object, when either has the amounts. */
export function appliedRateCard(input: {
  setRate?: (AppliedRateAmounts & { name?: string | null }) | null;
  setRateName?: string | null;
  price?: (AppliedRateAmounts & { rate_name?: string | null }) | null;
}): { name: string; rate: AppliedRateAmounts | null } {
  const setRate = input.setRate ?? null;
  const price = input.price ?? null;
  const name =
    setRate?.name?.trim() || input.setRateName?.trim() || price?.rate_name?.trim() || '';
  if (appliedRateAmount(setRate)) return { name, rate: setRate };
  if (appliedRateAmount(price)) return { name, rate: price };
  return { name, rate: setRate || price };
}

/** Unpaid reservation fee is the amount due until proof is sent. Otherwise the folio balance. */
export function sessionAmountDue(input: {
  reservation?: boolean | null;
  reservationFee?: number | string | null;
  paymentSubmittedAt?: string | null;
  paymentConfirmedAt?: string | null;
  cancelledAt?: string | null;
  balance?: number | string | null;
}): number {
  const fee = Number(input.reservationFee);
  const unpaidFee =
    input.reservation === true &&
    Number.isFinite(fee) &&
    fee > 0 &&
    !input.paymentSubmittedAt &&
    !input.paymentConfirmedAt &&
    !input.cancelledAt;
  if (unpaidFee) return Math.round(fee * 100) / 100;
  const balance = Number(input.balance ?? 0);
  return Number.isFinite(balance) ? Math.round(balance * 100) / 100 : 0;
}
