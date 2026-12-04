/**
 * Local-First Primary Storage Engine (Browser IndexedDB)
 * Stores all 26 BPMS operational collections, RBAC settings, tombstones (deletions),
 * compressed inline photos/documents, and two-way Turso cloud sync metadata offline-first.
 */

import { BARANGAY_LOGO_CACHE_KEY } from './logoCache.ts';

export interface StoredLocalRow {
  key: string; // `${table}::${id}`
  table: string;
  id: string;
  data: Record<string, unknown>;
  _updatedAt: string; // ISO UTC timestamp
  _updatedAtMs?: number; // UTC epoch ms for exact LWW comparison
  _updatedByDeviceId: string;
}

export interface TombstoneEntry {
  key: string; // `${table}::${recordId}`
  table: string;
  recordId: string;
  deletedAt: string; // ISO UTC timestamp
  deletedAtMs?: number; // UTC epoch ms
  deletedByDeviceId: string;
}

export interface LocalMediaBlob {
  id: string;
  fileName: string;
  mimeType: string;
  size: number;
  blob: Blob;
  tenantId: string;
  category: string;
  ref: string;
  date: string;
  createdAt: string;
}

export interface UploadedDocumentRecord {
  id: string;
  tenantId: string;
  title: string;
  ref: string;
  category: string;
  date: string;
  hash: string;
  fileName: string;
  mimeType: string;
  size: number;
  mediaId?: string;
  /** Compressed inline data URL stored in IndexedDB and automatically mirrored to Turso */
  fileDataUrl?: string;
  fileUrl?: string;
  syncedToCloud?: boolean;
}

export interface PendingChangeItem {
  table: string;
  recordId: string;
  action: 'upsert' | 'delete' | 'clear';
  timestamp: string;
  timestampMs?: number;
}

export interface ConflictLogEntry {
  id: string;
  table: string;
  recordId: string;
  winner: 'latest_local' | 'latest_cloud';
  summary: string;
  resolvedAt: string;
}

export interface SyncMetaRecord {
  key: 'meta';
  deviceId: string;
  deviceLabel: string;
  lastSyncedAt: string | null;
  lastPulledAt: string | null;
  lastPulledAtMs: number;
  lastTombstonePushMs?: number;
  pendingChanges: PendingChangeItem[];
  conflictHistory: ConflictLogEntry[];
  seeded: boolean;
}

export interface LocalStorageStats {
  usageBytes: number;
  quotaBytes: number;
  totalRecords: number;
  mediaBlobCount: number;
  mediaTotalBytes: number;
  pendingCount: number;
}

export interface RemoteSyncEnvelope {
  table: string;
  id: string;
  data: Record<string, unknown> | null;
  updatedAt: number;
  deletedAt: number | null;
}

export interface RemoteMergeSummary {
  appliedFromCloud: number;
  deletionsApplied: number;
  keptLocalNewer: number;
  conflictsResolved: ConflictLogEntry[];
}

export const ALL_BPMS_TABLES = [
  'barangay_profile',
  'user_accounts',
  'rbac_settings',
  'residents',
  'households',
  'service_requests',
  'business_records',
  'blotter_incidents',
  'lupon_cases',
  'legislative_measures',
  'budget_ppas',
  'purchase_requests',
  'request_for_quotations',
  'bac_resolutions',
  'disbursement_vouchers',
  'project_records',
  'tanod_dispatches',
  'evacuation_centers',
  'relief_distributions',
  'calendar_events',
  'health_programs',
  'health_consultations',
  'social_programs',
  'ayuda_beneficiaries',
  'audit_logs',
  'uploaded_documents',
] as const;

export const TABLE_LABELS: Record<string, string> = {
  barangay_profile: 'Barangay Profile & Seal',
  user_accounts: 'Official User Accounts',
  rbac_settings: 'Roles & Permissions',
  residents: 'Residents (RBI)',
  households: 'Households & Census',
  service_requests: 'Frontline Clearances',
  business_records: 'Business Permits',
  blotter_incidents: 'Blotter Incidents',
  lupon_cases: 'Lupon / KP Cases',
  legislative_measures: 'Legislative Records',
  budget_ppas: 'Plans & Budget (AIP)',
  purchase_requests: 'Purchase Requests',
  request_for_quotations: 'Requests for Quotation',
  bac_resolutions: 'BAC Resolutions',
  disbursement_vouchers: 'Disbursement Vouchers',
  project_records: 'Projects & Infra',
  tanod_dispatches: 'Tanod Dispatches',
  evacuation_centers: 'Evacuation Centers',
  relief_distributions: 'Relief Distributions',
  calendar_events: 'Central Calendar',
  health_programs: 'Health Programs',
  health_consultations: 'Health Consultations',
  social_programs: 'Social Programs',
  ayuda_beneficiaries: 'Ayuda Beneficiaries',
  audit_logs: 'Audit Trail',
  uploaded_documents: 'Uploaded Documents',
};

const DB_NAME = 'bpms_local_v1';
const DB_VERSION = 1;

const STORE_RECORDS = 'records';
const STORE_TOMBSTONES = 'tombstones';
const STORE_MEDIA = 'mediaBlobs';
const STORE_META = 'syncMeta';

// Snake-to-camel compatibility for legacy backup/mutator payloads
const SNAKE_TO_CAMEL_OVERRIDES: Record<string, string> = {
  is_pwd: 'isPWD',
  isPwd: 'isPWD',
  is_4ps_beneficiary: 'is4PsBeneficiary',
  is_4_ps_beneficiary: 'is4PsBeneficiary',
  municipality_or_city: 'municipalityOrCity',
  municipality_city: 'municipalityOrCity',
  qr_verification_code: 'qrVerificationCode',
  linked_ppa_id: 'linkedPpaId',
  linked_pr_id: 'linkedPrId',
  pr_number: 'prNumber',
  rfq_number: 'rfqNumber',
  dv_number: 'dvNumber',
  po_number: 'poNumber',
  ppa_code: 'ppaCode',
  or_number: 'receiptNumber',
  auth_user_id: 'authUserId',
  avatar_url: 'photoUrl',
};

function toCamelKey(key: string): string {
  if (SNAKE_TO_CAMEL_OVERRIDES[key]) return SNAKE_TO_CAMEL_OVERRIDES[key];
  if (!key.includes('_')) return key;
  if (key.startsWith('_')) return key;
  return key.replace(/_([a-z0-9])/g, (_, ch: string) => ch.toUpperCase());
}

export function normalizeRecordToCamel(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    if (v === undefined) continue;
    const camel = toCamelKey(k);
    out[camel] = v;
  }
  return out;
}

/**
 * Clean pass-through keeping records in native TypeScript camelCase for IndexedDB & Turso JSON sync.
 */
export function recordToSnake<T extends object>(record: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(record as Record<string, unknown>)) {
    if (v === undefined) continue;
    out[k] = v;
  }
  return out;
}

export function toEpochMs(isoOrMs?: string | number | null): number {
  if (typeof isoOrMs === 'number' && Number.isFinite(isoOrMs)) return Math.floor(isoOrMs);
  if (typeof isoOrMs === 'string' && isoOrMs) {
    const parsed = Date.parse(isoOrMs);
    if (Number.isFinite(parsed)) return parsed;
  }
  return 0;
}

function generateDeviceId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `dev-${crypto.randomUUID()}`;
  }
  return `dev-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function defaultDeviceLabel(): string {
  if (typeof navigator === 'undefined') return 'Barangay Hall Terminal';
  const ua = navigator.userAgent || '';
  if (/Mobile|Android|iPhone|iPad/i.test(ua)) return 'Barangay Mobile Device';
  return 'Barangay Hall Workstation';
}

function createDefaultSyncMeta(): SyncMetaRecord {
  return {
    key: 'meta',
    deviceId: generateDeviceId(),
    deviceLabel: defaultDeviceLabel(),
    lastSyncedAt: null,
    lastPulledAt: null,
    lastPulledAtMs: 0,
    lastTombstonePushMs: 0,
    pendingChanges: [],
    conflictHistory: [],
    seeded: false,
  };
}

function normalizeSyncMeta(existing?: Partial<SyncMetaRecord>): SyncMetaRecord {
  const defaults = createDefaultSyncMeta();
  if (!existing) return defaults;
  return {
    key: 'meta',
    deviceId: existing.deviceId || defaults.deviceId,
    deviceLabel: existing.deviceLabel || defaults.deviceLabel,
    lastSyncedAt: existing.lastSyncedAt ?? null,
    lastPulledAt: existing.lastPulledAt ?? null,
    lastPulledAtMs:
      typeof existing.lastPulledAtMs === 'number' && Number.isFinite(existing.lastPulledAtMs)
        ? existing.lastPulledAtMs
        : 0,
    lastTombstonePushMs:
      typeof existing.lastTombstonePushMs === 'number' && Number.isFinite(existing.lastTombstonePushMs)
        ? existing.lastTombstonePushMs
        : 0,
    pendingChanges: Array.isArray(existing.pendingChanges) ? existing.pendingChanges : [],
    conflictHistory: Array.isArray(existing.conflictHistory) ? existing.conflictHistory : [],
    seeded: Boolean(existing.seeded),
  };
}

let cachedIsMobileDevice: boolean | null = null;

/**
 * Detects real mobile/tablet devices (phones & tablets).
 * Desktop browsers resizing a window remain desktop (Local-First IndexedDB).
 */
export function isMobileClientDevice(): boolean {
  if (cachedIsMobileDevice !== null) return cachedIsMobileDevice;
  if (typeof navigator === 'undefined') return false;

  const navWithUAData = navigator as Navigator & {
    userAgentData?: { mobile?: boolean };
  };
  if (navWithUAData.userAgentData?.mobile === true) {
    cachedIsMobileDevice = true;
    return true;
  }

  const ua = navigator.userAgent || '';
  if (/Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i.test(ua)) {
    cachedIsMobileDevice = true;
    return true;
  }

  // iPadOS reports MacIntel with multi-touch
  if (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) {
    cachedIsMobileDevice = true;
    return true;
  }

  if (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches &&
    Math.min(window.screen?.width || 9999, window.screen?.height || 9999) <= 900
  ) {
    cachedIsMobileDevice = true;
    return true;
  }

  cachedIsMobileDevice = false;
  return false;
}

/**
 * Wipes any legacy local IndexedDB / localStorage / sessionStorage BPMS data
 * on mobile devices so phones and tablets keep 0 bytes stored locally.
 */
export function purgeMobileLocalStorage(): void {
  if (!isMobileClientDevice()) return;
  try {
    if (typeof indexedDB !== 'undefined') {
      indexedDB.deleteDatabase(DB_NAME);
    }
  } catch {
    // ignore browser restrictions
  }
  try {
    if (typeof localStorage !== 'undefined') {
      const toRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i += 1) {
        const key = localStorage.key(i);
        if (key && key.startsWith('bpms_') && key !== BARANGAY_LOGO_CACHE_KEY) {
          toRemove.push(key);
        }
      }
      for (const key of toRemove) {
        localStorage.removeItem(key);
      }
    }
  } catch {
    // ignore storage access errors
  }
  try {
    if (typeof sessionStorage !== 'undefined') {
      const toRemove: string[] = [];
      for (let i = 0; i < sessionStorage.length; i += 1) {
        const key = sessionStorage.key(i);
        if (key && key.startsWith('bpms_')) toRemove.push(key);
      }
      for (const key of toRemove) {
        sessionStorage.removeItem(key);
      }
    }
  } catch {
    // ignore storage access errors
  }
}

// Ephemeral in-memory RAM store used exclusively on mobile devices (0 bytes written to disk)
const memoryRecords = new Map<string, StoredLocalRow>();
const memoryTombstones = new Map<string, TombstoneEntry>();
const memoryMedia = new Map<string, LocalMediaBlob>();
let memoryMeta: SyncMetaRecord | null = null;

function getMemoryMeta(): SyncMetaRecord {
  if (!memoryMeta) {
    memoryMeta = createDefaultSyncMeta();
  }
  return memoryMeta;
}

export function clearMemoryStore(options?: { preservePending?: boolean }): void {
  memoryRecords.clear();
  memoryTombstones.clear();
  memoryMedia.clear();
  const prev = getMemoryMeta();
  memoryMeta = {
    ...prev,
    lastPulledAt: null,
    lastPulledAtMs: 0,
    pendingChanges: options?.preservePending ? prev.pendingChanges : [],
    seeded: false,
  };
}

let dbPromise: Promise<IDBDatabase> | null = null;
const changeListeners = new Set<(source: 'local_mutation' | 'remote_merge' | 'cross_tab' | 'meta') => void>();

// Instant same-device cross-tab synchronization via BroadcastChannel (desktop local-first only)
let broadcastChannel: BroadcastChannel | null = null;
if (!isMobileClientDevice() && typeof BroadcastChannel !== 'undefined') {
  try {
    broadcastChannel = new BroadcastChannel('bpms-local-sync');
    broadcastChannel.onmessage = () => {
      for (const fn of changeListeners) {
        try {
          fn('cross_tab');
        } catch {
          // ignore subscriber errors
        }
      }
    };
  } catch {
    broadcastChannel = null;
  }
}

export function subscribeLocalDbChanges(
  listener: (source: 'local_mutation' | 'remote_merge' | 'cross_tab' | 'meta') => void
): () => void {
  changeListeners.add(listener);
  return () => {
    changeListeners.delete(listener);
  };
}

function notifyLocalDbChanged(
  source: 'local_mutation' | 'remote_merge' | 'meta' = 'local_mutation'
): void {
  for (const fn of changeListeners) {
    try {
      fn(source);
    } catch {
      // ignore subscriber errors
    }
  }
  if (source !== 'meta' && broadcastChannel && !isMobileClientDevice()) {
    try {
      broadcastChannel.postMessage({ type: 'idb_updated', ts: Date.now() });
    } catch {
      // ignore closed channel
    }
  }
}

export function isIndexedDbAvailable(): boolean {
  if (isMobileClientDevice()) return false;
  return typeof indexedDB !== 'undefined';
}

function openLocalDb(): Promise<IDBDatabase> {
  if (isMobileClientDevice()) {
    return Promise.reject(new Error('Local IndexedDB storage is disabled on mobile devices (Cloud-Only Mode).'));
  }
  if (!isIndexedDbAvailable()) {
    return Promise.reject(new Error('IndexedDB is unavailable in this browser environment.'));
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_RECORDS)) {
        const store = db.createObjectStore(STORE_RECORDS, { keyPath: 'key' });
        store.createIndex('by_table', 'table', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_TOMBSTONES)) {
        const tomb = db.createObjectStore(STORE_TOMBSTONES, { keyPath: 'key' });
        tomb.createIndex('by_table', 'table', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_MEDIA)) {
        db.createObjectStore(STORE_MEDIA, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(request.error || new Error('Failed to open local IndexedDB database.'));
    };
  });

  return dbPromise;
}

function idbRequest<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB operation failed.'));
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction failed.'));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted.'));
  });
}

export async function getSyncMeta(): Promise<SyncMetaRecord> {
  if (isMobileClientDevice()) {
    const m = getMemoryMeta();
    return {
      ...m,
      pendingChanges: [...m.pendingChanges],
      conflictHistory: [...m.conflictHistory],
    };
  }
  if (!isIndexedDbAvailable()) return createDefaultSyncMeta();
  const db = await openLocalDb();
  const tx = db.transaction(STORE_META, 'readwrite');
  const store = tx.objectStore(STORE_META);
  const existing = (await idbRequest(store.get('meta'))) as Partial<SyncMetaRecord> | undefined;
  if (existing) {
    return normalizeSyncMeta(existing);
  }
  const initial = createDefaultSyncMeta();
  store.put(initial);
  await txDone(tx);
  return initial;
}

export async function updateSyncMeta(
  updates: Partial<Omit<SyncMetaRecord, 'key'>>
): Promise<SyncMetaRecord> {
  if (isMobileClientDevice()) {
    const current = getMemoryMeta();
    memoryMeta = {
      ...current,
      ...updates,
      key: 'meta',
    };
    notifyLocalDbChanged('meta');
    return {
      ...memoryMeta,
      pendingChanges: [...memoryMeta.pendingChanges],
      conflictHistory: [...memoryMeta.conflictHistory],
    };
  }
  if (!isIndexedDbAvailable()) {
    return { ...createDefaultSyncMeta(), ...updates, key: 'meta' };
  }
  const db = await openLocalDb();
  const tx = db.transaction(STORE_META, 'readwrite');
  const metaStore = tx.objectStore(STORE_META);
  const existing = (await idbRequest(metaStore.get('meta'))) as Partial<SyncMetaRecord> | undefined;
  const current = normalizeSyncMeta(existing);
  const next: SyncMetaRecord = {
    ...current,
    ...updates,
    key: 'meta',
  };
  metaStore.put(next);
  await txDone(tx);
  notifyLocalDbChanged('meta');
  return next;
}

function appendPendingChange(
  existing: PendingChangeItem[],
  item: PendingChangeItem
): PendingChangeItem[] {
  const filtered = existing.filter(
    (p) => !(p.table === item.table && p.recordId === item.recordId)
  );
  filtered.push(item);
  return filtered.slice(-10000);
}

/**
 * Removes ONLY pending entries whose local timestamp is <= the timestamp that was confirmed
 * pushed to Turso, so concurrent edits made mid-flight are never dropped.
 */
export async function localRemoveConfirmedPending(
  confirmed: Array<{ table: string; id: string; updatedAt: number }>
): Promise<void> {
  if (confirmed.length === 0) return;
  const confirmedMap = new Map<string, number>();
  for (const item of confirmed) {
    const k = `${item.table}::${item.id}`;
    const prev = confirmedMap.get(k) || 0;
    if (item.updatedAt > prev) confirmedMap.set(k, item.updatedAt);
  }

  if (isMobileClientDevice()) {
    const meta = getMemoryMeta();
    meta.pendingChanges = (meta.pendingChanges || []).filter((p) => {
      const k = `${p.table}::${p.recordId}`;
      const pushedTs = confirmedMap.get(k);
      if (pushedTs === undefined) return true;
      const itemTs = toEpochMs(p.timestampMs ?? p.timestamp);
      return itemTs > pushedTs;
    });
    notifyLocalDbChanged('meta');
    return;
  }

  if (!isIndexedDbAvailable()) return;

  const db = await openLocalDb();
  const tx = db.transaction(STORE_META, 'readwrite');
  const store = tx.objectStore(STORE_META);
  const meta = ((await idbRequest(store.get('meta'))) as SyncMetaRecord | undefined) || createDefaultSyncMeta();
  const remaining = (meta.pendingChanges || []).filter((p) => {
    const k = `${p.table}::${p.recordId}`;
    const pushedTs = confirmedMap.get(k);
    if (pushedTs === undefined) return true;
    const itemTs = toEpochMs(p.timestampMs ?? p.timestamp);
    return itemTs > pushedTs;
  });
  store.put({ ...meta, pendingChanges: remaining, key: 'meta' });
  await txDone(tx);
  notifyLocalDbChanged('meta');
}

export async function localFetchStoredRows(table: string): Promise<StoredLocalRow[]> {
  if (isMobileClientDevice()) {
    const out: StoredLocalRow[] = [];
    for (const row of memoryRecords.values()) {
      if (row.table === table) out.push(row);
    }
    return out;
  }
  if (!isIndexedDbAvailable()) return [];
  const db = await openLocalDb();
  const tx = db.transaction(STORE_RECORDS, 'readonly');
  const index = tx.objectStore(STORE_RECORDS).index('by_table');
  const rows = (await idbRequest(index.getAll(table))) as StoredLocalRow[];
  return Array.isArray(rows) ? rows : [];
}

export async function localFetchAllStoredRows(): Promise<StoredLocalRow[]> {
  if (isMobileClientDevice()) {
    return Array.from(memoryRecords.values());
  }
  if (!isIndexedDbAvailable()) return [];
  const db = await openLocalDb();
  const tx = db.transaction(STORE_RECORDS, 'readonly');
  const rows = (await idbRequest(tx.objectStore(STORE_RECORDS).getAll())) as StoredLocalRow[];
  return Array.isArray(rows) ? rows : [];
}

export async function localFetchAllTombstones(): Promise<TombstoneEntry[]> {
  if (isMobileClientDevice()) {
    return Array.from(memoryTombstones.values());
  }
  if (!isIndexedDbAvailable()) return [];
  const db = await openLocalDb();
  const tx = db.transaction(STORE_TOMBSTONES, 'readonly');
  const rows = (await idbRequest(tx.objectStore(STORE_TOMBSTONES).getAll())) as TombstoneEntry[];
  return Array.isArray(rows) ? rows : [];
}

export async function safeFetchTable<T>(
  table: string,
  defaultTenantId?: string
): Promise<T[] | null> {
  if (!isMobileClientDevice() && !isIndexedDbAvailable()) return null;
  try {
    const stored = await localFetchStoredRows(table);
    return stored.map((row) => {
      const normalized = normalizeRecordToCamel(row.data);
      if (defaultTenantId && !normalized.tenantId) {
        normalized.tenantId = defaultTenantId;
      }
      return normalized as T;
    });
  } catch (err) {
    console.warn(`Local fetch failed for ${table}:`, err);
    return null;
  }
}

export async function safeUpsertRows(
  table: string,
  rows: Array<Record<string, unknown>>,
  options?: {
    trackPending?: boolean;
    updatedAtMs?: number;
  }
): Promise<boolean> {
  if (rows.length === 0) return false;
  const trackPending = options?.trackPending !== false;

  if (isMobileClientDevice()) {
    const meta = getMemoryMeta();
    const nowMs = options?.updatedAtMs || Date.now();
    const nowIso = new Date(nowMs).toISOString();
    let nextPending = [...meta.pendingChanges];

    for (const raw of rows) {
      const normalized = normalizeRecordToCamel(raw);
      const id = String(normalized.id || '').trim();
      if (!id) continue;
      const key = `${table}::${id}`;
      const cleanData = { ...normalized };
      delete cleanData._updatedAt;
      delete cleanData._updatedAtMs;
      delete cleanData._updatedByDeviceId;
      delete cleanData._devicePriority;

      memoryRecords.set(key, {
        key,
        table,
        id,
        data: cleanData,
        _updatedAt: nowIso,
        _updatedAtMs: nowMs,
        _updatedByDeviceId: meta.deviceId,
      });
      memoryTombstones.delete(key);

      if (trackPending) {
        nextPending = appendPendingChange(nextPending, {
          table,
          recordId: id,
          action: 'upsert',
          timestamp: nowIso,
          timestampMs: nowMs,
        });
      }
    }

    if (trackPending) {
      meta.pendingChanges = nextPending;
    }
    notifyLocalDbChanged(trackPending ? 'local_mutation' : 'meta');
    return true;
  }

  if (!isIndexedDbAvailable()) return false;

  try {
    const nowMs = options?.updatedAtMs || Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const db = await openLocalDb();
    const tx = db.transaction([STORE_RECORDS, STORE_TOMBSTONES, STORE_META], 'readwrite');
    const recordStore = tx.objectStore(STORE_RECORDS);
    const tombStore = tx.objectStore(STORE_TOMBSTONES);
    const metaStore = tx.objectStore(STORE_META);

    // Read meta atomically INSIDE the readwrite transaction to prevent concurrent lost updates
    const rawMeta = (await idbRequest(metaStore.get('meta'))) as Partial<SyncMetaRecord> | undefined;
    const meta = normalizeSyncMeta(rawMeta);
    let nextPending = [...meta.pendingChanges];

    for (const raw of rows) {
      const normalized = normalizeRecordToCamel(raw);
      const id = String(normalized.id || '').trim();
      if (!id) continue;
      const key = `${table}::${id}`;

      const cleanData = { ...normalized };
      delete cleanData._updatedAt;
      delete cleanData._updatedAtMs;
      delete cleanData._updatedByDeviceId;
      delete cleanData._devicePriority;

      const entry: StoredLocalRow = {
        key,
        table,
        id,
        data: cleanData,
        _updatedAt: nowIso,
        _updatedAtMs: nowMs,
        _updatedByDeviceId: meta.deviceId,
      };

      recordStore.put(entry);
      tombStore.delete(key);

      if (trackPending) {
        nextPending = appendPendingChange(nextPending, {
          table,
          recordId: id,
          action: 'upsert',
          timestamp: nowIso,
          timestampMs: nowMs,
        });
      }
    }

    if (trackPending || !rawMeta) {
      metaStore.put({ ...meta, pendingChanges: nextPending, key: 'meta' });
    }

    await txDone(tx);
    notifyLocalDbChanged(trackPending ? 'local_mutation' : 'meta');
    return true;
  } catch (err) {
    console.warn(`IndexedDB upsert failed for ${table}:`, err);
    return false;
  }
}

export async function safeUpdateRow(
  table: string,
  id: string,
  updates: Record<string, unknown>,
  options?: { trackPending?: boolean }
): Promise<boolean> {
  if (!id) return false;
  const trackPending = options?.trackPending !== false;

  if (isMobileClientDevice()) {
    const meta = getMemoryMeta();
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const key = `${table}::${id}`;
    const existing = memoryRecords.get(key);
    const normalizedUpdates = normalizeRecordToCamel(updates);
    delete normalizedUpdates.id;

    const mergedData: Record<string, unknown> = {
      ...(existing?.data || { id }),
      ...normalizedUpdates,
      id,
    };

    memoryRecords.set(key, {
      key,
      table,
      id,
      data: mergedData,
      _updatedAt: nowIso,
      _updatedAtMs: nowMs,
      _updatedByDeviceId: meta.deviceId,
    });
    memoryTombstones.delete(key);

    if (trackPending) {
      meta.pendingChanges = appendPendingChange(meta.pendingChanges, {
        table,
        recordId: id,
        action: 'upsert',
        timestamp: nowIso,
        timestampMs: nowMs,
      });
    }
    notifyLocalDbChanged(trackPending ? 'local_mutation' : 'meta');
    return true;
  }

  if (!isIndexedDbAvailable()) return false;

  try {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const db = await openLocalDb();
    const tx = db.transaction([STORE_RECORDS, STORE_TOMBSTONES, STORE_META], 'readwrite');
    const recordStore = tx.objectStore(STORE_RECORDS);
    const tombStore = tx.objectStore(STORE_TOMBSTONES);
    const metaStore = tx.objectStore(STORE_META);

    const key = `${table}::${id}`;
    const [existing, rawMeta] = await Promise.all([
      idbRequest(recordStore.get(key)) as Promise<StoredLocalRow | undefined>,
      idbRequest(metaStore.get('meta')) as Promise<Partial<SyncMetaRecord> | undefined>,
    ]);
    const meta = normalizeSyncMeta(rawMeta);
    const normalizedUpdates = normalizeRecordToCamel(updates);
    delete normalizedUpdates.id;

    const mergedData: Record<string, unknown> = {
      ...(existing?.data || { id }),
      ...normalizedUpdates,
      id,
    };

    const entry: StoredLocalRow = {
      key,
      table,
      id,
      data: mergedData,
      _updatedAt: nowIso,
      _updatedAtMs: nowMs,
      _updatedByDeviceId: meta.deviceId,
    };

    recordStore.put(entry);
    tombStore.delete(key);

    if (trackPending || !rawMeta) {
      const nextPending = trackPending
        ? appendPendingChange(meta.pendingChanges, {
            table,
            recordId: id,
            action: 'upsert',
            timestamp: nowIso,
            timestampMs: nowMs,
          })
        : meta.pendingChanges;
      metaStore.put({ ...meta, pendingChanges: nextPending, key: 'meta' });
    }

    await txDone(tx);
    notifyLocalDbChanged(trackPending ? 'local_mutation' : 'meta');
    return true;
  } catch (err) {
    console.warn(`IndexedDB update failed for ${table} (${id}):`, err);
    return false;
  }
}

export async function safeDeleteRow(
  table: string,
  id: string,
  options?: { trackPending?: boolean }
): Promise<boolean> {
  if (!id) return false;
  const trackPending = options?.trackPending !== false;

  if (isMobileClientDevice()) {
    const meta = getMemoryMeta();
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const key = `${table}::${id}`;
    memoryRecords.delete(key);
    memoryTombstones.set(key, {
      key,
      table,
      recordId: id,
      deletedAt: nowIso,
      deletedAtMs: nowMs,
      deletedByDeviceId: meta.deviceId,
    });
    if (trackPending) {
      meta.pendingChanges = appendPendingChange(meta.pendingChanges, {
        table,
        recordId: id,
        action: 'delete',
        timestamp: nowIso,
        timestampMs: nowMs,
      });
    }
    notifyLocalDbChanged(trackPending ? 'local_mutation' : 'meta');
    return true;
  }

  if (!isIndexedDbAvailable()) return false;

  try {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const db = await openLocalDb();
    const tx = db.transaction([STORE_RECORDS, STORE_TOMBSTONES, STORE_META], 'readwrite');
    const recordStore = tx.objectStore(STORE_RECORDS);
    const tombStore = tx.objectStore(STORE_TOMBSTONES);
    const metaStore = tx.objectStore(STORE_META);

    const rawMeta = (await idbRequest(metaStore.get('meta'))) as Partial<SyncMetaRecord> | undefined;
    const meta = normalizeSyncMeta(rawMeta);

    const key = `${table}::${id}`;
    recordStore.delete(key);

    const tomb: TombstoneEntry = {
      key,
      table,
      recordId: id,
      deletedAt: nowIso,
      deletedAtMs: nowMs,
      deletedByDeviceId: meta.deviceId,
    };
    tombStore.put(tomb);

    if (trackPending || !rawMeta) {
      const nextPending = trackPending
        ? appendPendingChange(meta.pendingChanges, {
            table,
            recordId: id,
            action: 'delete',
            timestamp: nowIso,
            timestampMs: nowMs,
          })
        : meta.pendingChanges;
      metaStore.put({ ...meta, pendingChanges: nextPending, key: 'meta' });
    }

    await txDone(tx);
    notifyLocalDbChanged(trackPending ? 'local_mutation' : 'meta');
    return true;
  } catch (err) {
    console.warn(`IndexedDB delete failed for ${table} (${id}):`, err);
    return false;
  }
}

export async function safeClearTables(
  tables: string[],
  options?: { trackPending?: boolean }
): Promise<boolean> {
  const uniqueTables = Array.from(new Set(tables.filter(Boolean)));
  if (uniqueTables.length === 0) return true;
  const trackPending = options?.trackPending !== false;

  if (isMobileClientDevice()) {
    const meta = getMemoryMeta();
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    let nextPending = [...meta.pendingChanges];
    let clearedCount = 0;

    for (const table of uniqueTables) {
      const existingRows = await localFetchStoredRows(table);
      for (const row of existingRows) {
        clearedCount += 1;
        memoryRecords.delete(row.key);
        memoryTombstones.set(row.key, {
          key: row.key,
          table,
          recordId: row.id,
          deletedAt: nowIso,
          deletedAtMs: nowMs,
          deletedByDeviceId: meta.deviceId,
        });
        if (trackPending) {
          nextPending = appendPendingChange(nextPending, {
            table,
            recordId: row.id,
            action: 'delete',
            timestamp: nowIso,
            timestampMs: nowMs,
          });
        }
      }
    }

    if (trackPending && clearedCount > 0) {
      meta.pendingChanges = nextPending;
    }
    notifyLocalDbChanged(trackPending ? 'local_mutation' : 'meta');
    return true;
  }

  if (!isIndexedDbAvailable()) return false;

  try {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const db = await openLocalDb();
    const tx = db.transaction([STORE_RECORDS, STORE_TOMBSTONES, STORE_META], 'readwrite');
    const recordStore = tx.objectStore(STORE_RECORDS);
    const recordTableIndex = recordStore.index('by_table');
    const tombStore = tx.objectStore(STORE_TOMBSTONES);
    const metaStore = tx.objectStore(STORE_META);

    // Read meta and all target rows atomically INSIDE one single readwrite transaction
    const [rawMeta, ...tableRowLists] = await Promise.all([
      idbRequest(metaStore.get('meta')) as Promise<Partial<SyncMetaRecord> | undefined>,
      ...uniqueTables.map(
        (table) => idbRequest(recordTableIndex.getAll(table)) as Promise<StoredLocalRow[]>
      ),
    ]);
    const meta = normalizeSyncMeta(rawMeta);

    let nextPending = [...meta.pendingChanges];
    let clearedCount = 0;

    uniqueTables.forEach((table, idx) => {
      const rows = Array.isArray(tableRowLists[idx]) ? tableRowLists[idx] : [];
      for (const row of rows) {
        clearedCount += 1;
        recordStore.delete(row.key);
        tombStore.put({
          key: row.key,
          table,
          recordId: row.id,
          deletedAt: nowIso,
          deletedAtMs: nowMs,
          deletedByDeviceId: meta.deviceId,
        } satisfies TombstoneEntry);
        if (trackPending) {
          nextPending = appendPendingChange(nextPending, {
            table,
            recordId: row.id,
            action: 'delete',
            timestamp: nowIso,
            timestampMs: nowMs,
          });
        }
      }
    });

    if ((trackPending && clearedCount > 0) || !rawMeta) {
      metaStore.put({ ...meta, pendingChanges: nextPending, key: 'meta' });
    }

    await txDone(tx);
    notifyLocalDbChanged(trackPending ? 'local_mutation' : 'meta');
    return true;
  } catch (err) {
    console.warn(`IndexedDB clear failed for [${uniqueTables.join(', ')}]:`, err);
    return false;
  }
}

export async function safeClearTable(
  table: string,
  options?: { trackPending?: boolean }
): Promise<boolean> {
  return safeClearTables([table], options);
}

/**
 * Automatic Two-Way Latest-Timestamp Merge (LWW) of incoming Turso cloud records
 * into Browser IndexedDB (desktop) or Ephemeral RAM (mobile).
 * Preserves newer local edits and propagates tombstones safely.
 */
export async function applyRemoteTursoRecords(
  remoteRecords: RemoteSyncEnvelope[],
  newCursorMs: number
): Promise<RemoteMergeSummary> {
  const summary: RemoteMergeSummary = {
    appliedFromCloud: 0,
    deletionsApplied: 0,
    keptLocalNewer: 0,
    conflictsResolved: [],
  };

  if (isMobileClientDevice()) {
    const meta = getMemoryMeta();
    let nextPending = Array.isArray(meta.pendingChanges) ? [...meta.pendingChanges] : [];
    const nextConflicts = Array.isArray(meta.conflictHistory) ? [...meta.conflictHistory] : [];

    for (const remote of remoteRecords) {
      const key = `${remote.table}::${remote.id}`;
      const localRow = memoryRecords.get(key);
      const localTomb = memoryTombstones.get(key);

      const localRowMs = localRow ? toEpochMs(localRow._updatedAtMs ?? localRow._updatedAt) : 0;
      const localTombMs = localTomb ? toEpochMs(localTomb.deletedAtMs ?? localTomb.deletedAt) : 0;
      const localTs = Math.max(localRowMs, localTombMs);
      const pendingMatch = nextPending.find((p) => p.table === remote.table && p.recordId === remote.id);

      if (remote.updatedAt > localTs) {
        const remoteIso = new Date(remote.updatedAt).toISOString();

        if (remote.deletedAt !== null) {
          if (localRow) {
            memoryRecords.delete(key);
            summary.deletionsApplied += 1;
          }
          memoryTombstones.set(key, {
            key,
            table: remote.table,
            recordId: remote.id,
            deletedAt: new Date(remote.deletedAt).toISOString(),
            deletedAtMs: remote.deletedAt,
            deletedByDeviceId: 'turso-cloud',
          });
        } else if (remote.data) {
          const normalized = normalizeRecordToCamel(remote.data);
          memoryRecords.set(key, {
            key,
            table: remote.table,
            id: remote.id,
            data: { ...normalized, id: remote.id },
            _updatedAt: remoteIso,
            _updatedAtMs: remote.updatedAt,
            _updatedByDeviceId: 'turso-cloud',
          });
          if (localTomb) memoryTombstones.delete(key);
          summary.appliedFromCloud += 1;
        }

        if (pendingMatch) {
          const entry: ConflictLogEntry = {
            id: `cfl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            table: remote.table,
            recordId: remote.id,
            winner: 'latest_cloud',
            summary: `Newer online update in ${TABLE_LABELS[remote.table] || remote.table} merged automatically.`,
            resolvedAt: new Date().toISOString(),
          };
          summary.conflictsResolved.push(entry);
          nextConflicts.unshift(entry);
          nextPending = nextPending.filter(
            (p) => !(p.table === remote.table && p.recordId === remote.id)
          );
        }
      } else if (localTs > remote.updatedAt) {
        summary.keptLocalNewer += 1;
        const action: 'upsert' | 'delete' = localTombMs > localRowMs ? 'delete' : 'upsert';
        nextPending = appendPendingChange(nextPending, {
          table: remote.table,
          recordId: remote.id,
          action,
          timestamp: new Date(localTs).toISOString(),
          timestampMs: localTs,
        });

        if (pendingMatch) {
          const entry: ConflictLogEntry = {
            id: `cfl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            table: remote.table,
            recordId: remote.id,
            winner: 'latest_local',
            summary: `Newer session edit in ${TABLE_LABELS[remote.table] || remote.table} preserved and queued to update cloud.`,
            resolvedAt: new Date().toISOString(),
          };
          summary.conflictsResolved.push(entry);
          nextConflicts.unshift(entry);
        }
      } else if (pendingMatch) {
        const pMs = toEpochMs(pendingMatch.timestampMs ?? pendingMatch.timestamp);
        if (pMs <= remote.updatedAt) {
          nextPending = nextPending.filter(
            (p) => !(p.table === remote.table && p.recordId === remote.id)
          );
        }
      }
    }

    const nextCursor = Math.max(meta.lastPulledAtMs || 0, newCursorMs || 0);
    memoryMeta = {
      ...meta,
      key: 'meta',
      lastPulledAt: new Date().toISOString(),
      lastPulledAtMs: nextCursor,
      pendingChanges: nextPending,
      conflictHistory: nextConflicts.slice(0, 40),
      seeded: meta.seeded || summary.appliedFromCloud > 0,
    };

    if (summary.appliedFromCloud > 0 || summary.deletionsApplied > 0) {
      notifyLocalDbChanged('remote_merge');
    } else {
      notifyLocalDbChanged('meta');
    }
    return summary;
  }

  if (!isIndexedDbAvailable()) return summary;

  const db = await openLocalDb();
  const tx = db.transaction([STORE_RECORDS, STORE_TOMBSTONES, STORE_META], 'readwrite');
  const recordStore = tx.objectStore(STORE_RECORDS);
  const tombStore = tx.objectStore(STORE_TOMBSTONES);
  const metaStore = tx.objectStore(STORE_META);

  const meta =
    ((await idbRequest(metaStore.get('meta'))) as SyncMetaRecord | undefined) ||
    createDefaultSyncMeta();
  let nextPending = Array.isArray(meta.pendingChanges) ? [...meta.pendingChanges] : [];
  const nextConflicts = Array.isArray(meta.conflictHistory) ? [...meta.conflictHistory] : [];

  for (const remote of remoteRecords) {
    const key = `${remote.table}::${remote.id}`;
    const [localRow, localTomb] = await Promise.all([
      idbRequest(recordStore.get(key)) as Promise<StoredLocalRow | undefined>,
      idbRequest(tombStore.get(key)) as Promise<TombstoneEntry | undefined>,
    ]);

    const localRowMs = localRow ? toEpochMs(localRow._updatedAtMs ?? localRow._updatedAt) : 0;
    const localTombMs = localTomb ? toEpochMs(localTomb.deletedAtMs ?? localTomb.deletedAt) : 0;
    const localTs = Math.max(localRowMs, localTombMs);
    const pendingMatch = nextPending.find((p) => p.table === remote.table && p.recordId === remote.id);

    if (remote.updatedAt > localTs) {
      const remoteIso = new Date(remote.updatedAt).toISOString();

      if (remote.deletedAt !== null) {
        if (localRow) {
          recordStore.delete(key);
          summary.deletionsApplied += 1;
        }
        tombStore.put({
          key,
          table: remote.table,
          recordId: remote.id,
          deletedAt: new Date(remote.deletedAt).toISOString(),
          deletedAtMs: remote.deletedAt,
          deletedByDeviceId: 'turso-cloud',
        } satisfies TombstoneEntry);
      } else if (remote.data) {
        const normalized = normalizeRecordToCamel(remote.data);
        recordStore.put({
          key,
          table: remote.table,
          id: remote.id,
          data: { ...normalized, id: remote.id },
          _updatedAt: remoteIso,
          _updatedAtMs: remote.updatedAt,
          _updatedByDeviceId: 'turso-cloud',
        } satisfies StoredLocalRow);
        if (localTomb) tombStore.delete(key);
        summary.appliedFromCloud += 1;
      }

      if (pendingMatch) {
        const entry: ConflictLogEntry = {
          id: `cfl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          table: remote.table,
          recordId: remote.id,
          winner: 'latest_cloud',
          summary: `Newer online update in ${TABLE_LABELS[remote.table] || remote.table} merged automatically.`,
          resolvedAt: new Date().toISOString(),
        };
        summary.conflictsResolved.push(entry);
        nextConflicts.unshift(entry);
        nextPending = nextPending.filter(
          (p) => !(p.table === remote.table && p.recordId === remote.id)
        );
      }
    } else if (localTs > remote.updatedAt) {
      // Local edit is newer — keep local and ensure it is queued to push to Turso
      summary.keptLocalNewer += 1;
      const action: 'upsert' | 'delete' = localTombMs > localRowMs ? 'delete' : 'upsert';
      nextPending = appendPendingChange(nextPending, {
        table: remote.table,
        recordId: remote.id,
        action,
        timestamp: new Date(localTs).toISOString(),
        timestampMs: localTs,
      });

      if (pendingMatch) {
        const entry: ConflictLogEntry = {
          id: `cfl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          table: remote.table,
          recordId: remote.id,
          winner: 'latest_local',
          summary: `Newer local edit in ${TABLE_LABELS[remote.table] || remote.table} preserved and queued to update cloud.`,
          resolvedAt: new Date().toISOString(),
        };
        summary.conflictsResolved.push(entry);
        nextConflicts.unshift(entry);
      }
    } else {
      // Exact timestamp match — converged
      if (pendingMatch) {
        const pMs = toEpochMs(pendingMatch.timestampMs ?? pendingMatch.timestamp);
        if (pMs <= remote.updatedAt) {
          nextPending = nextPending.filter(
            (p) => !(p.table === remote.table && p.recordId === remote.id)
          );
        }
      }
    }
  }

  const nextCursor = Math.max(meta.lastPulledAtMs || 0, newCursorMs || 0);
  const nowIso = new Date().toISOString();
  metaStore.put({
    ...meta,
    key: 'meta',
    lastPulledAt: nowIso,
    lastPulledAtMs: nextCursor,
    pendingChanges: nextPending,
    conflictHistory: nextConflicts.slice(0, 40),
    seeded: meta.seeded || summary.appliedFromCloud > 0,
  } satisfies SyncMetaRecord);

  await txDone(tx);
  if (summary.appliedFromCloud > 0 || summary.deletionsApplied > 0) {
    notifyLocalDbChanged('remote_merge');
  } else {
    notifyLocalDbChanged('meta');
  }
  return summary;
}

/**
 * Local Media Blob Store (IndexedDB fallback/cache on desktop; ephemeral RAM on mobile)
 */
export async function localSaveMediaBlob(item: LocalMediaBlob): Promise<void> {
  if (isMobileClientDevice()) {
    memoryMedia.set(item.id, item);
    notifyLocalDbChanged('meta');
    return;
  }
  if (!isIndexedDbAvailable()) return;
  const db = await openLocalDb();
  const tx = db.transaction(STORE_MEDIA, 'readwrite');
  tx.objectStore(STORE_MEDIA).put(item);
  await txDone(tx);
  notifyLocalDbChanged('meta');
}

export async function localGetMediaBlob(id: string): Promise<LocalMediaBlob | null> {
  if (isMobileClientDevice()) {
    return memoryMedia.get(id) || null;
  }
  if (!isIndexedDbAvailable()) return null;
  const db = await openLocalDb();
  const tx = db.transaction(STORE_MEDIA, 'readonly');
  const item = (await idbRequest(tx.objectStore(STORE_MEDIA).get(id))) as
    | LocalMediaBlob
    | undefined;
  return item || null;
}

export async function localListMediaBlobs(): Promise<LocalMediaBlob[]> {
  if (isMobileClientDevice()) {
    return Array.from(memoryMedia.values());
  }
  if (!isIndexedDbAvailable()) return [];
  const db = await openLocalDb();
  const tx = db.transaction(STORE_MEDIA, 'readonly');
  const rows = (await idbRequest(tx.objectStore(STORE_MEDIA).getAll())) as LocalMediaBlob[];
  return Array.isArray(rows) ? rows : [];
}

export async function localDeleteMediaBlob(id: string): Promise<void> {
  if (isMobileClientDevice()) {
    memoryMedia.delete(id);
    notifyLocalDbChanged('meta');
    return;
  }
  if (!isIndexedDbAvailable()) return;
  const db = await openLocalDb();
  const tx = db.transaction(STORE_MEDIA, 'readwrite');
  tx.objectStore(STORE_MEDIA).delete(id);
  await txDone(tx);
  notifyLocalDbChanged('meta');
}

/**
 * Compresses raster Base64 data URLs (resident photos, avatars, seals) to a crisp,
 * lightweight WebP/JPEG copy (~25–60 KB) stored inline inside both IndexedDB and Turso.
 */
export async function compressDataUrlForCloud(
  dataUrl: string,
  maxDimension = 420,
  quality = 0.78
): Promise<string> {
  if (!dataUrl || typeof dataUrl !== 'string') return '';
  if (
    !dataUrl.startsWith('data:image/') ||
    dataUrl.startsWith('data:image/svg+xml') ||
    typeof document === 'undefined'
  ) {
    return dataUrl;
  }

  // Already compact (< 45 KB base64)
  if (dataUrl.length < 45 * 1024) {
    return dataUrl;
  }

  return new Promise<string>((resolve) => {
    let settled = false;
    const finish = (val: string) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeoutId);
      resolve(val);
    };
    const timeoutId = window.setTimeout(() => finish(dataUrl), 4000);

    const img = new Image();
    img.onload = () => {
      try {
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.max(1, Math.round((height * maxDimension) / width));
            width = maxDimension;
          } else {
            width = Math.max(1, Math.round((width * maxDimension) / height));
            height = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const webp = canvas.toDataURL('image/webp', quality);
        if (webp.startsWith('data:image/webp') && webp.length < dataUrl.length) {
          finish(webp);
          return;
        }
        const jpeg = canvas.toDataURL('image/jpeg', quality);
        finish(jpeg.length < dataUrl.length ? jpeg : dataUrl);
      } catch {
        finish(dataUrl);
      }
    };
    img.onerror = () => finish(dataUrl);
    img.src = dataUrl;
  });
}

/**
 * Computes a short SHA-256 fingerprint for uploaded barangay documents.
 */
async function computeShortSha256(buffer: ArrayBuffer): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const digest = await crypto.subtle.digest('SHA-256', buffer);
      const hex = Array.from(new Uint8Array(digest))
        .slice(0, 8)
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('')
        .toUpperCase();
      return `SHA256-${hex}`;
    } catch {
      // fall through
    }
  }
  return `LOCAL-${Date.now().toString(36).toUpperCase()}`;
}

function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Failed to read file.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Prepares an uploaded barangay document for unified local IndexedDB + Turso cloud storage:
 * - Images are automatically compressed (max 1200px WebP/JPEG) so scans stay sharp & compact.
 * - PDFs/Office files are encoded inline up to 2 MB so they sync automatically with zero extra file host.
 */
export async function prepareCompressedDocumentFile(file: File): Promise<{
  dataUrl?: string;
  mimeType: string;
  size: number;
  hash: string;
  error?: string;
}> {
  const MAX_RAW_IMAGE_BYTES = 10 * 1024 * 1024; // 10MB before compression
  const MAX_SYNC_DATA_BYTES = 2 * 1024 * 1024; // 2MB final inline DB limit

  const ALLOWED_EXTENSIONS = new Set([
    'pdf',
    'png',
    'jpg',
    'jpeg',
    'webp',
    'gif',
    'bmp',
    'doc',
    'docx',
    'xls',
    'xlsx',
    'ppt',
    'pptx',
    'csv',
    'txt',
    'rtf',
  ]);
  const BLOCKED_MIME_PREFIXES = [
    'text/html',
    'application/xhtml',
    'image/svg',
    'text/javascript',
    'application/javascript',
    'application/x-javascript',
    'text/xml',
    'application/xml',
  ];

  const mimeType = (file.type || 'application/octet-stream').toLowerCase();
  const ext = (file.name.split('.').pop() || '').toLowerCase();

  if (
    !ALLOWED_EXTENSIONS.has(ext) ||
    BLOCKED_MIME_PREFIXES.some((prefix) => mimeType.startsWith(prefix))
  ) {
    return {
      mimeType,
      size: file.size,
      hash: '',
      error:
        'Unsupported file type. Allowed formats: PDF, PNG, JPG, WEBP, GIF, DOC/DOCX, XLS/XLSX, PPT/PPTX, CSV, TXT, and RTF.',
    };
  }

  const isRasterImage =
    mimeType.startsWith('image/') && mimeType !== 'image/svg+xml';

  if (isRasterImage && file.size > MAX_RAW_IMAGE_BYTES) {
    return {
      mimeType,
      size: file.size,
      hash: '',
      error: 'Image file exceeds the 10 MB pre-compression limit.',
    };
  }

  if (!isRasterImage && file.size > MAX_SYNC_DATA_BYTES) {
    return {
      mimeType,
      size: file.size,
      hash: '',
      error:
        'Document exceeds the 2 MB inline database sync limit. Please compress the PDF or upload a smaller file.',
    };
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const finalDataUrl = isRasterImage
    ? await compressDataUrlForCloud(rawDataUrl, 1200, 0.78)
    : rawDataUrl;

  if (finalDataUrl.length > Math.ceil(MAX_SYNC_DATA_BYTES * 1.45)) {
    return {
      mimeType,
      size: file.size,
      hash: '',
      error: 'Compressed file is still over the 2 MB database sync limit.',
    };
  }

  const buffer = await file.arrayBuffer();
  const hash = await computeShortSha256(buffer);

  return {
    dataUrl: finalDataUrl,
    mimeType: isRasterImage && finalDataUrl.startsWith('data:image/webp')
      ? 'image/webp'
      : isRasterImage && finalDataUrl.startsWith('data:image/jpeg')
        ? 'image/jpeg'
        : mimeType,
    size: Math.round((finalDataUrl.length * 3) / 4),
    hash,
  };
}

/**
 * Estimates real local IndexedDB storage usage and counts.
 * Always reports 0 bytes stored locally on mobile devices (Cloud-Only Mode).
 */
export async function estimateLocalStorageUsage(): Promise<LocalStorageStats> {
  if (isMobileClientDevice()) {
    const meta = getMemoryMeta();
    return {
      usageBytes: 0,
      quotaBytes: 0,
      totalRecords: 0,
      mediaBlobCount: 0,
      mediaTotalBytes: 0,
      pendingCount: meta.pendingChanges.length,
    };
  }

  let usageBytes = 0;
  let quotaBytes = 0;
  if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
    try {
      const est = await navigator.storage.estimate();
      usageBytes = est.usage || 0;
      quotaBytes = est.quota || 0;
    } catch {
      // ignore storage API errors
    }
  }

  const [allRows, mediaBlobs, meta] = await Promise.all([
    localFetchAllStoredRows().catch(() => [] as StoredLocalRow[]),
    localListMediaBlobs().catch(() => [] as LocalMediaBlob[]),
    getSyncMeta().catch(() => createDefaultSyncMeta()),
  ]);

  const mediaTotalBytes = mediaBlobs.reduce((sum, m) => sum + (m.size || 0), 0);

  return {
    usageBytes,
    quotaBytes,
    totalRecords: allRows.length,
    mediaBlobCount: mediaBlobs.length,
    mediaTotalBytes,
    pendingCount: meta.pendingChanges.length,
  };
}
