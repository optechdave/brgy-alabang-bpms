import process from 'node:process';
import { createClient, type Client } from '@libsql/client/web';

/**
 * Fixed allowlist of all 26 single-tenant BPMS collections synced between
 * Browser IndexedDB (primary) and Turso libSQL (cloud mirror).
 */
export const ALLOWED_COLLECTIONS = new Set<string>([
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
]);

let cachedClient: Client | null = null;
let cachedConfigKey = '';
let schemaInitPromise: Promise<void> | null = null;

function cleanEnvValue(raw: string | undefined): string {
  const trimmed = (raw || '').trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function readTursoEnv(): { url: string; authToken: string } {
  const url =
    cleanEnvValue(process.env.TURSO_DATABASE_URL) ||
    cleanEnvValue(process.env.LIBSQL_DATABASE_URL) ||
    cleanEnvValue(process.env.LIBSQL_URL);
  const authToken =
    cleanEnvValue(process.env.TURSO_AUTH_TOKEN) ||
    cleanEnvValue(process.env.LIBSQL_AUTH_TOKEN);
  return { url, authToken };
}

export function isTursoConfigured(): boolean {
  const { url, authToken } = readTursoEnv();
  if (!url) return false;
  if (url.includes('your-database') || url.includes('your-org')) return false;
  const isRemote =
    url.startsWith('libsql://') ||
    url.startsWith('https://') ||
    url.startsWith('http://') ||
    url.startsWith('wss://') ||
    url.startsWith('ws://');
  if (!isRemote) return false;
  return Boolean(authToken && !authToken.includes('your-auth-token'));
}

export function getTursoClient(): Client | null {
  if (!isTursoConfigured()) return null;
  const { url, authToken } = readTursoEnv();
  const key = `${url}::${authToken.length}`;
  if (cachedClient && cachedConfigKey === key) {
    return cachedClient;
  }

  // @libsql/client/web uses pure HTTP/fetch (no native SQLite binaries), ensuring
  // reliable execution on Vercel Serverless Functions, Cloud Run, and local Node.
  cachedClient = createClient({
    url,
    authToken,
  });
  cachedConfigKey = key;
  schemaInitPromise = null;
  return cachedClient;
}

/**
 * Auto-initializes the compact two-table schema in any brand-new Turso barangay
 * database on first connection—zero manual SQL migrations required per barangay.
 */
export async function ensureTursoSchema(): Promise<Client | null> {
  const client = getTursoClient();
  if (!client) return null;

  if (!schemaInitPromise) {
    schemaInitPromise = (async () => {
      await client.batch(
        [
          `CREATE TABLE IF NOT EXISTS bpms_records (
            collection TEXT NOT NULL,
            id TEXT NOT NULL,
            payload TEXT NOT NULL,
            updated_at INTEGER NOT NULL,
            deleted_at INTEGER,
            PRIMARY KEY (collection, id)
          )`,
          `CREATE INDEX IF NOT EXISTS idx_bpms_records_updated_at
            ON bpms_records (updated_at)`,
          `CREATE INDEX IF NOT EXISTS idx_bpms_records_collection
            ON bpms_records (collection)`,
          `CREATE TABLE IF NOT EXISTS bpms_auth_credentials (
            user_id TEXT PRIMARY KEY,
            email TEXT UNIQUE NOT NULL,
            role TEXT NOT NULL,
            password_hash TEXT NOT NULL,
            updated_at INTEGER NOT NULL
          )`,
        ],
        'write'
      );
    })().catch((err) => {
      schemaInitPromise = null;
      throw err;
    });
  }

  await schemaInitPromise;
  return client;
}
