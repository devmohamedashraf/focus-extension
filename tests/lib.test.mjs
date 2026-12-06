import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const { fmtMin, dayKey, streak, todayStats, hueOf } = load('lib.js', ['fmtMin', 'dayKey', 'streak', 'todayStats', 'hueOf']);
const DAY = 86400000;
const noon = (daysAgo) => { const d = new Date(); d.setHours(12, 0, 0, 0); return d.getTime() - daysAgo * DAY; };

test('fmtMin shows minutes, then hours and minutes', () => {
  assert.equal(fmtMin(0), '0 min');
  assert.equal(fmtMin(59), '59 min');
  assert.equal(fmtMin(60), '1h 0m');
  assert.equal(fmtMin(135), '2h 15m');
});

test('dayKey is a local YYYY-MM-DD date', () => {
  assert.match(dayKey(), /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(dayKey(new Date(2026, 0, 5, 23, 59).getTime()), '2026-01-05');
});

test('streak counts consecutive days ending today', () => {
  assert.equal(streak([]), 0);
  assert.equal(streak([0, 1, 2].map((n) => ({ endedAt: noon(n) }))), 3);
});

test('streak still counts when today has no session yet', () => {
  assert.equal(streak([1, 2].map((n) => ({ endedAt: noon(n) }))), 2);
});

test('streak stops at a missed day', () => {
  assert.equal(streak([0, 1, 3, 4].map((n) => ({ endedAt: noon(n) }))), 2);
  assert.equal(streak([2, 3].map((n) => ({ endedAt: noon(n) }))), 0);
});

test('todayStats adds up only today', () => {
  const d = {
    sessions: [{ endedAt: noon(0), actualMin: 25 }, { endedAt: noon(0), actualMin: 10 }, { endedAt: noon(1), actualMin: 50 }],
    events: [{ kind: 'block', t: noon(0) }, { kind: 'snooze', t: noon(0) }, { kind: 'block', t: noon(1) }]
  };
  assert.deepEqual({ ...todayStats(d) }, { minutes: 35, blocks: 1 });
});

test('hueOf is stable and in range', () => {
  assert.equal(hueOf('Coding'), hueOf('Coding'));
  for (const s of ['', 'a', 'Reading', 'a long intention']) assert.ok(hueOf(s) >= 0 && hueOf(s) < 360);
});

const { normalizeSite, domainEntryFor } = load('lib.js', ['normalizeSite', 'domainEntryFor']);

test('normalizeSite keeps a domain, or a domain and path', () => {
  assert.equal(normalizeSite('YouTube.com'), 'youtube.com');
  assert.equal(normalizeSite('https://www.reddit.com/r/all/'), 'reddit.com/r/all');
  assert.equal(normalizeSite('reddit.com/r/all#top'), 'reddit.com/r/all');
  assert.equal(normalizeSite('https://www.youtube.com/playlist?list=PL1'), 'youtube.com/playlist?list=PL1');
  assert.equal(normalizeSite('localhost:3000'), null);
  assert.equal(normalizeSite('not a site'), null);
  assert.equal(normalizeSite('example.com:8080/x'), 'example.com/x');
});

test('domainEntryFor finds the whole-domain entry covering a host', () => {
  const list = ['youtube.com', 'reddit.com/r/all'];
  assert.equal(domainEntryFor(list, 'm.youtube.com'), 'youtube.com');
  assert.equal(domainEntryFor(list, 'reddit.com'), undefined);
  assert.equal(domainEntryFor(list, 'notyoutube.com'), undefined);
});

const { siteLogo, SITE_LOGOS, DARK_LOGOS } = load('lib.js', ['siteLogo', 'SITE_LOGOS', 'DARK_LOGOS']);

test('siteLogo finds the logo for a site, its subdomains and paths', () => {
  assert.equal(siteLogo('youtube.com'), 'youtube');
  assert.equal(siteLogo('m.youtube.com/shorts'), 'youtube');
  assert.equal(siteLogo('reddit.com/r/all'), 'reddit');
  assert.equal(siteLogo('notyoutube.com'), null);
  assert.equal(siteLogo('Coding'), null);
});

test('every logo key has its files in icons/sites', async () => {
  const { existsSync } = await import('node:fs');
  const file = (k) => new URL(`../icons/sites/${k}.svg`, import.meta.url);
  for (const k of new Set(Object.values(SITE_LOGOS))) {
    assert.ok(existsSync(file(k)), `${k}.svg`);
    if (DARK_LOGOS.has(k)) assert.ok(existsSync(file(k + '-dark')), `${k}-dark.svg`);
  }
});
