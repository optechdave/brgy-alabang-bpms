import { handleSyncStatus } from '../_lib/sync.ts';
import {
  applyServerlessHeaders,
  type ServerlessRequest,
  type ServerlessResponse,
} from '../_lib/http.ts';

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

  try {
    const rawLogoHash = req.query?.logoHash;
    const cachedLogoHash = Array.isArray(rawLogoHash) ? rawLogoHash[0] : rawLogoHash;
    const { httpStatus, payload } = await handleSyncStatus(
      typeof cachedLogoHash === 'string' ? cachedLogoHash : undefined
    );
    res.status(httpStatus).json(payload);
  } catch (err) {
    console.error('Vercel /api/sync/status error:', err);
    res.status(500).json({ error: 'Unable to check cloud database status.' });
  }
}
