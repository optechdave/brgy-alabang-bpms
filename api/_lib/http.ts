import process from 'node:process';

export interface ServerlessRequest {
  method?: string;
  url?: string;
  headers?: Record<string, string | string[] | undefined>;
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
  socket?: { remoteAddress?: string };
}

export interface ServerlessResponse {
  setHeader: (name: string, value: string) => void;
  status: (code: number) => ServerlessResponse;
  json: (data: unknown) => void;
  end: () => void;
}

export function getHeaderValue(
  headers: Record<string, string | string[] | undefined> | undefined,
  name: string
): string | undefined {
  if (!headers) return undefined;
  const raw = headers[name] ?? headers[name.toLowerCase()];
  if (Array.isArray(raw)) return raw[0];
  return typeof raw === 'string' ? raw : undefined;
}

export function getRequestHost(
  headers: Record<string, string | string[] | undefined> | undefined
): string | undefined {
  const forwarded = getHeaderValue(headers, 'x-forwarded-host');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  return getHeaderValue(headers, 'host');
}

export function getClientIp(req: ServerlessRequest): string {
  const forwarded = getHeaderValue(req.headers, 'x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  const realIp = getHeaderValue(req.headers, 'x-real-ip');
  if (realIp) return realIp.trim();
  return req.socket?.remoteAddress || 'unknown';
}

export function isAllowedOrigin(
  origin: string | undefined,
  host: string | undefined,
  forwardedHost?: string | undefined
): boolean {
  if (!origin) return false;
  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;

    const parsedHost = parsed.host.toLowerCase();
    const candidateHosts = [host, forwardedHost]
      .filter((h): h is string => Boolean(h))
      .flatMap((h) => h.split(',').map((part) => part.trim().toLowerCase()));

    if (candidateHosts.includes(parsedHost)) return true;

    // Allow Vercel deployment URL if provided by runtime
    const vercelUrl = (process.env.VERCEL_URL || '').trim().toLowerCase();
    if (vercelUrl && parsedHost === vercelUrl) return true;

    const configuredOrigins = [
      (process.env.APP_URL || '').trim(),
      ...(process.env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()),
    ]
      .filter(Boolean)
      .map((u) => u.replace(/\/$/, '').toLowerCase());

    if (configuredOrigins.includes(parsed.origin.toLowerCase())) return true;

    if (
      process.env.NODE_ENV !== 'production' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    ) {
      return true;
    }

    return false;
  } catch {
    return false;
  }
}

export function applyServerlessHeaders(
  req: ServerlessRequest,
  res: ServerlessResponse,
  allowedMethods: string
): boolean {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Access-Control-Allow-Methods', allowedMethods);
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  const origin = getHeaderValue(req.headers, 'origin');
  const host = getHeaderValue(req.headers, 'host');
  const forwardedHost = getHeaderValue(req.headers, 'x-forwarded-host');

  if (origin) {
    if (!isAllowedOrigin(origin, host, forwardedHost)) {
      res.status(403).json({ error: 'Cross-origin request blocked.' });
      return false;
    }
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }

  return true;
}

export function parseJsonBody<T extends Record<string, unknown>>(
  req: ServerlessRequest
): { ok: true; data: T } | { ok: false; error: string } {
  if (req.body === undefined || req.body === null) {
    return { ok: true, data: {} as T };
  }
  if (typeof req.body === 'string') {
    if (!req.body.trim()) return { ok: true, data: {} as T };
    try {
      const parsed = JSON.parse(req.body);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { ok: false, error: 'Request body must be a JSON object.' };
      }
      return { ok: true, data: parsed as T };
    } catch {
      return { ok: false, error: 'Invalid JSON request body.' };
    }
  }
  if (typeof req.body === 'object' && !Array.isArray(req.body)) {
    return { ok: true, data: req.body as T };
  }
  return { ok: false, error: 'Invalid request body format.' };
}

export function createRateLimiter(windowMs: number, maxRequests: number) {
  const hitsByIp = new Map<string, number[]>();
  return (ip: string): boolean => {
    const now = Date.now();
    if (hitsByIp.size > 1000) {
      for (const [key, timestamps] of hitsByIp.entries()) {
        const active = timestamps.filter((ts) => now - ts < windowMs);
        if (active.length === 0) {
          hitsByIp.delete(key);
        } else {
          hitsByIp.set(key, active);
        }
      }
    }
    const recent = (hitsByIp.get(ip) || []).filter((ts) => now - ts < windowMs);
    if (recent.length >= maxRequests) {
      hitsByIp.set(ip, recent);
      return false;
    }
    recent.push(now);
    hitsByIp.set(ip, recent);
    return true;
  };
}
