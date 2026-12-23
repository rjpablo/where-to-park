export type ListingMember = {
  role: string | null | undefined;
  locationIds: string[] | null | undefined;
};

/**
 * Signed-in drivers can report a listing. Its owner, its managers, and its staff cannot.
 * Staff with no specific listings cover every listing of that operator. Staff assigned
 * only to other listings can still report this one.
 */
export function showListingReport(
  signedIn: boolean,
  member: ListingMember | null,
  locationId: string
): boolean {
  if (!signedIn) return false;
  const role = member?.role;
  if (role === 'owner' || role === 'manager') return false;
  if (role === 'staff') {
    const ids = member?.locationIds ?? [];
    const coversThisListing = ids.length === 0 || ids.includes(locationId);
    return !coversThisListing;
  }
  return true;
}
