import { test } from 'node:test';
import assert from 'node:assert/strict';
import { photoPickNeedsLibraryPermission, qrSaveNeedsLibraryPermission } from './mediaAccess.ts';

test('Android photo picking uses the system picker without a gallery permission prompt', () => {
  assert.equal(photoPickNeedsLibraryPermission('android'), false);
  assert.equal(photoPickNeedsLibraryPermission('ios'), true);
  assert.equal(photoPickNeedsLibraryPermission('web'), true);
});

test('saving a QR on Android 13 and newer skips gallery read permission', () => {
  assert.equal(qrSaveNeedsLibraryPermission('android', 33), false);
  assert.equal(qrSaveNeedsLibraryPermission('android', '34'), false);
  assert.equal(qrSaveNeedsLibraryPermission('android', 32), true);
  assert.equal(qrSaveNeedsLibraryPermission('ios', 18), true);
  assert.equal(qrSaveNeedsLibraryPermission('web', 0), false);
});
