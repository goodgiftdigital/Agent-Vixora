import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  LockOpen,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X
} from 'lucide-react';

export interface PublicPageLock {
  pageKey: string;
  label: string;
  version: number;
  lockedAt: string;
  updatedAt: string;
}

export interface LockablePageOption {
  key: string;
  label: string;
  path: string;
}

export interface PageLockStatusState {
  loading: boolean;
  adminConfigured: boolean;
  adminConfiguredViaEnv: boolean;
  locks: PublicPageLock[];
  lockablePages: LockablePageOption[];
}

export interface PageLockController {
  status: PageLockStatusState;
  adminToken: string | null;
  unlockTokens: Record<string, { token: string; version: number; expiresAt: number }>;
  refreshStatus: () => Promise<void>;
  setAdminToken: (token: string | null) => void;
  setPageUnlockToken: (pageKey: string, token: string, version: number, expiresAt: number) => void;
  relockPage: (pageKey: string) => void;
  relockAll: () => void;
  isPageUnlocked: (pageKey: string) => boolean;
  getLockForPage: (pageKey: string) => PublicPageLock | null;
}

const DEFAULT_STATUS: PageLockStatusState = {
  loading: true,
  adminConfigured: true,
  adminConfiguredViaEnv: false,
  locks: [],
  lockablePages: []
};

function normalizeClientPageKey(raw: string): string {
  const cleaned = String(raw || '').trim().toLowerCase().replace(/^\/+|\/+$/g, '');
  if (cleaned === 'more') return 'tools';
  return cleaned;
}

/**
 * Manages page lock state strictly in React memory.
 * No passwords, hashes, or unlock tokens are ever stored in localStorage or sessionStorage.
 */
export function usePageLocks(): PageLockController {
  const [status, setStatus] = useState<PageLockStatusState>(DEFAULT_STATUS);
  const [adminToken, setAdminTokenState] = useState<string | null>(null);
  const [unlockTokens, setUnlockTokens] = useState<
    Record<string, { token: string; version: number; expiresAt: number }>
  >({});

  const refreshStatus = useCallback(async () => {
    try {
      const headers: Record<string, string> = {};
      if (adminToken) {
        headers.Authorization = `Bearer ${adminToken}`;
      }
      const res = await fetch('/api/page-locks/status', {
        cache: 'no-store',
        headers
      });
      if (!res.ok) throw new Error('Failed to fetch lock status');
      const data = await res.json();
      setStatus({
        loading: false,
        adminConfigured: Boolean(data.adminConfigured),
        adminConfiguredViaEnv: Boolean(data.adminConfiguredViaEnv),
        locks: Array.isArray(data.locks) ? data.locks : [],
        lockablePages: Array.isArray(data.lockablePages) ? data.lockablePages : []
      });
      if (adminToken && data.isAdminAuthenticated === false) {
        setAdminTokenState(null);
      }
    } catch {
      setStatus((prev) => ({ ...prev, loading: false }));
    }
  }, [adminToken]);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  const setAdminToken = useCallback((token: string | null) => {
    setAdminTokenState(token);
  }, []);

  const setPageUnlockToken = useCallback(
    (pageKey: string, token: string, version: number, expiresAt: number) => {
      const key = normalizeClientPageKey(pageKey);
      setUnlockTokens((prev) => ({
        ...prev,
        [key]: { token, version, expiresAt }
      }));
    },
    []
  );

  const relockPage = useCallback((pageKey: string) => {
    const key = normalizeClientPageKey(pageKey);
    setUnlockTokens((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }, []);

  const relockAll = useCallback(() => {
    setUnlockTokens({});
    setAdminTokenState(null);
  }, []);

  const getLockForPage = useCallback(
    (pageKey: string): PublicPageLock | null => {
      const key = normalizeClientPageKey(pageKey);
      return status.locks.find((l) => l.pageKey === key) || null;
    },
    [status.locks]
  );

  const isPageUnlocked = useCallback(
    (pageKey: string): boolean => {
      const key = normalizeClientPageKey(pageKey);
      const lock = status.locks.find((l) => l.pageKey === key);
      if (!lock) return true;
      const held = unlockTokens[key];
      if (!held) return false;
      return held.version === lock.version && held.expiresAt > Date.now();
    },
    [status.locks, unlockTokens]
  );

  return {
    status,
    adminToken,
    unlockTokens,
    refreshStatus,
    setAdminToken,
    setPageUnlockToken,
    relockPage,
    relockAll,
    isPageUnlocked,
    getLockForPage
  };
}

interface PageLockGuardProps {
  pageKey: string;
  controller: PageLockController;
  themeMode: 'light' | 'dark';
  onGoHome: () => void;
  children: React.ReactNode;
}

export const PageLockGuard: React.FC<PageLockGuardProps> = ({
  pageKey,
  controller,
  themeMode,
  onGoHome,
  children
}) => {
  const isLight = themeMode === 'light';
  const normalizedKey = normalizeClientPageKey(pageKey);
  const lock = controller.getLockForPage(normalizedKey);
  const unlocked = controller.isPageUnlocked(normalizedKey);

  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [mode, setMode] = useState<'unlock' | 'remove'>('unlock');

  // Clear entered password whenever the active page or lock changes
  useEffect(() => {
    setPassword('');
    setShowPw(false);
    setError(null);
    setNotice(null);
    setMode('unlock');
  }, [normalizedKey, lock?.version]);

  if (!lock || unlocked) {
    return (
      <>
        {lock && unlocked && (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-emerald-500">
              <LockOpen className="w-3.5 h-3.5" />
              <span>Unlocked for this session: {lock.label}</span>
            </span>
            <button
              type="button"
              onClick={() => controller.relockPage(normalizedKey)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-500/30 text-[11px] font-bold text-emerald-500 hover:bg-emerald-500/15 cursor-pointer"
            >
              <Lock className="w-3 h-3" />
              Lock Now
            </button>
          </div>
        )}
        {children}
      </>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password) {
      setError('Enter the password to continue.');
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const endpoint = mode === 'remove' ? '/api/page-locks/remove' : '/api/page-locks/unlock';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ pageKey: normalizedKey, password })
      });
      const data = await res.json().catch(() => ({}));
      setPassword('');
      if (!res.ok || !data.ok) {
        setError(data.error || 'Incorrect password.');
        return;
      }
      if (mode === 'remove') {
        setNotice('Lock removed.');
        await controller.refreshStatus();
      } else if (data.unlockToken) {
        controller.setPageUnlockToken(normalizedKey, data.unlockToken, data.version, data.expiresAt);
      }
    } catch {
      setPassword('');
      setError('Unable to verify password right now. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="w-full py-10 px-2 flex items-center justify-center animate-rise">
      <div
        className={`w-full max-w-md rounded-2xl border p-6 shadow-2xl space-y-5 ${
          isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900/95 border-white/10 text-white'
        }`}
      >
        <div className="flex flex-col items-center text-center space-y-2.5">
          <div className="w-14 h-14 rounded-2xl bg-[#E67E22]/15 border border-[#E67E22]/35 flex items-center justify-center text-[#E67E22]">
            <Lock className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-black tracking-tight">{lock.label} is Locked</h2>
          <p className={`text-xs leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
            {mode === 'remove'
              ? 'Enter the exact password for this page to permanently remove its lock.'
              : 'An admin locked this page. Enter the password to unlock and open it for this session.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3" autoComplete="off">
          <div className="relative">
            <input
              type={showPw ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'remove' ? 'Exact lock password to remove...' : 'Enter page password...'}
              autoComplete="new-password"
              className={`w-full px-3.5 py-2.5 pr-10 rounded-xl border text-sm outline-none ${
                isLight
                  ? 'bg-slate-50 border-slate-300 text-slate-900 focus:border-[#E67E22]'
                  : 'bg-slate-950 border-white/15 text-white focus:border-[#E67E22]'
              }`}
            />
            <button
              type="button"
              onClick={() => setShowPw((v) => !v)}
              aria-label={showPw ? 'Hide password' : 'Show password'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#E67E22] cursor-pointer"
            >
              {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          {error && (
            <p className="text-xs font-semibold text-red-500 bg-red-500/10 border border-red-500/25 rounded-lg px-3 py-2">
              {error}
            </p>
          )}
          {notice && (
            <p className="text-xs font-semibold text-emerald-500 bg-emerald-500/10 border border-emerald-500/25 rounded-lg px-3 py-2">
              {notice}
            </p>
          )}

          <button
            type="submit"
            disabled={busy || !password}
            className={`w-full py-2.5 rounded-xl text-xs font-black uppercase tracking-wider text-white cursor-pointer disabled:opacity-50 transition-colors ${
              mode === 'remove'
                ? 'bg-red-600 hover:bg-red-500'
                : 'bg-[#E67E22] hover:bg-[#cf6d17]'
            }`}
          >
            {busy
              ? 'Verifying on server...'
              : mode === 'remove'
                ? 'Verify & Remove Lock'
                : 'Unlock Page'}
          </button>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10 text-[11px]">
          <button
            type="button"
            onClick={() => {
              setMode((m) => (m === 'unlock' ? 'remove' : 'unlock'));
              setPassword('');
              setError(null);
            }}
            className="font-semibold text-[#E67E22] hover:underline cursor-pointer"
          >
            {mode === 'unlock' ? 'Remove lock instead' : 'Back to unlock'}
          </button>
          {normalizedKey !== 'studio' && (
            <button
              type="button"
              onClick={onGoHome}
              className={`font-semibold hover:underline cursor-pointer ${
                isLight ? 'text-slate-600' : 'text-slate-400'
              }`}
            >
              Back to Studio
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

interface AdminPageLocksPanelProps {
  controller: PageLockController;
  themeMode: 'light' | 'dark';
  onClose?: () => void;
}

export const AdminPageLocksPanel: React.FC<AdminPageLocksPanelProps> = ({
  controller,
  themeMode,
  onClose
}) => {
  const isLight = themeMode === 'light';
  const { status, adminToken } = controller;

  const [adminPassword, setAdminPassword] = useState('');
  const [adminConfirm, setAdminConfirm] = useState('');
  const [showAdminPw, setShowAdminPw] = useState(false);
  const [adminBusy, setAdminBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [selectedPageKey, setSelectedPageKey] = useState<string>('developer');
  const [pagePassword, setPagePassword] = useState('');
  const [currentLockPassword, setCurrentLockPassword] = useState('');
  const [removeTargetKey, setRemoveTargetKey] = useState<string | null>(null);
  const [removePassword, setRemovePassword] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  const cardBg = isLight
    ? 'bg-white border-slate-200 text-slate-900'
    : 'bg-slate-900 border-white/10 text-white';
  const subBg = isLight
    ? 'bg-slate-50 border-slate-200 text-slate-800'
    : 'bg-slate-950/70 border-white/10 text-slate-100';
  const inputCls = isLight
    ? 'bg-white border-slate-300 text-slate-900 focus:border-[#E67E22]'
    : 'bg-slate-950 border-white/15 text-white focus:border-[#E67E22]';
  const mutedCls = isLight ? 'text-slate-600' : 'text-slate-400';

  const handleSetupAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (adminPassword.length < 4) {
      setFeedback({ type: 'err', text: 'Admin password must be at least 4 characters.' });
      return;
    }
    if (adminPassword !== adminConfirm) {
      setFeedback({ type: 'err', text: 'Passwords do not match.' });
      return;
    }
    setAdminBusy(true);
    try {
      const res = await fetch('/api/page-locks/setup-admin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ password: adminPassword })
      });
      const data = await res.json().catch(() => ({}));
      setAdminPassword('');
      setAdminConfirm('');
      if (!res.ok || !data.ok || !data.adminToken) {
        setFeedback({ type: 'err', text: data.error || 'Could not save admin password.' });
        return;
      }
      controller.setAdminToken(data.adminToken);
      setFeedback({ type: 'ok', text: 'Admin master password saved securely on the server.' });
      await controller.refreshStatus();
    } catch {
      setFeedback({ type: 'err', text: 'Network error while saving admin password.' });
    } finally {
      setAdminBusy(false);
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!adminPassword) return;
    setAdminBusy(true);
    try {
      const res = await fetch('/api/page-locks/admin-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ password: adminPassword })
      });
      const data = await res.json().catch(() => ({}));
      setAdminPassword('');
      if (!res.ok || !data.ok || !data.adminToken) {
        setFeedback({ type: 'err', text: data.error || 'Incorrect admin password.' });
        return;
      }
      controller.setAdminToken(data.adminToken);
      setFeedback({ type: 'ok', text: 'Admin controls unlocked for this session.' });
    } catch {
      setFeedback({ type: 'err', text: 'Unable to verify admin password right now.' });
    } finally {
      setAdminBusy(false);
    }
  };

  const handleLockPage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setFeedback(null);
    if (pagePassword.length < 4) {
      setFeedback({ type: 'err', text: 'Page lock password must be at least 4 characters.' });
      return;
    }
    const existing = controller.getLockForPage(selectedPageKey);
    if (existing && !currentLockPassword) {
      setFeedback({ type: 'err', text: 'Enter the exact current password to update this lock.' });
      return;
    }
    setActionBusy(true);
    try {
      const res = await fetch('/api/page-locks/lock', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`
        },
        cache: 'no-store',
        body: JSON.stringify({
          pageKey: selectedPageKey,
          password: pagePassword,
          currentPassword: existing ? currentLockPassword : undefined
        })
      });
      const data = await res.json().catch(() => ({}));
      setPagePassword('');
      setCurrentLockPassword('');
      if (!res.ok || !data.ok) {
        setFeedback({ type: 'err', text: data.error || 'Could not lock this page.' });
        return;
      }
      controller.relockPage(selectedPageKey);
      setFeedback({
        type: 'ok',
        text: `${data.lock?.label || selectedPageKey} is now password-protected.`
      });
      await controller.refreshStatus();
    } catch {
      setFeedback({ type: 'err', text: 'Network error while locking page.' });
    } finally {
      setActionBusy(false);
    }
  };

  const handleRemoveLock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!removeTargetKey) return;
    setFeedback(null);
    if (!removePassword) {
      setFeedback({ type: 'err', text: 'Enter the exact password to remove this lock.' });
      return;
    }
    setActionBusy(true);
    try {
      const res = await fetch('/api/page-locks/remove', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ pageKey: removeTargetKey, password: removePassword })
      });
      const data = await res.json().catch(() => ({}));
      setRemovePassword('');
      if (!res.ok || !data.ok) {
        setFeedback({ type: 'err', text: data.error || 'Incorrect password. Lock was not removed.' });
        return;
      }
      setFeedback({ type: 'ok', text: 'Page lock removed.' });
      setRemoveTargetKey(null);
      await controller.refreshStatus();
    } catch {
      setFeedback({ type: 'err', text: 'Network error while removing lock.' });
    } finally {
      setActionBusy(false);
    }
  };

  const selectedIsAlreadyLocked = Boolean(controller.getLockForPage(selectedPageKey));

  return (
    <div className={`rounded-2xl p-4 sm:p-5 border space-y-4 shadow-xl ${cardBg}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#E67E22]/15 border border-[#E67E22]/30 flex items-center justify-center text-[#E67E22] shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-black uppercase tracking-tight flex items-center gap-2">
              Admin Page Locks
              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-[#E67E22]/15 text-[#E67E22] border border-[#E67E22]/30">
                {status.locks.length} Locked
              </span>
            </h3>
            <p className={`text-[11px] leading-snug mt-0.5 ${mutedCls}`}>
              Lock any page with its own password. Passwords are hashed and verified strictly on the server — never stored in the browser or DevTools.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => void controller.refreshStatus()}
            title="Refresh page locks"
            className={`p-1.5 rounded-lg border cursor-pointer ${subBg}`}
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Page Locks"
              className={`p-1.5 rounded-lg border cursor-pointer ${subBg}`}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <div
          className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500'
              : 'bg-red-500/10 border-red-500/30 text-red-500'
          }`}
        >
          {feedback.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <Lock className="w-4 h-4 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {!status.loading && !adminToken && (
        <form
          onSubmit={status.adminConfigured ? handleAdminLogin : handleSetupAdmin}
          autoComplete="off"
          className={`p-4 rounded-xl border space-y-3 ${subBg}`}
        >
          <div className="space-y-1">
            <p className="text-xs font-bold flex items-center gap-1.5 text-[#E67E22]">
              <KeyRound className="w-3.5 h-3.5" />
              {status.adminConfigured
                ? 'Admin Sign-In Required'
                : 'First-Run Setup: Create Admin Master Password'}
            </p>
            <p className={`text-[11px] ${mutedCls}`}>
              {status.adminConfigured
                ? 'Enter the admin master password to lock pages or change lock settings.'
                : 'No admin password is set yet. Create one now (or set ADMIN_PAGE_LOCK_KEY in Settings → Secrets). Once claimed, setup locks itself permanently.'}
            </p>
          </div>
          <div className="relative">
            <input
              type={showAdminPw ? 'text' : 'password'}
              value={adminPassword}
              onChange={(e) => setAdminPassword(e.target.value)}
              placeholder={status.adminConfigured ? 'Enter admin master password...' : 'New admin password (min 4 chars)'}
              autoComplete="new-password"
              className={`w-full px-3 py-2 pr-9 rounded-xl border text-xs outline-none ${inputCls}`}
            />
            <button
              type="button"
              onClick={() => setShowAdminPw((v) => !v)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 cursor-pointer"
            >
              {showAdminPw ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            </button>
          </div>
          {!status.adminConfigured && (
            <input
              type={showAdminPw ? 'text' : 'password'}
              value={adminConfirm}
              onChange={(e) => setAdminConfirm(e.target.value)}
              placeholder="Confirm admin master password"
              autoComplete="new-password"
              className={`w-full px-3 py-2 rounded-xl border text-xs outline-none ${inputCls}`}
            />
          )}
          <button
            type="submit"
            disabled={adminBusy || !adminPassword || (!status.adminConfigured && !adminConfirm)}
            className="w-full py-2 rounded-xl bg-[#E67E22] hover:bg-[#cf6d17] text-white text-xs font-black uppercase tracking-wider cursor-pointer disabled:opacity-50"
          >
            {adminBusy
              ? 'Verifying...'
              : status.adminConfigured
                ? 'Unlock Admin Controls'
                : 'Claim Admin Password'}
          </button>
        </form>
      )}

      {adminToken && (
        <div className="space-y-4">
          <form onSubmit={handleLockPage} autoComplete="off" className={`p-4 rounded-xl border space-y-3 ${subBg}`}>
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-[#E67E22] flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5" />
                {selectedIsAlreadyLocked ? 'Update Page Lock Password' : 'Lock Any Page'}
              </span>
              <button
                type="button"
                onClick={() => controller.relockAll()}
                className="text-[10px] font-bold uppercase text-red-500 hover:underline cursor-pointer"
              >
                Re-Lock Everything
              </button>
            </div>

            <select
              value={selectedPageKey}
              onChange={(e) => {
                setSelectedPageKey(e.target.value);
                setCurrentLockPassword('');
                setPagePassword('');
              }}
              className={`w-full px-3 py-2 rounded-xl border text-xs outline-none ${inputCls}`}
            >
              {status.lockablePages.map((p) => {
                const locked = status.locks.some((l) => l.pageKey === p.key);
                return (
                  <option key={p.key} value={p.key}>
                    {p.label} ({p.path}){locked ? ' — Locked' : ''}
                  </option>
                );
              })}
            </select>

            {selectedIsAlreadyLocked && (
              <input
                type="password"
                value={currentLockPassword}
                onChange={(e) => setCurrentLockPassword(e.target.value)}
                placeholder="Exact current lock password (required to change)"
                autoComplete="new-password"
                className={`w-full px-3 py-2 rounded-xl border text-xs outline-none ${inputCls}`}
              />
            )}

            <input
              type="password"
              value={pagePassword}
              onChange={(e) => setPagePassword(e.target.value)}
              placeholder="Set password for this page (min 4 chars)"
              autoComplete="new-password"
              className={`w-full px-3 py-2 rounded-xl border text-xs outline-none ${inputCls}`}
            />

            <button
              type="submit"
              disabled={actionBusy || pagePassword.length < 4 || (selectedIsAlreadyLocked && !currentLockPassword)}
              className="w-full py-2 rounded-xl bg-[#E67E22] hover:bg-[#cf6d17] text-white text-xs font-black uppercase tracking-wider cursor-pointer disabled:opacity-50"
            >
              {actionBusy ? 'Saving...' : selectedIsAlreadyLocked ? 'Update Lock Password' : 'Lock Selected Page'}
            </button>
          </form>
        </div>
      )}

      {/* Active Locked Pages List (removing any lock always requires its exact password) */}
      <div className="space-y-2">
        <p className={`text-[10px] font-black uppercase tracking-wider ${mutedCls}`}>
          Locked Pages ({status.locks.length})
        </p>
        {status.locks.length === 0 ? (
          <div className={`p-3 rounded-xl border text-xs ${subBg} ${mutedCls}`}>
            No pages are currently locked.
          </div>
        ) : (
          <div className="space-y-2">
            {status.locks.map((entry) => {
              const isRemovingThis = removeTargetKey === entry.pageKey;
              return (
                <div key={entry.pageKey} className={`p-3 rounded-xl border space-y-2 ${subBg}`}>
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-[#E67E22] shrink-0" />
                        <span className="truncate">{entry.label}</span>
                      </p>
                      <p className={`text-[10px] font-mono ${mutedCls}`}>/{entry.pageKey}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setRemoveTargetKey(isRemovingThis ? null : entry.pageKey);
                        setRemovePassword('');
                        setFeedback(null);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-500/35 text-[10px] font-bold text-red-500 hover:bg-red-500/10 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3 h-3" />
                      {isRemovingThis ? 'Cancel' : 'Remove Lock'}
                    </button>
                  </div>

                  {isRemovingThis && (
                    <form onSubmit={handleRemoveLock} autoComplete="off" className="flex flex-col sm:flex-row gap-2 pt-1">
                      <input
                        type="password"
                        value={removePassword}
                        onChange={(e) => setRemovePassword(e.target.value)}
                        placeholder="Enter exact password to remove lock..."
                        autoComplete="new-password"
                        className={`flex-1 px-3 py-1.5 rounded-lg border text-xs outline-none ${inputCls}`}
                      />
                      <button
                        type="submit"
                        disabled={actionBusy || !removePassword}
                        className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                      >
                        Verify &amp; Remove
                      </button>
                    </form>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
