import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export interface LockablePageDefinition {
  key: string;
  label: string;
  path: string;
}

export const LOCKABLE_PAGES: LockablePageDefinition[] = [
  { key: 'studio', label: 'Studio (Live AI)', path: '/studio' },
  { key: 'ai-models', label: 'AI Models', path: '/ai-models' },
  { key: 'memory', label: 'AI Memory', path: '/memory' },
  { key: 'browser', label: 'Browser & Android Agent', path: '/browser' },
  { key: 'mcp', label: 'MCP Server', path: '/mcp' },
  { key: 'cloud-run', label: 'Cloud Run Apps', path: '/cloud-run' },
  { key: 'goodgift-agency', label: 'Goodgift Digital', path: '/goodgift-agency' },
  { key: 'ngozi-lab', label: 'Teacher Ngozi Lab', path: '/ngozi-lab' },
  { key: 'chat', label: 'AI Chat', path: '/chat' },
  { key: 'mini-apps', label: 'Mini Apps', path: '/mini-apps' },
  { key: 'videos', label: 'Video Creator', path: '/videos' },
  { key: 'flyer-ad', label: 'Flyer Ad Studio', path: '/flyer-ad' },
  { key: 'scripts', label: 'AI Scripts', path: '/scripts' },
  { key: 'autopilot', label: 'Autopilot', path: '/autopilot' },
  { key: 'voiceover', label: 'Voiceover', path: '/voiceover' },
  { key: 'bgmusic', label: 'Music HQ', path: '/bgmusic' },
  { key: 'growth', label: 'Growth SEO', path: '/growth' },
  { key: 'tools', label: 'All Tools', path: '/tools' },
  { key: 'developer', label: 'Dev API', path: '/developer' },
  { key: 'profile', label: 'Profile & Settings', path: '/profile' },
  { key: 'contact', label: 'Contact', path: '/contact' }
];

const VALID_PAGE_KEYS = new Map<string, LockablePageDefinition>(
  LOCKABLE_PAGES.map((p) => [p.key, p])
);

interface StoredPasswordHash {
  salt: string;
  hash: string;
  algorithm: 'scrypt';
}

interface StoredPageLockRecord {
  pageKey: string;
  label: string;
  password: StoredPasswordHash;
  version: number;
  lockedAt: string;
  updatedAt: string;
}

interface PageLockStore {
  adminMasterPassword?: StoredPasswordHash;
  adminConfiguredAt?: string;
  locks: Record<string, StoredPageLockRecord>;
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STORE_FILE = path.resolve(DATA_DIR, 'page-locks.json');

// Session signing key from env with ephemeral in-memory CSPRNG fallback
const SIGNING_SECRET = (() => {
  const fromEnv = String(process.env.PAGE_LOCK_SECRET || '').trim();
  if (fromEnv.length >= 16) {
    return crypto.createHash('sha256').update(fromEnv).digest();
  }
  return crypto.randomBytes(32);
})();

const TOKEN_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours (in-memory only on client)
const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000; // 5 minutes
const RATE_LIMIT_MAX_FAILURES = 8;

const failedAttempts = new Map<string, number[]>();

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  }
}

function readStore(): PageLockStore {
  try {
    ensureDataDir();
    if (!fs.existsSync(STORE_FILE)) {
      return { locks: {} };
    }
    const raw = fs.readFileSync(STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PageLockStore>;
    return {
      adminMasterPassword: parsed.adminMasterPassword,
      adminConfiguredAt: parsed.adminConfiguredAt,
      locks: parsed.locks && typeof parsed.locks === 'object' ? parsed.locks : {}
    };
  } catch {
    return { locks: {} };
  }
}

function writeStore(store: PageLockStore): void {
  ensureDataDir();
  const tmpFile = `${STORE_FILE}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(store, null, 2), { encoding: 'utf8', mode: 0o600 });
  fs.renameSync(tmpFile, STORE_FILE);
  try {
    fs.chmodSync(STORE_FILE, 0o600);
  } catch {}
}

function hashPassword(password: string): StoredPasswordHash {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash: derived, algorithm: 'scrypt' };
}

function verifyPasswordHash(password: string, stored?: StoredPasswordHash): boolean {
  if (!stored || stored.algorithm !== 'scrypt' || !stored.salt || !stored.hash) {
    return false;
  }
  try {
    const derivedBuf = crypto.scryptSync(password, stored.salt, 64);
    const storedBuf = Buffer.from(stored.hash, 'hex');
    if (derivedBuf.length !== storedBuf.length) return false;
    return crypto.timingSafeEqual(derivedBuf, storedBuf);
  } catch {
    return false;
  }
}

function timingSafeStringEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function getEnvAdminPasscode(): string {
  return String(process.env.ADMIN_PAGE_LOCK_KEY || '').trim();
}

function verifyAdminPasswordAgainstStore(password: string, store: PageLockStore): boolean {
  const envKey = getEnvAdminPasscode();
  if (envKey) {
    return timingSafeStringEqual(password, envKey);
  }
  return verifyPasswordHash(password, store.adminMasterPassword);
}

function normalizePageKey(raw: unknown): string {
  const key = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^\/+|\/+$/g, '');
  if (key === 'more') return 'tools';
  return key;
}

function validatePasswordInput(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'Password is required.' };
  }
  const value = raw;
  if (value.length < 4) {
    return { ok: false, error: 'Password must be at least 4 characters.' };
  }
  if (value.length > 128) {
    return { ok: false, error: 'Password must be 128 characters or fewer.' };
  }
  return { ok: true, value };
}

function checkRateLimit(bucket: string): { allowed: boolean; retryAfterSec?: number } {
  const now = Date.now();
  const list = (failedAttempts.get(bucket) || []).filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  failedAttempts.set(bucket, list);
  if (list.length >= RATE_LIMIT_MAX_FAILURES) {
    const oldest = list[0];
    const retryAfterSec = Math.max(1, Math.ceil((RATE_LIMIT_WINDOW_MS - (now - oldest)) / 1000));
    return { allowed: false, retryAfterSec };
  }
  return { allowed: true };
}

function recordFailure(bucket: string): void {
  const now = Date.now();
  const list = (failedAttempts.get(bucket) || []).filter((ts) => now - ts < RATE_LIMIT_WINDOW_MS);
  list.push(now);
  failedAttempts.set(bucket, list);
}

function clearFailures(bucket: string): void {
  failedAttempts.delete(bucket);
}

interface SignedTokenPayload {
  kind: 'admin' | 'page';
  pageKey?: string;
  version?: number;
  iat: number;
  exp: number;
}

function signToken(payload: SignedTokenPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', SIGNING_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function decodeAndVerifyToken(token: unknown): SignedTokenPayload | null {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  const parts = token.trim().split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto.createHmac('sha256', SIGNING_SECRET).update(encoded).digest('base64url');
  if (!timingSafeStringEqual(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SignedTokenPayload;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function getPublicLockStatus() {
  const store = readStore();
  const envConfigured = Boolean(getEnvAdminPasscode());
  const locks = Object.values(store.locks)
    .map((entry) => ({
      pageKey: entry.pageKey,
      label: entry.label,
      version: entry.version,
      lockedAt: entry.lockedAt,
      updatedAt: entry.updatedAt
    }))
    .sort((a, b) => a.label.localeCompare(b.label));

  return {
    adminConfigured: envConfigured || Boolean(store.adminMasterPassword),
    adminConfiguredViaEnv: envConfigured,
    locks,
    lockablePages: LOCKABLE_PAGES
  };
}

export function setupInitialAdminPassword(passwordRaw: unknown, clientIp: string) {
  const bucket = `${clientIp}:setup_admin`;
  const rl = checkRateLimit(bucket);
  if (!rl.allowed) {
    return { status: 429, body: { ok: false, error: `Too many attempts. Try again in ${rl.retryAfterSec}s.` } };
  }
  const store = readStore();
  if (getEnvAdminPasscode()) {
    return { status: 409, body: { ok: false, error: 'Admin password is managed by server environment configuration.' } };
  }
  if (store.adminMasterPassword) {
    return { status: 409, body: { ok: false, error: 'Admin master password is already configured.' } };
  }
  const validated = validatePasswordInput(passwordRaw);
  if ('error' in validated) {
    recordFailure(bucket);
    return { status: 400, body: { ok: false, error: validated.error } };
  }
  store.adminMasterPassword = hashPassword(validated.value);
  store.adminConfiguredAt = new Date().toISOString();
  writeStore(store);
  clearFailures(bucket);

  const now = Date.now();
  const exp = now + TOKEN_TTL_MS;
  const adminToken = signToken({ kind: 'admin', iat: now, exp });
  return {
    status: 201,
    body: { ok: true, adminToken, expiresAt: exp }
  };
}

export function loginAdmin(passwordRaw: unknown, clientIp: string) {
  const bucket = `${clientIp}:admin_login`;
  const rl = checkRateLimit(bucket);
  if (!rl.allowed) {
    return { status: 429, body: { ok: false, error: `Too many failed attempts. Try again in ${rl.retryAfterSec}s.` } };
  }
  const store = readStore();
  if (!getEnvAdminPasscode() && !store.adminMasterPassword) {
    return { status: 400, body: { ok: false, error: 'Admin password has not been set up yet.' } };
  }
  if (typeof passwordRaw !== 'string' || !passwordRaw) {
    recordFailure(bucket);
    return { status: 400, body: { ok: false, error: 'Enter the admin master password.' } };
  }
  if (!verifyAdminPasswordAgainstStore(passwordRaw, store)) {
    recordFailure(bucket);
    return { status: 401, body: { ok: false, error: 'Incorrect admin master password.' } };
  }
  clearFailures(bucket);
  const now = Date.now();
  const exp = now + TOKEN_TTL_MS;
  const adminToken = signToken({ kind: 'admin', iat: now, exp });
  return {
    status: 200,
    body: { ok: true, adminToken, expiresAt: exp }
  };
}

export function verifyAdminBearerToken(authHeader: string): boolean {
  const bearer = /^Bearer\s+/i.test(authHeader) ? authHeader.replace(/^Bearer\s+/i, '').trim() : '';
  const payload = decodeAndVerifyToken(bearer);
  return Boolean(payload && payload.kind === 'admin');
}

export function lockPage(params: {
  pageKeyRaw: unknown;
  passwordRaw: unknown;
  currentPasswordRaw?: unknown;
  authHeader: string;
  clientIp: string;
}) {
  if (!verifyAdminBearerToken(params.authHeader)) {
    return { status: 401, body: { ok: false, error: 'Admin sign-in is required to lock pages.' } };
  }
  const pageKey = normalizePageKey(params.pageKeyRaw);
  const pageDef = VALID_PAGE_KEYS.get(pageKey);
  if (!pageDef) {
    return { status: 400, body: { ok: false, error: 'Unknown page selected.' } };
  }
  const validated = validatePasswordInput(params.passwordRaw);
  if ('error' in validated) {
    return { status: 400, body: { ok: false, error: validated.error } };
  }

  const store = readStore();
  const existing = store.locks[pageKey];
  if (existing) {
    const bucket = `${params.clientIp}:update_lock:${pageKey}`;
    const rl = checkRateLimit(bucket);
    if (!rl.allowed) {
      return { status: 429, body: { ok: false, error: `Too many failed attempts. Try again in ${rl.retryAfterSec}s.` } };
    }
    if (typeof params.currentPasswordRaw !== 'string' || !verifyPasswordHash(params.currentPasswordRaw, existing.password)) {
      recordFailure(bucket);
      return {
        status: 403,
        body: { ok: false, error: 'Enter the exact current lock password to change this lock.' }
      };
    }
    clearFailures(bucket);
  }

  const nowIso = new Date().toISOString();
  const nextVersion = existing ? existing.version + 1 : 1;
  store.locks[pageKey] = {
    pageKey,
    label: pageDef.label,
    password: hashPassword(validated.value),
    version: nextVersion,
    lockedAt: existing?.lockedAt || nowIso,
    updatedAt: nowIso
  };
  writeStore(store);

  return {
    status: 200,
    body: {
      ok: true,
      lock: {
        pageKey,
        label: pageDef.label,
        version: nextVersion,
        lockedAt: store.locks[pageKey].lockedAt,
        updatedAt: nowIso
      }
    }
  };
}

export function unlockPage(params: { pageKeyRaw: unknown; passwordRaw: unknown; clientIp: string }) {
  const pageKey = normalizePageKey(params.pageKeyRaw);
  const store = readStore();
  const entry = store.locks[pageKey];
  if (!entry) {
    return { status: 200, body: { ok: true, unlocked: true, locked: false, pageKey } };
  }
  const bucket = `${params.clientIp}:unlock:${pageKey}`;
  const rl = checkRateLimit(bucket);
  if (!rl.allowed) {
    return { status: 429, body: { ok: false, error: `Too many wrong passwords. Try again in ${rl.retryAfterSec}s.` } };
  }
  if (typeof params.passwordRaw !== 'string' || !params.passwordRaw) {
    recordFailure(bucket);
    return { status: 400, body: { ok: false, error: 'Please enter the page password.' } };
  }
  if (!verifyPasswordHash(params.passwordRaw, entry.password)) {
    recordFailure(bucket);
    return { status: 401, body: { ok: false, error: 'Incorrect password for this page.' } };
  }
  clearFailures(bucket);
  const now = Date.now();
  const exp = now + TOKEN_TTL_MS;
  const unlockToken = signToken({ kind: 'page', pageKey, version: entry.version, iat: now, exp });
  return {
    status: 200,
    body: { ok: true, unlocked: true, locked: true, pageKey, version: entry.version, unlockToken, expiresAt: exp }
  };
}

export function removePageLock(params: { pageKeyRaw: unknown; passwordRaw: unknown; clientIp: string }) {
  const pageKey = normalizePageKey(params.pageKeyRaw);
  const store = readStore();
  const entry = store.locks[pageKey];
  if (!entry) {
    return { status: 404, body: { ok: false, error: 'This page is not locked.' } };
  }
  const bucket = `${params.clientIp}:remove:${pageKey}`;
  const rl = checkRateLimit(bucket);
  if (!rl.allowed) {
    return { status: 429, body: { ok: false, error: `Too many wrong passwords. Try again in ${rl.retryAfterSec}s.` } };
  }
  if (typeof params.passwordRaw !== 'string' || !params.passwordRaw) {
    recordFailure(bucket);
    return { status: 400, body: { ok: false, error: 'Enter the exact password to remove this lock.' } };
  }
  if (!verifyPasswordHash(params.passwordRaw, entry.password)) {
    recordFailure(bucket);
    return { status: 401, body: { ok: false, error: 'Incorrect password. Lock was not removed.' } };
  }
  clearFailures(bucket);
  delete store.locks[pageKey];
  writeStore(store);
  return {
    status: 200,
    body: { ok: true, removed: true, pageKey }
  };
}

export function verifyPageUnlockToken(pageKeyRaw: unknown, token: unknown): boolean {
  const pageKey = normalizePageKey(pageKeyRaw);
  const store = readStore();
  const entry = store.locks[pageKey];
  if (!entry) return true;
  const payload = decodeAndVerifyToken(token);
  if (!payload || payload.kind !== 'page') return false;
  return payload.pageKey === pageKey && payload.version === entry.version;
}
