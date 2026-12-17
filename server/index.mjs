import { createServer } from 'node:http';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cachePath = path.join(projectRoot, '.cache', 'mobileapi-cache.json');
const cacheTtlMs = 30 * 24 * 60 * 60 * 1000;
const mimeTypes = { '.css': 'text/css; charset=utf-8', '.html': 'text/html; charset=utf-8', '.ico': 'image/x-icon', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
const inFlight = new Map();
let cache = {};
let approvedQueries = new Set();

async function loadEnvFile(filePath) {
  try {
    const text = await fs.readFile(filePath, 'utf8');
    for (const line of text.split(/\r?\n/)) {
      const entry = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (!entry || process.env[entry[1]]) continue;
      process.env[entry[1]] = entry[2].replace(/^(['"])(.*)\1$/, '$2').trim();
    }
  } catch { /* .env es opcional; la clave también puede venir del entorno del host. */ }
}

await loadEnvFile(path.join(projectRoot, '.env'));
await loadEnvFile(path.join(projectRoot, '.env.local'));
try { cache = JSON.parse(await fs.readFile(cachePath, 'utf8')); } catch { cache = {}; }
try {
  const catalog = JSON.parse(await fs.readFile(path.join(projectRoot, 'src', 'data', 'devices.json'), 'utf8'));
  approvedQueries = new Set(catalog.map((device) => `${normalizeKey(device.brand)}:${normalizeKey(`${device.brand} ${device.model}`)}`));
} catch { approvedQueries = new Set(); }

function sendJson(response, status, body) {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  response.end(JSON.stringify(body));
}
function normalizeKey(value) { return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); }
function filterSmartphones(records) {
  return records.filter((device) => {
    const releaseYear = Number(device.release_date?.match(/\b(19|20)\d{2}\b/)?.[0] ?? device.name?.match(/\b(19|20)\d{2}\b/)?.[0] ?? 0);
    return device.device_type?.toLowerCase() === 'phone' && Boolean(device.screen_resolution && (device.hardware || device.storage || device.camera)) && releaseYear >= 2018;
  }).sort((a, b) => {
    const yearA = Number(a.release_date?.match(/\b(19|20)\d{2}\b/)?.[0] ?? a.name?.match(/\b(19|20)\d{2}\b/)?.[0] ?? 0);
    const yearB = Number(b.release_date?.match(/\b(19|20)\d{2}\b/)?.[0] ?? b.name?.match(/\b(19|20)\d{2}\b/)?.[0] ?? 0);
    return yearB - yearA;
  });
}

async function searchMobileApi(url, response) {
  const name = (url.searchParams.get('name') ?? '').trim();
  const manufacturer = (url.searchParams.get('manufacturer') ?? '').trim();
  if (name.length < 2 || name.length > 100) return sendJson(response, 400, { code: 'invalid_query', message: 'La búsqueda debe tener entre 2 y 100 caracteres.' });
  if (manufacturer.length > 80 || !approvedQueries.has(`${normalizeKey(manufacturer)}:${normalizeKey(name)}`)) return sendJson(response, 400, { code: 'query_not_allowed', message: 'Solo se permiten búsquedas de modelos del catálogo.' });
  const apiKey = process.env.MOBILEAPI_API_KEY?.trim();
  if (!apiKey) return sendJson(response, 503, { code: 'api_key_missing', message: 'MobileAPI no está configurada; se está usando el catálogo local.' });

  const cacheKey = `${normalizeKey(manufacturer)}:${normalizeKey(name)}`;
  const cached = cache[cacheKey];
  if (cached && Date.now() - cached.cachedAt < cacheTtlMs) return sendJson(response, 200, { ...cached, cached: true });
  if (inFlight.has(cacheKey)) {
    try { return sendJson(response, 200, { ...(await inFlight.get(cacheKey)), cached: true }); }
    catch { return sendJson(response, 502, { code: 'upstream_error', message: 'No se pudieron consultar los datos del dispositivo.' }); }
  }

  const request = (async () => {
    const upstreamUrl = new URL('https://api.mobileapi.dev/devices/search/');
    upstreamUrl.searchParams.set('name', name);
    if (manufacturer) upstreamUrl.searchParams.set('manufacturer', manufacturer);
    const upstream = await fetch(upstreamUrl, { headers: { Authorization: `Token ${apiKey}`, Accept: 'application/json' }, signal: AbortSignal.timeout(12000) });
    if (upstream.status === 204) {
      const result = { data: { devices: [] }, cachedAt: Date.now() };
      cache[cacheKey] = result;
      try { await fs.mkdir(path.dirname(cachePath), { recursive: true }); await fs.writeFile(cachePath, JSON.stringify(cache), 'utf8'); } catch { /* La API sigue disponible si el host no permite persistir caché. */ }
      return result;
    }
    if (!upstream.ok) {
      const code = upstream.status === 401 ? 'api_key_invalid' : upstream.status === 429 ? 'rate_limited' : 'upstream_error';
      throw Object.assign(new Error(code), { status: upstream.status });
    }
    const data = await upstream.json();
    const result = { data, cachedAt: Date.now() };
    cache[cacheKey] = result;
    try { await fs.mkdir(path.dirname(cachePath), { recursive: true }); await fs.writeFile(cachePath, JSON.stringify(cache), 'utf8'); } catch { /* La API sigue disponible si el host no permite persistir caché. */ }
    return result;
  })();
  inFlight.set(cacheKey, request);
  try { sendJson(response, 200, { ...(await request), cached: false }); }
  catch (error) {
    const status = error.status === 401 ? 502 : error.status === 429 ? 429 : 502;
    const code = ['api_key_invalid', 'rate_limited'].includes(error.message) ? error.message : 'upstream_error';
    sendJson(response, status, { code, message: 'MobileAPI no pudo completar la consulta. Se puede seguir usando el catálogo local.' });
  } finally { inFlight.delete(cacheKey); }
}

async function getPhoneCatalog(response) {
  const apiKey = process.env.MOBILEAPI_API_KEY?.trim();
  if (!apiKey) return sendJson(response, 503, { code: 'api_key_missing', message: 'MobileAPI no está configurada; se está usando el catálogo local.' });
  const cacheKey = 'catalog:phones:apple-samsung-google-xiaomi:limit-50';
  const cached = cache[cacheKey];
  if (cached && Date.now() - cached.cachedAt < cacheTtlMs) {
    const devices = filterSmartphones(cached.data.devices ?? []);
    return sendJson(response, 200, { ...cached, data: { ...cached.data, total: devices.length, devices }, cached: true });
  }
  if (inFlight.has(cacheKey)) {
    try { return sendJson(response, 200, { ...(await inFlight.get(cacheKey)), cached: true }); }
    catch { return sendJson(response, 502, { code: 'upstream_error', message: 'No se pudo cargar el catálogo de MobileAPI.' }); }
  }
  const request = (async () => {
    const manufacturers = ['Apple', 'Samsung', 'Google', 'Xiaomi'];
    const results = await Promise.allSettled(manufacturers.map(async (manufacturer) => {
      const upstreamUrl = new URL('https://api.mobileapi.dev/devices/by-manufacturer/');
      upstreamUrl.searchParams.set('manufacturer', manufacturer);
      upstreamUrl.searchParams.set('page', '1');
      upstreamUrl.searchParams.set('limit', '50');
      const upstream = await fetch(upstreamUrl, { headers: { Authorization: `Token ${apiKey}`, Accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
      if (upstream.status === 204) return { manufacturer, total: 0, devices: [] };
      if (!upstream.ok) {
        const code = upstream.status === 401 ? 'api_key_invalid' : upstream.status === 429 ? 'rate_limited' : 'upstream_error';
        throw Object.assign(new Error(code), { status: upstream.status });
      }
      const data = await upstream.json();
      const apiDevices = data.devices ?? data.data?.devices ?? data.results;
      if (!Array.isArray(apiDevices)) throw Object.assign(new Error('api_invalid_response'), { responseFields: Object.keys(data ?? {}) });
      return { manufacturer, total: Number(data.total ?? apiDevices.length), devices: apiDevices };
    }));
    const successful = results.filter((result) => result.status === 'fulfilled').map((result) => result.value);
    if (successful.length === 0) throw results.find((result) => result.status === 'rejected')?.reason ?? new Error('upstream_error');
    const unique = new Map();
    for (const result of successful) for (const device of result.devices) {
      const key = `${device.manufacturer_name ?? device.brand_name ?? device.brand?.name ?? ''}:${device.name ?? device.id}`.toLowerCase();
      if (!unique.has(key)) unique.set(key, device);
    }
    const smartphones = filterSmartphones([...unique.values()]);
    const data = { total: smartphones.length, manufacturers: successful.map((result) => result.manufacturer), devices: smartphones };
    const result = { data, cachedAt: Date.now() };
    cache[cacheKey] = result;
    try { await fs.mkdir(path.dirname(cachePath), { recursive: true }); await fs.writeFile(cachePath, JSON.stringify(cache), 'utf8'); } catch { /* La API sigue disponible si el host no permite persistir caché. */ }
    return result;
  })();
  inFlight.set(cacheKey, request);
  try { sendJson(response, 200, { ...(await request), cached: false }); }
  catch (error) {
    const status = error.status === 429 ? 429 : 502;
    const code = ['api_key_invalid', 'rate_limited', 'api_invalid_response'].includes(error.message) ? error.message : error.status === 400 ? 'api_request_rejected' : 'upstream_error';
    sendJson(response, status, { code, upstreamStatus: error.status ?? null, responseFields: error.responseFields, message: 'MobileAPI no pudo cargar el catálogo. Se puede seguir usando el catálogo local.' });
  } finally { inFlight.delete(cacheKey); }
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? '/', 'http://localhost');
  if (url.pathname === '/api/mobileapi/catalog') {
    if (request.method !== 'GET') return sendJson(response, 405, { code: 'method_not_allowed', message: 'Solo se permite GET.' });
    return getPhoneCatalog(response);
  }
  if (url.pathname === '/api/mobileapi/device') {
    if (request.method !== 'GET') return sendJson(response, 405, { code: 'method_not_allowed', message: 'Solo se permite GET.' });
    return searchMobileApi(url, response);
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') { response.writeHead(405); return response.end(); }

  const distRoot = path.resolve(projectRoot, 'dist');
  let pathname;
  try { pathname = decodeURIComponent(url.pathname); } catch { response.writeHead(400); return response.end(); }
  const requestedPath = path.resolve(distRoot, `.${pathname}`);
  if (!requestedPath.startsWith(`${distRoot}${path.sep}`) && requestedPath !== distRoot) { response.writeHead(403); return response.end(); }
  let filePath = requestedPath === distRoot ? path.join(distRoot, 'index.html') : requestedPath;
  try { if (!(await fs.stat(filePath)).isFile()) throw new Error('not a file'); } catch { filePath = path.join(distRoot, 'index.html'); }
  try {
    const content = await fs.readFile(filePath);
    response.writeHead(200, { 'Content-Type': mimeTypes[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream', 'X-Content-Type-Options': 'nosniff' });
    if (request.method === 'HEAD') return response.end();
    response.end(content);
  } catch { response.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' }); response.end('Genera primero la aplicación con npm run build.'); }
});

const port = Number(process.env.PORT ?? 4173);
server.listen(port, '127.0.0.1', () => console.log(`ValeLaPena API y web escuchando en http://127.0.0.1:${port}`));
