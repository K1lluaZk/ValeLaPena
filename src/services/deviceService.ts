import catalog from '../data/devices.json';
import type { Device } from '../types/device';
import { loadReviews } from './editorialService';
const localDevices = catalog as Device[];

export interface LiveDeviceResult {
  device: Device;
  source: 'mobileapi' | 'local';
  reason?: 'api_key_missing' | 'api_error' | 'no_match';
}
export interface DeviceCatalogResult {
  devices: Device[];
  source: 'mobileapi' | 'local';
  reason?: 'api_key_missing' | 'api_error' | 'rate_limited';
  page: number;
  pageSize: number;
  total: number | null;
  hasNext: boolean;
  hasPrevious: boolean;
}
interface MobileApiRecord {
  id?: number | string;
  name?: string;
  manufacturer_name?: string;
  manufacturer?: { name?: string };
  brand_name?: string;
  brand?: string | { name?: string };
  device_type?: string;
  image_url?: string;
  image_b64?: string;
  main_image_b64?: string;
  screen_resolution?: string;
  hardware?: string;
  storage?: string;
  storage_options?: string;
  camera?: string;
  description?: string;
  release_date?: string;
  battery_capacity?: string | number | null;
  match_certainty?: string | number;
}

function normalized(value: string): string { return value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim(); }
function recordBrand(record: MobileApiRecord): string {
  return record.manufacturer_name || record.manufacturer?.name || record.brand_name || (typeof record.brand === 'string' ? record.brand : record.brand?.name) || 'Otra marca';
}
function releaseYear(record: MobileApiRecord): number {
  const value = `${record.release_date ?? ''} ${record.name ?? ''} ${record.description ?? ''}`;
  const year = value.match(/\b(19|20)\d{2}\b/)?.[0];
  return year ? Number(year) : 0;
}
function getImageUrl(record: MobileApiRecord): string | undefined {
  const encoded = record.main_image_b64 || record.image_b64;
  if (encoded && !encoded.startsWith('http') && !encoded.startsWith('data:') && encoded.length > 100) {
    return `data:${encoded.startsWith('iVBOR') ? 'image/png' : 'image/jpeg'};base64,${encoded}`;
  }
  const url = record.image_url || record.main_image_b64 || record.image_b64;
  return url?.startsWith('http://') || url?.startsWith('https://') || url?.startsWith('data:') ? url : undefined;
}
function getRecordRam(hardware = ''): string | undefined { return hardware.match(/\b\d+\s?GB\s*RAM\b/i)?.[0]; }
function getRecordProcessor(hardware = ''): string | undefined { return hardware.replace(/\b\d+\s?GB\s*RAM\b\s*,?\s*/i, '').trim() || undefined; }
function localMatchesRecord(device: Device, record: MobileApiRecord): boolean {
  const brand = normalized(recordBrand(record));
  const localBrand = normalized(device.brand);
  const brandMatches = brand === localBrand || (['poco', 'redmi', 'xiaomi'].includes(brand) && ['poco', 'redmi', 'xiaomi'].includes(localBrand));
  const name = normalized(record.name ?? '');
  const model = normalized(device.model);
  const withoutBrand = name.startsWith(brand + ' ') ? name.slice(brand.length + 1) : name;
  return brandMatches && Boolean(name) && (withoutBrand === model || name === normalized(device.brand + ' ' + device.model));
}
function mergeApiData(device: Device, record: MobileApiRecord): Device {
  const hardware = record.hardware?.trim();
  const battery = record.battery_capacity == null || String(record.battery_capacity).trim() === '' ? undefined : String(record.battery_capacity).trim();
  const storage = (record.storage_options || record.storage)?.split(',').map((option) => option.trim()).find(Boolean);
  const brand = recordBrand(record);
  const model = record.name?.replace(new RegExp(`^${device.brand}\\s+`, 'i'), '') || device.model;
  return {
    ...device,
    brand,
    model,
    releaseYear: releaseYear(record) || device.releaseYear,
    imageUrl: getImageUrl(record) || device.imageUrl,
    dataSource: 'mobileapi',
    apiDeviceId: typeof record.id === 'number' ? record.id : Number(record.id) || undefined,
    pricingKnown: true,
    supportKnown: true,
    scoresKnown: true,
    specsSummary: {
      ...device.specsSummary,
      screen: record.screen_resolution || device.specsSummary.screen,
      processor: getRecordProcessor(hardware) || hardware || device.specsSummary.processor,
      ram: getRecordRam(hardware) || device.specsSummary.ram,
      baseStorage: storage || device.specsSummary.baseStorage,
      battery: battery ? (/mAh/i.test(battery) ? battery : `${battery} mAh`) : device.specsSummary.battery,
    },
  };
}
function createApiDevice(record: MobileApiRecord): Device {
  const brand = recordBrand(record);
  const name = record.name?.trim() || 'Modelo sin nombre';
  const model = name.replace(new RegExp(`^${brand}\\s+`, 'i'), '') || name;
  const id = record.id ? `mobileapi-${record.id}` : `mobileapi-${normalized(`${brand} ${name}`).replace(/\s+/g, '-')}`;
  const hardware = record.hardware?.trim() || '';
  const battery = record.battery_capacity == null || String(record.battery_capacity).trim() === '' ? 'Sin dato' : String(record.battery_capacity).trim();
  return {
    id,
    brand,
    model,
    releaseYear: releaseYear(record),
    category: 'Por clasificar',
    imageUrl: getImageUrl(record) || '',
    pricing: { launchPriceUsd: 0, currentNewUsd: 0, currentRefurbishedUsd: 0, fairPriceMaxUsd: 0 },
    pricingKnown: false,
    support: { osUpdatesUntil: 0, securityUpdatesUntil: 0, has5G: /\b5g\b/i.test(`${hardware} ${record.description ?? ''}`) },
    supportKnown: false,
    specsSummary: {
      screen: record.screen_resolution || 'Sin dato',
      processor: getRecordProcessor(hardware) || hardware || 'Sin dato',
      ram: getRecordRam(hardware) || 'Sin dato',
      baseStorage: (record.storage_options || record.storage)?.split(',').map((option) => option.trim()).find(Boolean) || 'Sin dato',
      battery: /mAh/i.test(battery) || battery === 'Sin dato' ? battery : `${battery} mAh`,
    },
    scores: { dailyUse: 0, gaming: 0, cameras: 0, batteryLife: 0, valueForMoney: 0 },
    scoresKnown: false,
    dataSource: 'mobileapi',
    apiDeviceId: typeof record.id === 'number' ? record.id : Number(record.id) || undefined,
    verdict: {
      status: 'depends', badge: 'Pendiente de evaluación',
      headline: 'La ficha técnica está disponible; falta validar precio y soporte para recomendarlo en RD.',
      pros: ['Especificaciones e imagen consultadas en MobileAPI.'],
      cons: ['Precio local, soporte oficial y veredicto editorial aún no verificados.'],
      alternatives: [],
    },
  };
}
function pickRecord(payload: unknown, device: Device): MobileApiRecord | undefined {
  if (!payload || typeof payload !== 'object') return undefined;
  const value = payload as { devices?: MobileApiRecord[]; results?: MobileApiRecord[]; device?: MobileApiRecord };
  const candidates = value.devices ?? value.results ?? (value.device ? [value.device] : []);
  const localModel = normalized(device.model);
  const exactName = candidates.find((item) => normalized(item.name ?? '').includes(localModel));
  const candidate = exactName ?? candidates[0];
  if (!candidate) return undefined;
  const certainty = Number(String(candidate.match_certainty ?? '').replace('%', ''));
  if (Number.isFinite(certainty) && certainty > 0 && certainty < 85) return undefined;
  return candidate;
}

export function getEditorialDevices(): Device[] {
  return localDevices.map((device) => ({ ...device, dataSource: 'local' }));
}

export function getEditorialPage(page = 1, query = '', pageSize = 20, devices = getEditorialDevices()): DeviceCatalogResult {
  const terms = normalized(query).split(' ').filter(Boolean);
  const matches = devices.filter((device) => {
    const text = normalized([device.brand, device.model, device.releaseYear, device.category].join(' '));
    return terms.every((term) => text.includes(term));
  });
  return {
    devices: matches.slice((page - 1) * pageSize, page * pageSize),
    source: 'local', page, pageSize, total: matches.length,
    hasNext: page * pageSize < matches.length, hasPrevious: page > 1,
  };
}

export async function getDeviceCatalog(page = 1, query = '', signal?: AbortSignal): Promise<DeviceCatalogResult> {
  const params = new URLSearchParams({ page: String(page), limit: '20' });
  if (query.trim()) params.set('q', query.trim());
  try {
    const response = await fetch('/api/mobileapi/catalog?' + params, { headers: { Accept: 'application/json' }, signal });
    const payload = await response.json() as {
      code?: string;
      data?: { devices?: MobileApiRecord[]; page: number; pageSize: number; total: number | null; hasNext: boolean; hasPrevious: boolean };
    };
    if (!response.ok || !Array.isArray(payload.data?.devices)) {
      return { ...getEditorialPage(page, query), reason: payload.code === 'api_key_missing' ? 'api_key_missing' : payload.code === 'rate_limited' ? 'rate_limited' : 'api_error' };
    }
    const data = payload.data;
    const seen = new Set<string>();
    const devices = data.devices!.flatMap((record) => {
      const key = String(record.id ?? normalized(recordBrand(record) + ' ' + (record.name ?? '')));
      if (seen.has(key)) return [];
      seen.add(key);
      const editorial = localDevices.find((device) => localMatchesRecord(device, record));
      return [editorial ? mergeApiData(editorial, record) : createApiDevice(record)];
    });
    return { devices: await loadReviews(devices, signal), source: 'mobileapi', page: data.page, pageSize: data.pageSize, total: data.total, hasNext: data.hasNext, hasPrevious: data.hasPrevious };
  } catch (error) {
    if (signal?.aborted) throw error;
    return { ...getEditorialPage(page, query), reason: 'api_error' };
  }
}

export async function getDevices(): Promise<Device[]> { return (await getDeviceCatalog()).devices; }
export async function getDeviceById(id: string): Promise<Device | undefined> { return localDevices.find((device) => device.id === id); }

export async function getDeviceWithLiveData(id: string, catalogDevices: Device[] = localDevices): Promise<LiveDeviceResult | undefined> {
  const device = catalogDevices.find((item) => item.id === id);
  if (!device) return undefined;
  if (device.dataSource === 'mobileapi') return { device, source: 'mobileapi' };
  try {
    const query = new URLSearchParams({ name: `${device.brand} ${device.model}`, manufacturer: device.brand });
    const response = await fetch(`/api/mobileapi/device?${query.toString()}`, { headers: { Accept: 'application/json' } });
    const payload = await response.json() as { code?: string; data?: unknown };
    if (!response.ok) return { device, source: 'local', reason: payload.code === 'api_key_missing' ? 'api_key_missing' : 'api_error' };
    const record = pickRecord(payload.data, device);
    return record ? { device: mergeApiData(device, record), source: 'mobileapi' } : { device, source: 'local', reason: 'no_match' };
  } catch {
    return { device, source: 'local', reason: 'api_error' };
  }
}
