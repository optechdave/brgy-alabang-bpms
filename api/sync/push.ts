import { handleSyncPush } from '../_lib/sync.ts';
import {
  applyServerlessHeaders,
  createRateLimiter,
  getClientIp,
  getHeaderValue,
  parseJsonBody,
  type ServerlessRequest,
  type ServerlessResponse,
} from '../_lib/http.ts';

const checkPushRateLimit = createRateLimiter(60 * 1000, 120);

export default async function handler(req: ServerlessRequest, res: ServerlessResponse) {
  if (!applyServerlessHeaders(req, res, 'POST, OPTIONS')) return;

  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  if (!checkPushRateLimit(getClientIp(req))) {
    res.status(429).json({ error: 'Too many sync push requests. Please wait a moment.' });
    return;
  }

  const parsed = parseJsonBody<{ mutations?: unknown }>(req);
  if (!parsed.ok) {
    res.status(400).json({ error: parsed.error });
    return;
  }

  try {
    const authHeader = getHeaderValue(req.headers, 'authorization');
    const { httpStatus, payload } = await handleSyncPush(parsed.data, authHeader);
    res.status(httpStatus).json(payload);
  } catch (err) {
    console.error('Vercel /api/sync/push error:', err);
    res.status(500).json({ error: 'Unable to push updates to cloud database.' });
  }
}
