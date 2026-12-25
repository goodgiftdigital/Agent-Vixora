import React, { useEffect, useMemo, useRef, useState } from 'react';
import { VixoraMiniAppItem } from '../services/vixoraAgentTools';

export interface MiniAppsStudioProps {
  miniApps: VixoraMiniAppItem[];
  selectedMiniAppId: string | null;
  onSelectMiniApp: (id: string | null) => void;
  onSaveMiniApp: (app: VixoraMiniAppItem) => void;
  onDeleteMiniApp: (id: string) => void;
  onOpenChatBuilder?: () => void;
  themeMode?: 'light' | 'dark';
}

interface MiniAppConsoleEntry {
  id: string;
  level: 'log' | 'info' | 'warn' | 'error';
  message: string;
  timestamp: string;
}

type RunnerViewMode = 'app' | 'code' | 'console';
type DeviceFrame = 'desktop' | 'tablet' | 'mobile';

const MINI_APP_CATEGORIES: Array<{ id: string; label: string }> = [
  { id: 'all', label: 'All Apps' },
  { id: 'creator', label: 'Creator' },
  { id: 'productivity', label: 'Productivity' },
  { id: 'finance', label: 'Finance' },
  { id: 'utility', label: 'Utility' },
  { id: 'analytics', label: 'Analytics' },
  { id: 'game', label: 'Games' },
];

const STARTER_IDEAS = [
  {
    name: 'Creator Sponsorship Calculator',
    category: 'finance',
    prompt: 'Build a sponsorship rate, CPM, and YouTube AdSense profit calculator with currency switcher, brand deal tiered pricing breakdown, and copyable rate card export.',
  },
  {
    name: 'Content Sprint & Habit Tracker',
    category: 'productivity',
    prompt: 'Build a daily creator upload habit & streak tracker with customizable goals, weekly completion grid, progress bars, and server-synced persistence.',
  },
  {
    name: 'Client Invoice & Quote Generator',
    category: 'finance',
    prompt: 'Build a clean invoice and client project quote builder with line items, tax/discount calculation, invoice number generator, and printable HTML/CSV export.',
  },
  {
    name: 'Thumbnail Hook & Title Tester',
    category: 'creator',
    prompt: 'Build a YouTube & TikTok hook readability and title length checker with character count meter, power-word highlighter, and side-by-side A/B comparison saved on the server.',
  },
];

function buildMiniAppRunnerHtml(html: string, appId: string, initialState: Record<string, string>): string {
  const safeInitialJson = JSON.stringify(initialState).replace(/<\/script/gi, '<\\/script');
  const bridgeScript = `
<script data-vixora-miniapp-bridge="true">
(function() {
  if (window.__vixoraMiniAppBridgeInstalled) return;
  window.__vixoraMiniAppBridgeInstalled = true;
  var APP_ID = ${JSON.stringify(appId)};
  var initialData = ${safeInitialJson};
  var store = Object.create(null);
  try {
    Object.keys(initialData || {}).forEach(function(k) {
      store[k] = String(initialData[k]);
    });
  } catch (_) {}

  function syncStorageToHost() {
    try {
      var snapshot = {};
      Object.keys(store).forEach(function(k) { snapshot[k] = store[k]; });
      window.parent.postMessage({
        source: 'vixora-miniapp-storage',
        appId: APP_ID,
        data: snapshot
      }, '*');
    } catch (_) {}
  }

  var memStorage = {
    getItem: function(k) {
      var key = String(k);
      return Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null;
    },
    setItem: function(k, v) {
      store[String(k)] = String(v);
      syncStorageToHost();
    },
    removeItem: function(k) {
      delete store[String(k)];
      syncStorageToHost();
    },
    clear: function() {
      store = Object.create(null);
      syncStorageToHost();
    },
    key: function(i) { return Object.keys(store)[i] || null; },
    get length() { return Object.keys(store).length; }
  };

  try { Object.defineProperty(window, 'localStorage', { value: memStorage, configurable: true }); } catch (_) {}
  try { Object.defineProperty(window, 'sessionStorage', { value: memStorage, configurable: true }); } catch (_) {}

  try {
    if (window.history) {
      var origPush = window.history.pushState;
      var origReplace = window.history.replaceState;
      if (origPush) window.history.pushState = function() { try { return origPush.apply(window.history, arguments); } catch (_) {} };
      if (origReplace) window.history.replaceState = function() { try { return origReplace.apply(window.history, arguments); } catch (_) {} };
    }
  } catch (_) {}

  function serializeArgs(args) {
    try {
      return Array.prototype.slice.call(args).map(function(item) {
        if (typeof item === 'string') return item;
        if (item instanceof Error) return item.stack || item.message;
        try { return JSON.stringify(item); } catch (_) { return String(item); }
      }).join(' ');
    } catch (_) {
      return 'Unserializable value';
    }
  }

  function emitConsole(level, message) {
    try {
      window.parent.postMessage({
        source: 'vixora-miniapp-console',
        appId: APP_ID,
        level: level,
        message: String(message || ''),
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      }, '*');
    } catch (_) {}
  }

  ['log', 'info', 'warn', 'error'].forEach(function(lvl) {
    var orig = console[lvl];
    console[lvl] = function() {
      emitConsole(lvl, serializeArgs(arguments));
      if (orig) return orig.apply(console, arguments);
    };
  });

  window.addEventListener('error', function(evt) {
    var loc = evt.filename ? ' (' + evt.filename + ':' + evt.lineno + ')' : '';
    emitConsole('error', (evt.message || 'Runtime Error') + loc);
  });

  window.addEventListener('unhandledrejection', function(evt) {
    var reason = evt.reason && (evt.reason.message || String(evt.reason)) || 'Unhandled Promise Rejection';
    emitConsole('error', reason);
  });
})();
</script>`;

  const layoutResetStyle = `<style data-vixora-miniapp-layout="true">html,body{margin:0;padding:0;min-height:100vh;width:100%;box-sizing:border-box;}</style>`;
  const injectedHeadContent = `${layoutResetStyle}\n${bridgeScript}`;

  if (!html) return '';
  if (/<head[^>]*>/i.test(html)) {
    return html.replace(/<head[^>]*>/i, (m) => `${m}\n${injectedHeadContent}`);
  }
  if (/<html[^>]*>/i.test(html)) {
    return html.replace(/<html[^>]*>/i, (m) => `${m}\n<head>${injectedHeadContent}</head>`);
  }
  return `<!DOCTYPE html><html><head>${injectedHeadContent}</head><body>${html}</body></html>`;
}

function formatUpdatedDate(iso: string): string {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return 'Recently updated';
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  } catch {
    return 'Recently updated';
  }
}

export const MiniAppsStudio: React.FC<MiniAppsStudioProps> = ({
  miniApps,
  selectedMiniAppId,
  onSelectMiniApp,
  onSaveMiniApp,
  onDeleteMiniApp,
  onOpenChatBuilder,
  themeMode = 'light',
}) => {
  const isLight = themeMode === 'light';

  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [builderName, setBuilderName] = useState('');
  const [builderCategory, setBuilderCategory] = useState<string>('utility');
  const [builderPrompt, setBuilderPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Runner state
  const [runnerView, setRunnerView] = useState<RunnerViewMode>('app');
  const [deviceFrame, setDeviceFrame] = useState<DeviceFrame>('desktop');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [codeDraft, setCodeDraft] = useState('');
  const [isSavingCode, setIsSavingCode] = useState(false);
  const [refinePrompt, setRefinePrompt] = useState('');
  const [isRefining, setIsRefining] = useState(false);
  const [consoleLogs, setConsoleLogs] = useState<MiniAppConsoleEntry[]>([]);
  const [copiedCode, setCopiedCode] = useState(false);
  const [savedMiniAppState, setSavedMiniAppState] = useState<Record<string, string>>({});

  const abortRef = useRef<AbortController | null>(null);
  const stateSaveTimerRef = useRef<number | null>(null);

  const activeApp = useMemo(
    () => miniApps.find((a) => a.id === selectedMiniAppId) || null,
    [miniApps, selectedMiniAppId]
  );

  useEffect(() => {
    let cancelled = false;
    if (activeApp) {
      setCodeDraft(activeApp.html);
      setConsoleLogs([]);
      setRunnerView('app');
      setErrorMsg(null);
      setSavedMiniAppState({});
      fetch(`/api/mini-apps/${encodeURIComponent(activeApp.id)}/state`)
        .then((r) => r.json())
        .then((data) => {
          if (!cancelled && data?.ok && data.state && typeof data.state === 'object') {
            setSavedMiniAppState(data.state);
          }
        })
        .catch(() => {});
    } else {
      setSavedMiniAppState({});
    }
    return () => {
      cancelled = true;
    };
  }, [activeApp?.id]);

  // Keep code draft updated when AI refines app
  useEffect(() => {
    if (activeApp) {
      setCodeDraft(activeApp.html);
    }
  }, [activeApp?.updatedAt]);

  // Listen for bridged storage persistence + console events from active mini app iframe
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const payload = event.data;
      if (!payload || typeof payload !== 'object') return;
      if (payload.source === 'vixora-miniapp-storage' && typeof payload.appId === 'string') {
        const nextState = payload.data && typeof payload.data === 'object' ? payload.data : {};
        setSavedMiniAppState(nextState);
        if (stateSaveTimerRef.current) window.clearTimeout(stateSaveTimerRef.current);
        const appId = payload.appId;
        stateSaveTimerRef.current = window.setTimeout(() => {
          fetch(`/api/mini-apps/${encodeURIComponent(appId)}/state`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ state: nextState }),
          }).catch(() => {});
        }, 300);
      } else if (
        payload.source === 'vixora-miniapp-console' &&
        activeApp &&
        payload.appId === activeApp.id
      ) {
        setConsoleLogs((prev) => [
          ...prev.slice(-149),
          {
            id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            level: payload.level || 'log',
            message: String(payload.message || ''),
            timestamp: payload.timestamp || '',
          },
        ]);
      }
    };
    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('message', onMessage);
      if (stateSaveTimerRef.current) window.clearTimeout(stateSaveTimerRef.current);
    };
  }, [activeApp?.id]);

  const filteredApps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return miniApps.filter((app) => {
      const catMatch = categoryFilter === 'all' || app.category === categoryFilter;
      if (!q) return catMatch;
      return (
        catMatch &&
        (app.name.toLowerCase().includes(q) ||
          app.description.toLowerCase().includes(q) ||
          app.category.toLowerCase().includes(q))
      );
    });
  }, [miniApps, searchQuery, categoryFilter]);

  const handleCancelGeneration = () => {
    if (abortRef.current) {
      try {
        abortRef.current.abort();
      } catch {}
      abortRef.current = null;
    }
    setIsGenerating(false);
    setIsRefining(false);
  };

  const handleGenerateMiniApp = async (override?: {
    prompt: string;
    name?: string;
    category?: string;
  }) => {
    const targetPrompt = (override?.prompt ?? builderPrompt).trim();
    if (!targetPrompt) {
      setErrorMsg('Describe what you want your mini app to do before generating.');
      return;
    }
    setErrorMsg(null);
    setIsGenerating(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch('/api/mini-apps/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          prompt: targetPrompt,
          name: (override?.name ?? builderName).trim() || undefined,
          category: override?.category ?? builderCategory,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.app) {
        throw new Error(data?.error || 'Could not create mini app.');
      }

      onSaveMiniApp(data.app);
      onSelectMiniApp(data.app.id);
      if (!override) {
        setBuilderPrompt('');
        setBuilderName('');
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        setErrorMsg(err?.message || 'Failed to generate mini app.');
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setIsGenerating(false);
    }
  };

  const handleRefineActiveApp = async () => {
    if (!activeApp || !refinePrompt.trim()) return;
    setErrorMsg(null);
    setIsRefining(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const res = await fetch('/api/mini-apps/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          prompt: refinePrompt.trim(),
          existingAppId: activeApp.id,
          existingHtml: codeDraft || activeApp.html,
          name: activeApp.name,
          category: activeApp.category,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok || !data.app) {
        throw new Error(data?.error || 'Could not update mini app.');
      }
      onSaveMiniApp(data.app);
      setCodeDraft(data.app.html);
      setRefinePrompt('');
      setReloadNonce((n) => n + 1);
      setConsoleLogs([]);
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        setErrorMsg(err?.message || 'Failed to update mini app.');
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setIsRefining(false);
    }
  };

  const handleSaveManualCode = async () => {
    if (!activeApp || !codeDraft.trim()) return;
    setIsSavingCode(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/mini-apps/${encodeURIComponent(activeApp.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ html: codeDraft }),
      });
      const data = await res.json();
      if (res.ok && data.ok && data.app) {
        onSaveMiniApp(data.app);
      } else {
        onSaveMiniApp({
          ...activeApp,
          html: codeDraft,
          updatedAt: new Date().toISOString(),
        });
      }
      setReloadNonce((n) => n + 1);
      setRunnerView('app');
    } catch {
      onSaveMiniApp({
        ...activeApp,
        html: codeDraft,
        updatedAt: new Date().toISOString(),
      });
      setReloadNonce((n) => n + 1);
      setRunnerView('app');
    } finally {
      setIsSavingCode(false);
    }
  };

  const handleDeleteApp = async (id: string) => {
    try {
      await Promise.all([
        fetch(`/api/mini-apps/${encodeURIComponent(id)}`, { method: 'DELETE' }),
        fetch(`/api/mini-apps/${encodeURIComponent(id)}/state`, { method: 'DELETE' }),
      ]);
    } catch {}
    onDeleteMiniApp(id);
    if (selectedMiniAppId === id) {
      onSelectMiniApp(null);
      setIsFullscreen(false);
    }
    setConfirmDeleteId(null);
  };

  const handleDownloadHtml = (app: VixoraMiniAppItem) => {
    const blob = new Blob([codeDraft || app.html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${app.slug || 'vixora-mini-app'}.html`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const runnerSrcDoc = useMemo(() => {
    if (!activeApp) return '';
    return buildMiniAppRunnerHtml(activeApp.html, activeApp.id, savedMiniAppState);
  }, [activeApp?.id, activeApp?.html, savedMiniAppState, reloadNonce]);

  const errorCount = useMemo(
    () => consoleLogs.filter((l) => l.level === 'error').length,
    [consoleLogs]
  );

  // =========================================================================
  // RUNNER WORKSPACE VIEW (ACTIVE MINI APP)
  // =========================================================================
  if (activeApp) {
    const wrapperClass = isFullscreen
      ? `fixed inset-0 z-[360] flex flex-col ${isLight ? 'bg-white text-slate-900' : 'bg-slate-950 text-slate-100'}`
      : `w-full flex-1 min-h-[calc(100dvh-76px)] flex flex-col ${isLight ? 'bg-white text-slate-900' : 'bg-slate-950 text-slate-100'}`;

    const frameWidthStyle: React.CSSProperties =
      deviceFrame === 'mobile'
        ? { width: '390px', maxWidth: '100%' }
        : deviceFrame === 'tablet'
        ? { width: '768px', maxWidth: '100%' }
        : { width: '100%' };

    return (
      <div className={wrapperClass}>
        {/* Runner Top Header */}
        <div
          className={`px-4 py-3 border-b flex flex-wrap items-center justify-between gap-3 ${
            isLight ? 'bg-white border-slate-200' : 'bg-slate-900 border-slate-800'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                setIsFullscreen(false);
                onSelectMiniApp(null);
              }}
              className={`px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                isLight
                  ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700'
                  : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
              }`}
            >
              <i className="fa-solid fa-arrow-left text-[11px]"></i>
              <span>All Mini Apps</span>
            </button>

            <div className="min-w-0 text-left">
              <h2 className="text-sm font-semibold truncate">{activeApp.name}</h2>
              <p className={`text-xs truncate ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                <span className="capitalize">{activeApp.category}</span>
                <span className="mx-1.5" aria-hidden="true">·</span>
                <span className="tabular-nums">Updated {formatUpdatedDate(activeApp.updatedAt)}</span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            {/* View Mode Switcher */}
            <div className={`flex items-center gap-1 p-1 rounded-lg ${isLight ? 'bg-slate-100' : 'bg-slate-800'}`}>
              {(
                [
                  { id: 'app', label: 'App' },
                  { id: 'code', label: 'Code' },
                  { id: 'console', label: errorCount > 0 ? `Console (${errorCount})` : `Console (${consoleLogs.length})` },
                ] as Array<{ id: RunnerViewMode; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRunnerView(tab.id)}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    runnerView === tab.id
                      ? isLight
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'bg-slate-950 text-white shadow-sm'
                      : isLight
                      ? 'text-slate-600 hover:text-slate-900'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Viewport Toggle */}
            {runnerView === 'app' && (
              <div className={`hidden sm:flex items-center gap-1 p-1 rounded-lg ${isLight ? 'bg-slate-100' : 'bg-slate-800'}`}>
                {(
                  [
                    { id: 'desktop', icon: 'fa-desktop', label: 'Desktop' },
                    { id: 'tablet', icon: 'fa-tablet-screen-button', label: 'Tablet' },
                    { id: 'mobile', icon: 'fa-mobile-screen-button', label: 'Mobile' },
                  ] as Array<{ id: DeviceFrame; icon: string; label: string }>
                ).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setDeviceFrame(d.id)}
                    title={`${d.label} viewport`}
                    className={`px-2 py-1 text-xs rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      deviceFrame === d.id
                        ? isLight
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'bg-slate-950 text-white shadow-sm'
                        : isLight
                        ? 'text-slate-500 hover:text-slate-900'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <i className={`fa-solid ${d.icon}`}></i>
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() => setReloadNonce((n) => n + 1)}
              title="Reload mini app"
              className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                isLight
                  ? 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
                  : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
              }`}
            >
              <i className="fa-solid fa-rotate-right"></i>
            </button>

            <button
              type="button"
              onClick={() => handleDownloadHtml(activeApp)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                isLight
                  ? 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
                  : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
              }`}
            >
              <i className="fa-solid fa-download text-[11px]"></i>
              <span>Export HTML</span>
            </button>

            <button
              type="button"
              onClick={() => setIsFullscreen((v) => !v)}
              title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              className={`px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                isLight
                  ? 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
                  : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
              }`}
            >
              <i className={`fa-solid ${isFullscreen ? 'fa-compress' : 'fa-expand'} text-[11px]`}></i>
              <span>{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="px-4 py-2.5 bg-red-600/10 border-b border-red-500/30 text-red-600 dark:text-red-300 text-xs flex items-center justify-between gap-2">
            <span>{errorMsg}</span>
            <button type="button" onClick={() => setErrorMsg(null)} className="text-xs font-semibold cursor-pointer">
              Dismiss
            </button>
          </div>
        )}

        {/* Runner Main Surface (Full edge-to-edge app canvas by default) */}
        <div className="flex-1 flex flex-col min-h-0">
          {runnerView === 'app' && (
            <div
              className={`flex-1 flex flex-col items-center overflow-auto min-h-0 ${
                deviceFrame === 'desktop'
                  ? 'p-0'
                  : isLight
                  ? 'p-4 bg-slate-100'
                  : 'p-4 bg-slate-950'
              }`}
            >
              <div
                style={frameWidthStyle}
                className={
                  deviceFrame === 'desktop'
                    ? 'w-full flex-1 flex flex-col min-h-0 bg-white'
                    : `w-full flex-1 flex flex-col min-h-0 rounded-xl overflow-hidden border shadow-sm transition-all ${
                        isLight ? 'border-slate-200 bg-white' : 'border-slate-800 bg-white'
                      }`
                }
              >
                <iframe
                  key={`${activeApp.id}-${reloadNonce}`}
                  title={activeApp.name}
                  srcDoc={runnerSrcDoc}
                  sandbox="allow-scripts allow-forms allow-modals allow-downloads allow-popups"
                  className="w-full flex-1 h-full min-h-[calc(100dvh-165px)] border-0 bg-white block"
                />
              </div>
            </div>
          )}

          {runnerView === 'code' && (
            <div className="flex-1 flex flex-col min-h-0">
              <div className={`px-4 py-2 border-b flex items-center justify-between gap-2 ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950 border-slate-800'}`}>
                <span className="text-xs font-mono text-slate-500">
                  {activeApp.slug || 'mini-app'}.html
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(codeDraft);
                      setCopiedCode(true);
                      setTimeout(() => setCopiedCode(false), 1800);
                    }}
                    className={`px-3 py-1 rounded-lg border text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 ${
                      isLight ? 'bg-white border-slate-200 text-slate-700' : 'bg-slate-800 border-slate-700 text-slate-200'
                    }`}
                  >
                    {copiedCode ? 'Copied' : 'Copy Code'}
                  </button>
                  <button
                    type="button"
                    disabled={isSavingCode}
                    onClick={handleSaveManualCode}
                    className="px-3 py-1 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
                  >
                    {isSavingCode ? 'Saving...' : 'Save and Run'}
                  </button>
                </div>
              </div>
              <textarea
                value={codeDraft}
                onChange={(e) => setCodeDraft(e.target.value)}
                spellCheck={false}
                className={`flex-1 w-full p-4 font-mono text-xs leading-relaxed outline-none resize-none ${
                  isLight ? 'bg-white text-slate-900' : 'bg-slate-950 text-slate-100'
                }`}
              />
            </div>
          )}

          {runnerView === 'console' && (
            <div className={`flex-1 flex flex-col min-h-0 ${isLight ? 'bg-white' : 'bg-slate-950'}`}>
              <div className={`px-4 py-2 border-b flex items-center justify-between ${isLight ? 'border-slate-200' : 'border-slate-800'}`}>
                <span className="text-xs font-medium text-slate-500">Runtime Console Output</span>
                <button
                  type="button"
                  onClick={() => setConsoleLogs([])}
                  className="text-xs font-medium text-slate-500 hover:text-orange-500 cursor-pointer"
                >
                  Clear Logs
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-4 font-mono text-xs space-y-2">
                {consoleLogs.length === 0 ? (
                  <p className="text-slate-500">No console messages or runtime errors captured yet.</p>
                ) : (
                  consoleLogs.map((entry) => (
                    <div
                      key={entry.id}
                      className={`p-2 rounded-lg border ${
                        entry.level === 'error'
                          ? 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-300'
                          : entry.level === 'warn'
                          ? 'bg-amber-500/10 border-amber-500/30 text-amber-700 dark:text-amber-300'
                          : isLight
                          ? 'bg-slate-50 border-slate-200 text-slate-800'
                          : 'bg-slate-900 border-slate-800 text-slate-200'
                      }`}
                    >
                      <span className="opacity-60 mr-2 tabular-nums">[{entry.timestamp}]</span>
                      <span className="uppercase font-semibold mr-2">{entry.level}</span>
                      <span className="break-all">{entry.message}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* Inline AI Modification Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleRefineActiveApp();
          }}
          className={`p-3 border-t flex items-center gap-2 ${
            isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-900 border-slate-800'
          }`}
        >
          <input
            type="text"
            value={refinePrompt}
            onChange={(e) => setRefinePrompt(e.target.value)}
            placeholder={`Ask AI to add features or improve ${activeApp.name}...`}
            disabled={isRefining}
            className={`flex-1 min-w-0 px-3 py-2 rounded-lg border text-xs outline-none ${
              isLight
                ? 'bg-white border-slate-300 text-slate-900 focus:border-orange-500'
                : 'bg-slate-950 border-slate-700 text-white focus:border-orange-500'
            }`}
          />
          {isRefining ? (
            <button
              type="button"
              onClick={handleCancelGeneration}
              className="px-4 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Stop
            </button>
          ) : (
            <button
              type="submit"
              disabled={!refinePrompt.trim()}
              className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Update Mini App
            </button>
          )}
        </form>
      </div>
    );
  }

  // =========================================================================
  // MINI APPS STUDIO LIBRARY & CREATOR VIEW
  // =========================================================================
  return (
    <div className="space-y-6 pb-12 text-left">
      {/* Studio Workspace Header + Quick AI Builder */}
      <section
        className={`rounded-2xl border p-5 sm:p-6 space-y-5 ${
          isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900 border-slate-800 text-slate-100'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
              Mini Apps Studio
            </h1>
            <p className={`text-sm leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              Create and run interactive tools, calculators, trackers, and custom features directly inside Vixora Studio. Everything stays right inside your workspace with persistent local state.
            </p>
          </div>

          {onOpenChatBuilder && (
            <button
              type="button"
              onClick={onOpenChatBuilder}
              className={`px-4 py-2 rounded-lg border text-xs font-semibold flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
                isLight
                  ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800'
                  : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
              }`}
            >
              <i className="fa-solid fa-comments text-orange-500"></i>
              <span>Build via AI Chat</span>
            </button>
          )}
        </div>

        {/* Create New Mini App Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleGenerateMiniApp();
          }}
          className={`pt-4 border-t space-y-3 ${isLight ? 'border-slate-200' : 'border-slate-800'}`}
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className={`block text-xs font-medium mb-1 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                Mini App Name (optional)
              </label>
              <input
                type="text"
                value={builderName}
                onChange={(e) => setBuilderName(e.target.value)}
                placeholder="e.g. Sponsorship Rate Calculator"
                disabled={isGenerating}
                className={`w-full px-3 py-2 rounded-lg border text-sm outline-none ${
                  isLight
                    ? 'bg-white border-slate-300 text-slate-900 focus:border-orange-500'
                    : 'bg-slate-950 border-slate-700 text-white focus:border-orange-500'
                }`}
              />
            </div>

            <div>
              <label className={`block text-xs font-medium mb-1 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                Category
              </label>
              <select
                value={builderCategory}
                onChange={(e) => setBuilderCategory(e.target.value)}
                disabled={isGenerating}
                className={`w-full px-3 py-2 rounded-lg border text-sm outline-none ${
                  isLight
                    ? 'bg-white border-slate-300 text-slate-900 focus:border-orange-500'
                    : 'bg-slate-950 border-slate-700 text-white focus:border-orange-500'
                }`}
              >
                <option value="creator">Creator</option>
                <option value="productivity">Productivity</option>
                <option value="finance">Finance</option>
                <option value="utility">Utility</option>
                <option value="analytics">Analytics</option>
                <option value="game">Games</option>
              </select>
            </div>
          </div>

          <div>
            <label className={`block text-xs font-medium mb-1 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
              What should this mini app do?
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <textarea
                rows={2}
                value={builderPrompt}
                onChange={(e) => setBuilderPrompt(e.target.value)}
                placeholder="Describe the features, inputs, saved history, or workflow you want inside Vixora..."
                disabled={isGenerating}
                className={`flex-1 min-w-0 px-3 py-2 rounded-lg border text-sm outline-none resize-none ${
                  isLight
                    ? 'bg-white border-slate-300 text-slate-900 focus:border-orange-500'
                    : 'bg-slate-950 border-slate-700 text-white focus:border-orange-500'
                }`}
              />
              {isGenerating ? (
                <button
                  type="button"
                  onClick={handleCancelGeneration}
                  className="px-5 py-2.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer self-stretch sm:self-end"
                >
                  Stop Generation
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!builderPrompt.trim()}
                  className="px-5 py-2.5 rounded-lg bg-orange-600 hover:bg-orange-500 disabled:opacity-50 text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer self-stretch sm:self-end"
                >
                  Create Mini App
                </button>
              )}
            </div>
          </div>

          {isGenerating && (
            <p className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              Building interactive interface and installing into your Vixora workspace...
            </p>
          )}

          {errorMsg && (
            <p className="text-xs text-red-600 dark:text-red-400 font-medium">{errorMsg}</p>
          )}
        </form>
      </section>

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className={`flex items-center gap-1 p-1 rounded-lg overflow-x-auto scrollbar-none ${isLight ? 'bg-slate-100' : 'bg-slate-900 border border-slate-800'}`}>
          {MINI_APP_CATEGORIES.map((cat) => {
            const active = categoryFilter === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? isLight
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'bg-slate-800 text-white shadow-sm'
                    : isLight
                    ? 'text-slate-600 hover:text-slate-900'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-72 shrink-0">
          <i className="fa-solid fa-magnifying-glass text-xs text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"></i>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search installed mini apps..."
            className={`w-full pl-8 pr-3 py-2 rounded-lg border text-xs outline-none ${
              isLight
                ? 'bg-white border-slate-300 text-slate-900 focus:border-orange-500'
                : 'bg-slate-900 border-slate-700 text-white focus:border-orange-500'
            }`}
          />
        </div>
      </div>

      {/* Installed Mini Apps Grid */}
      {filteredApps.length === 0 ? (
        <section
          className={`rounded-2xl border p-8 text-center space-y-4 ${
            isLight ? 'bg-white border-slate-200 text-slate-900' : 'bg-slate-900 border-slate-800 text-slate-100'
          }`}
        >
          <div className="max-w-md mx-auto space-y-2">
            <h2 className="text-base font-semibold">
              {miniApps.length === 0 ? 'No Mini Apps Created Yet' : 'No Matching Mini Apps'}
            </h2>
            <p className={`text-xs leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              {miniApps.length === 0
                ? 'Describe any custom feature above, ask the Vixora AI Agent in chat, or launch a starter template below.'
                : 'Try adjusting your search query or switching to All Apps.'}
            </p>
          </div>
          {miniApps.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setCategoryFilter('all');
              }}
              className="px-4 py-2 rounded-lg border text-xs font-medium cursor-pointer"
            >
              Reset Filters
            </button>
          )}
        </section>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredApps.map((app) => (
            <article
              key={app.id}
              className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 transition-colors ${
                isLight
                  ? 'bg-white border-slate-200 hover:border-slate-300 text-slate-900'
                  : 'bg-slate-900 border-slate-800 hover:border-slate-700 text-slate-100'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <h3 className="text-base font-semibold leading-snug">{app.name}</h3>
                  <i className={`fa-solid ${app.icon || 'fa-cubes'} text-sm text-orange-500 mt-1 shrink-0`}></i>
                </div>
                <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                  <span className="capitalize">{app.category}</span>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span className="tabular-nums">{formatUpdatedDate(app.updatedAt)}</span>
                </p>
                <p className={`text-xs leading-relaxed line-clamp-2 ${isLight ? 'text-slate-600' : 'text-slate-300'}`}>
                  {app.description}
                </p>
              </div>

              <div className={`pt-3 border-t flex items-center justify-between gap-2 ${isLight ? 'border-slate-100' : 'border-slate-800'}`}>
                <button
                  type="button"
                  onClick={() => onSelectMiniApp(app.id)}
                  className="px-4 py-1.5 rounded-lg bg-orange-600 hover:bg-orange-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Open App
                </button>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectMiniApp(app.id);
                      setRunnerView('code');
                    }}
                    className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                      isLight
                        ? 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
                        : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                    }`}
                  >
                    Code
                  </button>

                  {confirmDeleteId === app.id ? (
                    <button
                      type="button"
                      onClick={() => handleDeleteApp(app.id)}
                      className="px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Confirm
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(app.id)}
                      className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                        isLight
                          ? 'bg-white hover:bg-red-50 border-slate-200 text-slate-600 hover:text-red-600'
                          : 'bg-slate-800 hover:bg-red-950 border-slate-700 text-slate-300 hover:text-red-300'
                      }`}
                    >
                      Delete
                    </button>
                  )}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Quick Starter Ideas */}
      <section className="space-y-3 pt-2">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Starter Feature Templates</h2>
          <span className={`text-xs ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
            1-click generate inside Vixora
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {STARTER_IDEAS.map((idea) => (
            <button
              key={idea.name}
              type="button"
              disabled={isGenerating}
              onClick={() => handleGenerateMiniApp(idea)}
              className={`p-4 rounded-xl border text-left transition-colors cursor-pointer disabled:opacity-50 space-y-1.5 ${
                isLight
                  ? 'bg-white hover:bg-slate-50 border-slate-200 text-slate-900'
                  : 'bg-slate-900 hover:bg-slate-800 border-slate-800 text-slate-100'
              }`}
            >
              <p className="text-xs font-semibold leading-snug">{idea.name}</p>
              <p className={`text-xs capitalize ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
                {idea.category}
              </p>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
