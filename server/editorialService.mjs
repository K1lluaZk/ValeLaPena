import { createHash, timingSafeEqual } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import catalog from '../src/data/devices.json' with { type: 'json' };

const statuses = { buy: 'Compra recomendada', depends: 'Solo en oferta', avoid: 'No recomendado hoy' };
const categories = ['Gama alta', 'Gama media', 'Económico', 'Por clasificar'];
const scoreKeys = ['dailyUse', 'gaming', 'cameras', 'batteryLife', 'valueForMoney'];
const priceKeys = ['launchPriceUsd', 'currentNewUsd', 'currentRefurbishedUsd', 'fairPriceMaxUsd'];
const idPattern = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,99}$/;
const validId = (value) => typeof value === 'string' && idPattern.test(value) && !['constructor', 'prototype'].includes(value);
const filePath = path.resolve('.cache', 'editorial-reviews.json');
let writes = Promise.resolve();

function reply(status, body) {
  return { status, body, headers: { 'Cache-Control': 'no-store' } };
}
function text(value, max) {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}
function sourceUrl(value) {
  try {
    if (typeof value !== 'string' || value.length > 2048) return '';
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}
function validNumber(value, min, max) {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}
function validToken(authorization, token) {
  if (!token || token.length < 24 || !authorization?.startsWith('Bearer ')) return false;
  const digest = (value) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(authorization.slice(7)), digest(token));
}

export function validateReview(input) {
  const device = input?.device;
  const review = device?.review;
  if (!device || !validId(device.id) || !text(device.brand, 80) || !text(device.model, 120)) return null;
  if (!categories.includes(device.category) || !Object.hasOwn(statuses, device.verdict?.status)) return null;
  if (!priceKeys.every((key) => validNumber(device.pricing?.[key], 0.01, 100000))) return null;
  if (!scoreKeys.every((key) => validNumber(device.scores?.[key], 1, 10))) return null;
  if (!['osUpdatesUntil', 'securityUpdatesUntil'].every((key) => Number.isInteger(device.support?.[key]) && validNumber(device.support[key], 2000, 2100))) return null;
  const reviewedAt = text(review?.reviewedAt, 10);
  const date = new Date(reviewedAt + 'T00:00:00Z');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(reviewedAt) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== reviewedAt || date.getTime() > Date.now()) return null;
  const priceSource = sourceUrl(review?.priceSource);
  const supportSource = sourceUrl(review?.supportSource);
  const headline = text(device.verdict?.headline, 300);
  const lines = (value) => Array.isArray(value) ? value.slice(0, 8).map((line) => text(line, 200)).filter(Boolean) : [];
  const pros = lines(device.verdict?.pros);
  const cons = lines(device.verdict?.cons);
  if (!priceSource || !supportSource || !headline || !pros.length || !cons.length) return null;
  const specs = Object.fromEntries(['screen', 'processor', 'ram', 'baseStorage', 'battery'].map((key) => [key, text(device.specsSummary?.[key], 160) || 'Sin dato']));
  const image = text(device.imageUrl, 700000);
  const imageUrl = /^https?:\/\//i.test(image) || /^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(image) ? image : '';
  return {
    id: device.id, brand: text(device.brand, 80), model: text(device.model, 120),
    releaseYear: Number.isInteger(device.releaseYear) && validNumber(device.releaseYear, 1900, 2100) ? device.releaseYear : 0,
    category: device.category, imageUrl, specsSummary: specs,
    ...(Number.isSafeInteger(device.apiDeviceId) && device.apiDeviceId > 0 ? { apiDeviceId: device.apiDeviceId, dataSource: 'mobileapi' } : { dataSource: 'local' }),
    pricing: Object.fromEntries(priceKeys.map((key) => [key, device.pricing[key]])), pricingKnown: true,
    support: { osUpdatesUntil: device.support.osUpdatesUntil, securityUpdatesUntil: device.support.securityUpdatesUntil, has5G: Boolean(device.support.has5G) }, supportKnown: true,
    scores: Object.fromEntries(scoreKeys.map((key) => [key, device.scores[key]])), scoresKnown: true,
    verdict: { status: device.verdict.status, badge: statuses[device.verdict.status], headline, pros, cons,
      alternatives: Array.isArray(device.verdict.alternatives) ? device.verdict.alternatives.slice(0, 5).filter((item) => validId(item?.id) && item.id !== device.id && text(item?.name, 120) && text(item?.reason, 200)).map((item) => ({ id: item.id, name: text(item.name, 120), reason: text(item.reason, 200) })) : [] },
    review: { reviewedAt, priceSource, supportSource },
  };
}

function filterReviews(devices, params) {
  const q = (params.get('q') ?? '').toLowerCase().trim();
  const status = params.get('status') ?? '';
  const category = params.get('category') ?? '';
  return devices.filter((device) => (!q || [device.brand, device.model, device.releaseYear].join(' ').toLowerCase().includes(q))
    && (!status || device.verdict.status === status) && (!category || device.category === category)
    && (params.get('quality') !== '1' || device.scores.valueForMoney >= 9));
}

export function createFileReviewStore(location = filePath) {
  async function read() {
    try { return JSON.parse(await fs.readFile(location, 'utf8')); }
    catch (error) { if (error.code === 'ENOENT') return {}; throw error; }
  }
  return {
    async list(params, { excludeIds = [], offset, limit: size } = {}) {
      const records = await read();
      const ids = params.get('ids');
      const devices = ids !== null ? ids.split(',').map((id) => records[id]).filter(Boolean) : filterReviews(Object.values(records).reverse().filter((device) => !excludeIds.includes(device.id)), params);
      const page = Number(params.get('page') ?? 1);
      const limit = Number(params.get('limit') ?? 100);
      const start = offset ?? (page - 1) * limit;
      const count = size ?? limit;
      return { devices: devices.slice(start, start + count), total: devices.length, hasNext: start + count < devices.length };
    },
    async save(device) {
      const operation = writes.then(async () => {
        const records = await read();
        records[device.id] = device;
        await fs.mkdir(path.dirname(location), { recursive: true });
        await fs.writeFile(location + '.tmp', JSON.stringify(records), 'utf8');
        await fs.rename(location + '.tmp', location);
        return device;
      });
      writes = operation.catch(() => {});
      return operation;
    },
  };
}

export function createSupabaseReviewStore(url, key, fetcher = fetch) {
  const base = url.replace(/\/$/, '') + '/rest/v1/editorial_reviews';
  const headers = { apikey: key, ...(!key.startsWith('sb_secret_') ? { Authorization: 'Bearer ' + key } : {}), 'Content-Type': 'application/json' };
  async function request(endpoint, options) {
    const response = await fetcher(endpoint, { ...options, signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error('storage_error');
    return response;
  }
  return {
    async list(params, { excludeIds = [], offset, limit: size } = {}) {
      const endpoint = new URL(base);
      endpoint.searchParams.set('select', 'device');
      const page = Number(params.get('page') ?? 1);
      const limit = Number(params.get('limit') ?? 100);
      endpoint.searchParams.set('limit', String(size ?? limit));
      endpoint.searchParams.set('offset', String(offset ?? (page - 1) * limit));
      const ids = params.get('ids');
      if (ids !== null) {
        endpoint.searchParams.set('device_id', 'in.(' + ids.split(',').join(',') + ')');
      } else {
        const q = (params.get('q') ?? '').replace(/[^\p{L}\p{N} -]/gu, '').trim();
        if (q) endpoint.searchParams.set('search_text', 'ilike.*' + q + '*');
        if (excludeIds.length) endpoint.searchParams.set('device_id', 'not.in.(' + excludeIds.join(',') + ')');
        if (params.get('status')) endpoint.searchParams.set('status', 'eq.' + params.get('status'));
        if (params.get('category')) endpoint.searchParams.set('category', 'eq.' + params.get('category'));
        if (params.get('quality') === '1') endpoint.searchParams.set('value_score', 'gte.9');
        endpoint.searchParams.set('order', 'updated_at.desc,device_id.asc');
      }
      const response = await request(endpoint, { headers: { ...headers, Prefer: 'count=exact' } });
      const devices = (await response.json()).map((row) => row.device);
      const total = Number(response.headers.get('content-range')?.split('/')[1] ?? devices.length);
      return { devices, total, hasNext: (offset ?? (page - 1) * limit) + (size ?? limit) < total };
    },
    async save(device) {
      const endpoint = new URL(base);
      endpoint.searchParams.set('on_conflict', 'device_id');
      await request(endpoint, { method: 'POST', headers: { ...headers, Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({ device_id: device.id, brand: device.brand, model: device.model, status: device.verdict.status, category: device.category, value_score: device.scores.valueForMoney, search_text: [device.brand, device.model, device.releaseYear].join(' ').toLowerCase(), device, updated_at: new Date().toISOString() }) });
      return device;
    },
  };
}

export async function handleEditorial(method, params, authorization, body, env = process.env, storeOverride) {
  if (!['GET', 'POST'].includes(method)) return reply(405, { code: 'method_not_allowed' });
  if (method === 'POST') {
    if (!env.EDITORIAL_ADMIN_TOKEN || env.EDITORIAL_ADMIN_TOKEN.length < 24) return reply(503, { code: 'admin_not_configured' });
    if (!validToken(authorization, env.EDITORIAL_ADMIN_TOKEN)) return reply(401, { code: 'unauthorized' });
  }
  const ids = params.get('ids');
  if (ids !== null && (ids.length > 10000 || ids.split(',').length > 100 || !ids.split(',').every(validId))) return reply(400, { code: 'invalid_ids' });
  const page = Number(params.get('page') ?? 1);
  const limit = Number(params.get('limit') ?? 100);
  if (!Number.isInteger(page) || page < 1 || page > 10000 || !Number.isInteger(limit) || limit < 1 || limit > 100) return reply(400, { code: 'invalid_page' });
  if ((params.get('q') ?? '').length > 80 || (params.get('status') && !Object.hasOwn(statuses, params.get('status'))) || (params.get('category') && !categories.includes(params.get('category')))) return reply(400, { code: 'invalid_query' });
  const review = method === 'POST' ? validateReview(body) : null;
  if (method === 'POST' && !review) return reply(400, { code: 'invalid_review' });
  const storageKey = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
  const store = storeOverride ?? (env.SUPABASE_URL && storageKey
    ? createSupabaseReviewStore(env.SUPABASE_URL, storageKey)
    : env.VERCEL ? null : createFileReviewStore());
  if (!store) return reply(503, { code: 'storage_not_configured' });
  try {
    if (method === 'POST') return reply(200, { device: await store.save(review) });
    if (ids !== null) return reply(200, await store.list(params));
    const localIds = catalog.map((device) => device.id);
    const overrides = await store.list(new URLSearchParams({ ids: localIds.join(','), limit: '100' }));
    const byId = new Map(overrides.devices.map((device) => [device.id, device]));
    const local = filterReviews(catalog.map((device) => byId.get(device.id) ?? device), params);
    const start = (page - 1) * limit;
    const localPage = local.slice(start, start + limit);
    const remaining = limit - localPage.length;
    const remote = await store.list(params, { excludeIds: localIds, offset: Math.max(0, start - local.length), limit: Math.max(1, remaining) });
    const devices = [...localPage, ...remote.devices.slice(0, remaining)];
    return reply(200, { devices, total: local.length + remote.total, hasNext: start + limit < local.length + remote.total });
  } catch { return reply(503, { code: 'storage_error' }); }
}
