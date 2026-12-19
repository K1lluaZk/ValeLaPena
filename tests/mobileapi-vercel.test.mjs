import assert from 'node:assert/strict';
import test from 'node:test';
import { getMobileApiDevice } from '../server/mobileapiVercel.mjs';
import { getCatalogPage } from '../server/catalogPages.mjs';

test('returns a clear configuration error when the API key is missing', async () => {
  let requestCount = 0;
  const response = await getCatalogPage('', new URLSearchParams(), async () => { requestCount += 1; });

  assert.equal(response.status, 503);
  assert.equal(response.body.code, 'api_key_missing');
  assert.equal(requestCount, 0);
});

test('rejects device searches outside the curated catalog', async () => {
  let requestCount = 0;
  const response = await getMobileApiDevice('test-key', 'any model', 'Unknown Brand', async () => { requestCount += 1; });

  assert.equal(response.status, 400);
  assert.equal(response.body.code, 'query_not_allowed');
  assert.equal(requestCount, 0);
});
