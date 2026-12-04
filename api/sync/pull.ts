import { handleSyncPull } from '../_lib/sync.ts';
import {
  applyServerlessHeaders,
  createRateLimiter,
  getClientIp,
  getHeaderValue,
  type ServerlessRequest,
  type ServerlessResponse,
} from '../_lib/http.ts';

const checkPullRateLimit = createRateLimiter(60 * 1000, 120);

export default async function handler(req: ServerlessRequest, res: ServerlessResponse) {
  if (!applyServerlessHeaders(req, res, 'GET, OPTIONS')) return;

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  if (!checkPullRateLimit(getClientIp(req))) {
    res.status(429).json({ error: 'Too many sync pull requests. Please wait a moment.' });
    return;
  }

  try {
    const rawSince = req.query?.since;
    const since = Array.isArray(rawSince) ? rawSince[0] : rawSince;
    const rawAfterCollection = req.query?.afterCollection;
    const afterCollection = Array.isArray(rawAfterCollection)
      ? rawAfterCollection[0]
      : rawAfterCollection;
    const rawAfterId = req.query?.afterId;
    const afterId = Array.isArray(rawAfterId) ? rawAfterId[0] : rawAfterId;
    const authHeader = getHeaderValue(req.headers, 'authorization');
    const { httpStatus, payload } = await handleSyncPull(since, authHeader, {
      afterCollection,
      afterId,
    });
    res.status(httpStatus).json(payload);
  } catch (err) {
    console.error('Vercel /api/sync/pull error:', err);
    res.status(500).json({ error: 'Unable to pull updates from cloud database.' });
  }
}
