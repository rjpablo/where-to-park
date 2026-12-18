export const LISTING_LEAVE_TITLE = 'Leave this form?';
export const LISTING_LEAVE_BODY = 'What you entered will not be saved.';

/** A listing form asks before it closes, unless a save is already leaving on purpose. */
export function listingLeaveAction(leavingOnPurpose: boolean): 'leave' | 'confirm' {
  return leavingOnPurpose ? 'leave' : 'confirm';
}

/** The Area editor asks only after a change, and never when a save is already leaving. */
export function leaveWhenDirty(dirty: boolean, leavingOnPurpose: boolean): 'leave' | 'confirm' {
  if (leavingOnPurpose || !dirty) return 'leave';
  return 'confirm';
}
