import { test } from 'node:test';
import assert from 'node:assert/strict';
import { load } from './load.mjs';

const { siteFilter, DEFAULT_SITES } = load('background.js', ['siteFilter', 'DEFAULT_SITES']);
const blocks = (domain, url) => new RegExp(siteFilter(domain)).test(url);

test('blocks the domain and its subdomains', () => {
  assert.ok(blocks('youtube.com', 'https://youtube.com/'));
  assert.ok(blocks('youtube.com', 'https://www.youtube.com/watch?v=1'));
  assert.ok(blocks('youtube.com', 'https://m.youtube.com'));
  assert.ok(blocks('youtube.com', 'http://youtube.com:8080/x'));
  assert.ok(blocks('youtube.com', 'https://youtube.com#top'));
});

test('does not block lookalike domains', () => {
  assert.ok(!blocks('x.com', 'https://dropbox.com/'));
  assert.ok(!blocks('x.com', 'https://x.community/'));
  assert.ok(!blocks('youtube.com', 'https://notyoutube.com/'));
  assert.ok(!blocks('youtube.com', 'https://youtube.com.evil.test/'));
  assert.ok(!blocks('reddit.com', 'https://example.com/?next=reddit.com'));
});

test('the dot in a domain is literal', () => {
  assert.ok(!blocks('x.com', 'https://xacom/'));
});

test('captures the full URL for the blocked page', () => {
  const url = 'https://www.reddit.com/r/all?sort=new';
  assert.equal(url.match(new RegExp(siteFilter('reddit.com')))[1], url);
});

test('default sites are bare domains', () => {
  for (const d of DEFAULT_SITES) assert.match(d, /^[a-z0-9-]+(\.[a-z0-9-]+)+$/);
});

test('a path entry blocks only that part of the site', () => {
  assert.ok(blocks('reddit.com/r/all', 'https://www.reddit.com/r/all'));
  assert.ok(blocks('reddit.com/r/all', 'https://reddit.com/r/all/top?t=day'));
  assert.ok(blocks('reddit.com/r/all', 'https://old.reddit.com/r/all#x'));
  assert.ok(!blocks('reddit.com/r/all', 'https://reddit.com/r/allergies'));
  assert.ok(!blocks('reddit.com/r/all', 'https://reddit.com/r/programming'));
  assert.ok(!blocks('reddit.com/r/all', 'https://reddit.com/'));
});

test('a path entry with a query matches that query', () => {
  const entry = 'youtube.com/playlist?list=PL1';
  assert.ok(blocks(entry, 'https://www.youtube.com/playlist?list=PL1'));
  assert.ok(blocks(entry, 'https://www.youtube.com/playlist?list=PL1&index=3'));
  assert.ok(!blocks(entry, 'https://www.youtube.com/playlist?list=PL12'));
  assert.ok(!blocks(entry, 'https://www.youtube.com/watch?v=abc'));
});

test('regex characters in a path are literal', () => {
  assert.ok(!blocks('example.com/a.b', 'https://example.com/aXb'));
  assert.ok(blocks('example.com/a+b(c)', 'https://example.com/a+b(c)'));
});
