export type ListingRelease = {
  publish: boolean;
  verify: boolean;
};

/** Both choices start off. A person who is not an admin cannot set either one. */
export function listingReleaseForSubmit(
  isAdmin: boolean,
  publish: boolean,
  verify: boolean
): ListingRelease {
  if (!isAdmin) return { publish: false, verify: false };
  return { publish, verify };
}

const CAN_STILL_EDIT =
  'You can change the details or add areas, rates, and fees while it is being reviewed.';

/** Submit for review, or Publish now when that switch is on. */
export function listingSubmitTitle(publish: boolean): string {
  return publish ? 'Publish now' : 'Submit for review';
}

/** The note on the last step of List Your Space. */
export function listingReleaseNote(release: ListingRelease): string {
  if (release.verify && release.publish) {
    return `This listing will be verified and published. ${CAN_STILL_EDIT}`;
  }
  if (release.verify) {
    return `This listing will be verified and stay hidden until it is published. ${CAN_STILL_EDIT}`;
  }
  if (release.publish) {
    return `This listing will be published and stay unverified. ${CAN_STILL_EDIT}`;
  }
  return `Your listing stays hidden until an admin publishes it. ${CAN_STILL_EDIT}`;
}
