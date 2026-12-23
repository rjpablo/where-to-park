export const PAYMENT_OPTION_TYPES = ['gcash', 'maya'] as const;
export type PaymentOptionType = (typeof PAYMENT_OPTION_TYPES)[number];

export type PaymentOption = {
  id: string;
  type: PaymentOptionType;
  account_name: string;
  account_no: string;
  qr_path: string;
};

export function paymentOptionTypeLabel(type: string | null | undefined): string {
  if (type === 'maya') return 'Maya';
  if (type === 'gcash') return 'GCash';
  return '';
}

export function parsePaymentOptionType(value: unknown): PaymentOptionType | null {
  return value === 'gcash' || value === 'maya' ? value : null;
}

export function parsePaymentOptions(value: unknown): PaymentOption[] {
  if (!Array.isArray(value)) return [];
  const rows: PaymentOption[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const type = parsePaymentOptionType(row.type);
    const id = typeof row.id === 'string' ? row.id : '';
    const accountName = typeof row.account_name === 'string' ? row.account_name.trim() : '';
    const accountNo = typeof row.account_no === 'string' ? row.account_no.trim() : '';
    const qrPath = typeof row.qr_path === 'string' ? row.qr_path.trim() : '';
    if (!id || !type || !accountName || !accountNo || !qrPath) continue;
    rows.push({
      id,
      type,
      account_name: accountName,
      account_no: accountNo,
      qr_path: qrPath,
    });
  }
  return rows;
}

export function paymentOptionFormError(input: {
  type?: string | null;
  accountName?: string | null;
  accountNo?: string | null;
  hasQr?: boolean | null;
}): string | null {
  if (!parsePaymentOptionType(input.type)) return 'Choose GCash or Maya.';
  const name = (input.accountName || '').trim();
  if (!name) return 'Enter the account name.';
  if (name.length > 80) return 'Account name must be 80 characters or fewer.';
  const no = (input.accountNo || '').trim();
  if (!/^[0-9]{1,20}$/.test(no)) return 'Enter the account number.';
  if (!input.hasQr) return 'Add a QR code.';
  return null;
}

export function paymentOptionQrFilename(type: PaymentOptionType, accountNo: string): string {
  return `${type}-${accountNo}-qr.jpg`;
}
