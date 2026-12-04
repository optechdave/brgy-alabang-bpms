import { handleCredentialStatus } from '../_lib/auth.ts';
import {
  applyServerlessHeaders,
  getHeaderValue,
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
    const authHeader = getHeaderValue(req.headers, 'authorization');
    const { httpStatus, payload } = await handleCredentialStatus(authHeader);
    res.status(httpStatus).json(payload);
  } catch (err) {
    console.error('Vercel /api/auth/status error:', err);
    res.status(500).json({ error: 'Unable to read authentication status.' });
  }
}
