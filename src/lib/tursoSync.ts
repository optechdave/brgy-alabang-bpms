/**
 * Automatic Two-Way Cloud Mirror Engine (Turso libSQL via /api/sync/*)
 *
 * - Local Browser IndexedDB is always the primary instant store.
 * - Every local write automatically batches and mirrors to Turso over HTTPS.
 * - Simultaneous offline/online edits merge automatically per record using latest UTC timestamp.
 * - Resident photos, official seals, and uploaded documents compress inline with zero external storage.
 */

import {
  type RemoteSyncEnvelope,
  type UploadedDocumentRecord,
  applyRemoteTursoRecords,
  clearMemoryStore,
  compressDataUrlForCloud,
  getSyncMeta,
  isMobileClientDevice,
  localFetchAllStoredRows,
  localFetchAllTombstones,
  localGetMediaBlob,
  localRemoveConfirmedPending,
  toEpochMs,
  updateSyncMeta,
} from './localDb.ts';
import {
  cacheBarangayLogoInDeviceStorage,
  clearCachedBarangayLogo,
  readCachedBarangayLogo,
} from './logoCache.ts';

export interface CloudSyncStatusInfo {
  configured: boolean;
  connected: boolean;
  recordCount: number;
  totalRowCount: number;
  latestCloudUpdatedAt: number;
  barangayProfile?: Record<string, unknown> | null;
  serverTime: number;
  error?: string;
}

export interface TwoWaySyncResult {
  ok: boolean;
  configured: boolean;
  connected: boolean;
  pushed: number;
  pulled: number;
  deletionsApplied: number;
  conflictsResolved: number;
  barangayProfile?: Record<string, unknown> | null;
  authRequired?: boolean;
  error?: string;
}

const MAX_RECORDS_PER_PUSH_BATCH = 30;
const MAX_BATCH_BYTES = 2.0 * 1024 * 1024; // Keep well under Vercel 4.5MB serverless body limit

async function compressPayloadImages(
  table: string,
  data: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const copy = { ...data };
  if (table === 'residents' && typeof copy.photoUrl === 'string' && copy.photoUrl.startsWith('data:image/')) {
    copy.photoUrl = await compressDataUrlForCloud(copy.photoUrl, 360, 0.78);
  }
  if (table === 'user_accounts' && typeof copy.avatar === 'string' && copy.avatar.startsWith('data:image/')) {
    copy.avatar = await compressDataUrlForCloud(copy.avatar, 280, 0.78);
  }
  if (table === 'barangay_profile' && typeof copy.logoUrl === 'string' && copy.logoUrl.startsWith('data:image/')) {
    copy.logoUrl = await compressDataUrlForCloud(copy.logoUrl, 320, 0.85);
  }
  if (table === 'barangay_profile' && typeof copy.secondaryLogoUrl === 'string' && copy.secondaryLogoUrl.startsWith('data:image/')) {
    copy.secondaryLogoUrl = await compressDataUrlForCloud(copy.secondaryLogoUrl, 320, 0.85);
  }
  return copy;
}

export async function fetchTursoCloudStatus(): Promise<CloudSyncStatusInfo> {
  try {
    const cachedLogo = readCachedBarangayLogo();
    const statusUrl =
      cachedLogo?.fingerprint && cachedLogo.dataUrl
        ? `/api/sync/status?logoHash=${encodeURIComponent(cachedLogo.fingerprint)}`
        : '/api/sync/status';
    const res = await fetch(statusUrl, {
      method: 'GET',
      cache: 'no-store',
    });
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        configured: false,
        connected: false,
        recordCount: 0,
        totalRowCount: 0,
        latestCloudUpdatedAt: 0,
        serverTime: Date.now(),
        error: `Cloud sync API endpoint (/api/sync/status) is unreachable (HTTP ${res.status}). Redeploy with the latest /api/sync serverless routes.`,
      };
    }
    const data = (await res.json().catch(() => ({}))) as Partial<CloudSyncStatusInfo>;
    const recordCount = Number(data.recordCount || 0);
    const totalRowCount =
      typeof data.totalRowCount === 'number' && Number.isFinite(data.totalRowCount)
        ? data.totalRowCount
        : recordCount;

    let barangayProfile: Record<string, unknown> | null =
      data.barangayProfile && typeof data.barangayProfile === 'object' && !Array.isArray(data.barangayProfile)
        ? { ...data.barangayProfile }
        : null;

    if (barangayProfile) {
      const logoUnchanged = Boolean(barangayProfile.logoUnchanged);
      const serverLogoFingerprint =
        typeof barangayProfile.logoFingerprint === 'string'
          ? barangayProfile.logoFingerprint
          : undefined;
      const incomingLogo = String(barangayProfile.logoUrl || barangayProfile.logo_url || '').trim();

      if (logoUnchanged && cachedLogo?.dataUrl) {
        barangayProfile.logoUrl = cachedLogo.dataUrl;
      } else if (incomingLogo) {
        void cacheBarangayLogoInDeviceStorage(incomingLogo, serverLogoFingerprint);
      } else if (!logoUnchanged && !incomingLogo) {
        clearCachedBarangayLogo();
      }
    }

    return {
      configured: Boolean(data.configured),
      connected: Boolean(data.connected),
      recordCount,
      totalRowCount,
      latestCloudUpdatedAt: Number(data.latestCloudUpdatedAt || 0),
      barangayProfile,
      serverTime: Number(data.serverTime || Date.now()),
      error: data.error || (!res.ok ? `Cloud sync status returned HTTP ${res.status}.` : undefined),
    };
  } catch {
    return {
      configured: false,
      connected: false,
      recordCount: 0,
      totalRowCount: 0,
      latestCloudUpdatedAt: 0,
      serverTime: Date.now(),
      error: 'Unable to reach sync API (offline or server unavailable).',
    };
  }
}

async function buildEnvelopesToPush(
  pushAllLocal: boolean
): Promise<{ envelopes: RemoteSyncEnvelope[]; maxTombstoneMs: number }> {
  const isMobile = isMobileClientDevice();
  const [meta, allRows, allTombstones] = await Promise.all([
    getSyncMeta(),
    localFetchAllStoredRows(),
    localFetchAllTombstones(),
  ]);

  const rowMap = new Map(allRows.map((r) => [r.key, r]));
  const tombMap = new Map(allTombstones.map((t) => [t.key, t]));
  const envelopes: RemoteSyncEnvelope[] = [];
  const pushedKeys = new Set<string>();
  let maxTombstoneMs = meta.lastTombstonePushMs || 0;

  if (pushAllLocal) {
    for (const row of allRows) {
      const updatedAt = toEpochMs(row._updatedAtMs ?? row._updatedAt) || Date.now();
      const compressed = await compressPayloadImages(row.table, row.data);
      envelopes.push({
        table: row.table,
        id: row.id,
        data: compressed,
        updatedAt,
        deletedAt: null,
      });
      pushedKeys.add(row.key);
    }
    for (const tomb of allTombstones) {
      if (rowMap.has(tomb.key)) continue;
      const deletedAt = toEpochMs(tomb.deletedAtMs ?? tomb.deletedAt) || Date.now();
      if (deletedAt > maxTombstoneMs) maxTombstoneMs = deletedAt;
      envelopes.push({
        table: tomb.table,
        id: tomb.recordId,
        data: null,
        updatedAt: deletedAt,
        deletedAt,
      });
      pushedKeys.add(tomb.key);
    }
    return { envelopes, maxTombstoneMs };
  }

  for (const pending of meta.pendingChanges) {
    const key = `${pending.table}::${pending.recordId}`;
    const row = rowMap.get(key);
    const tomb = tombMap.get(key);

    if (row) {
      const updatedAt =
        Math.max(
          toEpochMs(row._updatedAtMs ?? row._updatedAt),
          toEpochMs(pending.timestampMs ?? pending.timestamp)
        ) || Date.now();
      const compressed = await compressPayloadImages(row.table, row.data);
      envelopes.push({
        table: row.table,
        id: row.id,
        data: compressed,
        updatedAt,
        deletedAt: null,
      });
      pushedKeys.add(key);
    } else if (tomb) {
      const deletedAt =
        Math.max(
          toEpochMs(tomb.deletedAtMs ?? tomb.deletedAt),
          toEpochMs(pending.timestampMs ?? pending.timestamp)
        ) || Date.now();
      if (deletedAt > maxTombstoneMs) maxTombstoneMs = deletedAt;
      envelopes.push({
        table: tomb.table,
        id: tomb.recordId,
        data: null,
        updatedAt: deletedAt,
        deletedAt,
      });
      pushedKeys.add(key);
    }
  }

  // Self-healing reconciliation on desktop: ensure any locally stored deletion tombstones
  // created after lastTombstonePushMs are guaranteed to reach Turso cloud.
  if (!isMobile) {
    const tombstoneWatermark = meta.lastTombstonePushMs || 0;
    for (const tomb of allTombstones) {
      if (pushedKeys.has(tomb.key) || rowMap.has(tomb.key)) continue;
      if (tomb.deletedByDeviceId === 'turso-cloud') continue;
      const deletedAt = toEpochMs(tomb.deletedAtMs ?? tomb.deletedAt);
      if (deletedAt > tombstoneWatermark) {
        if (deletedAt > maxTombstoneMs) maxTombstoneMs = deletedAt;
        envelopes.push({
          table: tomb.table,
          id: tomb.recordId,
          data: null,
          updatedAt: deletedAt,
          deletedAt,
        });
        pushedKeys.add(tomb.key);
      }
    }
  }

  return { envelopes, maxTombstoneMs };
}

function chunkEnvelopes(envelopes: RemoteSyncEnvelope[]): RemoteSyncEnvelope[][] {
  const batches: RemoteSyncEnvelope[][] = [];
  let current: RemoteSyncEnvelope[] = [];
  let currentBytes = 0;

  for (const env of envelopes) {
    const estBytes = JSON.stringify(env).length;
    if (
      current.length > 0 &&
      (current.length >= MAX_RECORDS_PER_PUSH_BATCH || currentBytes + estBytes > MAX_BATCH_BYTES)
    ) {
      batches.push(current);
      current = [];
      currentBytes = 0;
    }
    current.push(env);
    currentBytes += estBytes;
  }

  if (current.length > 0) batches.push(current);
  return batches;
}

async function pushPendingToTurso(options?: {
  authToken?: string;
  pushAllLocal?: boolean;
}): Promise<{ ok: boolean; pushed: number; authRequired?: boolean; error?: string }> {
  const { envelopes, maxTombstoneMs } = await buildEnvelopesToPush(Boolean(options?.pushAllLocal));
  if (envelopes.length === 0) {
    return { ok: true, pushed: 0 };
  }

  const batches = chunkEnvelopes(envelopes);
  let totalPushed = 0;

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (options?.authToken) {
    headers.Authorization = `Bearer ${options.authToken}`;
  }

  for (const batch of batches) {
    const res = await fetch('/api/sync/push', {
      method: 'POST',
      headers,
      body: JSON.stringify({ mutations: batch }),
    });

    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
      return {
        ok: false,
        pushed: totalPushed,
        authRequired: res.status === 401 || errBody.code === 'AUTH_REQUIRED',
        error: errBody.error || `Cloud push failed (${res.status}).`,
      };
    }

    await localRemoveConfirmedPending(
      batch.map((item) => ({
        table: item.table,
        id: item.id,
        updatedAt: item.updatedAt,
      }))
    );
    totalPushed += batch.length;
  }

  if (maxTombstoneMs > 0 && !isMobileClientDevice()) {
    await updateSyncMeta({ lastTombstonePushMs: maxTombstoneMs });
  }

  return { ok: true, pushed: totalPushed };
}

async function pullDeltasFromTurso(
  fullPull = false,
  authToken?: string
): Promise<{
  ok: boolean;
  pulled: number;
  deletionsApplied: number;
  keptLocalNewer: number;
  conflictsResolved: number;
  authRequired?: boolean;
  error?: string;
}> {
  const meta = await getSyncMeta();
  let cursor = fullPull ? 0 : meta.lastPulledAtMs || 0;
  let afterCollection = '';
  let afterId = '';
  let totalPulled = 0;
  let totalDeletions = 0;
  let totalKeptLocal = 0;
  let totalConflicts = 0;

  const headers: Record<string, string> = {};
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  for (let page = 0; page < 200; page++) {
    const params = new URLSearchParams({ since: String(cursor) });
    if (cursor > 0 && afterCollection && afterId) {
      params.set('afterCollection', afterCollection);
      params.set('afterId', afterId);
    }

    const res = await fetch(`/api/sync/pull?${params.toString()}`, {
      method: 'GET',
      headers,
      cache: 'no-store',
    });

    if (!res.ok) {
      const errBody = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
      return {
        ok: false,
        pulled: totalPulled,
        deletionsApplied: totalDeletions,
        keptLocalNewer: totalKeptLocal,
        conflictsResolved: totalConflicts,
        authRequired: res.status === 401 || errBody.code === 'AUTH_REQUIRED',
        error: errBody.error || `Cloud pull failed (${res.status}).`,
      };
    }

    const data = (await res.json()) as {
      records?: RemoteSyncEnvelope[];
      cursor?: number;
      cursorCollection?: string;
      cursorId?: string;
      hasMore?: boolean;
    };

    const records = Array.isArray(data.records) ? data.records : [];
    const nextCursor = Number(data.cursor || cursor);
    const nextCollection = typeof data.cursorCollection === 'string' ? data.cursorCollection : '';
    const nextId = typeof data.cursorId === 'string' ? data.cursorId : '';
    const hasMore = Boolean(data.hasMore);
    // Keep persisted watermark conservative on intermediate pages so same-millisecond rows
    // can never be skipped if the browser closes mid-pull.
    const persistedWatermark = hasMore ? Math.max(0, nextCursor - 1) : nextCursor;

    if (records.length > 0) {
      const merge = await applyRemoteTursoRecords(records, persistedWatermark);
      totalPulled += merge.appliedFromCloud;
      totalDeletions += merge.deletionsApplied;
      totalKeptLocal += merge.keptLocalNewer;
      totalConflicts += merge.conflictsResolved.length;
    } else if (!hasMore && nextCursor > cursor) {
      await updateSyncMeta({
        lastPulledAt: new Date().toISOString(),
        lastPulledAtMs: nextCursor,
      });
    }

    const cursorAdvanced =
      nextCursor > cursor ||
      (nextCursor === cursor &&
        (nextCollection !== afterCollection || nextId !== afterId));

    cursor = nextCursor;
    afterCollection = nextCollection;
    afterId = nextId;

    if (!hasMore || !cursorAdvanced) break;
  }

  return {
    ok: true,
    pulled: totalPulled,
    deletionsApplied: totalDeletions,
    keptLocalNewer: totalKeptLocal,
    conflictsResolved: totalConflicts,
  };
}

/**
 * Executes a complete automatic two-way sync cycle between Browser IndexedDB (primary)
 * and Turso libSQL (cloud mirror), converging both sides via latest record timestamps.
 */
export async function runTwoWayTursoSync(options?: {
  authToken?: string;
  fullPull?: boolean;
  pushAllLocal?: boolean;
  pullFirst?: boolean;
}): Promise<TwoWaySyncResult> {
  const isMobile = isMobileClientDevice();

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return {
      ok: false,
      configured: false,
      connected: false,
      pushed: 0,
      pulled: 0,
      deletionsApplied: 0,
      conflictsResolved: 0,
      error: isMobile
        ? 'Mobile device is offline. Connect to the internet to access live synced cloud records (no data is stored locally on mobile).'
        : 'Device is offline. All edits are saved locally in IndexedDB and will sync automatically when online.',
    };
  }

  const status = await fetchTursoCloudStatus();
  if (!status.configured) {
    return {
      ok: !status.error,
      configured: false,
      connected: false,
      pushed: 0,
      pulled: 0,
      deletionsApplied: 0,
      conflictsResolved: 0,
      error: status.error,
    };
  }

  if (!status.connected) {
    return {
      ok: false,
      configured: true,
      connected: false,
      pushed: 0,
      pulled: 0,
      deletionsApplied: 0,
      conflictsResolved: 0,
      error: status.error || 'Cloud database is currently unreachable.',
    };
  }

  let totalPushed = 0;
  let totalPulled = 0;
  let totalDeletions = 0;
  let totalConflicts = 0;

  // On mobile full refresh (when there are no unsent edits in this session), reset ephemeral RAM
  // so mobile strictly reflects only what is currently in Turso cloud.
  if (isMobile && (options?.pullFirst || options?.fullPull || status.recordCount === 0)) {
    const meta = await getSyncMeta();
    if (meta.pendingChanges.length === 0) {
      clearMemoryStore({ preservePending: false });
    }
  }

  // Step 1: On brand-new empty browser or mobile boot, pull cloud data first before pushing anything
  if (options?.pullFirst) {
    const pullRes = await pullDeltasFromTurso(true, options?.authToken);
    if (!pullRes.ok) {
      return {
        ok: false,
        configured: true,
        connected: true,
        pushed: 0,
        pulled: 0,
        deletionsApplied: 0,
        conflictsResolved: 0,
        barangayProfile: status.barangayProfile,
        authRequired: pullRes.authRequired,
        error: pullRes.error,
      };
    }
    totalPulled += pullRes.pulled;
    totalDeletions += pullRes.deletionsApplied;
    totalConflicts += pullRes.conflictsResolved;
  }

  // Step 2: Push pending local changes.
  // Desktop workstations bootstrap a truly empty Turso DB (0 total rows including tombstones);
  // mobile devices NEVER push seed/full local snapshots.
  const shouldBootstrapEmptyCloud = !isMobile && status.totalRowCount === 0;
  const effectivePushAllLocal = isMobile
    ? false
    : Boolean(options?.pushAllLocal || shouldBootstrapEmptyCloud);

  const pushRes = await pushPendingToTurso({
    authToken: options?.authToken,
    pushAllLocal: effectivePushAllLocal,
  });
  totalPushed += pushRes.pushed;

  if (!pushRes.ok) {
    return {
      ok: false,
      configured: true,
      connected: true,
      pushed: totalPushed,
      pulled: totalPulled,
      deletionsApplied: totalDeletions,
      conflictsResolved: totalConflicts,
      barangayProfile: status.barangayProfile,
      authRequired: pushRes.authRequired,
      error: pushRes.error,
    };
  }

  // Step 3: Pull remote delta changes from other online devices (skip if we already pulled full above)
  if (!options?.pullFirst) {
    const pullRes = await pullDeltasFromTurso(Boolean(options?.fullPull), options?.authToken);
    if (!pullRes.ok) {
      return {
        ok: false,
        configured: true,
        connected: true,
        pushed: totalPushed,
        pulled: totalPulled,
        deletionsApplied: totalDeletions,
        conflictsResolved: totalConflicts,
        barangayProfile: status.barangayProfile,
        authRequired: pullRes.authRequired,
        error: pullRes.error,
      };
    }
    totalPulled += pullRes.pulled;
    totalDeletions += pullRes.deletionsApplied;
    totalConflicts += pullRes.conflictsResolved;

    // If merge detected local records newer than cloud, push those right back so both converge
    if (pullRes.keptLocalNewer > 0) {
      const followUpPush = await pushPendingToTurso({
        authToken: options?.authToken,
        pushAllLocal: false,
      });
      totalPushed += followUpPush.pushed;
    }
  }

  await updateSyncMeta({ lastSyncedAt: new Date().toISOString() });

  return {
    ok: true,
    configured: true,
    connected: true,
    pushed: totalPushed,
    pulled: totalPulled,
    deletionsApplied: totalDeletions,
    conflictsResolved: totalConflicts,
    barangayProfile: status.barangayProfile,
  };
}

/**
 * Resolves a viewable/downloadable URL for an uploaded document completely from
 * local IndexedDB (inline synced data URL or local Blob)—zero external storage needed.
 */
export async function resolveLocalDocumentUrl(
  doc: UploadedDocumentRecord
): Promise<string | null> {
  if (doc.fileDataUrl && doc.fileDataUrl.startsWith('data:')) {
    return doc.fileDataUrl;
  }
  if (doc.mediaId) {
    const localBlob = await localGetMediaBlob(doc.mediaId);
    if (localBlob?.blob) {
      return URL.createObjectURL(localBlob.blob);
    }
  }
  if (doc.fileUrl && (doc.fileUrl.startsWith('https://') || doc.fileUrl.startsWith('http://'))) {
    return doc.fileUrl;
  }
  return null;
}
