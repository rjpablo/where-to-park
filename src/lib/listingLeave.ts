export const LISTING_LEAVE_TITLE = 'Leave this form?';
export const LISTING_LEAVE_BODY = 'What you entered will not be saved.';

/** A listing form asks before it closes, unless a save is already leaving on purpose. */
export function listingLeaveAction(leavingOnPurpose: boolean): 'leave' | 'confirm' {
  return leavingOnPurpose ? 'leave' : 'confirm';
}
