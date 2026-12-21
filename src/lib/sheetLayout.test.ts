import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mapHeightAboveSheet,
  maximizedHeight,
  MORE_DETAILS_LABEL,
  RESULT_SHEET_MAXIMIZE,
  nextSheetMode,
  sheetShowsMoreDetails,
  resultsListScrolls,
  normalHeight,
  peekHeight,
  sheetCoverOnMap,
  sheetModeAt,
  sheetModeIndex,
} from './sheetLayout.ts';

test('peekHeight fits the content plus the bottom inset, within limits', () => {
  assert.equal(peekHeight(150.2, 0, 120, 0.5, 800), 151);
  assert.equal(peekHeight(150, 24, 120, 0.5, 800), 174);
  assert.equal(peekHeight(40, 0, 120, 0.5, 800), 120);
  assert.equal(peekHeight(700, 0, 120, 0.5, 800), 400);
});

test('normalHeight: 58.5% of the search screen, above Minimized', () => {
  assert.equal(normalHeight(804, 0.585, 217), 470); // 412x860 web: screen 804 below a 56 px header
  assert.equal(normalHeight(684, 0.585, 217), 400); // 360x740
  assert.equal(normalHeight(512, 0.585, 217), 300); // 320x568
  assert.equal(normalHeight(300, 0.585, 217), 218); // never at or below Minimized
});

test('maximizedHeight: 10 px of map between the header and the sheet', () => {
  assert.equal(maximizedHeight(804, 10, 523), 794);
  assert.equal(maximizedHeight(512, 10, 333), 502);
  assert.equal(maximizedHeight(200, 10, 218), 219); // stays above Normal
});

test('map ends just under the minimized sheet, so its centre stays visible', () => {
  assert.equal(mapHeightAboveSheet(800, 170, 8), 638);
  assert.equal(mapHeightAboveSheet(170, 200, 8), 0);
  assert.equal(sheetCoverOnMap(170, 170, 8), 8);
  assert.equal(sheetCoverOnMap(520, 170, 8), 358);
});

test('sheet modes: Maximized is off, so the handle cycles Minimized and Normal', () => {
  assert.equal(RESULT_SHEET_MAXIMIZE, false);
  assert.equal(sheetModeIndex('minimized'), 0);
  assert.equal(sheetModeIndex('normal'), 1);
  assert.equal(sheetModeIndex('maximized'), 1);
  assert.equal(sheetModeAt(1.2), 'normal');
  assert.equal(sheetModeAt(-1), 'minimized');
  assert.equal(sheetModeAt(5), 'normal');
  assert.equal(nextSheetMode('minimized'), 'normal');
  assert.equal(nextSheetMode('normal'), 'minimized');
  assert.equal(nextSheetMode('maximized'), 'minimized');
  assert.equal(MORE_DETAILS_LABEL, 'more details');
  assert.equal(sheetShowsMoreDetails('minimized'), true);
  assert.equal(sheetShowsMoreDetails('normal'), false);
  assert.equal(sheetShowsMoreDetails('maximized'), false);
  assert.equal(resultsListScrolls('minimized'), false);
  assert.equal(resultsListScrolls('normal'), true);
  assert.equal(resultsListScrolls('maximized'), true);
});

test('turning Maximized back on restores the three-height cycle', () => {
  assert.equal(sheetModeIndex('maximized', true), 2);
  assert.equal(sheetModeAt(5, true), 'maximized');
  assert.equal(nextSheetMode('normal', true), 'maximized');
  assert.equal(nextSheetMode('maximized', true), 'minimized');
  assert.equal(resultsListScrolls('normal', true), false);
  assert.equal(resultsListScrolls('maximized', true), true);
});
