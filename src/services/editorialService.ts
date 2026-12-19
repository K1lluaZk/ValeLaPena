import type { Device, DeviceCategory, VerdictStatus } from '../types/device';

export function applyReview(device: Device, review?: Device): Device {
  if (!review) return device;
  return { ...device, category: review.category, pricing: review.pricing, pricingKnown: true,
    support: review.support, supportKnown: true, scores: review.scores, scoresKnown: true,
    verdict: review.verdict, review: review.review };
}

export async function fetchPublishedReviews(ids: string[], signal?: AbortSignal): Promise<Device[]> {
  if (!ids.length) return [];
  try {
    const params = new URLSearchParams({ ids: [...new Set(ids)].slice(0, 100).join(',') });
    const response = await fetch('/api/editorial?' + params, { signal });
    if (!response.ok) return [];
    return ((await response.json()) as { devices: Device[] }).devices;
  } catch { return []; }
}

export async function loadReviews(devices: Device[], signal?: AbortSignal): Promise<Device[]> {
  if (!devices.length) return devices;
  const reviews = await fetchPublishedReviews(devices.map((device) => device.id), signal);
  const byId = new Map(reviews.map((device) => [device.id, device]));
  return devices.map((device) => applyReview(device, byId.get(device.id)));
}

export async function loadEditorialPage(page: number, query: string, status: VerdictStatus | '', category: DeviceCategory | '', quality: boolean, signal?: AbortSignal) {
  const params = new URLSearchParams({ page: String(page), limit: '20' });
  if (query) params.set('q', query);
  if (status) params.set('status', status);
  if (category) params.set('category', category);
  if (quality) params.set('quality', '1');
  const response = await fetch('/api/editorial?' + params, { signal });
  if (!response.ok) throw new Error('storage_error');
  return await response.json() as { devices: Device[]; total: number; hasNext: boolean };
}

export async function saveReview(device: Device, token: string): Promise<Device> {
  const response = await fetch('/api/editorial', { method: 'POST', headers: {
    'Content-Type': 'application/json', Authorization: 'Bearer ' + token,
  }, body: JSON.stringify({ device }) });
  const payload = await response.json() as { device?: Device; code?: string };
  if (!response.ok || !payload.device) throw new Error(payload.code ?? 'storage_error');
  return payload.device;
}
