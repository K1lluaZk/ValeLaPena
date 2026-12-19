import assert from 'node:assert/strict';
import { mkdtemp, readFile, unlink, rmdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createFileReviewStore, createSupabaseReviewStore, handleEditorial, validateReview } from '../server/editorialService.mjs';

const catalog = JSON.parse(await readFile(new URL('../src/data/devices.json', import.meta.url), 'utf8'));
const token = 'test-editorial-token-with-enough-characters';
function review() {
  return { ...structuredClone(catalog[0]), review: {
    reviewedAt: '2020-01-01', priceSource: 'https://example.com/precios', supportSource: 'https://example.com/soporte',
  } };
}

test('requires sources, valid scores and a real review date', () => {
  const device = review();
  assert.ok(validateReview({ device }));
  device.review.priceSource = 'javascript:alert(1)';
  assert.equal(validateReview({ device }), null);
  device.review.priceSource = 'https://example.com';
  device.scores.gaming = 11;
  assert.equal(validateReview({ device }), null);
  device.scores.gaming = 8;
  device.review.reviewedAt = '2020-02-31';
  assert.equal(validateReview({ device }), null);
});

test('protects writes and persists published reviews for subsequent reads', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'valelapena-editorial-'));
  const location = path.join(directory, 'reviews.json');
  const store = createFileReviewStore(location);
  try {
    const params = new URLSearchParams();
    const env = { EDITORIAL_ADMIN_TOKEN: token };
    assert.equal((await handleEditorial('POST', params, 'Bearer incorrect', { device: review() }, env, store)).status, 401);
    const saved = await handleEditorial('POST', params, 'Bearer ' + token, { device: review() }, env, store);
    assert.equal(saved.status, 200);
    const read = await handleEditorial('GET', new URLSearchParams({ ids: catalog[0].id }), '', undefined, env, store);
    assert.equal(read.body.devices[0].review.priceSource, 'https://example.com/precios');
    const listing = await handleEditorial('GET', new URLSearchParams({ status: 'buy', limit: '2' }), '', undefined, env, store);
    assert.equal(listing.status, 200);
    assert.equal(listing.body.devices.length, 2);
    assert.ok(listing.body.total >= 2);
  } finally {
    await unlink(location).catch(() => {});
    await rmdir(directory);
  }
});

test('requires persistent storage on Vercel', async () => {
  const result = await handleEditorial('GET', new URLSearchParams(), '', undefined, { VERCEL: '1' });
  assert.equal(result.status, 503);
  assert.equal(result.body.code, 'storage_not_configured');
});

test('uses the server secret key with Supabase REST', async () => {
  let request;
  const store = createSupabaseReviewStore('https://example.supabase.co', 'sb_secret_test', async (url, options) => {
    request = { url: new URL(url), options };
    return { ok: true, headers: new Headers({ 'content-range': '0-0/1' }), json: async () => [{ device: review() }] };
  });
  const result = await store.list(new URLSearchParams({ ids: catalog[0].id }));
  assert.equal(result.total, 1);
  assert.equal(request.options.headers.apikey, 'sb_secret_test');
  assert.equal(request.options.headers.Authorization, undefined);
  assert.equal(request.url.searchParams.get('device_id'), 'in.(' + catalog[0].id + ')');
});
