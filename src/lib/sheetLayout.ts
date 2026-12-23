// Results sheet geometry. Worklet-safe (used from Reanimated styles and reactions).

/** Collapsed sheet height: the measured top content (handle, title, summary, slider) plus the
 *  bottom inset, clamped so it never takes most of the screen. */
export function peekHeight(
  contentHeight: number,
  bottomInset: number,
  min: number,
  maxFraction: number,
  windowHeight: number
): number {
  'worklet';
  const h = Math.ceil(Math.max(0, contentHeight) + Math.max(0, bottomInset));
  return Math.min(Math.max(h, min), Math.round(windowHeight * maxFraction));
}

/** Normal sheet height: a share of the search screen (below the header), kept above the
 *  minimized height. */
export function normalHeight(screenHeight: number, fraction: number, minimized: number): number {
  'worklet';
  return Math.max(Math.round(screenHeight * fraction), Math.ceil(minimized) + 1);
}

/** Map height when the minimized sheet covers only `underSheet` px of the map's bottom. */
export function mapHeightAboveSheet(
  screenHeight: number,
  minimized: number,
  underSheet: number
): number {
  return Math.max(0, screenHeight - minimized + underSheet);
}

/** How much of that shortened map the sheet covers at its current height. */
export function sheetCoverOnMap(sheetPx: number, minimized: number, underSheet: number): number {
  return Math.max(0, sheetPx - minimized + underSheet);
}

/** Maximized sheet height: up to `gapBelowHeader` px below the header, i.e. the search
 *  screen's height (it starts right under the header) minus the gap; kept above Normal. */
export function maximizedHeight(
  screenHeight: number,
  gapBelowHeader: number,
  normal: number
): number {
  'worklet';
  return Math.max(Math.round(screenHeight - gapBelowHeader), Math.ceil(normal) + 1);
}

export type SheetMode = 'minimized' | 'normal' | 'maximized';
export const SHEET_MODES: readonly SheetMode[] = ['minimized', 'normal', 'maximized'];

/** Maximized is off until this is set back to true. */
export const RESULT_SHEET_MAXIMIZE = false;

/** Snap modes in order. Maximized is left out while `RESULT_SHEET_MAXIMIZE` is false. */
export function sheetModes(maximize = RESULT_SHEET_MAXIMIZE): readonly SheetMode[] {
  return maximize ? SHEET_MODES : ['minimized', 'normal'];
}

/** Snap index for a mode. A maximized sheet uses Normal while Maximized is off. */
export function sheetModeIndex(mode: SheetMode, maximize = RESULT_SHEET_MAXIMIZE): number {
  const modes = sheetModes(maximize);
  const resolved: SheetMode = !maximize && mode === 'maximized' ? 'normal' : mode;
  return Math.max(0, modes.indexOf(resolved));
}
export function sheetModeAt(index: number, maximize = RESULT_SHEET_MAXIMIZE): SheetMode {
  const modes = sheetModes(maximize);
  return modes[Math.min(modes.length - 1, Math.max(0, Math.round(index)))];
}

/** Handle tap. With Maximized off: Minimized → Normal → Minimized. */
export function nextSheetMode(mode: SheetMode, maximize = RESULT_SHEET_MAXIMIZE): SheetMode {
  const modes = sheetModes(maximize);
  return modes[(sheetModeIndex(mode, maximize) + 1) % modes.length];
}

/** Minimized replaces the drag bar with an up arrow and this label. */
export const MORE_DETAILS_LABEL = 'more details';

export function sheetShowsMoreDetails(mode: SheetMode): boolean {
  return mode === 'minimized';
}

/** The results list scrolls while the sheet sits on its highest snap. A lower snap
 *  keeps the list still so a drag moves the sheet. */
export function resultsListScrolls(mode: SheetMode, maximize = RESULT_SHEET_MAXIMIZE): boolean {
  return sheetModeIndex(mode, maximize) === sheetModes(maximize).length - 1;
}
