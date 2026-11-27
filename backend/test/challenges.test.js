import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './helper.js';

const day = (offset = 0) => new Date(Date.now() + offset * 864e5).toISOString().slice(0, 10);
const challenge = (over = {}) => ({ title: 'Study Together', goal_type: 'focus_sessions', target: 3, scope: 'group', start_date: day(-1), end_date: day(5), ...over });

async function trio() {
  const s = await startServer();
  const people = {};
  for (const n of ['ann', 'ben', 'cat']) {
    people[n] = await s.signUp(n[0].toUpperCase() + n.slice(1));
    await people[n]('PUT', '/user', { username: n, timezone: 'UTC', share_activity: true });
  }
  // Ann is friends with Ben only.
  await people.ann('POST', '/friends', { username: 'ben' });
  await people.ben('POST', `/friends/${(await people.ben('GET', '/friends')).body.incoming[0].id}/accept`);
  const focus = async (who, minutes = 30) => {
    const t = (await who('POST', '/tasks', { title: 'Work', due_date: day(), estimated_duration: 30 })).body;
    const start = new Date(Date.now() - minutes * 60000).toISOString();
    return who('POST', '/sessions', { task_id: t.id, start_time: start, end_time: new Date().toISOString(), duration: minutes * 60 });
  };
  return { ...s, ...people, focus };
}

test('creating, discovering and joining: only the creator’s friends', async () => {
  const { server, ann, ben, cat } = await trio();
  try {
    assert.equal((await ann('POST', '/challenges', challenge({ title: '' }))).status, 400);
    assert.equal((await ann('POST', '/challenges', challenge({ goal_type: 'steps' }))).status, 400);
    assert.equal((await ann('POST', '/challenges', challenge({ target: 0 }))).status, 400);
    assert.equal((await ann('POST', '/challenges', challenge({ end_date: day(-3) }))).status, 400, 'already over');
    assert.equal((await ann('POST', '/challenges', challenge({ end_date: day(-2), start_date: day(1) }))).status, 400, 'ends before it starts');
    assert.equal((await ann('POST', '/challenges', challenge({ start_date: day(0), end_date: day(40) }))).status, 400, 'too long');

    const made = await ann('POST', '/challenges', challenge());
    assert.equal(made.status, 201);
    assert.equal(made.body.joined, true, 'the creator is in');
    assert.equal(made.body.phase, 'active');
    const id = made.body.id;

    assert.equal((await ben('GET', '/challenges')).body.discover.length, 1, 'a friend can see it');
    assert.equal((await cat('GET', '/challenges')).body.discover.length, 0, 'a stranger cannot');
    assert.equal((await cat('POST', `/challenges/${id}/join`)).status, 404, 'or join it');

    const joined = await ben('POST', `/challenges/${id}/join`);
    assert.equal(joined.body.member_count, 2);
    await ben('POST', `/challenges/${id}/join`);
    assert.equal((await ann('GET', '/challenges')).body.mine[0].member_count, 2, 'joining twice changes nothing');
    assert.equal((await ben('GET', '/challenges')).body.discover.length, 0, 'no longer listed once joined');
  } finally {
    server.close();
  }
});

test('group progress counts members’ work in range, shows no one else’s numbers, and leaving removes it', async () => {
  const { server, ann, ben, focus } = await trio();
  try {
    const id = (await ann('POST', '/challenges', challenge())).body.id;
    await ben('POST', `/challenges/${id}/join`);

    await focus(ann);
    await focus(ben);
    const view = (await ann('GET', '/challenges')).body.mine[0];
    assert.equal(view.progress.total, 2);
    assert.equal(view.progress.mine, 1);
    assert.equal(view.progress.done, false);
    assert.deepEqual(view.members, [{ name: 'Ann', contributed: true }, { name: 'Ben', contributed: true }], 'names and yes/no only');
    assert.ok(!('value' in view.members[0]) && !JSON.stringify(view).includes('"minutes"'));

    await focus(ben);
    const done = (await ann('GET', '/challenges')).body.mine[0];
    assert.equal(done.progress.total, 3);
    assert.equal(done.progress.done, true);
    const feed = (await ben('GET', '/activity')).body.map((e) => e.type);
    assert.ok(feed.includes('challenge_completed'), 'friends are told once it is reached');

    assert.equal((await ben('POST', `/challenges/${id}/leave`)).status, 204);
    const after = (await ann('GET', '/challenges')).body.mine[0];
    assert.equal(after.progress.total, 1, 'Ben’s contribution leaves with him');
    assert.equal((await ben('POST', `/challenges/${id}/leave`)).status, 404, 'not a member any more');
  } finally {
    server.close();
  }
});

test('each-person challenges use your own total; focus minutes and tasks count too', async () => {
  const { server, ann, ben, focus } = await trio();
  try {
    const mins = (await ann('POST', '/challenges', challenge({ goal_type: 'focus_minutes', target: 45, scope: 'each', title: 'Focus Friday' }))).body.id;
    const tasks = (await ann('POST', '/challenges', challenge({ goal_type: 'tasks_completed', target: 2, title: 'Weekly Squad' }))).body.id;
    await ben('POST', `/challenges/${mins}/join`);

    await focus(ann, 30);
    await focus(ann, 20);
    await focus(ben, 10);
    const list = (await ann('GET', '/challenges')).body.mine;
    const m = list.find((c) => c.id === mins);
    assert.equal(m.progress.mine, 50, 'focus minutes');
    assert.equal(m.progress.total, 50, 'for "each", the total is yours');
    assert.equal(m.progress.done, true);
    assert.equal(m.progress.members_done, 1, 'Ben is still at 10 of 45');
    assert.equal((await ben('GET', '/challenges')).body.mine[0].progress.done, false);

    await ann('PATCH', `/tasks/${(await ann('GET', '/tasks')).body[0].id}`, { status: 'completed' });
    assert.equal((await ann('GET', '/challenges')).body.mine.find((c) => c.id === tasks).progress.total, 1);
  } finally {
    server.close();
  }
});

test('work outside the dates does not count, and a challenge disappears with its last member', async () => {
  const { server, ann, focus } = await trio();
  try {
    const past = (await ann('POST', '/challenges', challenge({ start_date: day(2), end_date: day(4) }))).body;
    assert.equal(past.phase, 'upcoming');
    await focus(ann);
    assert.equal((await ann('GET', '/challenges')).body.mine[0].progress.total, 0, 'before the start date');
    assert.equal((await ann('POST', `/challenges/${past.id}/leave`)).status, 204);
    assert.equal((await ann('GET', '/challenges')).body.mine.length, 0);
  } finally {
    server.close();
  }
});
