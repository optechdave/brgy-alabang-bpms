import crypto from 'node:crypto';
import process from 'node:process';
import { ensureTursoSchema, isTursoConfigured } from './turso.ts';

interface StoredCredential {
  userId: string;
  email: string;
  role: string;
  passwordHash: string;
  updatedAt: string;
}

export interface VerifiedSession {
  userId: string;
  email: string;
  role: string;
  exp: number;
}

// Signing key: prefer explicit AUTH_SESSION_SECRET, else derive deterministically on
// serverless runtimes from server-only TURSO_AUTH_TOKEN so tokens stay valid across
// Vercel cold starts, else fall back to strong per-boot random bytes.
const SESSION_SECRET = (() => {
  const explicit = (process.env.AUTH_SESSION_SECRET || '').trim();
  if (explicit) return explicit;
  const tursoToken = (process.env.TURSO_AUTH_TOKEN || '').trim();
  if (tursoToken) {
    return crypto
      .createHmac('sha256', 'bpms-session-signing-v1')
      .update(tursoToken)
      .digest('hex');
  }
  return crypto.randomBytes(32).toString('hex');
})();

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

// In-memory credential index (keyed by lowercase email and userId)
const credentialsByEmail = new Map<string, StoredCredential>();
const credentialsByUserId = new Map<string, StoredCredential>();

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derivedBuf = crypto.scryptSync(password, salt, 64);
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (derivedBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derivedBuf, expectedBuf);
  } catch {
    return false;
  }
}

export function signSessionToken(payload: Omit<VerifiedSession, 'exp'>): string {
  const fullPayload: VerifiedSession = {
    ...payload,
    exp: Date.now() + TOKEN_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(authHeader?: string): VerifiedSession | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;

  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as VerifiedSession;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    if (!parsed.userId || !parsed.email || !parsed.role) return null;
    return parsed;
  } catch {
    return null;
  }
}

// Sliding-window brute-force rate limiter for sign-in attempts
const SIGN_IN_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const SIGN_IN_MAX_FAILURES = 10;
const failedSignInAttempts = new Map<string, number[]>();

function pruneFailedAttempts(now: number): void {
  if (failedSignInAttempts.size <= 500) return;
  for (const [key, timestamps] of failedSignInAttempts.entries()) {
    const recent = timestamps.filter((ts) => now - ts < SIGN_IN_WINDOW_MS);
    if (recent.length === 0) {
      failedSignInAttempts.delete(key);
    } else {
      failedSignInAttempts.set(key, recent);
    }
  }
}

function recordFailedAttempt(key: string): void {
  const now = Date.now();
  pruneFailedAttempts(now);
  const prev = (failedSignInAttempts.get(key) || []).filter((ts) => now - ts < SIGN_IN_WINDOW_MS);
  prev.push(now);
  failedSignInAttempts.set(key, prev);
}

function clearFailedAttempts(key: string): void {
  failedSignInAttempts.delete(key);
}

function isRateLimited(key: string): boolean {
  const now = Date.now();
  const prev = (failedSignInAttempts.get(key) || []).filter((ts) => now - ts < SIGN_IN_WINDOW_MS);
  if (prev.length === 0) {
    failedSignInAttempts.delete(key);
    return false;
  }
  failedSignInAttempts.set(key, prev);
  return prev.length >= SIGN_IN_MAX_FAILURES;
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

async function persistCredentialToTurso(record: StoredCredential): Promise<boolean> {
  try {
    const client = await ensureTursoSchema();
    if (!client) return false;
    await client.batch(
      [
        {
          sql: 'DELETE FROM bpms_auth_credentials WHERE LOWER(email) = ? AND user_id != ?',
          args: [record.email.toLowerCase(), record.userId],
        },
        {
          sql: `INSERT INTO bpms_auth_credentials (user_id, email, role, password_hash, updated_at)
                VALUES (?, ?, ?, ?, ?)
                ON CONFLICT(user_id) DO UPDATE SET
                  email = excluded.email,
                  role = excluded.role,
                  password_hash = excluded.password_hash,
                  updated_at = excluded.updated_at`,
          args: [record.userId, record.email.toLowerCase(), record.role, record.passwordHash, Date.now()],
        },
      ],
      'write'
    );
    return true;
  } catch (err) {
    console.error('Turso credential persist failed:', err);
    return false;
  }
}

async function deleteCredentialFromTurso(userId?: string, email?: string): Promise<void> {
  try {
    const client = await ensureTursoSchema();
    if (!client) return;
    if (userId) {
      await client.execute({
        sql: 'DELETE FROM bpms_auth_credentials WHERE user_id = ?',
        args: [userId],
      });
    }
    if (email) {
      await client.execute({
        sql: 'DELETE FROM bpms_auth_credentials WHERE LOWER(email) = ?',
        args: [email.toLowerCase()],
      });
    }
  } catch {
    // Ignore if Turso unavailable
  }
}

async function lookupCredentialFromTursoByEmail(email: string): Promise<StoredCredential | null> {
  try {
    const client = await ensureTursoSchema();
    if (!client) return null;
    const res = await client.execute({
      sql: `SELECT user_id, email, role, password_hash, updated_at
            FROM bpms_auth_credentials
            WHERE LOWER(email) = ?
            LIMIT 1`,
      args: [email.toLowerCase()],
    });
    if (!res.rows || res.rows.length === 0) return null;
    const row = res.rows[0] as unknown as {
      user_id?: string;
      email?: string;
      role?: string;
      password_hash?: string;
      updated_at?: number | bigint;
    };
    if (!row.user_id || !row.email || !row.password_hash) return null;
    return {
      userId: String(row.user_id),
      email: String(row.email).toLowerCase(),
      role: String(row.role || 'desk_officer'),
      passwordHash: String(row.password_hash),
      updatedAt: new Date(Number(row.updated_at || Date.now())).toISOString(),
    };
  } catch {
    return null;
  }
}

async function lookupAccountFromTurso(
  userId: string,
  email: string
): Promise<{ id: string; email: string; role: string; hasPassword: boolean } | null> {
  try {
    const client = await ensureTursoSchema();
    if (!client) return null;
    const res = await client.execute({
      sql: `SELECT user_id, email, role, password_hash
            FROM bpms_auth_credentials
            WHERE user_id = ? OR LOWER(email) = ?
            LIMIT 1`,
      args: [userId, email.toLowerCase()],
    });
    if (!res.rows || res.rows.length === 0) return null;
    const row = res.rows[0] as unknown as {
      user_id?: string;
      email?: string;
      role?: string;
      password_hash?: string;
    };
    if (!row.user_id || !row.email) return null;
    return {
      id: String(row.user_id),
      email: String(row.email).toLowerCase(),
      role: String(row.role || 'desk_officer'),
      hasPassword: Boolean(row.password_hash),
    };
  } catch {
    return null;
  }
}

async function checkConfiguredAdminCredential(): Promise<{
  hasAdmin: boolean;
  dbUnavailable: boolean;
}> {
  for (const cred of credentialsByUserId.values()) {
    if (cred.role === 'punong_barangay' || cred.role === 'system_admin') {
      return { hasAdmin: true, dbUnavailable: false };
    }
  }
  if (!isTursoConfigured()) {
    return { hasAdmin: false, dbUnavailable: false };
  }
  try {
    const client = await ensureTursoSchema();
    if (!client) {
      return { hasAdmin: true, dbUnavailable: true };
    }
    const res = await client.execute(
      `SELECT user_id FROM bpms_auth_credentials
       WHERE role IN ('punong_barangay', 'system_admin')
       LIMIT 1`
    );
    return {
      hasAdmin: Boolean(res.rows && res.rows.length > 0),
      dbUnavailable: false,
    };
  } catch (err) {
    console.error('Admin credential status check failed (failing closed):', err);
    return { hasAdmin: true, dbUnavailable: true };
  }
}

export async function hasConfiguredAdminCredential(): Promise<boolean> {
  const result = await checkConfiguredAdminCredential();
  return result.hasAdmin;
}

export async function handleSetUserPassword(
  body: {
    userId?: string;
    email?: string;
    role?: string;
    password?: string;
    name?: string;
  },
  authHeader?: string
): Promise<{ httpStatus: number; payload: Record<string, unknown> }> {
  const callerSession = verifySessionToken(authHeader);
  const userId = String(body.userId || '').trim();
  const email = String(body.email || '').trim().toLowerCase();
  const requestedRole = String(body.role || 'desk_officer').trim();
  const password = String(body.password || '');

  if (authHeader && !callerSession) {
    return {
      httpStatus: 401,
      payload: { error: 'Your sign-in session expired. Please sign in again.' },
    };
  }

  if (!userId || !email || !isValidEmail(email)) {
    return {
      httpStatus: 400,
      payload: { error: 'A valid official account ID and email address are required.' },
    };
  }

  if (password.length < 8 || password.length > 128) {
    return {
      httpStatus: 400,
      payload: { error: 'Password must be between 8 and 128 characters long.' },
    };
  }

  const [adminCheck, persistedAccount] = await Promise.all([
    checkConfiguredAdminCredential(),
    lookupAccountFromTurso(userId, email),
  ]);

  if (adminCheck.dbUnavailable && !callerSession) {
    return {
      httpStatus: 503,
      payload: {
        error:
          'Unable to verify administrator account status with the cloud database right now. Please try again shortly.',
      },
    };
  }

  const adminLocked = adminCheck.hasAdmin;

  const targetAlreadyHasPassword =
    credentialsByUserId.has(userId) ||
    credentialsByEmail.has(email) ||
    Boolean(persistedAccount?.hasPassword);

  if ((adminLocked || targetAlreadyHasPassword) && !callerSession) {
    return {
      httpStatus: 401,
      payload: {
        error:
          'Administrator credentials are active. Please sign in as Punong Barangay or System Administrator via Official Sign In to manage passwords.',
      },
    };
  }

  if (
    !callerSession &&
    requestedRole !== 'punong_barangay' &&
    requestedRole !== 'system_admin'
  ) {
    return {
      httpStatus: 403,
      payload: {
        error:
          'Initial system setup must be completed with a Punong Barangay or System Administrator account first.',
      },
    };
  }

  const callerIsAdmin =
    callerSession?.role === 'punong_barangay' || callerSession?.role === 'system_admin';

  if (callerSession && !callerIsAdmin && callerSession.userId !== userId) {
    return {
      httpStatus: 403,
      payload: {
        error: 'Only the Punong Barangay or System Administrator can set passwords for other officials.',
      },
    };
  }

  const existingInMemory = credentialsByUserId.get(userId);
  const effectiveEmail =
    callerSession && !callerIsAdmin ? callerSession.email.toLowerCase() : email;
  const effectiveRole = callerIsAdmin
    ? requestedRole || persistedAccount?.role || existingInMemory?.role || 'desk_officer'
    : callerSession
      ? callerSession.role
      : persistedAccount?.role || requestedRole || 'desk_officer';

  const prevConflictingByEmail = credentialsByEmail.get(effectiveEmail);
  const passwordHash = hashPassword(password);
  const record: StoredCredential = {
    userId,
    email: effectiveEmail,
    role: effectiveRole,
    passwordHash,
    updatedAt: new Date().toISOString(),
  };

  if (existingInMemory && existingInMemory.email !== effectiveEmail) {
    credentialsByEmail.delete(existingInMemory.email);
  }
  if (prevConflictingByEmail && prevConflictingByEmail.userId !== userId) {
    credentialsByUserId.delete(prevConflictingByEmail.userId);
  }

  credentialsByEmail.set(effectiveEmail, record);
  credentialsByUserId.set(userId, record);

  const tursoConfigured = isTursoConfigured();
  const tursoSynced = await persistCredentialToTurso(record);

  if (tursoConfigured && !tursoSynced) {
    // Roll back in-memory maps so local memory does not diverge from cloud DB
    credentialsByEmail.delete(effectiveEmail);
    credentialsByUserId.delete(userId);
    if (existingInMemory) {
      credentialsByEmail.set(existingInMemory.email, existingInMemory);
      credentialsByUserId.set(existingInMemory.userId, existingInMemory);
    }
    if (prevConflictingByEmail && prevConflictingByEmail.userId !== userId) {
      credentialsByEmail.set(prevConflictingByEmail.email, prevConflictingByEmail);
      credentialsByUserId.set(prevConflictingByEmail.userId, prevConflictingByEmail);
    }
    return {
      httpStatus: 503,
      payload: {
        error: 'Unable to save password to the cloud database right now. Please try again.',
      },
    };
  }

  const bootstrapToken =
    !callerSession &&
    !adminLocked &&
    (effectiveRole === 'punong_barangay' || effectiveRole === 'system_admin')
      ? signSessionToken({ userId, email: effectiveEmail, role: effectiveRole })
      : undefined;

  return {
    httpStatus: 200,
    payload: {
      ok: true,
      userId,
      email: effectiveEmail,
      hasPassword: true,
      cloudSynced: tursoSynced,
      ...(bootstrapToken
        ? { bootstrapToken, bootstrapUser: { userId, email: effectiveEmail, role: effectiveRole } }
        : {}),
    },
  };
}

export async function handleUpdateCredentialMetadata(
  body: {
    userId?: string;
    email?: string;
    role?: string;
  },
  authHeader?: string
): Promise<{ httpStatus: number; payload: Record<string, unknown> }> {
  const callerSession = verifySessionToken(authHeader);
  if (!callerSession) {
    return {
      httpStatus: 401,
      payload: { error: 'Official sign-in is required to update account credentials.' },
    };
  }
  const callerIsAdmin =
    callerSession.role === 'punong_barangay' || callerSession.role === 'system_admin';
  if (!callerIsAdmin) {
    return {
      httpStatus: 403,
      payload: {
        error: 'Only the Punong Barangay or System Administrator can update official login emails or roles.',
      },
    };
  }

  const userId = String(body.userId || '').trim();
  const email = String(body.email || '').trim().toLowerCase();
  const role = String(body.role || '').trim();

  if (!userId || !email || !isValidEmail(email) || !role || role.length > 64) {
    return {
      httpStatus: 400,
      payload: { error: 'A valid official account ID, email address, and role are required.' },
    };
  }

  let existing = credentialsByUserId.get(userId) || null;
  const tursoConfigured = isTursoConfigured();
  const client = tursoConfigured ? await ensureTursoSchema().catch(() => null) : null;

  if (tursoConfigured && !client) {
    return {
      httpStatus: 503,
      payload: { error: 'Unable to reach the cloud database to update sign-in credentials.' },
    };
  }

  if (!existing && client) {
    try {
      const res = await client.execute({
        sql: `SELECT user_id, email, role, password_hash, updated_at
              FROM bpms_auth_credentials
              WHERE user_id = ?
              LIMIT 1`,
        args: [userId],
      });
      if (res.rows && res.rows.length > 0) {
        const row = res.rows[0] as unknown as {
          user_id?: string;
          email?: string;
          role?: string;
          password_hash?: string;
          updated_at?: number | bigint;
        };
        if (row.user_id && row.email && row.password_hash) {
          existing = {
            userId: String(row.user_id),
            email: String(row.email).toLowerCase(),
            role: String(row.role || 'desk_officer'),
            passwordHash: String(row.password_hash),
            updatedAt: new Date(Number(row.updated_at || Date.now())).toISOString(),
          };
        }
      }
    } catch (err) {
      console.error('Turso credential lookup failed:', err);
      return {
        httpStatus: 503,
        payload: { error: 'Unable to verify existing sign-in credentials right now.' },
      };
    }
  }

  // If the user has not configured a password yet, no credential row needs syncing
  if (!existing) {
    return {
      httpStatus: 200,
      payload: { ok: true, updated: false },
    };
  }

  const memConflict = credentialsByEmail.get(email);
  if (memConflict && memConflict.userId !== userId) {
    return {
      httpStatus: 409,
      payload: { error: `Another official account is already using "${email}" for sign-in.` },
    };
  }

  if (client) {
    try {
      const conflictRes = await client.execute({
        sql: 'SELECT user_id FROM bpms_auth_credentials WHERE LOWER(email) = ? AND user_id != ? LIMIT 1',
        args: [email, userId],
      });
      if (conflictRes.rows && conflictRes.rows.length > 0) {
        return {
          httpStatus: 409,
          payload: { error: `Another official account is already using "${email}" for sign-in.` },
        };
      }

      await client.execute({
        sql: `UPDATE bpms_auth_credentials
              SET email = ?, role = ?, updated_at = ?
              WHERE user_id = ?`,
        args: [email, role, Date.now(), userId],
      });
    } catch (err) {
      console.error('Turso credential metadata update failed:', err);
      return {
        httpStatus: 503,
        payload: { error: 'Unable to update sign-in credentials in the cloud database right now.' },
      };
    }
  }

  if (existing.email !== email) {
    credentialsByEmail.delete(existing.email);
  }
  const updated: StoredCredential = {
    ...existing,
    email,
    role,
    updatedAt: new Date().toISOString(),
  };
  credentialsByEmail.set(email, updated);
  credentialsByUserId.set(userId, updated);

  return {
    httpStatus: 200,
    payload: {
      ok: true,
      updated: true,
      userId,
      email,
      role,
    },
  };
}

export async function handleSignIn(
  body: {
    email?: string;
    password?: string;
  },
  clientIp = 'unknown'
): Promise<{ httpStatus: number; payload: Record<string, unknown> }> {
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');

  if (!email || !password) {
    return {
      httpStatus: 400,
      payload: { error: 'Please enter both your email address and password.' },
    };
  }

  const ipKey = `ip:${clientIp}`;
  const emailKey = `email:${email}`;
  if (isRateLimited(ipKey) || isRateLimited(emailKey)) {
    return {
      httpStatus: 429,
      payload: {
        error: 'Too many failed sign-in attempts. Please wait 15 minutes before trying again.',
      },
    };
  }

  let credential = credentialsByEmail.get(email) || null;
  if (!credential) {
    credential = await lookupCredentialFromTursoByEmail(email);
    if (credential) {
      credentialsByEmail.set(email, credential);
      credentialsByUserId.set(credential.userId, credential);
    }
  }

  if (!credential) {
    recordFailedAttempt(ipKey);
    recordFailedAttempt(emailKey);
    return {
      httpStatus: 401,
      payload: { error: 'Invalid email or password.' },
    };
  }

  const valid = verifyPassword(password, credential.passwordHash);
  if (!valid) {
    recordFailedAttempt(ipKey);
    recordFailedAttempt(emailKey);
    return {
      httpStatus: 401,
      payload: { error: 'Invalid email or password.' },
    };
  }

  clearFailedAttempts(ipKey);
  clearFailedAttempts(emailKey);

  const token = signSessionToken({
    userId: credential.userId,
    email: credential.email,
    role: credential.role,
  });

  return {
    httpStatus: 200,
    payload: {
      token,
      user: {
        userId: credential.userId,
        email: credential.email,
        role: credential.role,
      },
    },
  };
}

export async function handleDeleteCredentials(
  body: { userId?: string; email?: string },
  authHeader?: string
): Promise<{ httpStatus: number; payload: Record<string, unknown> }> {
  const callerSession = verifySessionToken(authHeader);
  if (!callerSession) {
    return {
      httpStatus: 401,
      payload: { error: 'Sign in as Punong Barangay or System Administrator to remove credentials.' },
    };
  }
  if (
    callerSession.role !== 'punong_barangay' &&
    callerSession.role !== 'system_admin'
  ) {
    return {
      httpStatus: 403,
      payload: { error: 'Insufficient permissions to remove user credentials.' },
    };
  }

  const userId = String(body.userId || '').trim();
  const email = String(body.email || '').trim().toLowerCase();

  if (userId) {
    const existing = credentialsByUserId.get(userId);
    if (existing) {
      credentialsByEmail.delete(existing.email);
      credentialsByUserId.delete(userId);
    }
  }
  if (email) {
    const existing = credentialsByEmail.get(email);
    if (existing) {
      credentialsByUserId.delete(existing.userId);
      credentialsByEmail.delete(email);
    }
  }

  await deleteCredentialFromTurso(userId || undefined, email || undefined);

  return { httpStatus: 200, payload: { ok: true } };
}

export async function handleCredentialStatus(authHeader?: string): Promise<{
  httpStatus: number;
  payload: Record<string, unknown>;
}> {
  const callerSession = verifySessionToken(authHeader);
  const userIds = new Set<string>(Array.from(credentialsByUserId.keys()));
  const emails = new Set<string>(Array.from(credentialsByEmail.keys()));
  let hasAdminCredential = false;
  for (const cred of credentialsByUserId.values()) {
    if (cred.role === 'punong_barangay' || cred.role === 'system_admin') {
      hasAdminCredential = true;
      break;
    }
  }

  let tursoCheckFailed = false;
  try {
    const client = await ensureTursoSchema();
    if (client) {
      const res = await client.execute('SELECT user_id, email, role FROM bpms_auth_credentials');
      for (const rawRow of res.rows) {
        const row = rawRow as unknown as { user_id?: string; email?: string; role?: string };
        if (row.user_id) userIds.add(String(row.user_id));
        if (row.email) emails.add(String(row.email).toLowerCase());
        if (row.role === 'punong_barangay' || row.role === 'system_admin') {
          hasAdminCredential = true;
        }
      }
    }
  } catch {
    tursoCheckFailed = true;
  }

  const needsInitialSetup = !tursoCheckFailed && !hasAdminCredential && userIds.size === 0;

  // Never expose official user IDs or email addresses to unauthenticated callers
  return {
    httpStatus: 200,
    payload: {
      userIdsWithPassword: callerSession ? Array.from(userIds) : [],
      emailsWithPassword: callerSession ? Array.from(emails) : [],
      hasAdminCredential,
      needsInitialSetup,
    },
  };
}
