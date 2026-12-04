import { handleSignIn } from '../_lib/auth.ts';
import {
  applyServerlessHeaders,
  getClientIp,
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

  const parsed = parseJsonBody<{ email?: string; password?: string }>(req);
  if (!parsed.ok) {
    res.status(400).json({ error: parsed.error });
    return;
  }

  try {
    const { httpStatus, payload } = await handleSignIn(parsed.data, getClientIp(req));
    res.status(httpStatus).json(payload);
  } catch (err) {
    console.error('Vercel /api/auth/sign-in error:', err);
    res.status(500).json({ error: 'Unable to verify credentials right now.' });
  }
}
