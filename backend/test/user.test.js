import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './helper.js';

test('profile: goals, limits, username, onboarding', async () => {
  const { server, signUp } = await startServer();
  try {
    const sam = await signUp('Sam');
    const u = (await sam('GET', '/user')).body;
    assert.equal(u.username, null);
    assert.equal(u.onboarded_at, null);
    assert.equal(u.daily_screen_limit, 60, 'default limit');
    assert.equal(u.share_activity, 0, 'private by default');
    assert.equal(u.password_hash, undefined);

    assert.equal((await sam('PUT', '/user', {})).status, 400, 'empty update');
    assert.equal((await sam('PUT', '/user', { username: 'A!' })).status, 400);
    assert.equal((await sam('PUT', '/user', { daily_screen_limit: 5 })).status, 400, 'below minimum');
    assert.equal((await sam('PUT', '/user', { daily_focus_goal: 1.5 })).status, 400);
    assert.equal((await sam('PUT', '/user', { timezone: 'Mars/Base' })).status, 400);
    assert.equal((await sam('PUT', '/user', { share_activity: 'yes' })).status, 400);

    const saved = await sam('PUT', '/user', { username: ' Sam_01 ', daily_screen_limit: 90, share_activity: true, timezone: 'Europe/London', weekly_task_goal: 5 });
    assert.equal(saved.status, 200);
    assert.equal(saved.body.username, 'sam_01');
    assert.equal(saved.body.daily_screen_limit, 90);
    assert.equal(saved.body.share_activity, 1);
    assert.equal(saved.body.name, 'Sam', 'unsent fields untouched');

    const ann = await signUp('Ann');
    assert.equal((await ann('PUT', '/user', { username: 'SAM_01' })).status, 409, 'usernames are case-insensitive unique');
    assert.equal((await ann('PUT', '/user', { username: 'ann' })).status, 200);

    const done = await sam('POST', '/user/onboarded');
    assert.ok(done.body.onboarded_at);
    const again = await sam('POST', '/user/onboarded');
    assert.equal(again.body.onboarded_at, done.body.onboarded_at, 'only the first time counts');
  } finally {
    server.close();
  }
});
