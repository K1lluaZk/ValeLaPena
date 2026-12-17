import { getMobileApiCatalog, sendVercelResult } from '../../server/mobileapiVercel.mjs';

export default async function handler(request, response) {
  if (request.method !== 'GET') {
    return sendVercelResult(response, {
      status: 405,
      body: { code: 'method_not_allowed', message: 'Solo se permite GET.' },
      headers: { Allow: 'GET', 'Cache-Control': 'no-store' },
    });
  }

  const value = await getMobileApiCatalog(process.env.MOBILEAPI_API_KEY);
  return sendVercelResult(response, value);
}
