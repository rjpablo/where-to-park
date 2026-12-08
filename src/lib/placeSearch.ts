// What Find Parking does after the map moves. Choosing a place searches it.
// Panning, zooming, or the current-location button only offer Search this area.

export type MapMoveReason = 'place' | 'recenter' | 'gesture' | 'camera';

export function followUpForMapMove(reason: MapMoveReason): 'search' | 'offer' | 'none' {
  if (reason === 'place') return 'search';
  if (reason === 'recenter' || reason === 'gesture') return 'offer';
  return 'none';
}

/** Every parking search drops the results sheet so the map stays visible. */
export function resultsSheetForSearch(): 'minimized' {
  return 'minimized';
}
