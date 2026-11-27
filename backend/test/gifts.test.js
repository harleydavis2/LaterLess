import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './helper.js';

// Ann has `minutes` earned; Ben is her friend.
async function setup(minutes = 75) {
  const s = await startServer();
  const ann = await s.signUp('Ann');
  const ben = await s.signUp('Ben');
  await ann('PUT', '/user', { username: 'ann', timezone: 'UTC' });
  await ben('PUT', '/user', { username: 'ben', timezone: 'UTC' });
  await ann('POST', '/friends', { username: 'ben' });
  await ben('POST', `/friends/${(await ben('GET', '/friends')).body.incoming[0].id}/accept`);
  for (let left = minutes; left > 0; left -= 30) {
    await ann('POST', '/tasks', { title: 'Work', due_date: '2026-11-14', estimated_duration: 30, reward_minutes: Math.min(30, left), status: 'completed' });
  }
  const bal = async (c) => (await c('GET', '/wallet')).body.balances;
  return { ...s, ann, ben, bal, benId: ben.user.id };
}

test('the blueprint example: 75 minutes, gift 15, then accept or decline', async () => {
  const { server, ann, ben, bal, benId } = await setup(75);
  try {
    assert.equal((await bal(ann)).available, 75);
    const sent = await ann('POST', '/gifts', { recipient_id: benId, amount: 15, message: 'Enjoy!' });
    assert.equal(sent.status, 201);
    assert.equal(sent.body.status, 'pending');
    assert.equal(sent.body.other.name, 'Ben');
    assert.deepEqual([(await bal(ann)).available, (await bal(ann)).reserved], [60, 15]);
    assert.equal((await bal(ben)).available, 0, 'recipient has nothing until they accept');

    const inbox = (await ben('GET', '/gifts')).body;
    assert.equal(inbox.incoming.length, 1);
    assert.equal(inbox.incoming[0].other.name, 'Ann');
    assert.equal((await ann('GET', '/gifts')).body.outgoing.length, 1);

    assert.equal((await ann('POST', `/gifts/${sent.body.id}/accept`)).status, 404, 'the sender cannot accept their own gift');
    const accepted = await ben('POST', `/gifts/${sent.body.id}/accept`);
    assert.equal(accepted.body.status, 'accepted');
    assert.deepEqual([(await bal(ann)).available, (await bal(ann)).reserved, (await bal(ann)).gifted], [60, 0, 15]);
    assert.deepEqual([(await bal(ben)).available, (await bal(ben)).received], [15, 15]);

    // Repeated accepts change nothing.
    const again = await ben('POST', `/gifts/${sent.body.id}/accept`);
    assert.equal(again.status, 200);
    assert.equal(again.body.status, 'accepted');
    assert.equal((await bal(ben)).available, 15, 'credited exactly once');

    // A second gift that is declined goes back.
    const second = (await ann('POST', '/gifts', { recipient_id: benId, amount: 15 })).body;
    assert.equal((await bal(ann)).available, 45);
    assert.equal((await ben('POST', `/gifts/${second.id}/decline`)).body.status, 'declined');
    assert.deepEqual([(await bal(ann)).available, (await bal(ann)).reserved], [60, 0]);
    assert.equal((await ben('POST', `/gifts/${second.id}/accept`)).body.status, 'declined', 'a declined gift cannot be accepted later');
    assert.equal((await bal(ben)).available, 15);

    const wallet = (await ann('GET', '/wallet')).body;
    assert.equal(wallet.balances.available, wallet.transactions.reduce((n, t) => n + t.available_delta, 0));
    assert.equal(wallet.balances.reserved, wallet.transactions.reduce((n, t) => n + t.reserved_delta, 0));
    assert.equal((await ann('GET', '/gifts')).body.recent.length, 2);
  } finally {
    server.close();
  }
});

test('cancel returns the minutes; a cancel and an accept race has one winner', async () => {
  const { server, ann, ben, bal, benId } = await setup(30);
  try {
    const gift = (await ann('POST', '/gifts', { recipient_id: benId, amount: 20 })).body;
    assert.equal((await ben('POST', `/gifts/${gift.id}/cancel`)).status, 404, 'only the sender can cancel');
    assert.equal((await ann('POST', `/gifts/${gift.id}/cancel`)).body.status, 'cancelled');
    assert.deepEqual([(await bal(ann)).available, (await bal(ann)).reserved], [30, 0]);
    const late = await ben('POST', `/gifts/${gift.id}/accept`);
    assert.equal(late.body.status, 'cancelled', 'the second one just sees the result');
    assert.equal((await bal(ben)).available, 0);
    assert.equal((await ann('POST', `/gifts/${gift.id}/cancel`)).status, 200, 'cancelling twice is harmless');
    assert.equal((await bal(ann)).available, 30);
  } finally {
    server.close();
  }
});

test('an unanswered gift expires and comes back; accepting after expiry credits nothing', async () => {
  const { server, db, ann, ben, bal, benId } = await setup(30);
  try {
    const gift = (await ann('POST', '/gifts', { recipient_id: benId, amount: 10 })).body;
    db.prepare("UPDATE Gifts SET expires_at = '2020-01-01T00:00:00.000Z' WHERE id = ?").run(gift.id);
    const late = await ben('POST', `/gifts/${gift.id}/accept`);
    assert.equal(late.body.status, 'expired');
    assert.equal((await bal(ben)).available, 0);
    assert.deepEqual([(await bal(ann)).available, (await bal(ann)).reserved], [30, 0]);
    const types = (await ann('GET', '/wallet')).body.transactions.map((t) => t.type);
    assert.equal(types.filter((t) => t === 'GIFT_EXPIRED').length, 1);
  } finally {
    server.close();
  }
});

test('gift rules: friends only, available minutes only, size and daily limits', async () => {
  const { server, signUp, ann, bal, benId } = await setup(75);
  try {
    const cat = await signUp('Cat');
    assert.equal((await ann('POST', '/gifts', { recipient_id: cat.user.id, amount: 10 })).status, 403, 'not a friend');
    assert.equal((await ann('POST', '/gifts', { recipient_id: ann.user.id, amount: 10 })).status, 403, 'not yourself');
    assert.equal((await ann('POST', '/gifts', { recipient_id: 'x', amount: 10 })).status, 400);
    assert.equal((await ann('POST', '/gifts', { recipient_id: benId, amount: 4 })).status, 400, 'below minimum');
    assert.equal((await ann('POST', '/gifts', { recipient_id: benId, amount: 61 })).status, 400, 'above maximum');
    assert.equal((await ann('POST', '/gifts', { recipient_id: benId, amount: 7.5 })).status, 400);
    assert.equal((await ann('POST', '/gifts', { recipient_id: benId, amount: 10, message: 'x'.repeat(121) })).status, 400);

    assert.equal((await ann('POST', '/gifts', { recipient_id: benId, amount: 50 })).status, 201);
    const tooMuch = await ann('POST', '/gifts', { recipient_id: benId, amount: 30 });
    assert.equal(tooMuch.status, 400, 'only 25 left, and 50 + 30 is over the daily limit too');
    assert.equal((await bal(ann)).available, 25);
    const limit = await ann('POST', '/gifts', { recipient_id: benId, amount: 20 });
    assert.equal(limit.status, 400);
    assert.match(limit.body.error, /up to 60 minutes a day/);
    assert.equal((await ann('POST', '/gifts', { recipient_id: benId, amount: 10 })).status, 201, 'exactly at the limit');
    assert.equal((await bal(ann)).available, 15);
  } finally {
    server.close();
  }
});

test('reserved minutes cannot be spent, and unanswered gifts stay out of the way of others', async () => {
  const { server, ann, bal, benId } = await setup(30);
  try {
    await ann('PUT', '/user', { daily_screen_limit: 600 });
    await ann('POST', '/gifts', { recipient_id: benId, amount: 25 });
    const spend = await ann('POST', '/usage/spend', { minutes: 10, category: 'video' });
    assert.equal(spend.status, 400);
    assert.match(spend.body.error, /5 minutes available/);
    assert.equal((await ann('POST', '/gifts', { recipient_id: benId, amount: 10 })).status, 400, 'and not gifted twice');
    assert.equal((await bal(ann)).reserved, 25);
  } finally {
    server.close();
  }
});

test('a pending gift can still be answered after the friendship ends; strangers see nothing', async () => {
  const { server, signUp, ann, ben, bal, benId } = await setup(30);
  try {
    const cat = await signUp('Cat');
    const gift = (await ann('POST', '/gifts', { recipient_id: benId, amount: 10 })).body;
    const fid = (await ann('GET', '/friends')).body.friends[0].id;
    await ann('DELETE', `/friends/${fid}`);
    assert.equal((await cat('POST', `/gifts/${gift.id}/accept`)).status, 404);
    assert.equal((await cat('GET', '/gifts')).body.incoming.length, 0);
    assert.equal((await ben('POST', `/gifts/${gift.id}/accept`)).body.status, 'accepted', 'the recipient still decides');
    assert.equal((await bal(ben)).available, 10);
    assert.equal((await ann('POST', '/gifts', { recipient_id: benId, amount: 5 })).status, 403, 'but no new gifts');
  } finally {
    server.close();
  }
});
