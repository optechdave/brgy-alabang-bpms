import 'dotenv/config';
import process from 'node:process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import {
  processAssistantRequest,
  type AssistantRequestBody,
} from './api/ai-assistant.ts';
import { createRateLimiter, getHeaderValue, isAllowedOrigin } from './api/_lib/http.ts';
import {
  handleSetUserPassword,
  handleUpdateCredentialMetadata,
  handleSignIn,
  handleDeleteCredentials,
  handleCredentialStatus,
  verifySessionToken,
} from './api/_lib/auth.ts';
import {
  handleSyncStatus,
  handleSyncPush,
  handleSyncPull,
} from './api/_lib/sync.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Baseline HTTP security headers (preserves iframe compatibility for preview/portal embeds)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
    next();
  });

  // Prevent browsers or shared proxies from caching sensitive barangay API responses
  app.use('/api', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  // Route-scoped body size limit: larger for batched sync payloads containing compressed photos/docs,
  // compact 512kb default for AI & Auth endpoints.
  const defaultJsonParser = express.json({ limit: '512kb' });
  const syncJsonParser = express.json({ limit: '12mb' });

  const checkAiRateLimit = createRateLimiter(5 * 60 * 1000, 30);
  const checkSyncRateLimit = createRateLimiter(60 * 1000, 120);

  const isRequestOriginAllowed = (req: express.Request): boolean => {
    const origin = getHeaderValue(req.headers, 'origin');
    if (!origin) return true;
    const host = getHeaderValue(req.headers, 'host');
    const forwardedHost = getHeaderValue(req.headers, 'x-forwarded-host');
    return isAllowedOrigin(origin, host, forwardedHost);
  };

  const applyCorsIfAllowed = (req: express.Request, res: express.Response): boolean => {
    const origin = getHeaderValue(req.headers, 'origin');
    if (!origin) return true;
    if (!isRequestOriginAllowed(req)) {
      return false;
    }
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    return true;
  };

  app.options(/^\/api\/.*/, (req, res) => {
    if (!applyCorsIfAllowed(req, res)) {
      return res.status(403).json({ error: 'Cross-origin request blocked.' });
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    return res.status(204).end();
  });

  app.post('/api/ai-assistant', defaultJsonParser, async (req, res) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    if (!applyCorsIfAllowed(req, res)) {
      return res.status(403).json({ error: 'Cross-origin request blocked.' });
    }
    const callerSession = verifySessionToken(req.headers.authorization);
    if (!callerSession) {
      return res.status(401).json({
        errorCode: 'INVALID_REQUEST',
        error: 'Official sign-in is required to use Barangay Assist.',
      });
    }
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkAiRateLimit(clientIp)) {
      return res.status(429).json({
        errorCode: 'RATE_LIMITED',
        error: 'Barangay Assist is handling a lot of requests right now. Please wait a moment and try again.',
      });
    }
    try {
      const { httpStatus, payload } = await processAssistantRequest(
        (req.body || {}) as AssistantRequestBody
      );
      return res.status(httpStatus).json(payload);
    } catch (err) {
      console.error('Barangay Assist API error:', err);
      return res.status(500).json({
        errorCode: 'INTERNAL_ERROR',
        error: 'Unable to complete the request right now. Please try again.',
      });
    }
  });

  // Server-side Turso Cloud Mirror Sync Endpoints (1 isolated DB per barangay)
  app.get('/api/sync/status', async (req, res) => {
    if (!applyCorsIfAllowed(req, res)) {
      return res.status(403).json({ error: 'Cross-origin request blocked.' });
    }
    try {
      const cachedLogoHash =
        typeof req.query.logoHash === 'string' ? req.query.logoHash : undefined;
      const { httpStatus, payload } = await handleSyncStatus(cachedLogoHash);
      return res.status(httpStatus).json(payload);
    } catch (err) {
      console.error('Sync status error:', err);
      return res.status(500).json({ error: 'Unable to check cloud database status.' });
    }
  });

  app.get('/api/sync/pull', async (req, res) => {
    if (!applyCorsIfAllowed(req, res)) {
      return res.status(403).json({ error: 'Cross-origin request blocked.' });
    }
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkSyncRateLimit(clientIp)) {
      return res.status(429).json({ error: 'Too many sync requests. Please wait a moment.' });
    }
    try {
      const { httpStatus, payload } = await handleSyncPull(
        req.query.since,
        req.headers.authorization,
        {
          afterCollection: req.query.afterCollection,
          afterId: req.query.afterId,
        }
      );
      return res.status(httpStatus).json(payload);
    } catch (err) {
      console.error('Sync pull error:', err);
      return res.status(500).json({ error: 'Unable to pull updates from cloud database.' });
    }
  });

  app.post('/api/sync/push', syncJsonParser, async (req, res) => {
    if (!applyCorsIfAllowed(req, res)) {
      return res.status(403).json({ error: 'Cross-origin request blocked.' });
    }
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkSyncRateLimit(clientIp)) {
      return res.status(429).json({ error: 'Too many sync push requests. Please wait a moment.' });
    }
    try {
      const { httpStatus, payload } = await handleSyncPush(
        (req.body || {}) as { mutations?: unknown },
        req.headers.authorization
      );
      return res.status(httpStatus).json(payload);
    } catch (err) {
      console.error('Sync push error:', err);
      return res.status(500).json({ error: 'Unable to push updates to cloud database.' });
    }
  });

  // Server-side Official Account Password & Authentication Endpoints
  app.get('/api/auth/status', async (req, res) => {
    if (!applyCorsIfAllowed(req, res)) {
      return res.status(403).json({ error: 'Cross-origin request blocked.' });
    }
    try {
      const { httpStatus, payload } = await handleCredentialStatus(req.headers.authorization);
      return res.status(httpStatus).json(payload);
    } catch (err) {
      console.error('Auth status error:', err);
      return res.status(500).json({ error: 'Unable to read authentication status.' });
    }
  });

  app.post('/api/auth/set-password', defaultJsonParser, async (req, res) => {
    if (!applyCorsIfAllowed(req, res)) {
      return res.status(403).json({ error: 'Cross-origin request blocked.' });
    }
    try {
      const { httpStatus, payload } = await handleSetUserPassword(
        (req.body || {}) as Record<string, string>,
        req.headers.authorization
      );
      return res.status(httpStatus).json(payload);
    } catch (err) {
      console.error('Auth set-password error:', err);
      return res.status(500).json({ error: 'Unable to update official password.' });
    }
  });

  app.post('/api/auth/update-credential', defaultJsonParser, async (req, res) => {
    if (!applyCorsIfAllowed(req, res)) {
      return res.status(403).json({ error: 'Cross-origin request blocked.' });
    }
    try {
      const { httpStatus, payload } = await handleUpdateCredentialMetadata(
        (req.body || {}) as { userId?: string; email?: string; role?: string },
        req.headers.authorization
      );
      return res.status(httpStatus).json(payload);
    } catch (err) {
      console.error('Auth update-credential error:', err);
      return res.status(500).json({ error: 'Unable to update official credentials.' });
    }
  });

  app.post('/api/auth/sign-in', defaultJsonParser, async (req, res) => {
    if (!applyCorsIfAllowed(req, res)) {
      return res.status(403).json({ error: 'Cross-origin request blocked.' });
    }
    try {
      const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
      const { httpStatus, payload } = await handleSignIn(
        (req.body || {}) as { email?: string; password?: string },
        clientIp
      );
      return res.status(httpStatus).json(payload);
    } catch (err) {
      console.error('Auth sign-in error:', err);
      return res.status(500).json({ error: 'Unable to verify credentials right now.' });
    }
  });

  app.post('/api/auth/delete-credentials', defaultJsonParser, async (req, res) => {
    if (!applyCorsIfAllowed(req, res)) {
      return res.status(403).json({ error: 'Cross-origin request blocked.' });
    }
    try {
      const { httpStatus, payload } = await handleDeleteCredentials(
        (req.body || {}) as { userId?: string; email?: string },
        req.headers.authorization
      );
      return res.status(httpStatus).json(payload);
    } catch (err) {
      console.error('Auth delete-credentials error:', err);
      return res.status(500).json({ error: 'Unable to remove credentials.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.use((_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`BPMS server running at http://0.0.0.0:${port}`);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  startServer();
}
