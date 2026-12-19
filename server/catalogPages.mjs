const cache = new Map();
const inFlight = new Map();
const ttl = 24 * 60 * 60 * 1000;
const maxEntries = 256;
const brands = ['Apple', 'Samsung', 'Google', 'Xiaomi', 'Motorola', 'OnePlus', 'Huawei', 'Honor', 'Oppo', 'Vivo', 'Nokia', 'Realme', 'Sony', 'Asus', 'Nothing', 'Poco', 'Redmi', 'Tecno', 'Infinix'];
const cacheControl = 'public, max-age=0, s-maxage=86400, stale-while-revalidate=604800';

function failure(status, code, message) {
  return { status, body: { code, message }, headers: { 'Cache-Control': 'no-store' } };
}

function integer(value, fallback, maximum) {
  if (value === null) return fallback;
  if (!/^[1-9]\d*$/.test(value)) return null;
  const number = Number(value);
  return Number.isSafeInteger(number) && number <= maximum ? number : null;
}

export function parseCatalogQuery(params) {
  const page = integer(params.get('page'), 1, 10000);
  const limit = integer(params.get('limit'), 20, 50);
  const query = (params.get('q') ?? '').trim().replace(/\s+/g, ' ');
  if (!page || !limit || query.length > 80 || /[\u0000-\u001f\u007f]/.test(query) || query.length === 1) return null;
  return { page, limit, query };
}

function upstreamRequest({ page, limit, query }) {
  const year = query.match(/\b(?:19|20)\d{2}\b/)?.[0];
  const term = (year ? query.replace(year, '').trim() : query);
  const brand = brands.find((item) => item.toLowerCase() === term.toLowerCase());
  let endpoint = 'by-type';
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (year && !term) {
    endpoint = 'by-year';
    params.set('year', year);
  } else if (brand) {
    endpoint = 'by-manufacturer';
    params.set('manufacturer', brand);
  } else if (term) {
    endpoint = 'search';
    const isModelNumber = /^(?=.*\d)(?:[a-z]{1,5}[a-z0-9]*-[a-z0-9]+|[a-z]{1,5}\d{3,}[a-z0-9]*)$/i.test(term);
    params.set(isModelNumber ? 'model_number' : 'name', term);
  } else {
    params.set('type', 'phone');
  }
  return { url: 'https://api.mobileapi.dev/devices/' + endpoint + '/?' + params, year };
}

function releaseYear(device) {
  return String(device.release_date ?? '').match(/\b(?:19|20)\d{2}\b/)?.[0];
}

async function readThrough(key, loader) {
  const hit = cache.get(key);
  if (hit && Date.now() - hit.time < ttl) return hit.value;
  if (inFlight.has(key)) return inFlight.get(key);
  const pending = loader().then((value) => {
    if (cache.size >= maxEntries) cache.delete(cache.keys().next().value);
    cache.set(key, { time: Date.now(), value });
    return value;
  }).finally(() => inFlight.delete(key));
  inFlight.set(key, pending);
  return pending;
}

export async function getCatalogPage(apiKey, params, fetcher = fetch) {
  const options = parseCatalogQuery(params);
  if (!options) return failure(400, 'invalid_query', 'Revisa la búsqueda y los parámetros de página.');
  if (!apiKey?.trim()) return failure(503, 'api_key_missing', 'MobileAPI no está configurada.');

  const key = JSON.stringify([options.page, options.limit, options.query.toLowerCase()]);
  try {
    const data = await readThrough(key, async () => {
      const { url, year } = upstreamRequest(options);
      const response = await fetcher(url, {
        headers: { Authorization: 'Token ' + apiKey.trim(), Accept: 'application/json' },
        signal: AbortSignal.timeout(15000),
      });
      if (response.status === 204) return { devices: [], page: options.page, pageSize: options.limit, total: 0, hasNext: false, hasPrevious: options.page > 1 };
      if (!response.ok) throw Object.assign(new Error('upstream_error'), { status: response.status });
      const payload = await response.json();
      const records = payload.devices ?? payload.data?.devices ?? payload.results;
      if (!Array.isArray(records)) throw new Error('invalid_response');
      const devices = records.filter((device) => device.device_type?.toLowerCase() === 'phone'
        && (!year || releaseYear(device) === year));
      const filtered = Boolean(options.query);
      return {
        devices,
        page: options.page,
        pageSize: options.limit,
        total: !filtered && Number.isFinite(Number(payload.total)) && payload.total != null ? Number(payload.total) : null,
        hasNext: typeof payload.has_next === 'boolean' ? payload.has_next : records.length === options.limit,
        hasPrevious: options.page > 1,
      };
    });
    return { status: 200, body: { data }, headers: { 'Cache-Control': cacheControl } };
  } catch (error) {
    if (error.status === 429) return failure(429, 'rate_limited', 'MobileAPI alcanzó su límite de solicitudes.');
    if (error.status === 401) return failure(502, 'api_key_invalid', 'MobileAPI rechazó la clave.');
    return failure(502, 'upstream_error', 'No se pudo consultar MobileAPI.');
  }
}
