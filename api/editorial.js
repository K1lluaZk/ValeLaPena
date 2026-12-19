import { handleEditorial } from '../server/editorialService.mjs';
import { sendVercelResult } from '../server/mobileapiVercel.mjs';

export default async function handler(request, response) {
  let body = request.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { return response.status(400).json({ code: 'invalid_json' }); }
  }
  if (body && JSON.stringify(body).length > 1000000) return response.status(413).json({ code: 'body_too_large' });
  const url = new URL(request.url ?? '/', 'https://vercel.local');
  const result = await handleEditorial(request.method, url.searchParams, request.headers.authorization, body);
  return sendVercelResult(response, result);
}
