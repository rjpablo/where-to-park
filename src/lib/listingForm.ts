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
  | 'opens'
  | 'closes'
  | 'vehicles';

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

/** List Your Space step that shows this field. Rate and capacity share step 3. */
export function stepForListingField(field: ListingFieldId): number {
  if (field === 'name' || field === 'opens' || field === 'closes' || field === 'vehicles') return 1;
  if (field === 'reservationNote') return 4;
  return 3;
}
