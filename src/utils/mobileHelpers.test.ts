import assert from 'node:assert/strict';
import test from 'node:test';
import { triggerHaptic } from './mobileHelpers';

test('triggerHaptic returns false cleanly in headless/Node environments and when reducedMotion is true', () => {
  assert.equal(triggerHaptic('light', false), false);
  assert.equal(triggerHaptic('success', true), false);
});
