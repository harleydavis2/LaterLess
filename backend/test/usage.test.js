import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './helper.js';

const earn = (call, minutes) =>
  call('POST', '/tasks', { title: 'Work', due_date: '2026-11-14', estimated_duration: 30, reward_minutes: minutes, status: 'completed' });

test('using time: needs available minutes, respects the daily limit, never spends twice', async () => {
  const { server, signUp } = await startServer();
  try {
    const sam = await signUp('Sam');
    await sam('PUT', '/user', { daily_screen_limit: 30, timezone: 'UTC' });
    await earn(sam, 30);
    await earn(sam, 30);
    assert.equal((await sam('GET', '/wallet')).body.balances.available, 60);

    assert.equal((await sam('POST', '/usage/spend', { minutes: 0, category: 'social' })).status, 400);
    assert.equal((await sam('POST', '/usage/spend', { minutes: 5, category: 'tv' })).status, 400);
    assert.equal((await sam('POST', '/usage/spend', { minutes: 5.5, category: 'social' })).status, 400);

    const first = await sam('POST', '/usage/spend', { minutes: 20, category: 'video', note: 'one episode' });
    assert.equal(first.status, 201);
    assert.equal(first.body.balances.available, 40);
    assert.equal(first.body.balances.spentToday, 20);
    assert.equal(first.body.usage.total, 20);
    assert.equal(first.body.usage.limit, 30);

    const over = await sam('POST', '/usage/spend', { minutes: 11, category: 'video' });
    assert.equal(over.status, 400, 'would pass the 30-minute limit');
    assert.match(over.body.error, /daily limit of 30/);
    assert.equal((await sam('POST', '/usage/spend', { minutes: 10, category: 'video' })).status, 201, 'exactly at the limit is fine');
    assert.equal((await sam('POST', '/usage/spend', { minutes: 1, category: 'video' })).status, 400, 'limit reached');
    assert.equal((await sam('GET', '/wallet')).body.balances.available, 30);
  } finally {
    server.close();
  }
});

test('using more than you have, and repeated requests', async () => {
  const { server, signUp } = await startServer();
  try {
    const sam = await signUp('Sam');
    await sam('PUT', '/user', { daily_screen_limit: 600, timezone: 'UTC' });
    await earn(sam, 10);
    const tooMuch = await sam('POST', '/usage/spend', { minutes: 11, category: 'games' });
    assert.equal(tooMuch.status, 400);
    assert.match(tooMuch.body.error, /10 minutes available/);

    assert.equal((await sam('POST', '/usage/spend', { minutes: 10, category: 'games' })).status, 201);
    assert.equal((await sam('POST', '/usage/spend', { minutes: 1, category: 'games' })).status, 400, 'balance is now 0');
    assert.equal((await sam('GET', '/wallet')).body.balances.available, 0);
  } finally {
    server.close();
  }
});

test('unplanned time is recorded but never changes the wallet or gets blocked', async () => {
  const { server, signUp } = await startServer();
  try {
    const sam = await signUp('Sam');
    await sam('PUT', '/user', { daily_screen_limit: 15, timezone: 'UTC' });
    const logged = await sam('POST', '/usage', { minutes: 45, category: 'social' });
    assert.equal(logged.status, 201, 'already happened, so not blocked even past the limit');
    assert.equal(logged.body.usage.unplanned, 45);
    assert.equal(logged.body.usage.total, 45);
    assert.equal((await sam('GET', '/wallet')).body.balances.available, 0);
    assert.equal((await sam('GET', '/wallet')).body.transactions.length, 0);

    await earn(sam, 10);
    const blocked = await sam('POST', '/usage/spend', { minutes: 5, category: 'social' });
    assert.equal(blocked.status, 400, 'unplanned time counts toward the day');

    assert.equal((await sam('POST', '/usage', { minutes: 5, category: 'nope' })).status, 400);
    assert.equal((await sam('GET', '/usage')).body.length, 1);
  } finally {
    server.close();
  }
});

test('the same Idempotency-Key spends only once', async () => {
  const { server, signUp } = await startServer();
  try {
    const sam = await signUp('Sam');
    await sam('PUT', '/user', { daily_screen_limit: 600, timezone: 'UTC' });
    await earn(sam, 30);
    const spend = () => sam('POST', '/usage/spend', { minutes: 10, category: 'video' }, { 'Idempotency-Key': 'tap-1' });
    assert.equal((await spend()).status, 201);
    const again = await spend();
    assert.equal(again.status, 200, 'a repeat returns the existing result');
    assert.equal(again.body.balances.available, 20, 'but spends nothing more');
    assert.equal((await sam('GET', '/usage')).body.length, 1);
    assert.equal((await sam('POST', '/usage/spend', { minutes: 10, category: 'video' }, { 'Idempotency-Key': 'tap-2' })).status, 201, 'a new key is a new request');
    assert.equal((await sam('GET', '/wallet')).body.balances.available, 10);
  } finally {
    server.close();
  }
});

test('usage is private to each user', async () => {
  const { server, signUp } = await startServer();
  try {
    const a = await signUp('Alice');
    const b = await signUp('Bob');
    await a('POST', '/usage', { minutes: 10, category: 'other' });
    assert.equal((await b('GET', '/usage')).body.length, 0);
    assert.equal((await b('GET', '/wallet')).body.usage.total, 0);
  } finally {
    server.close();
  }
});
