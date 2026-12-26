/**
 * Where an owner lands for one listing: Availability (`/operator/availability`).
 * List Your Space opens it after a submit, and My listings opens it for a chosen
 * listing. The listing menu (`/operator/hub/<id>`) is opened from the hamburger
 * on Availability.
 */
export function listingLandingRoute(locationId: string) {
  return { pathname: '/operator/availability' as const, params: { locationId } };
}

/** The listing menu: Edit, Areas, Rates, Staff, and the rest. */
export function listingMenuRoute(locationId: string) {
  return { pathname: '/operator/hub/[id]' as const, params: { id: locationId } };
}
