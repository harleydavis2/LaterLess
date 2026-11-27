import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './helper.js';

async function twoFriends(signUp) {
  const ann = await signUp('Ann');
  const ben = await signUp('Ben');
  await ann('PUT', '/user', { username: 'ann' });
  await ben('PUT', '/user', { username: 'ben' });
  return { ann, ben };
}

test('friend requests: send, accept, decline, cancel, remove', async () => {
  const { server, signUp } = await startServer();
  try {
    const { ann, ben } = await twoFriends(signUp);
    const cat = await signUp('Cat');
    await cat('PUT', '/user', { username: 'cat' });

    assert.equal((await ann('POST', '/friends', { username: '' })).status, 400);
    assert.equal((await ann('POST', '/friends', { username: 'nobody' })).status, 404);
    assert.equal((await ann('POST', '/friends', { username: 'ann' })).status, 400, 'not yourself');

    assert.equal((await ann('POST', '/friends', { username: '@Ben' })).status, 201, 'case and @ are ignored');
    assert.equal((await ann('POST', '/friends', { username: 'ben' })).status, 409, 'already sent');
    const annList = (await ann('GET', '/friends')).body;
    assert.equal(annList.outgoing.length, 1);
    assert.deepEqual(Object.keys(annList.outgoing[0].user).sort(), ['id', 'name', 'username'], 'only name and username are shown');

    const benList = (await ben('GET', '/friends')).body;
    assert.equal(benList.incoming.length, 1);
    assert.equal(benList.incoming[0].user.username, 'ann');
    const id = benList.incoming[0].id;

    assert.equal((await ann('POST', `/friends/${id}/accept`)).status, 404, 'the sender cannot accept their own request');
    assert.equal((await cat('POST', `/friends/${id}/accept`)).status, 404, 'a stranger cannot accept it');
    assert.equal((await cat('DELETE', `/friends/${id}`)).status, 404, 'or remove it');
    assert.equal((await ben('POST', `/friends/${id}/accept`)).status, 200);
    assert.equal((await ben('POST', `/friends/${id}/accept`)).status, 404, 'only once');
    assert.equal((await ann('GET', '/friends')).body.friends[0].user.name, 'Ben');
    assert.equal((await ann('POST', '/friends', { username: 'ben' })).status, 409, 'already friends');

    assert.equal((await ben('DELETE', `/friends/${id}`)).status, 204, 'either side can remove');
    assert.equal((await ann('GET', '/friends')).body.friends.length, 0);

    // Decline and cancel
    await ann('POST', '/friends', { username: 'cat' });
    const req = (await cat('GET', '/friends')).body.incoming[0];
    assert.equal((await cat('DELETE', `/friends/${req.id}`)).status, 204, 'decline');
    await ann('POST', '/friends', { username: 'cat' });
    const out = (await ann('GET', '/friends')).body.outgoing[0];
    assert.equal((await ann('DELETE', `/friends/${out.id}`)).status, 204, 'cancel');
    assert.equal((await cat('GET', '/friends')).body.incoming.length, 0);
  } finally {
    server.close();
  }
});

test('a request to someone who already asked you becomes a friendship', async () => {
  const { server, signUp } = await startServer();
  try {
    const { ann, ben } = await twoFriends(signUp);
    await ann('POST', '/friends', { username: 'ben' });
    const res = await ben('POST', '/friends', { username: 'ann' });
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'accepted');
    assert.equal((await ann('GET', '/friends')).body.friends.length, 1);
    assert.equal((await ben('GET', '/friends')).body.friends.length, 1);
  } finally {
    server.close();
  }
});

test('activity: only friends who chose to share, and never task names', async () => {
  const { server, signUp } = await startServer();
  try {
    const { ann, ben } = await twoFriends(signUp);
    const cat = await signUp('Cat'); // not a friend
    await ann('POST', '/friends', { username: 'ben' });
    await ben('POST', `/friends/${(await ben('GET', '/friends')).body.incoming[0].id}/accept`);

    const task = { title: 'Secret thesis', description: 'private notes', due_date: '2026-11-14', estimated_duration: 30 };
    await ann('POST', '/tasks', { ...task, status: 'completed' });
    assert.equal((await ben('GET', '/activity')).body.length, 0, 'sharing is off by default');

    await ann('PUT', '/user', { share_activity: true });
    const t = (await ann('POST', '/tasks', { ...task, status: 'pending' })).body;
    await ann('PATCH', `/tasks/${t.id}`, { status: 'completed' });
    await ann('PATCH', `/tasks/${t.id}`, { status: 'pending' });
    await ann('PATCH', `/tasks/${t.id}`, { status: 'completed' });
    await ann('POST', '/sessions', { task_id: t.id, start_time: '2026-11-14T10:00:00Z', end_time: '2026-11-14T10:25:00Z', duration: 1500 });

    const feed = (await ben('GET', '/activity')).body;
    assert.deepEqual(feed.map((e) => e.type).sort(), ['focus_session', 'task_completed'], 'one event per task, however often it is toggled');
    assert.equal(feed.find((e) => e.type === 'focus_session').amount, 25);
    assert.ok(feed.every((e) => e.name === 'Ann'));
    assert.ok(!JSON.stringify(feed).includes('Secret') && !JSON.stringify(feed).includes('private'), 'no titles or notes');

    assert.equal((await cat('GET', '/activity')).body.length, 0, 'strangers see nothing');
    assert.equal((await ann('GET', '/activity')).body.length, 0, 'you do not see your own events here');

    await ann('PUT', '/user', { share_activity: false });
    assert.equal((await ben('GET', '/activity')).body.length, 0, 'turning sharing off hides past events');
  } finally {
    server.close();
  }
});
