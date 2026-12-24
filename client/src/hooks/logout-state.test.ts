import test from 'node:test';
import assert from 'node:assert/strict';
import { finishLogout, logoutState, setLogoutState } from './logout-state';

test('offline logout stays pending, retries once and blocks restoration until explicit entry', async t => {
  let reachable = false;
  const request = t.mock.method(globalThis, 'fetch', async () => {
    if (!reachable) throw new TypeError('offline');
    return Response.json({message: 'Logged out'});
  });
  setLogoutState('1');
  await assert.rejects(finishLogout(), /offline/);
  assert.equal(logoutState(), '1');
  reachable = true;
  await Promise.all([finishLogout(), finishLogout()]);
  assert.equal(logoutState(), 'done');
  await finishLogout();
  assert.equal(request.mock.callCount(), 2);
  setLogoutState(null);
  assert.equal(logoutState(), null);
});
