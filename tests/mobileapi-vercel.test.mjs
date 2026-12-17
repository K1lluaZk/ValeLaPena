import assert from 'node:assert/strict';
import test from 'node:test';
import { getMobileApiCatalog, getMobileApiDevice } from '../server/mobileapiVercel.mjs';

test('returns a clear configuration error when the API key is missing', async () => {
  let requestCount = 0;
  const response = await getMobileApiCatalog('', async () => { requestCount += 1; });

  assert.equal(response.status, 503);
  assert.equal(response.body.code, 'api_key_missing');
  assert.equal(requestCount, 0);
});

test('loads and caches only supported smartphones from the catalog endpoint', async () => {
  let requestCount = 0;
  const fetcher = async (url, options) => {
    requestCount += 1;
    assert.match(options.headers.Authorization, /^Token /);
    return {
      ok: true,
      status: 200,
      json: async () => ({ devices: [
        { id: requestCount, name: 'Example Phone 2025', device_type: 'phone', release_date: '2025-01-01', screen_resolution: '1080p', hardware: 'Example chipset' },
        { id: 99, name: 'Example Tablet 2025', device_type: 'tablet', release_date: '2025-01-01', screen_resolution: '1080p', hardware: 'Example chipset' },
        { id: 100, name: 'Example Phone 2016', device_type: 'phone', release_date: '2016-01-01', screen_resolution: '1080p', hardware: 'Example chipset' },
      ] }),
    };
  };

  const firstResponse = await getMobileApiCatalog('test-key', fetcher);
  const secondResponse = await getMobileApiCatalog('test-key', async () => { throw new Error('the cached result should be used'); });

  assert.equal(firstResponse.status, 200);
  assert.equal(firstResponse.body.data.devices.length, 1);
  assert.equal(secondResponse.body.data.devices.length, 1);
  assert.equal(requestCount, 4);
  assert.match(firstResponse.headers['Cache-Control'], /s-maxage=86400/);
});

test('rejects device searches outside the curated catalog', async () => {
  let requestCount = 0;
  const response = await getMobileApiDevice('test-key', 'any model', 'Unknown Brand', async () => { requestCount += 1; });

  assert.equal(response.status, 400);
  assert.equal(response.body.code, 'query_not_allowed');
  assert.equal(requestCount, 0);
});
