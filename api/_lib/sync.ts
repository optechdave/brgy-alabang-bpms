import type { InStatement } from '@libsql/client/web';
import { ALLOWED_COLLECTIONS, ensureTursoSchema, isTursoConfigured } from './turso.ts';
import { verifySessionToken } from './auth.ts';

export interface SyncEnvelopePayload {
  table: string;
  id: string;
  data: Record<string, unknown> | null;
  updatedAt: number; // UTC epoch ms
  deletedAt: number | null; // UTC epoch ms tombstone, or null for active record
}

const MAX_BATCH_MUTATIONS = 400;
const MAX_SINGLE_PAYLOAD_BYTES = 3 * 1024 * 1024; // 3 MB per record (supports compressed photos & 2MB docs)
const MAX_PULL_LIMIT = 5000;

function isUnsafeDataOrScriptUrl(value: string): boolean {
  const lower = value.trim().toLowerCase();
  if (!lower) return false;
  return (
    lower.startsWith('javascript:') ||
    lower.startsWith('vbscript:') ||
    lower.startsWith('data:text/html') ||
    lower.startsWith('data:application/xhtml') ||
    lower.startsWith('data:image/svg') ||
    lower.startsWith('data:text/javascript') ||
    lower.startsWith('data:application/javascript')
  );
}

function sanitizeObject(input: unknown, table: string): Record<string, unknown> | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    if (table === 'user_accounts' && (k === 'passwordHash' || k === 'password_hash')) continue;
    if (
      typeof v === 'string' &&
      (k === 'fileDataUrl' ||
        k === 'file_data_url' ||
        k === 'fileUrl' ||
        k === 'file_url' ||
        k === 'logoUrl' ||
        k === 'logo_url' ||
        k === 'secondaryLogoUrl' ||
        k === 'secondary_logo_url' ||
        k === 'photoUrl' ||
        k === 'photo_url' ||
        k === 'avatar') &&
      isUnsafeDataOrScriptUrl(v)
    ) {
      continue;
    }
    if (v === undefined) continue;
    out[k] = v;
  }
  return out;
}

function computeLogoFingerprint(logoUrl: string): string {
  const input = (logoUrl || '').trim();
  if (!input) return '';
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `${input.length}:${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

export async function handleSyncStatus(cachedLogoHash?: string): Promise<{
  httpStatus: number;
  payload: Record<string, unknown>;
}> {
  const configured = isTursoConfigured();
  if (!configured) {
    return {
      httpStatus: 200,
      payload: {
        configured: false,
        connected: false,
        provider: 'cloud',
        recordCount: 0,
        latestCloudUpdatedAt: 0,
        serverTime: Date.now(),
      },
    };
  }

  try {
    const client = await ensureTursoSchema();
    if (!client) {
      return {
        httpStatus: 200,
        payload: {
          configured: false,
          connected: false,
          provider: 'cloud',
          recordCount: 0,
          latestCloudUpdatedAt: 0,
          serverTime: Date.now(),
        },
      };
    }

    const [res, profileRes] = await Promise.all([
      client.execute(
        `SELECT
           SUM(CASE WHEN deleted_at IS NULL THEN 1 ELSE 0 END) AS active_cnt,
           COUNT(*) AS total_cnt,
           COALESCE(MAX(updated_at), 0) AS max_ts
         FROM bpms_records`
      ),
      client.execute(
        `SELECT id, payload, updated_at
         FROM bpms_records
         WHERE collection = 'barangay_profile' AND deleted_at IS NULL
         ORDER BY updated_at DESC
         LIMIT 1`
      ),
    ]);
    const row = res.rows[0] as unknown as
      | { active_cnt?: number | bigint; total_cnt?: number | bigint; max_ts?: number | bigint }
      | undefined;

    let barangayProfile: Record<string, unknown> | null = null;
    const profileRow = profileRes.rows[0] as unknown as
      | { id?: string; payload?: string; updated_at?: number | bigint }
      | undefined;
    if (profileRow && typeof profileRow.payload === 'string') {
      try {
        const parsed = sanitizeObject(JSON.parse(profileRow.payload), 'barangay_profile');
        if (parsed) {
          const rawLogo = String(parsed.logoUrl || parsed.logo_url || '').trim();
          const safeLogo = rawLogo && !isUnsafeDataOrScriptUrl(rawLogo) ? rawLogo : '';
          const logoFingerprint = safeLogo ? computeLogoFingerprint(safeLogo) : '';
          const cleanCachedHash = (cachedLogoHash || '').trim();
          const logoUnchanged = Boolean(logoFingerprint && cleanCachedHash && cleanCachedHash === logoFingerprint);

          const rawScreensaver = Number(
            parsed.screensaverTimeoutMinutes ?? parsed.screensaver_timeout_minutes ?? 0
          );
          const screensaverTimeoutMinutes =
            rawScreensaver === 5 || rawScreensaver === 10 || rawScreensaver === 30 ? rawScreensaver : 0;

          // Expose strictly public branding fields before sign-in (never budgets, contacts, or DB metadata)
          const nextProfile: Record<string, unknown> = {
            id: String(parsed.id || profileRow.id || 'brgy-lagao'),
            name: String(parsed.name || ''),
            municipalityOrCity: String(parsed.municipalityOrCity || parsed.municipality_or_city || ''),
            province: String(parsed.province || ''),
            region: String(parsed.region || ''),
            screensaverTimeoutMinutes,
            ...(logoFingerprint ? { logoFingerprint } : {}),
            ...(logoUnchanged ? { logoUnchanged: true } : safeLogo ? { logoUrl: safeLogo } : {}),
          };

          barangayProfile = nextProfile;
        }
      } catch {
        barangayProfile = null;
      }
    }

    return {
      httpStatus: 200,
      payload: {
        configured: true,
        connected: true,
        provider: 'cloud',
        recordCount: Number(row?.active_cnt || 0),
        totalRowCount: Number(row?.total_cnt || 0),
        latestCloudUpdatedAt: Number(row?.max_ts || 0),
        barangayProfile,
        serverTime: Date.now(),
      },
    };
  } catch (err) {
    console.error('Cloud status check failed:', err);
    return {
      httpStatus: 503,
      payload: {
        configured: true,
        connected: false,
        provider: 'cloud',
        error: 'Unable to reach the cloud database. Please verify server database configuration.',
        serverTime: Date.now(),
      },
    };
  }
}

const ADMIN_ONLY_COLLECTIONS = new Set(['rbac_settings', 'barangay_profile']);

export async function handleSyncPush(
  body: { mutations?: unknown },
  authHeader?: string
): Promise<{ httpStatus: number; payload: Record<string, unknown> }> {
  if (!isTursoConfigured()) {
    return {
      httpStatus: 503,
      payload: {
        error: 'Cloud sync is not configured on this server. Changes remain safely stored locally.',
        code: 'CLOUD_NOT_CONFIGURED',
      },
    };
  }

  const callerSession = verifySessionToken(authHeader);
  if (!callerSession) {
    return {
      httpStatus: 401,
      payload: {
        error: authHeader
          ? 'Your official sign-in session expired. Please sign in again to sync cloud changes.'
          : 'Official sign-in is required to push changes to the cloud database.',
        code: 'AUTH_REQUIRED',
      },
    };
  }

  const callerIsAdmin =
    callerSession.role === 'punong_barangay' || callerSession.role === 'system_admin';

  const rawMutations = body?.mutations;
  if (!Array.isArray(rawMutations)) {
    return {
      httpStatus: 400,
      payload: { error: 'Invalid sync payload: mutations array is required.' },
    };
  }

  if (rawMutations.length === 0) {
    return {
      httpStatus: 200,
      payload: { ok: true, pushed: 0, serverTime: Date.now() },
    };
  }

  if (rawMutations.length > MAX_BATCH_MUTATIONS) {
    return {
      httpStatus: 400,
      payload: { error: `Sync batch exceeds limit of ${MAX_BATCH_MUTATIONS} records per request.` },
    };
  }

  const statements: InStatement[] = [];
  const acceptedKeys: Array<{ table: string; id: string; updatedAt: number }> = [];

  for (const item of rawMutations) {
    if (!item || typeof item !== 'object') {
      return { httpStatus: 400, payload: { error: 'Malformed sync mutation entry.' } };
    }
    const env = item as Partial<SyncEnvelopePayload>;
    const table = typeof env.table === 'string' ? env.table.trim() : '';
    const id = typeof env.id === 'string' ? env.id.trim() : '';
    const maxAllowedTs = Date.now() + 5 * 60 * 1000;
    const rawUpdatedAt =
      typeof env.updatedAt === 'number' && Number.isFinite(env.updatedAt)
        ? Math.floor(env.updatedAt)
        : 0;
    const updatedAt = rawUpdatedAt > 0 ? Math.min(rawUpdatedAt, maxAllowedTs) : 0;
    const rawDeletedAt =
      env.deletedAt === null || env.deletedAt === undefined
        ? null
        : typeof env.deletedAt === 'number' && Number.isFinite(env.deletedAt)
          ? Math.floor(env.deletedAt)
          : null;
    const deletedAt = rawDeletedAt !== null ? Math.min(rawDeletedAt, maxAllowedTs) : null;

    if (!ALLOWED_COLLECTIONS.has(table)) {
      return { httpStatus: 400, payload: { error: `Unsupported collection in sync batch: ${table}` } };
    }
    if (!id || id.length > 180) {
      return { httpStatus: 400, payload: { error: 'Invalid record ID in sync batch.' } };
    }
    if (updatedAt <= 0) {
      return { httpStatus: 400, payload: { error: `Invalid updatedAt timestamp for ${table}/${id}.` } };
    }

    const sanitizedData = deletedAt ? {} : sanitizeObject(env.data, table);
    if (!deletedAt && !sanitizedData) {
      return { httpStatus: 400, payload: { error: `Missing record payload for ${table}/${id}.` } };
    }

    // Enforce server-side authorization on sensitive governance collections
    if (callerSession && !callerIsAdmin) {
      if (ADMIN_ONLY_COLLECTIONS.has(table)) {
        return {
          httpStatus: 403,
          payload: {
            error:
              'Only the Punong Barangay or System Administrator can sync Barangay Settings or Role Access changes.',
            code: 'FORBIDDEN_COLLECTION',
          },
        };
      }
      if (table === 'user_accounts') {
        const isSelfUpdate = id === callerSession.userId && !deletedAt && Boolean(sanitizedData);
        const attemptedRole =
          sanitizedData && typeof sanitizedData.role === 'string'
            ? sanitizedData.role.trim()
            : callerSession.role;
        const attemptedEmail =
          sanitizedData && typeof sanitizedData.email === 'string'
            ? sanitizedData.email.trim().toLowerCase()
            : callerSession.email.toLowerCase();

        if (
          !isSelfUpdate ||
          attemptedRole !== callerSession.role ||
          attemptedEmail !== callerSession.email.toLowerCase()
        ) {
          return {
            httpStatus: 403,
            payload: {
              error:
                'Only the Punong Barangay or System Administrator can modify official user accounts or roles.',
              code: 'FORBIDDEN_COLLECTION',
            },
          };
        }
      }
    }

    const serialized = JSON.stringify(sanitizedData || {});
    if (Buffer.byteLength(serialized, 'utf8') > MAX_SINGLE_PAYLOAD_BYTES) {
      return {
        httpStatus: 413,
        payload: { error: `Record ${table}/${id} exceeds the 3MB cloud sync size limit.` },
      };
    }

    // Parameterized atomic Last-Write-Wins (LWW) upsert:
    // An older offline edit can never overwrite a newer cloud record.
    statements.push({
      sql: `INSERT INTO bpms_records (collection, id, payload, updated_at, deleted_at)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(collection, id) DO UPDATE SET
              payload = excluded.payload,
              updated_at = excluded.updated_at,
              deleted_at = excluded.deleted_at
            WHERE excluded.updated_at >= bpms_records.updated_at`,
      args: [table, id, serialized, updatedAt, deletedAt],
    });
    acceptedKeys.push({ table, id, updatedAt });
  }

  try {
    const client = await ensureTursoSchema();
    if (!client) {
      return {
        httpStatus: 503,
        payload: { error: 'Cloud database client unavailable.', code: 'CLOUD_NOT_CONFIGURED' },
      };
    }

    await client.batch(statements, 'write');

    return {
      httpStatus: 200,
      payload: {
        ok: true,
        pushed: acceptedKeys.length,
        serverTime: Date.now(),
      },
    };
  } catch (err) {
    console.error('Cloud batch push failed:', err);
    return {
      httpStatus: 502,
      payload: {
        error: 'Cloud sync push failed. Your changes remain safely queued locally.',
      },
    };
  }
}

export async function handleSyncPull(
  sinceRaw: unknown,
  authHeader?: string,
  cursorMeta?: { afterCollection?: unknown; afterId?: unknown }
): Promise<{ httpStatus: number; payload: Record<string, unknown> }> {
  if (!isTursoConfigured()) {
    return {
      httpStatus: 503,
      payload: {
        error: 'Cloud sync is not configured on this server.',
        code: 'CLOUD_NOT_CONFIGURED',
      },
    };
  }

  const callerSession = verifySessionToken(authHeader);
  if (!callerSession) {
    return {
      httpStatus: 401,
      payload: {
        error: authHeader
          ? 'Your official sign-in session expired. Please sign in again to pull cloud updates.'
          : 'Official sign-in is required to pull records from the cloud database.',
        code: 'AUTH_REQUIRED',
      },
    };
  }

  const parsedSince = Number(sinceRaw);
  const since = Number.isFinite(parsedSince) && parsedSince > 0 ? Math.floor(parsedSince) : 0;
  const rawAfterCollection =
    typeof cursorMeta?.afterCollection === 'string' ? cursorMeta.afterCollection.trim() : '';
  const afterCollection = ALLOWED_COLLECTIONS.has(rawAfterCollection) ? rawAfterCollection : '';
  const rawAfterId = typeof cursorMeta?.afterId === 'string' ? cursorMeta.afterId.trim() : '';
  const afterId = rawAfterId.length > 0 && rawAfterId.length <= 180 ? rawAfterId : '';

  try {
    const client = await ensureTursoSchema();
    if (!client) {
      return {
        httpStatus: 503,
        payload: { error: 'Cloud database client unavailable.', code: 'CLOUD_NOT_CONFIGURED' },
      };
    }

    const useCompositeCursor = since > 0 && Boolean(afterCollection && afterId);
    const result = await client.execute(
      useCompositeCursor
        ? {
            sql: `SELECT collection, id, payload, updated_at, deleted_at
                  FROM bpms_records
                  WHERE (updated_at > ?)
                     OR (updated_at = ? AND (collection > ? OR (collection = ? AND id > ?)))
                  ORDER BY updated_at ASC, collection ASC, id ASC
                  LIMIT ?`,
            args: [since, since, afterCollection, afterCollection, afterId, MAX_PULL_LIMIT],
          }
        : {
            sql: `SELECT collection, id, payload, updated_at, deleted_at
                  FROM bpms_records
                  WHERE updated_at > ?
                  ORDER BY updated_at ASC, collection ASC, id ASC
                  LIMIT ?`,
            args: [since, MAX_PULL_LIMIT],
          }
    );

    const records: SyncEnvelopePayload[] = [];
    let lastUpdatedAt = since;
    let lastCollection = afterCollection;
    let lastId = afterId;

    for (const rawRow of result.rows) {
      const row = rawRow as unknown as {
        collection?: string;
        id?: string;
        payload?: string;
        updated_at?: number | bigint;
        deleted_at?: number | bigint | null;
      };
      const table = String(row.collection || '');
      const id = String(row.id || '');
      const updatedAt = Number(row.updated_at || 0);

      // Advance deterministic cursor even if a non-allowlisted row is skipped
      if (updatedAt > 0 && table && id) {
        lastUpdatedAt = updatedAt;
        lastCollection = table;
        lastId = id;
      }

      if (!ALLOWED_COLLECTIONS.has(table) || !id) continue;

      const deletedAt =
        row.deleted_at === null || row.deleted_at === undefined ? null : Number(row.deleted_at);

      let parsedPayload: Record<string, unknown> | null = null;
      if (!deletedAt && typeof row.payload === 'string') {
        try {
          parsedPayload = sanitizeObject(JSON.parse(row.payload), table);
        } catch {
          parsedPayload = null;
        }
      }

      records.push({
        table,
        id,
        data: parsedPayload,
        updatedAt,
        deletedAt,
      });
    }

    return {
      httpStatus: 200,
      payload: {
        ok: true,
        records,
        cursor: lastUpdatedAt,
        cursorCollection: lastCollection,
        cursorId: lastId,
        hasMore: result.rows.length >= MAX_PULL_LIMIT,
        serverTime: Date.now(),
      },
    };
  } catch (err) {
    console.error('Cloud delta pull failed:', err);
    return {
      httpStatus: 502,
      payload: {
        error: 'Unable to pull updates from the cloud database right now.',
      },
    };
  }
}
