import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_TEMPLATE, TEMPLATE_KEY, normalizeTemplates, savePageTemplate, templateById } from './page-templates.mjs';
function client(user = { id: 'account-a', user_metadata: { [TEMPLATE_KEY]: { dashboard: 'sapphire-gold', profile: 'sapphire-compact', institution: 'sapphire-gold' }, unrelated: 'retained' } }) {
  const calls = [];
  return { calls, auth: {
    getUser: async () => ({ data: { user }, error: null }),
    updateUser: async payload => { calls.push(payload); return { data: { user: { ...user, user_metadata: { ...user.user_metadata, ...payload.data } } }, error: null }; },
  } };
}
test('unknown or malformed stored preferences safely fall back per page', () => {
  assert.equal(templateById('deleted-template').id, DEFAULT_TEMPLATE);
  assert.deepEqual(normalizeTemplates({ dashboard: 'bad', profile: 'sapphire-compact', institution: {} }), { dashboard: DEFAULT_TEMPLATE, profile: 'sapphire-compact', institution: DEFAULT_TEMPLATE });
  for (const value of [null, false, 2, 'x']) assert.equal(normalizeTemplates(value).dashboard, DEFAULT_TEMPLATE);
});
test('saving one page preserves the other pages and only writes the template namespace', async () => {
  const db = client();
  const result = await savePageTemplate(db, 'account-a', 'dashboard', 'sapphire-compact');
  assert.equal(result.profile, 'sapphire-compact'); assert.equal(result.institution, 'sapphire-gold'); assert.equal(result.dashboard, 'sapphire-compact');
  assert.deepEqual(Object.keys(db.calls[0].data), [TEMPLATE_KEY]);
});
test('switching or signing out of accounts prevents a stale save', async () => {
  for (const user of [null, { id: 'account-b', user_metadata: {} }]) {
    const db = client(user); await assert.rejects(savePageTemplate(db, 'account-a', 'dashboard', 'sapphire-compact')); assert.equal(db.calls.length, 0);
  }
});
test('invalid targets never write account settings', async () => {
  const db = client();
  await assert.rejects(savePageTemplate(db, 'account-a', 'role', 'sapphire-compact'));
  await assert.rejects(savePageTemplate(db, 'account-a', 'dashboard', '<script>'));
  assert.equal(db.calls.length, 0);
});
test('server errors and unconfirmed writes are reported instead of applying locally', async () => {
  const db = client(); db.auth.updateUser = async () => ({ data: { user: null }, error: new Error('offline') });
  await assert.rejects(savePageTemplate(db, 'account-a', 'dashboard', 'sapphire-compact'), /บันทึกไม่สำเร็จ/);
  const noSave = client(); noSave.auth.updateUser = async () => ({ data: { user: { id: 'account-a', user_metadata: {} } }, error: null });
  await assert.rejects(savePageTemplate(noSave, 'account-a', 'dashboard', 'sapphire-compact'), /ยืนยัน/);
});
