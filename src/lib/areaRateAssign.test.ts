import assert from 'node:assert/strict';
import test from 'node:test';
import {
  activeAreaRates,
  addAreaRateChoice,
  areaEditorDirty,
  areaRateSavePlan,
  assignedAfterEdit,
  assignedRateBlock,
  beginAreaRateEdit,
  buildAreaRateChoices,
  draftFromStoredRate,
  finishAreaRateEdit,
  readAreaRateEdit,
  selectedAreaRates,
  takeAreaRateEdit,
  toggleAreaRateChoice,
  type AreaAssignedRate,
  type StoredAreaRate,
} from './areaRateAssign.ts';

const weekday: StoredAreaRate = {
  id: 'week',
  name: 'Weekday',
  area_id: 'main',
  rate_type: 'hourly',
  hourly_amount: 50,
  days_of_week: [1, 2, 3, 4, 5],
  active: true,
};

const valet: StoredAreaRate = {
  id: 'valet-rate',
  name: 'Valet',
  area_id: 'valet',
  rate_type: 'daily',
  daily_amount: 200,
  days_of_week: null,
  active: true,
};

function snapshot(rates: AreaAssignedRate[]) {
  return { name: 'Main', monitored: true, capacity: '10', vehicleTypes: ['car'], rates };
}

test('a stored rate with no days covers every day', () => {
  const draft = draftFromStoredRate(valet, 'valet');
  assert.deepEqual(draft.days, [0, 1, 2, 3, 4, 5, 6]);
  assert.equal(draft.rateId, 'valet-rate');
  assert.equal(draft.daily, '200');
});

test('choices keep this area selected and offer other areas', () => {
  const saved = [draftFromStoredRate(weekday, 'main')];
  const choices = buildAreaRateChoices({
    areaKey: 'main',
    saved,
    selected: saved,
    catalog: [weekday, valet, { ...weekday, id: 'off', active: false, area_id: 'valet' }],
    areaNames: { valet: 'Valet' },
  });
  assert.equal(choices.length, 2);
  assert.equal(choices[0].selected, true);
  assert.equal(choices[1].selected, false);
  assert.equal(choices[1].fromArea, 'Valet');

  const picked = toggleAreaRateChoice(choices, choices[1].key);
  assert.equal(picked[1].selected, true);
  assert.equal(picked[1].draft.sourceRateId, 'valet-rate');
  const left = toggleAreaRateChoice(picked, choices[1].key);
  assert.equal(left[1].selected, false);
  const stored = toggleAreaRateChoice(picked, choices[0].key);
  assert.equal(stored[0].selected, true);
  assert.equal(stored[0].draft.rateId, 'week');
});

test('a new rate leaves the list when it is unchecked', () => {
  const added = addAreaRateChoice([], {
    key: 'new-1',
    name: 'Night',
    rateType: 'hourly',
    hourly: '40',
    daily: '',
    monthly: '',
    firstHours: '',
    firstAmount: '',
    succeeding: '',
    days: [0, 1, 2, 3, 4, 5, 6],
    areaKeys: ['main'],
    active: true,
    effectiveFrom: null,
    effectiveTo: null,
  });
  assert.equal(selectedAreaRates(added).length, 1);
  assert.equal(toggleAreaRateChoice(added, 'new-1').length, 0);
});

test('saving adds a selected rate and does not archive the ones left unselected', () => {
  const saved = [draftFromStoredRate(weekday, 'main')];
  const inactive = { ...saved[0], active: false };
  const choices = buildAreaRateChoices({
    areaKey: 'main',
    saved,
    selected: saved,
    catalog: [weekday, valet],
    areaNames: { valet: 'Valet' },
  });
  const picked = toggleAreaRateChoice(choices, 'copy-valet-rate');
  const next = assignedAfterEdit(saved, picked);
  const plan = areaRateSavePlan(saved, next);
  assert.equal(plan.create.length, 1);
  assert.equal(plan.create[0].sourceRateId, 'valet-rate');
  assert.equal(next.some((rate) => rate.rateId === 'week'), true);
  const unselected = areaRateSavePlan(saved, assignedAfterEdit(saved, choices));
  assert.equal(unselected.create.length, 0);
  assert.equal(activeAreaRates([inactive]).length, 0);
  assert.equal(activeAreaRates(saved).length, 1);
});

test('the area editor is dirty only after a change', () => {
  const saved = snapshot([draftFromStoredRate(weekday, 'main')]);
  assert.equal(areaEditorDirty(saved, snapshot([...saved.rates])), false);
  assert.equal(areaEditorDirty(saved, { ...saved, name: 'Lot' }), true);
  assert.equal(areaEditorDirty(saved, { ...saved, rates: [] }), true);
});

test('a rate on an area cannot be deactivated or archived', () => {
  assert.match(assignedRateBlock({ area_id: 'main' }, 'Main') ?? '', /assigned to Main/);
  assert.equal(assignedRateBlock({ area_id: null }), null);
  assert.equal(assignedRateBlock({ is_default: true, area_id: null }), null);
});

test('Area rates hands the selection back only after Done', () => {
  const saved = [draftFromStoredRate(weekday, 'main')];
  beginAreaRateEdit('main', saved, saved);
  assert.equal(readAreaRateEdit('main')?.selected.length, 1);
  assert.equal(takeAreaRateEdit('main'), null);
  finishAreaRateEdit('main', []);
  assert.deepEqual(takeAreaRateEdit('main'), []);
  assert.equal(takeAreaRateEdit('main'), null);
});
