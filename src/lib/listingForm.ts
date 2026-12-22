/** Fields the listing forms can focus when a submit is missing or invalid. */
export type ListingFieldId =
  | 'name'
  | 'capacity'
  | 'hourly'
  | 'daily'
  | 'monthly'
  | 'firstHours'
  | 'firstAmount'
  | 'succeeding'
  | 'reservationNote'
  | 'reservationFee'
  | 'overnightStart'
  | 'overnightEnd'
  | 'overnightPrice'
  | 'opens'
  | 'closes'
  | 'vehicles'
  | 'areas'
  | 'areaName'
  | 'rateName';

export type ListingIssue = { field: ListingFieldId; message: string };

export function nameListingIssue(name: string): ListingIssue | null {
  if (name.trim()) return null;
  return { field: 'name', message: 'Name is required' };
}

export function messageListingIssue(
  field: ListingFieldId,
  message: string | null
): ListingIssue | null {
  if (!message) return null;
  return { field, message };
}

export function listingIssues(candidates: (ListingIssue | null)[]): ListingIssue[] {
  return candidates.filter((issue): issue is ListingIssue => issue != null);
}

/** List Your Space step that shows this field. Areas are step 3. Rates are step 4. */
export const LISTING_STEP_COUNT = 6;

export function stepForListingField(field: ListingFieldId): number {
  if (field === 'name' || field === 'opens' || field === 'closes') return 1;
  if (field === 'vehicles' || field === 'capacity' || field === 'areas' || field === 'areaName') {
    return 3;
  }
  if (field === 'reservationNote' || field === 'reservationFee') {
    return 5;
  }
  if (field === 'overnightStart' || field === 'overnightEnd' || field === 'overnightPrice') {
    return 4;
  }
  return 4;
}
