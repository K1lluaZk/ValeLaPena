import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const catalogUrl = new URL('../src/data/devices.json', import.meta.url);
const devices = JSON.parse(await readFile(catalogUrl, 'utf8'));
const deviceIds = new Set(devices.map((device) => device.id));

test('includes a varied catalog of at least 20 devices', () => {
  assert.ok(devices.length >= 20);
  assert.ok(new Set(devices.map((device) => device.brand)).size >= 4);
});

test('uses unique identifiers and complete product data', () => {
  assert.equal(deviceIds.size, devices.length);

  for (const device of devices) {
    assert.ok(device.id, `device without an id: ${device.model}`);
    assert.ok(device.brand);
    assert.ok(device.model);
    assert.ok(Number.isInteger(device.releaseYear));
    assert.ok(device.pricing.fairPriceMaxUsd > 0, `${device.id} needs a fair price`);
    assert.ok(device.specsSummary.screen);
    assert.ok(device.verdict.headline);
    assert.ok(['buy', 'depends', 'avoid'].includes(device.verdict.status));
  }
});

test('keeps all editorial scores in the 1 to 10 range', () => {
  const scoreNames = ['dailyUse', 'gaming', 'cameras', 'batteryLife', 'valueForMoney'];

  for (const device of devices) {
    for (const scoreName of scoreNames) {
      assert.ok(device.scores[scoreName] >= 1 && device.scores[scoreName] <= 10,
        `${device.id} has an invalid ${scoreName} score`);
    }
  }
});

test('links alternatives to devices in the local catalog', () => {
  for (const device of devices) {
    for (const alternative of device.verdict.alternatives) {
      assert.ok(deviceIds.has(alternative.id), `${device.id} references missing ${alternative.id}`);
    }
  }
});
