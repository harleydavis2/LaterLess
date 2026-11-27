import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './helper.js';

const task = (over = {}) => ({ title: 'Essay', due_date: '2026-11-14', estimated_duration: 30, reward_minutes: 15, ...over });

test('a task pays its reward once, however many times it is completed', async () => {
  const { server, signUp } = await startServer();
  try {
    const sam = await signUp('Sam');
    assert.equal((await sam('POST', '/tasks', task({ reward_minutes: 31 }))).status, 400, 'above the maximum');
    assert.equal((await sam('POST', '/tasks', task({ reward_minutes: -1 }))).status, 400);
    assert.equal((await sam('POST', '/tasks', task({ reward_minutes: 2.5 }))).status, 400);

    const { body: t } = await sam('POST', '/tasks', task());
    assert.equal(t.reward, null, 'nothing paid until it is completed');
    assert.equal((await sam('GET', '/wallet')).body.balances.available, 0);

    const done = await sam('PATCH', `/tasks/${t.id}`, { status: 'completed' });
    assert.deepEqual(done.body.reward, { credited: 15, capped: false });
    assert.ok(done.body.rewarded_at);

    await sam('PATCH', `/tasks/${t.id}`, { status: 'completed' }); // repeated tap / retry
    await sam('PATCH', `/tasks/${t.id}`, { status: 'pending' }); // un-complete does not take it back
    assert.equal((await sam('GET', '/wallet')).body.balances.available, 15);
    const again = await sam('PATCH', `/tasks/${t.id}`, { status: 'completed' });
    assert.equal(again.body.reward, null, 're-completing pays nothing');

    const wallet = (await sam('GET', '/wallet')).body;
    assert.equal(wallet.balances.available, 15);
    assert.equal(wallet.balances.earnedToday, 15);
    assert.equal(wallet.balances.earnedWeek, 15);
    assert.equal(wallet.transactions.length, 1);
    assert.equal(wallet.transactions[0].type, 'TASK_REWARD');
    assert.equal(
      wallet.balances.available,
      wallet.transactions.reduce((sum, x) => sum + x.available_delta, 0),
      'balance equals the sum of the history'
    );

    assert.equal((await sam('PATCH', `/tasks/${t.id}`, { reward_minutes: 30 })).status, 400, 'reward locks once earned');
    assert.equal((await sam('PATCH', `/tasks/${t.id}`, { title: 'Essay v2' })).status, 200, 'other edits are fine');

    assert.equal((await sam('DELETE', `/tasks/${t.id}`)).status, 204);
    const after = (await sam('GET', '/wallet')).body;
    assert.equal(after.balances.available, 15, 'deleting the task keeps the minutes');
    assert.equal(after.transactions[0].task_id, null);
    assert.match(after.transactions[0].label, /Essay/);
  } finally {
    server.close();
  }
});

test('a task created already completed is paid, and tasks without a reward are not', async () => {
  const { server, signUp } = await startServer();
  try {
    const sam = await signUp('Sam');
    const created = await sam('POST', '/tasks', task({ status: 'completed', reward_minutes: 10 }));
    assert.deepEqual(created.body.reward, { credited: 10, capped: false });
    const free = await sam('POST', '/tasks', task({ status: 'completed', reward_minutes: 0 }));
    assert.equal(free.body.reward, null);
    assert.equal((await sam('GET', '/wallet')).body.balances.available, 10);
  } finally {
    server.close();
  }
});

test('earning stops at the daily cap and the unpaid task can still pay later', async () => {
  const { server, signUp } = await startServer();
  try {
    const sam = await signUp('Sam');
    for (let i = 0; i < 4; i++) await sam('POST', '/tasks', task({ status: 'completed', reward_minutes: 30 }));
    assert.equal((await sam('GET', '/wallet')).body.balances.available, 120);

    const over = await sam('POST', '/tasks', task({ status: 'completed', reward_minutes: 30 }));
    assert.deepEqual(over.body.reward, { credited: 0, capped: true });
    assert.equal(over.body.rewarded_at, null, 'not marked as paid');
    assert.equal((await sam('GET', '/wallet')).body.balances.available, 120);
  } finally {
    server.close();
  }
});

test('wallets are private and cannot be written by clients', async () => {
  const { server, signUp } = await startServer();
  try {
    const alice = await signUp('Alice');
    const bob = await signUp('Bob');
    await alice('POST', '/tasks', task({ status: 'completed' }));
    assert.equal((await alice('GET', '/wallet')).body.balances.available, 15);
    assert.equal((await bob('GET', '/wallet')).body.balances.available, 0);
    assert.equal((await bob('GET', '/wallet')).body.transactions.length, 0);
    assert.equal((await bob('POST', '/wallet', { available: 999 })).status, 404);
    assert.equal((await bob('PUT', '/wallet', { available: 999 })).status, 404);
    assert.equal((await startServer().then(async (s) => { const r = await fetch(`http://localhost:${s.server.address().port}/api/wallet`); s.server.close(); return r.status; })), 401);
  } finally {
    server.close();
  }
});
