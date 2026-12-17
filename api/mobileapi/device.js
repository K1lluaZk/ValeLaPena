import { getMobileApiDevice, sendVercelResult } from '../../server/mobileapiVercel.mjs';

export default async function handler(request, response) {
  if (request.method !== 'GET') {
    return sendVercelResult(response, {
      status: 405,
      body: { code: 'method_not_allowed', message: 'Solo se permite GET.' },
      headers: { Allow: 'GET', 'Cache-Control': 'no-store' },
    });
  }

  const url = new URL(request.url ?? '/', 'https://vercel.local');
  const value = await getMobileApiDevice(
    process.env.MOBILEAPI_API_KEY,
    url.searchParams.get('name') ?? '',
    url.searchParams.get('manufacturer') ?? '',
  );
  return sendVercelResult(response, value);
}
