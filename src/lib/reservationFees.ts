/** Operator reservation fee report: tabs, totals, and payment details. */

export const RESERVATION_FEE_TABS = ['pending_validation', 'approved', 'paid', 'invalid'] as const;

export type ReservationFeeTab = (typeof RESERVATION_FEE_TABS)[number];

export const RESERVATION_FEE_TAB_LABELS: Record<ReservationFeeTab, string> = {
  pending_validation: 'Pending Validation',
  approved: 'Approved',
  paid: 'Paid',
  invalid: 'Invalid',
};

export type ReservationFeeItem = {
  paymentId: string;
  sessionId: string;
  locationId: string;
  listing: string;
  plate: string;
  vehicleType: string;
  startedAt: string | null;
  startAsap: boolean;
  reservation: boolean;
  collectedAt: string;
  amount: number;
  platformChargePercent: number;
  platformCharge: number;
  operatorAmount: number;
  payoutStatus: ReservationFeeTab;
  method: string;
  receiptPath: string | null;
};

export type ReservationFeeTabReport = {
  count: number;
  collected: number;
  platformCharge: number;
  operatorAmount: number;
  items: ReservationFeeItem[];
};

export type ReservationFeesReport = Record<ReservationFeeTab, ReservationFeeTabReport>;

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function peso(amount: number): string {
  const n = Number.isFinite(amount) ? amount : 0;
  const sign = n < 0 ? '-' : '';
  const [whole, frac] = Math.abs(n).toFixed(2).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return frac === '00' ? `₱${sign}${grouped}` : `₱${sign}${grouped}.${frac}`;
}

export function reservationFeePeso(amount: number): string {
  return peso(amount);
}

/** Payout amounts always keep two decimal places, such as ₱16.00. */
export function reservationFeePayoutPeso(amount: number): string {
  const n = Number.isFinite(amount) ? amount : 0;
  const sign = n < 0 ? '-' : '';
  const [whole, frac] = Math.abs(n).toFixed(2).split('.');
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `₱${sign}${grouped}.${frac}`;
}

const MANILA_MS = 8 * 3600_000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Manila calendar day (YYYY-MM-DD) of a collected fee. */
export function reservationFeeManilaDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Date(d.getTime() + MANILA_MS).toISOString().slice(0, 10);
}

/** 23 Dec 2026, from a Manila YYYY-MM-DD. */
export function formatReservationFeeDate(date: string): string {
  if (!DATE_RE.test(date)) return date;
  const [y, m, day] = date.split('-').map(Number);
  if (!MONTHS[m - 1]) return date;
  return `${day} ${MONTHS[m - 1]} ${y}`;
}

export type ReservationFeeDateGroup = {
  date: string;
  label: string;
  items: ReservationFeeItem[];
};

function collectedAtMs(iso: string): number {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : Number.NEGATIVE_INFINITY;
}

/** Newest first, grouped by Manila calendar day. */
export function groupReservationFeesByDate(items: ReservationFeeItem[]): ReservationFeeDateGroup[] {
  const sorted = [...items].sort((a, b) => {
    const diff = collectedAtMs(b.collectedAt) - collectedAtMs(a.collectedAt);
    if (diff !== 0) return diff;
    return a.paymentId.localeCompare(b.paymentId);
  });
  const groups: ReservationFeeDateGroup[] = [];
  for (const item of sorted) {
    const date = reservationFeeManilaDate(item.collectedAt);
    const last = groups[groups.length - 1];
    if (last && last.date === date) {
      last.items.push(item);
      continue;
    }
    groups.push({
      date,
      label: date ? formatReservationFeeDate(date) : 'Unknown date',
      items: [item],
    });
  }
  return groups;
}

export function reservationFeeTabLabel(tab: ReservationFeeTab): string {
  return RESERVATION_FEE_TAB_LABELS[tab];
}

export function parseReservationFeeTab(value: unknown): ReservationFeeTab | null {
  return RESERVATION_FEE_TABS.includes(value as ReservationFeeTab)
    ? (value as ReservationFeeTab)
    : null;
}

/** Platform charge and operator cut for a collected fee. Default listing charge is 20%. */
export function reservationFeeSplit(
  amount: number,
  percent = 20
): { platformCharge: number; operatorAmount: number } {
  const fee = Number.isFinite(amount) ? amount : 0;
  const rate = Number.isFinite(percent) ? percent : 20;
  const platformCharge = Math.round(fee * rate) / 100;
  return {
    platformCharge,
    operatorAmount: Math.round((fee - platformCharge) * 100) / 100,
  };
}

export function reservationFeePaymentType(method: string | null | undefined): string {
  if (method === 'gcash') return 'GCash';
  if (method === 'maya') return 'Maya';
  if (method === 'cash') return 'Cash';
  if (method === 'card') return 'Card';
  if (method === 'other' || !method) return 'GCash or Maya';
  return method;
}

export function reservationFeeVehicleLabel(type: string | null | undefined): string {
  if (type === 'motorcycle') return 'Motorcycle';
  if (type === 'car') return 'Car';
  if (type === 'van') return 'Van';
  if (type === 'truck') return 'Truck';
  return type?.trim() || '';
}

function emptyTab(): ReservationFeeTabReport {
  return { count: 0, collected: 0, platformCharge: 0, operatorAmount: 0, items: [] };
}

export function parseReservationFeeItem(value: unknown): ReservationFeeItem | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  const paymentId = text(row.payment_id);
  const sessionId = text(row.session_id);
  const status = parseReservationFeeTab(row.payout_status);
  if (!paymentId || !sessionId || !status) return null;
  return {
    paymentId,
    sessionId,
    locationId: text(row.location_id),
    listing: text(row.listing),
    plate: text(row.plate),
    vehicleType: text(row.vehicle_type),
    startedAt: text(row.started_at) || null,
    startAsap: row.start_asap === true,
    reservation: row.is_reservation === true,
    collectedAt: text(row.collected_at),
    amount: num(row.amount),
    platformChargePercent: num(row.platform_charge_percent) || 20,
    platformCharge: num(row.platform_charge),
    operatorAmount: num(row.operator_amount),
    payoutStatus: status,
    method: text(row.method),
    receiptPath: text(row.receipt_path) || null,
  };
}

function parseTab(value: unknown): ReservationFeeTabReport {
  if (!value || typeof value !== 'object') return emptyTab();
  const row = value as Record<string, unknown>;
  const items = Array.isArray(row.items)
    ? row.items.map(parseReservationFeeItem).filter((item): item is ReservationFeeItem => !!item)
    : [];
  return {
    count: Number.isFinite(Number(row.count)) ? Number(row.count) : items.length,
    collected: num(row.collected),
    platformCharge: num(row.platform_charge),
    operatorAmount: num(row.operator_amount),
    items,
  };
}

export function parseReservationFeesReport(
  value: unknown
): ReservationFeesReport | { error: string } {
  if (!value || typeof value !== 'object') return { error: 'Could not load reservation earnings.' };
  const row = value as Record<string, unknown>;
  if (typeof row.error === 'string' && row.error) {
    return { error: reservationFeesError(row.error) };
  }
  const tabs = row.tabs && typeof row.tabs === 'object' ? (row.tabs as Record<string, unknown>) : {};
  return {
    pending_validation: parseTab(tabs.pending_validation),
    approved: parseTab(tabs.approved),
    paid: parseTab(tabs.paid),
    invalid: parseTab(tabs.invalid),
  };
}

export function parseReservationFeePayment(
  value: unknown
): ReservationFeeItem | { error: string } {
  if (!value || typeof value !== 'object') return { error: 'Could not load this payment.' };
  const row = value as Record<string, unknown>;
  if (typeof row.error === 'string' && row.error) {
    return { error: reservationFeesError(row.error) };
  }
  const item = parseReservationFeeItem(row.payment);
  return item ?? { error: 'Could not load this payment.' };
}

export function reservationFeesError(code: string | null | undefined): string {
  if (code === 'Permission denied') return 'Owners and managers only.';
  if (code === 'not_authenticated') return 'Sign in to see this report.';
  if (code === 'not_found') return 'Payment not found.';
  return 'Could not load reservation earnings.';
}

export function reservationFeeSessionHref(sessionId: string): string {
  return `/staff/session?id=${encodeURIComponent(sessionId)}`;
}
