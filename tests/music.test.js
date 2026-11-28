import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findTrack, cleanTrack } from '../src/music.js';

const deezerHit = {
  data: [{ title: 'Paranoid', preview: 'https://cdn.dz/p.mp3', artist: { name: 'Black Sabbath' }, album: { cover_xl: 'https://dz/cover.jpg' } }],
};
const itunesHit = {
  results: [{ trackName: 'Paranoid', artistName: 'Black Sabbath', previewUrl: 'https://it/p.m4a', artworkUrl100: 'https://it/a/100x100bb.jpg' }],
};
const empty = (url) => (url.includes('deezer') ? { data: [] } : { results: [] });

let n = 0;
const genre = (over = {}) => ({ name: `g${n++}`, artist: 'Black Sabbath', track: 'Paranoid - 2012 - Remaster', ...over });

test('exact Deezer match wins', async () => {
  const calls = [];
  const r = await findTrack(genre(), { jsonp: async (u) => (calls.push(u), deezerHit) });
  assert.equal(r.source, 'deezer');
  assert.equal(r.preview, 'https://cdn.dz/p.mp3');
  assert.equal(r.cover, 'https://dz/cover.jpg');
  assert.equal(calls.length, 1);
  assert.match(decodeURIComponent(calls[0]), /artist:"Black Sabbath" track:"Paranoid"/);
});

test('falls back to iTunes with a large cover', async () => {
  const r = await findTrack(genre(), { jsonp: async (u) => (u.includes('itunes') ? itunesHit : empty(u)) });
  assert.equal(r.source, 'itunes');
  assert.equal(r.cover, 'https://it/a/600x600bb.jpg');
  assert.equal(r.preview, 'https://it/p.m4a');
});

test('skips results without preview and rejected requests, returns null when nothing', async () => {
  const noPreview = { data: [{ title: 'x', preview: '', artist: { name: 'a' }, album: {} }] };
  const r = await findTrack(genre(), {
    jsonp: async (u) => {
      if (u.includes('itunes')) throw new Error('timeout');
      return noPreview;
    },
  });
  assert.equal(r, null);
});

test('later chain steps search the genre name, encoded', async () => {
  const calls = [];
  const r = await findTrack(genre({ name: 'música de Simón & co', artist: '', track: '' }), {
    jsonp: async (u) => {
      calls.push(u);
      return u.includes('itunes') ? itunesHit : empty(u);
    },
  });
  assert.equal(r.source, 'itunes');
  assert.ok(calls.every((u) => !u.includes(' ') && !u.includes('&co')));
  assert.ok(calls.some((u) => u.includes(encodeURIComponent('música de Simón & co'))));
});

test('results are cached per genre', async () => {
  let count = 0;
  const g = genre();
  const jsonp = async () => (count++, deezerHit);
  await findTrack(g, { jsonp });
  await findTrack(g, { jsonp });
  assert.equal(count, 1);
});

test('cleanTrack strips remaster suffixes and feat credits', () => {
  assert.equal(cleanTrack('Paranoid - 2012 - Remaster'), 'Paranoid');
  assert.equal(cleanTrack('Sandstorm (feat. JID)'), 'Sandstorm');
  assert.equal(cleanTrack('Piano Quartet No. 1 in C Minor, Op. 15: I. Allegro'), 'Piano Quartet No. 1 in C Minor, Op. 15: I. Allegro');
});
