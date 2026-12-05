import assert from 'node:assert/strict';
import test from 'node:test';
import { approvalsForRun, decodeWorkEventV2, WORK_EVENT_V2_VERSION } from '../dist/index.js';

test('matches approvals by run and Harness route', () => {
  const route = { harnessId: 'demo', connectionId: 'local', providerId: 'mock' };
  const current = { runId: 'current', route };
  const previous = { runId: 'previous', route };
  const otherConnection = { runId: 'current', route: { ...route, connectionId: 'other' } };
  assert.deepEqual(approvalsForRun([current, previous, otherConnection], 'current', route), [current]);
});

test('decodes a v2 run event and rejects an incomplete event', () => {
  const event = { v: WORK_EVENT_V2_VERSION, kind: 'run.started', runId: 'run', seq: 1, ts: '2026-12-05T00:00:00Z', origin: 'root', payload: {} };
  assert.equal(decodeWorkEventV2(event).ok, true);
  assert.equal(decodeWorkEventV2({ kind: 'run.started' }).ok, false);
});
