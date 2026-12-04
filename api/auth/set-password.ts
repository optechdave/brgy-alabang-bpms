import { handleSetUserPassword } from '../_lib/auth.ts';
import {
  applyServerlessHeaders,
  getHeaderValue,
  parseJsonBody,
  type ServerlessRequest,
  type ServerlessResponse,
} from '../_lib/http.ts';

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

  const parsed = parseJsonBody<{
    userId?: string;
    email?: string;
    role?: string;
    password?: string;
    name?: string;
  }>(req);
  if (!parsed.ok) {
    res.status(400).json({ error: parsed.error });
    return;
  }

  try {
    const authHeader = getHeaderValue(req.headers, 'authorization');
    const { httpStatus, payload } = await handleSetUserPassword(parsed.data, authHeader);
    res.status(httpStatus).json(payload);
  } catch (err) {
    console.error('Vercel /api/auth/set-password error:', err);
    res.status(500).json({ error: 'Unable to update official password.' });
  }
}
