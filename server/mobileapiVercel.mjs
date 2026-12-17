import catalog from '../src/data/devices.json' with { type: 'json' };

const cacheTtlMs = 24 * 60 * 60 * 1000;
const cache = new Map();
const inFlight = new Map();
const cacheControl = 'public, max-age=0, s-maxage=86400, stale-while-revalidate=604800';

function normalized(value = '') {
  return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

function result(status, body, cacheable = false) {
  return { status, body, headers: { 'Cache-Control': cacheable ? cacheControl : 'no-store' } };
}

function apiError(status, code) {
  return Object.assign(new Error(code), { status });
}

async function readThrough(key, loader) {
  const cached = cache.get(key);
  if (cached && Date.now() - cached.cachedAt < cacheTtlMs) return cached.value;
  if (inFlight.has(key)) return inFlight.get(key);

  const pending = loader().then((value) => {
    cache.set(key, { value, cachedAt: Date.now() });
    return value;
  }).finally(() => inFlight.delete(key));
  inFlight.set(key, pending);
  return pending;
}

function releaseYear(device) {
  const year = `${device.release_date ?? ''} ${device.name ?? ''}`.match(/\b(19|20)\d{2}\b/)?.[0];
  return year ? Number(year) : 0;
}

export function filterSmartphones(records) {
  return records.filter((device) => device.device_type?.toLowerCase() === 'phone'
    && Boolean(device.screen_resolution && (device.hardware || device.storage || device.camera))
    && releaseYear(device) >= 2018)
    .sort((a, b) => releaseYear(b) - releaseYear(a));
}

export async function getMobileApiCatalog(apiKey, fetcher = fetch) {
  if (!apiKey?.trim()) return result(503, { code: 'api_key_missing', message: 'MobileAPI no está configurada.' });

  try {
    const payload = await readThrough('catalog:apple-samsung-google-xiaomi', async () => {
      const manufacturers = ['Apple', 'Samsung', 'Google', 'Xiaomi'];
      const settled = await Promise.allSettled(manufacturers.map(async (manufacturer) => {
        const url = new URL('https://api.mobileapi.dev/devices/by-manufacturer/');
        url.searchParams.set('manufacturer', manufacturer);
        url.searchParams.set('page', '1');
        url.searchParams.set('limit', '50');
        const response = await fetcher(url, {
          headers: { Authorization: `Token ${apiKey.trim()}`, Accept: 'application/json' },
          signal: AbortSignal.timeout(15000),
        });
        if (response.status === 204) return { manufacturer, devices: [] };
        if (!response.ok) throw apiError(response.status, response.status === 401 ? 'api_key_invalid' : response.status === 429 ? 'rate_limited' : 'upstream_error');
        const body = await response.json();
        const devices = body.devices ?? body.data?.devices ?? body.results;
        if (!Array.isArray(devices)) throw apiError(502, 'api_invalid_response');
        return { manufacturer, devices };
      }));

      const successful = settled.filter((entry) => entry.status === 'fulfilled').map((entry) => entry.value);
      if (successful.length === 0) throw settled.find((entry) => entry.status === 'rejected')?.reason ?? apiError(502, 'upstream_error');

      const unique = new Map();
      for (const item of successful) {
        for (const device of item.devices) {
          const key = `${device.manufacturer_name ?? device.brand_name ?? device.brand?.name ?? ''}:${device.name ?? device.id}`.toLowerCase();
          if (!unique.has(key)) unique.set(key, device);
        }
      }

      const devices = filterSmartphones([...unique.values()]);
      return { data: { total: devices.length, manufacturers: successful.map((item) => item.manufacturer), devices }, cachedAt: Date.now() };
    });
    return result(200, payload, true);
  } catch (error) {
    const status = error.status === 429 ? 429 : 502;
    const code = ['api_key_invalid', 'rate_limited', 'api_invalid_response'].includes(error.message) ? error.message : 'upstream_error';
    return result(status, { code, message: 'MobileAPI no pudo cargar el catálogo.' });
  }
}

export async function getMobileApiDevice(apiKey, name, manufacturer, fetcher = fetch) {
  if (!apiKey?.trim()) return result(503, { code: 'api_key_missing', message: 'MobileAPI no está configurada.' });
  const device = catalog.find((item) => normalized(item.brand) === normalized(manufacturer)
    && normalized(`${item.brand} ${item.model}`) === normalized(name));
  if (!device) return result(400, { code: 'query_not_allowed', message: 'Solo se permiten búsquedas de modelos del catálogo.' });

  const key = `device:${normalized(manufacturer)}:${normalized(name)}`;
  try {
    const payload = await readThrough(key, async () => {
      const url = new URL('https://api.mobileapi.dev/devices/search/');
      url.searchParams.set('name', `${device.brand} ${device.model}`);
      url.searchParams.set('manufacturer', device.brand);
      const response = await fetcher(url, {
        headers: { Authorization: `Token ${apiKey.trim()}`, Accept: 'application/json' },
        signal: AbortSignal.timeout(12000),
      });
      if (response.status === 204) return { data: { devices: [] }, cachedAt: Date.now() };
      if (!response.ok) throw apiError(response.status, response.status === 401 ? 'api_key_invalid' : response.status === 429 ? 'rate_limited' : 'upstream_error');
      return { data: await response.json(), cachedAt: Date.now() };
    });
    return result(200, payload, true);
  } catch (error) {
    const status = error.status === 429 ? 429 : 502;
    const code = ['api_key_invalid', 'rate_limited'].includes(error.message) ? error.message : 'upstream_error';
    return result(status, { code, message: 'MobileAPI no pudo completar la consulta.' });
  }
}

export function sendVercelResult(response, value) {
  for (const [header, content] of Object.entries(value.headers)) response.setHeader(header, content);
  return response.status(value.status).json(value.body);
}
