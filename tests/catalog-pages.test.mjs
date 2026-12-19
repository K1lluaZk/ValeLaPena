import assert from 'node:assert/strict';
import test from 'node:test';
import { getCatalogPage, parseCatalogQuery } from '../server/catalogPages.mjs';

function response(payload, status = 200) {
  return { status, ok: status >= 200 && status < 300, json: async () => payload };
}

test('requests the selected phone page and caches repeated requests', async () => {
  let calls = 0;
  const fetcher = async (url, options) => {
    calls += 1;
    const parsed = new URL(url);
    assert.equal(parsed.pathname, '/devices/by-type/');
    assert.equal(parsed.searchParams.get('type'), 'phone');
    assert.equal(parsed.searchParams.get('page'), '2');
    assert.equal(parsed.searchParams.get('limit'), '20');
    assert.equal(options.headers.Authorization, 'Token test-key');
    return response({ total: 43, has_next: true, devices: [{ id: 1, device_type: 'phone' }] });
  };
  const params = new URLSearchParams({ page: '2' });
  const first = await getCatalogPage('test-key', params, fetcher);
  const second = await getCatalogPage('test-key', params, fetcher);
  assert.equal(first.status, 200);
  assert.equal(first.body.data.total, 43);
  assert.equal(first.body.data.hasNext, true);
  assert.equal(first.body.data.hasPrevious, true);
  assert.equal(second.body.data.devices.length, 1);
  assert.equal(calls, 1);
});

test('searches names and filters nonphones and years on the server', async () => {
  const result = await getCatalogPage('test-key', new URLSearchParams({ q: 'Galaxy 2024' }), async (url) => {
    const parsed = new URL(url);
    assert.equal(parsed.pathname, '/devices/search/');
    assert.equal(parsed.searchParams.get('name'), 'Galaxy');
    return response({ has_next: true, devices: [
      { id: 1, device_type: 'phone', release_date: 'Released 2024' },
      { id: 2, device_type: 'phone', release_date: '2023-01-01' },
      { id: 3, device_type: 'tablet', release_date: '2024-01-01' },
    ] });
  });
  assert.deepEqual(result.body.data.devices.map((device) => device.id), [1]);
  assert.equal(result.body.data.total, null);
  assert.equal(result.body.data.hasNext, true);
});

test('uses manufacturer and year endpoints for exact queries', async () => {
  const paths = [];
  const fetcher = async (url) => {
    paths.push(new URL(url).pathname);
    return response({ devices: [], has_next: false });
  };
  await getCatalogPage('test-key', new URLSearchParams({ q: 'Samsung' }), fetcher);
  await getCatalogPage('test-key', new URLSearchParams({ q: '2022' }), fetcher);
  assert.deepEqual(paths, ['/devices/by-manufacturer/', '/devices/by-year/']);
});

test('searches a model number using the dedicated parameter', async () => {
  const result = await getCatalogPage('test-key', new URLSearchParams({ q: 'SM-S921B' }), async (url) => {
    const parsed = new URL(url);
    assert.equal(parsed.searchParams.get('model_number'), 'SM-S921B');
    assert.equal(parsed.searchParams.has('name'), false);
    return response({ devices: [], has_next: false });
  });
  assert.equal(result.status, 200);
});

test('rejects invalid pagination and reports upstream failures without caching them', async () => {
  assert.equal(parseCatalogQuery(new URLSearchParams({ page: '-1' })), null);
  assert.equal(parseCatalogQuery(new URLSearchParams({ limit: '51' })), null);
  const params = new URLSearchParams({ q: 'failure test' });
  const failed = await getCatalogPage('test-key', params, async () => response({}, 429));
  assert.equal(failed.status, 429);
  const retried = await getCatalogPage('test-key', params, async () => response({ devices: [], has_next: false }));
  assert.equal(retried.status, 200);
});
