import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowDown,
  ArrowUp,
  Camera,
  Check,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Globe,
  KeyRound,
  Lock,
  MessageSquare,
  Mic,
  Monitor,
  Pause,
  Play,
  Power,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Square,
  Tag,
  Trash2,
  X,
} from 'lucide-react';

type BrowserEngine = 'playwright' | 'extension';

interface BrowserTabItem {
  id: number;
  title: string;
  url: string;
  active: boolean;
  automatable?: boolean;
}

interface BrowserTaskStep {
  step: number;
  action: string;
  thought: string;
  detail: string;
  status: 'ok' | 'pending' | 'error' | 'rejected';
  timestamp: string;
}

interface BrowserTaskState {
  id: string;
  goal: string;
  status: 'running' | 'awaiting_approval' | 'completed' | 'stopped' | 'error';
  steps: BrowserTaskStep[];
  finalMessage?: string;
  startedAt: string;
  finishedAt?: string;
}

interface PlaywrightStepItem {
  step: number;
  tool: string;
  label: string;
  ok: boolean;
  preview: string;
  timestamp: string;
}

interface PlaywrightLiveState {
  running: boolean;
  viewport: 'desktop' | 'mobile';
  dimensions: { width: number; height: number };
  currentUrl: string | null;
  title: string | null;
  lastActionLabel: string | null;
  lastFrameDataUrl: string | null;
  lastUpdatedAt: string | null;
  isTaskRunning: boolean;
  lastGoal: string | null;
  lastAnswer: string | null;
  steps: PlaywrightStepItem[];
}

interface PendingApprovalItem {
  id: string;
  action: string;
  reason: string;
  summary: string;
  targetUrl?: string;
  createdAt: string;
}

interface BrowserLogItem {
  id: string;
  timestamp: string;
  action: string;
  detail: string;
  status: 'ok' | 'blocked' | 'pending' | 'error' | 'info';
  url?: string;
  source?: string;
}

interface PairedDeviceSummary {
  id: string;
  label: string;
  deviceType?: 'chrome_extension' | 'android';
  model?: string | null;
  osVersion?: string | null;
  appVersion?: string | null;
  createdAt: string;
  lastSeenAt?: string | null;
}

interface AndroidBridgeStatus {
  connected: boolean;
  deviceId: string | null;
  label: string | null;
  model: string | null;
  osVersion: string | null;
  appVersion: string | null;
  accessibilityEnabled: boolean;
  screenCaptureEnabled: boolean;
  screenCaptureActive: boolean;
  emergencyStop: boolean;
  foregroundServiceRunning: boolean;
  batteryLevel: number | null;
  networkType: string | null;
  connectedAt: string | null;
  lastPingAt: string | null;
  lastScreen: {
    packageName: string;
    activityName?: string;
    windowTitle?: string;
    isChrome?: boolean;
    elementCount?: number;
    updatedAt: string;
  } | null;
  lastFrameDataUrl?: string | null;
  lastVisionSummary?: string | null;
  pairedAndroidCount: number;
}

interface AndroidDeviceTaskStep {
  index: number;
  action: string;
  summary: string;
  status: 'ok' | 'error' | 'blocked';
  timestamp: string;
}

interface AndroidDeviceTaskItem {
  id: string;
  goal: string;
  status: 'scheduled' | 'queued' | 'running' | 'awaiting_verification' | 'paused' | 'completed' | 'stopped' | 'failed';
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  lastSummary: string;
  scheduledFor?: string | null;
  error?: string | null;
  maxSteps: number;
  steps: AndroidDeviceTaskStep[];
}

interface AndroidChatItem {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  channel?: 'chat' | 'voice' | 'task';
  actionBadge?: string | null;
  taskId?: string | null;
  timestamp: string;
}

interface PendingAndroidVerificationItem {
  id: string;
  taskId?: string | null;
  question: string;
  context?: string | null;
  options: string[];
  createdAt: string;
  source: 'task' | 'chat' | 'voice';
}

const VIXORA_AGENT_PUBLIC_URL = 'https://agentvixora.ai.studio';

const DEFAULT_ANDROID_STATE: AndroidBridgeStatus = {
  connected: false,
  deviceId: null,
  label: null,
  model: null,
  osVersion: null,
  appVersion: null,
  accessibilityEnabled: false,
  screenCaptureEnabled: false,
  screenCaptureActive: false,
  emergencyStop: false,
  foregroundServiceRunning: false,
  batteryLevel: null,
  networkType: null,
  connectedAt: null,
  lastPingAt: null,
  lastScreen: null,
  lastFrameDataUrl: null,
  lastVisionSummary: null,
  pairedAndroidCount: 0,
};

interface BrowserAgentState {
  activeEngine: BrowserEngine;
  extensionEnabled: boolean;
  connected: boolean;
  extensionLabel: string | null;
  connectedAt: string | null;
  lastPingAt: string | null;
  pairedDeviceCount: number;
  pairedDevices: PairedDeviceSummary[];
  android: AndroidBridgeStatus;
  androidTasks: AndroidDeviceTaskItem[];
  androidChat: AndroidChatItem[];
  pendingAndroidVerification: PendingAndroidVerificationItem | null;
  pairingCode: string | null;
  pairingCodeExpiresAt: string | null;
  confirmMode: 'sensitive' | 'every';
  tabs: BrowserTabItem[];
  activeTask: BrowserTaskState | null;
  playwright: PlaywrightLiveState;
  pendingApproval: PendingApprovalItem | null;
  logs: BrowserLogItem[];
}

export interface BrowserAgentHubProps {
  themeMode: 'light' | 'dark';
}

function safeExternalUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

function isSafeImageDataUrl(raw: unknown): raw is string {
  return typeof raw === 'string' && /^data:image\/(jpeg|png);base64,/i.test(raw);
}

const DEFAULT_PLAYWRIGHT_STATE: PlaywrightLiveState = {
  running: false,
  viewport: 'desktop',
  dimensions: { width: 1440, height: 900 },
  currentUrl: null,
  title: null,
  lastActionLabel: null,
  lastFrameDataUrl: null,
  lastUpdatedAt: null,
  isTaskRunning: false,
  lastGoal: null,
  lastAnswer: null,
  steps: [],
};

export const BrowserAgentHub: React.FC<BrowserAgentHubProps> = ({ themeMode }) => {
  const isLight = themeMode === 'light';
  const [status, setStatus] = useState<BrowserAgentState>({
    activeEngine: 'playwright',
    extensionEnabled: false,
    connected: false,
    extensionLabel: null,
    connectedAt: null,
    lastPingAt: null,
    pairedDeviceCount: 0,
    pairedDevices: [],
    android: DEFAULT_ANDROID_STATE,
    androidTasks: [],
    androidChat: [],
    pendingAndroidVerification: null,
    pairingCode: null,
    pairingCodeExpiresAt: null,
    confirmMode: 'sensitive',
    tabs: [],
    activeTask: null,
    playwright: DEFAULT_PLAYWRIGHT_STATE,
    pendingApproval: null,
    logs: [],
  });
  const [goal, setGoal] = useState('');
  const [pwUrlInput, setPwUrlInput] = useState('');
  const [openUrlInput, setOpenUrlInput] = useState('');
  const [isSwitchingEngine, setIsSwitchingEngine] = useState(false);
  const [isOpeningPw, setIsOpeningPw] = useState(false);
  const [isRunningTask, setIsRunningTask] = useState(false);
  const [isIssuingCode, setIsIssuingCode] = useState(false);
  const [confirmUnpair, setConfirmUnpair] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [extractedView, setExtractedView] = useState<{ title: string; url: string; text: string } | null>(null);
  const [screenshotDataUrl, setScreenshotDataUrl] = useState<string | null>(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [isResolvingApproval, setIsResolvingApproval] = useState(false);
  const [showAndroidWizard, setShowAndroidWizard] = useState(true);
  const [pairUri, setPairUri] = useState<string | null>(null);
  const [pairQrDataUrl, setPairQrDataUrl] = useState<string | null>(null);
  const [pairTargetUrl, setPairTargetUrl] = useState<string>(VIXORA_AGENT_PUBLIC_URL);
  const [androidTaskGoal, setAndroidTaskGoal] = useState('');
  const [isRunningVision, setIsRunningVision] = useState(false);
  const [visionOutput, setVisionOutput] = useState<string | null>(null);
  const [editTagInput, setEditTagInput] = useState('');
  const [editTextInput, setEditTextInput] = useState('');
  const [editModeInput, setEditModeInput] = useState<'replace' | 'append' | 'clear'>('replace');
  const [androidChatInput, setAndroidChatInput] = useState('');
  const [isSendingAndroidChat, setIsSendingAndroidChat] = useState(false);
  const [verificationReplyInput, setVerificationReplyInput] = useState('');
  const wsRef = useRef<WebSocket | null>(null);

  const serverOrigin = typeof window !== 'undefined' ? window.location.origin : '';

  const cardBg = isLight
    ? 'bg-white border-slate-200 text-slate-900 shadow-sm'
    : 'bg-slate-900/80 border-white/10 text-white shadow-xl';
  const subCardBg = isLight
    ? 'bg-slate-50 border-slate-200 text-slate-800'
    : 'bg-slate-950/60 border-white/10 text-slate-100';
  const inputCls = isLight
    ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-orange-500'
    : 'bg-slate-950/80 border-white/15 text-white placeholder:text-slate-500 focus:border-orange-400';

  const applyServerState = (data: any) => {
    setStatus({
      activeEngine: data.activeEngine === 'extension' ? 'extension' : 'playwright',
      extensionEnabled: Boolean(data.extensionEnabled),
      connected: Boolean(data.connected),
      extensionLabel: data.extensionLabel || null,
      connectedAt: data.connectedAt || null,
      lastPingAt: data.lastPingAt || null,
      pairedDeviceCount: Number(data.pairedDeviceCount || 0),
      pairedDevices: Array.isArray(data.pairedDevices) ? data.pairedDevices : [],
      android: data.android
        ? { ...DEFAULT_ANDROID_STATE, ...data.android }
        : DEFAULT_ANDROID_STATE,
      androidTasks: Array.isArray(data.androidTasks) ? data.androidTasks : [],
      androidChat: Array.isArray(data.androidChat) ? data.androidChat : [],
      pendingAndroidVerification: data.pendingAndroidVerification || null,
      pairingCode: data.pairingCode || null,
      pairingCodeExpiresAt: data.pairingCodeExpiresAt || null,
      confirmMode: data.confirmMode === 'every' ? 'every' : 'sensitive',
      tabs: Array.isArray(data.tabs) ? data.tabs : [],
      activeTask: data.activeTask || null,
      playwright: data.playwright
        ? {
            ...DEFAULT_PLAYWRIGHT_STATE,
            ...data.playwright,
            steps: Array.isArray(data.playwright.steps) ? data.playwright.steps : [],
          }
        : DEFAULT_PLAYWRIGHT_STATE,
      pendingApproval: data.pendingApproval || null,
      logs: Array.isArray(data.logs) ? data.logs : [],
    });
    if (data.android?.lastVisionSummary) {
      setVisionOutput(data.android.lastVisionSummary);
    }
    if (data.playwright?.currentUrl && /^https?:\/\//i.test(data.playwright.currentUrl)) {
      setPwUrlInput((prev) => (prev ? prev : data.playwright.currentUrl));
    }
  };

  const fetchStatus = async () => {
    try {
      const res = await fetch('/api/browser-agent/status');
      const data = await res.json();
      if (data?.ok) applyServerState(data);
    } catch {}
  };

  useEffect(() => {
    fetchStatus();
    let closed = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let pingTimer: ReturnType<typeof setInterval> | null = null;

    const connectWs = () => {
      if (closed || typeof window === 'undefined') return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const socket = new WebSocket(`${proto}//${window.location.host}/ws/browser?role=dashboard`);
      wsRef.current = socket;

      socket.onopen = () => {
        pingTimer = setInterval(() => {
          if (socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({ type: 'ping' }));
          }
        }, 20000);
      };

      socket.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === 'state' && msg.state) {
            applyServerState(msg.state);
          } else if (msg.type === 'playwright_state' && msg.playwright) {
            setStatus((prev) => ({
              ...prev,
              playwright: {
                ...DEFAULT_PLAYWRIGHT_STATE,
                ...msg.playwright,
                steps: Array.isArray(msg.playwright.steps) ? msg.playwright.steps : [],
              },
            }));
            if (msg.playwright.currentUrl && /^https?:\/\//i.test(msg.playwright.currentUrl)) {
              setPwUrlInput(msg.playwright.currentUrl);
            }
          } else if (msg.type === 'android_state' && msg.android) {
            setStatus((prev) => ({
              ...prev,
              android: { ...DEFAULT_ANDROID_STATE, ...msg.android },
            }));
            if (msg.android.lastVisionSummary) {
              setVisionOutput(msg.android.lastVisionSummary);
            }
          } else if (msg.type === 'android_tasks' && Array.isArray(msg.tasks)) {
            setStatus((prev) => ({
              ...prev,
              androidTasks: msg.tasks,
            }));
          } else if (msg.type === 'android_chat') {
            if (Array.isArray(msg.messages)) {
              setStatus((prev) => ({ ...prev, androidChat: msg.messages }));
            } else if (msg.message) {
              setStatus((prev) => ({
                ...prev,
                androidChat: [...prev.androidChat.filter((m) => m.id !== msg.message.id), msg.message].slice(-100),
              }));
            }
          } else if (msg.type === 'android_verification') {
            setStatus((prev) => ({
              ...prev,
              pendingAndroidVerification: msg.verification || null,
            }));
          } else if (msg.type === 'log' && msg.entry) {
            setStatus((prev) => ({
              ...prev,
              logs: [msg.entry, ...prev.logs.filter((l) => l.id !== msg.entry.id)].slice(0, 40),
            }));
          }
        } catch {}
      };

      socket.onclose = () => {
        if (pingTimer) {
          clearInterval(pingTimer);
          pingTimer = null;
        }
        if (!closed) reconnectTimer = setTimeout(connectWs, 4000);
      };
    };

    connectWs();
    return () => {
      closed = true;
      if (pingTimer) clearInterval(pingTimer);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch {}
      }
    };
  }, []);

  const handleCopy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {}
  };

  const handleSwitchEngine = async (engine: BrowserEngine) => {
    setIsSwitchingEngine(true);
    setNotice(null);
    try {
      const res = await fetch('/api/browser-agent/engine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ engine }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data?.error || 'Could not switch browser.');
      applyServerState(data);
      setNotice({
        type: 'ok',
        text:
          engine === 'playwright'
            ? 'Switched to Vixora Built-In Browser (Playwright). Extension browser is now switched off.'
            : 'Switched to Chrome Companion Extension mode. Built-in Playwright browser was closed.',
      });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed switching browser engine.' });
    } finally {
      setIsSwitchingEngine(false);
    }
  };

  const handleOpenPlaywrightBrowser = async (urlOverride?: string, vpOverride?: 'desktop' | 'mobile') => {
    setIsOpeningPw(true);
    setNotice(null);
    try {
      const rawUrl = (urlOverride ?? pwUrlInput).trim();
      const targetVp = vpOverride ?? status.playwright.viewport;
      const res = await fetch('/api/playwright/open', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: rawUrl || undefined, viewport: targetVp }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data?.error || 'Failed opening built-in browser.');
      setNotice({
        type: 'ok',
        text: rawUrl ? `Opened ${rawUrl} in Vixora Built-In Browser.` : 'Vixora Built-In Browser launched and ready!',
      });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Could not open built-in browser.' });
    } finally {
      setIsOpeningPw(false);
    }
  };

  const handleClosePlaywrightBrowser = async () => {
    await fetch('/api/playwright/close', { method: 'POST' }).catch(() => {});
    setNotice({ type: 'ok', text: 'Built-in Playwright browser closed.' });
  };

  const handlePlaywrightTool = async (name: string, args: Record<string, any> = {}) => {
    setNotice(null);
    const res = await fetch('/api/playwright/tool', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, args, source: 'direct' }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data?.error || `Playwright tool "${name}" failed.`);
    return data.result;
  };

  const handleRunPlaywrightTask = async (e?: React.FormEvent, sampleGoal?: string) => {
    if (e) e.preventDefault();
    const taskGoal = (sampleGoal ?? goal).trim();
    if (!taskGoal) return;
    setIsRunningTask(true);
    setNotice(null);
    try {
      const res = await fetch('/api/playwright/run-task', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          goal: taskGoal,
          viewport: status.playwright.viewport,
          maxSteps: 8,
          source: 'task',
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data?.error || 'Browser task failed.');
      setNotice({ type: 'ok', text: data.finalAnswer || 'Browser task completed.' });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Browser task failed.' });
    } finally {
      setIsRunningTask(false);
    }
  };

  const handleGeneratePairingCode = async (targetOverride?: string) => {
    setIsIssuingCode(true);
    setNotice(null);
    const resolvedTarget = (targetOverride || pairTargetUrl || VIXORA_AGENT_PUBLIC_URL).trim();
    try {
      const res = await fetch('/api/browser-agent/pair/code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ serverUrl: resolvedTarget }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data?.error || 'Could not generate pairing code.');
      const nextUri = data.pairUri || `vixora://pair?server=${encodeURIComponent(resolvedTarget)}&code=${encodeURIComponent(data.code)}`;
      setStatus((prev) => ({
        ...prev,
        pairingCode: data.code,
        pairingCodeExpiresAt: data.expiresAt,
      }));
      setPairUri(nextUri);
      try {
        const qrUrl = await QRCode.toDataURL(nextUri, { width: 200, margin: 1, color: { dark: '#0f172a', light: '#ffffff' } });
        setPairQrDataUrl(qrUrl);
      } catch {
        setPairQrDataUrl(null);
      }
      setNotice({ type: 'ok', text: `Auto-connect QR & code ${data.code} ready — scan or tap Open in Android App!` });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Failed generating pairing code.' });
    } finally {
      setIsIssuingCode(false);
    }
  };

  const handleAndroidCommand = async (command: string, params: Record<string, any> = {}) => {
    setNotice(null);
    try {
      const res = await fetch('/api/browser-agent/android/command', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command, params, source: 'direct' }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data?.error || `Android "${command}" failed.`);
      setNotice({ type: 'ok', text: `Android "${command}" executed.` });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || `Android "${command}" failed.` });
    }
  };

  const handleRunAndroidVision = async () => {
    setIsRunningVision(true);
    setNotice(null);
    try {
      const res = await fetch('/api/browser-agent/android/vision', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ showTags: true }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data?.error || 'Vision scan failed.');
      setVisionOutput(data.summary);
      setNotice({ type: 'ok', text: `Vision analyzed ${data.tagCount || 0} elements${data.usedScreenFrame ? ' (with screen frame)' : ''}.` });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Vision scan failed.' });
    } finally {
      setIsRunningVision(false);
    }
  };

  const handleCreateAndroidTask = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const clean = androidTaskGoal.trim();
    if (!clean) return;
    setNotice(null);
    try {
      const res = await fetch('/api/browser-agent/android/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ goal: clean, createdBy: 'web', startImmediately: true }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data?.error || 'Could not create task.');
      setAndroidTaskGoal('');
      if (Array.isArray(data.tasks)) {
        setStatus((prev) => ({ ...prev, androidTasks: data.tasks }));
      }
      setNotice({ type: 'ok', text: 'Android task created and running with Vixora Vision.' });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Could not create task.' });
    }
  };

  const handleControlAndroidTask = async (taskId: string, action: 'resume' | 'pause' | 'stop' | 'delete') => {
    try {
      const res = await fetch(`/api/browser-agent/android/tasks/${encodeURIComponent(taskId)}/control`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();
      if (Array.isArray(data.tasks)) {
        setStatus((prev) => ({ ...prev, androidTasks: data.tasks }));
      }
    } catch {}
  };

  const handleSendAndroidChat = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const clean = androidChatInput.trim();
    if (!clean || isSendingAndroidChat) return;
    setIsSendingAndroidChat(true);
    setAndroidChatInput('');
    try {
      const res = await fetch('/api/browser-agent/android/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: clean, channel: 'chat' }),
      });
      const data = await res.json();
      if (Array.isArray(data.messages)) {
        setStatus((prev) => ({ ...prev, androidChat: data.messages }));
      }
      if (!res.ok || !data.ok) {
        setNotice({ type: 'err', text: data?.error || 'Could not send chat message to Vixora.' });
      }
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Could not send chat message.' });
    } finally {
      setIsSendingAndroidChat(false);
    }
  };

  const handleClearAndroidChat = async () => {
    try {
      await fetch('/api/browser-agent/android/chat', { method: 'DELETE' });
      setStatus((prev) => ({ ...prev, androidChat: [] }));
    } catch {}
  };

  const handleRespondAndroidVerification = async (verificationId: string, approved: boolean, reply?: string) => {
    try {
      const res = await fetch(`/api/browser-agent/android/verification/${encodeURIComponent(verificationId)}/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approved, reply: reply || (approved ? 'Approved' : 'Cancelled') }),
      });
      if (res.ok) {
        setVerificationReplyInput('');
        setStatus((prev) => ({ ...prev, pendingAndroidVerification: null }));
      }
    } catch {}
  };

  const handleRevokeAll = async () => {
    try {
      await fetch('/api/browser-agent/revoke', { method: 'POST' });
      setConfirmUnpair(false);
      setScreenshotDataUrl(null);
      setExtractedView(null);
      setNotice({ type: 'ok', text: 'All paired Chrome sessions were disconnected and revoked.' });
      fetchStatus();
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Could not revoke browsers.' });
    }
  };

  const handleConfirmMode = async (mode: 'sensitive' | 'every') => {
    setStatus((prev) => ({ ...prev, confirmMode: mode }));
    await fetch('/api/browser-agent/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ confirmMode: mode }),
    }).catch(() => {});
  };

  const handleRunExtensionTask = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const taskGoal = goal.trim();
    if (!taskGoal) return;
    setIsRunningTask(true);
    setNotice(null);
    try {
      const res = await fetch('/api/browser-agent/run-task', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ goal: taskGoal, maxSteps: 8, source: 'task' }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data?.error || 'Extension task failed.');
      if (data.task) setStatus((prev) => ({ ...prev, activeTask: data.task }));
      setNotice({ type: 'ok', text: data.task?.finalMessage || 'Chrome extension task completed.' });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Chrome extension task failed.' });
    } finally {
      setIsRunningTask(false);
    }
  };

  const handleStopTask = async () => {
    await fetch('/api/browser-agent/stop', { method: 'POST' }).catch(() => {});
    setNotice({ type: 'ok', text: 'Stop signal sent.' });
  };

  const handleApproval = async (approved: boolean) => {
    if (!status.pendingApproval) return;
    setIsResolvingApproval(true);
    try {
      await fetch('/api/browser-agent/approve', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalId: status.pendingApproval.id, approved }),
      });
    } finally {
      setIsResolvingApproval(false);
    }
  };

  const runDirectExtensionCommand = async (command: string, params: Record<string, any> = {}) => {
    setNotice(null);
    const res = await fetch('/api/browser-agent/command', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ command, params, source: 'direct' }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data?.error || `Command "${command}" failed.`);
    return data.result;
  };

  const handleOpenExtUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = openUrlInput.trim();
    if (!raw) return;
    const url = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    try {
      await runDirectExtensionCommand('open_tab', { url, active: true });
      setOpenUrlInput('');
      setNotice({ type: 'ok', text: `Opened ${url} in your Chrome browser.` });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Could not open URL.' });
    }
  };

  const handleReadExtTab = async (tabId?: number) => {
    try {
      const res = await runDirectExtensionCommand('extract_text', { tabId, maxLen: 5000 });
      setExtractedView({
        title: res?.title || 'Active Tab',
        url: res?.url || '',
        text: res?.text || '(No readable text on this tab)',
      });
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Could not read tab.' });
    }
  };

  const handleCaptureExtScreenshot = async () => {
    setIsCapturing(true);
    try {
      const res = await runDirectExtensionCommand('capture_screenshot', {});
      if (isSafeImageDataUrl(res?.dataUrl)) setScreenshotDataUrl(res.dataUrl);
    } catch (err: any) {
      setNotice({ type: 'err', text: err?.message || 'Could not capture Chrome screenshot.' });
    } finally {
      setIsCapturing(false);
    }
  };

  const pw = status.playwright;
  const isPwBusy = isRunningTask || pw.isTaskRunning;
  const isExtBusy =
    isRunningTask ||
    status.activeTask?.status === 'running' ||
    status.activeTask?.status === 'awaiting_approval';

  const pwSamples = [
    'Open https://example.com and summarize the page',
    'Open https://news.ycombinator.com and read the top 5 headlines',
    'Switch to mobile viewport and screenshot the current page',
  ];

  const extSamples = [
    'Summarize what is currently open on my active Chrome tab',
    'List all my open tabs and tell me if any are duplicates',
    'Scroll down on the active page and extract the main headings',
  ];

  return (
    <div className="space-y-5 animate-rise max-w-6xl mx-auto">
      {/* Header & Engine Switcher */}
      <div className={`p-5 rounded-2xl border space-y-4 ${cardBg}`}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-orange-500 to-amber-500 flex items-center justify-center text-white shadow-md">
                <Globe className="w-5 h-5" />
              </div>
              <h1 className="text-lg font-black tracking-tight">Vixora Browser Agent</h1>
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                  status.activeEngine === 'playwright'
                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-500'
                    : status.connected
                      ? 'border-sky-500/40 bg-sky-500/15 text-sky-500'
                      : 'border-amber-500/40 bg-amber-500/10 text-amber-500'
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    status.activeEngine === 'playwright'
                      ? pw.running
                        ? 'bg-emerald-500 animate-pulse'
                        : 'bg-emerald-500'
                      : status.connected
                        ? 'bg-sky-500 animate-pulse'
                        : 'bg-amber-500'
                  }`}
                />
                {status.activeEngine === 'playwright'
                  ? `Built-In Browser Active · Extension OFF`
                  : status.connected
                    ? `Chrome Extension Connected (${status.tabs.length} tabs)`
                    : 'Chrome Extension Mode · Not Paired'}
              </span>
            </div>
            <p className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              Choose which browser Vixora uses. Switching to <strong>Built-In Browser</strong> turns off the Chrome extension and lets you watch every action live right here. Say it on <strong>Live Voice</strong> or <strong>Text Chat</strong> too.
            </p>
          </div>
          <button
            type="button"
            onClick={fetchStatus}
            className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer ${
              isLight ? 'border-slate-300 hover:bg-slate-100' : 'border-white/15 hover:bg-white/10'
            }`}
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>

        {/* Two-Engine Radio Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <button
            type="button"
            disabled={isSwitchingEngine}
            onClick={() => handleSwitchEngine('playwright')}
            className={`text-left p-4 rounded-xl border-2 transition-all cursor-pointer disabled:opacity-60 ${
              status.activeEngine === 'playwright'
                ? 'border-emerald-500 bg-emerald-500/10'
                : isLight
                  ? 'border-slate-200 bg-slate-50 hover:border-emerald-400'
                  : 'border-white/10 bg-slate-950/50 hover:border-emerald-500/50'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-sm">
                <Monitor className="w-4 h-4 text-emerald-500" />
                <span>Built-In Browser (Playwright Chromium)</span>
              </div>
              {status.activeEngine === 'playwright' && (
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-emerald-500 text-white">
                  Active
                </span>
              )}
            </div>
            <p className={`text-[11px] mt-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              No Chrome extension required. Automatically switches OFF the extension system and opens a live visual browser window right below so you watch every step.
            </p>
          </button>

          <button
            type="button"
            disabled={isSwitchingEngine}
            onClick={() => handleSwitchEngine('extension')}
            className={`text-left p-4 rounded-xl border-2 transition-all cursor-pointer disabled:opacity-60 ${
              status.activeEngine === 'extension'
                ? 'border-sky-500 bg-sky-500/10'
                : isLight
                  ? 'border-slate-200 bg-slate-50 hover:border-sky-400'
                  : 'border-white/10 bg-slate-950/50 hover:border-sky-500/50'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-bold text-sm">
                <Globe className="w-4 h-4 text-sky-500" />
                <span>Chrome Companion Extension (Your Sign-Ins)</span>
              </div>
              {status.activeEngine === 'extension' && (
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-sky-500 text-white">
                  Active
                </span>
              )}
            </div>
            <p className={`text-[11px] mt-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              Requires pairing the Vixora Chrome Extension once. Operates inside your own signed-in Chrome tabs (cookies &amp; passwords stay strictly inside Chrome).
            </p>
          </button>
        </div>

        {notice && (
          <div
            className={`px-3.5 py-2.5 rounded-xl border text-xs flex items-start justify-between gap-3 ${
              notice.type === 'ok'
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-500'
                : 'border-red-500/40 bg-red-500/10 text-red-500'
            }`}
          >
            <span>{notice.text}</span>
            <button type="button" onClick={() => setNotice(null)} className="shrink-0 opacity-70 hover:opacity-100 cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* ================================================================= */}
      {/* MODE A: BUILT-IN VISUAL PLAYWRIGHT BROWSER                        */}
      {/* ================================================================= */}
      {status.activeEngine === 'playwright' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Live Chromium Browser Window */}
          <div className={`lg:col-span-8 rounded-2xl border overflow-hidden ${cardBg}`}>
            {/* Browser Chrome Toolbar */}
            <div className={`px-3.5 py-2.5 border-b flex flex-wrap items-center gap-2 ${
              isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-950 border-white/10'
            }`}>
              <div className="flex items-center gap-1.5 mr-1 shrink-0" aria-hidden="true">
                <span className="w-2.5 h-2.5 rounded-full bg-red-400" />
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleOpenPlaywrightBrowser();
                }}
                className="flex-1 min-w-[180px] flex items-center gap-1.5"
              >
                <input
                  value={pwUrlInput}
                  onChange={(e) => setPwUrlInput(e.target.value)}
                  placeholder="Enter public URL (e.g. https://example.com)"
                  className={`flex-1 px-3 py-1.5 rounded-lg border text-xs font-mono outline-none ${inputCls}`}
                />
                <button
                  type="submit"
                  disabled={isOpeningPw}
                  className="px-3 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-400 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {isOpeningPw ? 'Opening...' : 'Go'}
                </button>
              </form>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  title="Desktop viewport (1440x900)"
                  onClick={() => handlePlaywrightTool('browser_set_viewport', { viewport: 'desktop' }).catch((e) => setNotice({ type: 'err', text: e.message }))}
                  className={`p-1.5 rounded-lg border cursor-pointer ${
                    pw.viewport === 'desktop'
                      ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-500'
                      : isLight
                        ? 'border-slate-300 text-slate-500'
                        : 'border-white/15 text-slate-400'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  title="Mobile viewport (390x844)"
                  onClick={() => handlePlaywrightTool('browser_set_viewport', { viewport: 'mobile' }).catch((e) => setNotice({ type: 'err', text: e.message }))}
                  className={`p-1.5 rounded-lg border cursor-pointer ${
                    pw.viewport === 'mobile'
                      ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-500'
                      : isLight
                        ? 'border-slate-300 text-slate-500'
                        : 'border-white/15 text-slate-400'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                </button>
                {pw.running ? (
                  <button
                    type="button"
                    title="Close Browser"
                    onClick={handleClosePlaywrightBrowser}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-600/90 hover:bg-red-500 text-white text-[11px] font-bold cursor-pointer"
                  >
                    <Power className="w-3 h-3" />
                    Close
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isOpeningPw}
                    onClick={() => handleOpenPlaywrightBrowser('')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                  >
                    <Play className="w-3 h-3" />
                    Launch
                  </button>
                )}
              </div>
            </div>

            {/* Live Action Status Strip */}
            <div className={`px-3.5 py-2 border-b flex items-center justify-between gap-2 text-[11px] ${
              isLight ? 'bg-white border-slate-200 text-slate-700' : 'bg-slate-900 border-white/10 text-slate-300'
            }`}>
              <div className="flex items-center gap-2 min-w-0">
                <span className={`w-2 h-2 rounded-full shrink-0 ${pw.isTaskRunning ? 'bg-orange-500 animate-ping' : pw.running ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                <span className="font-semibold truncate">
                  {pw.lastActionLabel || (pw.running ? 'Browser ready — watching live' : 'Browser idle — click Launch or run a task to open it')}
                </span>
              </div>
              <span className="text-[10px] font-mono opacity-70 shrink-0">
                {pw.viewport.toUpperCase()} {pw.dimensions.width}×{pw.dimensions.height}
              </span>
            </div>

            {/* Live Viewport Canvas */}
            <div className={`p-3 flex items-center justify-center min-h-[380px] ${
              isLight ? 'bg-slate-200/70' : 'bg-slate-950/90'
            }`}>
              {isSafeImageDataUrl(pw.lastFrameDataUrl) ? (
                <div
                  className={`relative w-full overflow-hidden shadow-2xl border ${
                    pw.viewport === 'mobile'
                      ? 'max-w-[340px] mx-auto rounded-[2rem] border-4 border-slate-700 bg-black'
                      : 'rounded-xl border-white/15 bg-white'
                  }`}
                >
                  <img
                    src={pw.lastFrameDataUrl}
                    alt={pw.title || 'Live Vixora Playwright browser view'}
                    className="w-full h-auto block"
                  />
                  {pw.isTaskRunning && (
                    <div className="absolute bottom-3 left-3 right-3 px-3 py-2 rounded-xl bg-slate-950/88 border border-emerald-400/50 text-white text-[11px] font-semibold flex items-center gap-2 backdrop-blur-md shadow-lg">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                      <span className="truncate">{pw.lastActionLabel || 'Agent working...'}</span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-center space-y-3 py-12 px-4 max-w-md">
                  <div className="w-14 h-14 mx-auto rounded-2xl bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-emerald-500">
                    <Monitor className="w-7 h-7" />
                  </div>
                  <h3 className="text-sm font-bold">Watch Vixora Browse Live</h3>
                  <p className={`text-xs leading-relaxed ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                    Click <strong>Launch Browser</strong> above or run any task on the right. Every page load, click, scroll, and typing step streams right into this window.
                  </p>
                  <button
                    type="button"
                    disabled={isOpeningPw}
                    onClick={() => handleOpenPlaywrightBrowser('')}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {isOpeningPw ? 'Launching Chromium...' : 'Open Live Browser Now'}
                  </button>
                </div>
              )}
            </div>

            {/* Bottom Live Controls */}
            <div className={`px-3.5 py-2.5 border-t flex flex-wrap items-center gap-2 ${
              isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-900/90 border-white/10'
            }`}>
              <button
                type="button"
                disabled={!pw.running}
                onClick={() => handlePlaywrightTool('browser_scroll', { direction: 'up', amount: 650 }).catch((e) => setNotice({ type: 'err', text: e.message }))}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer disabled:opacity-40 ${
                  isLight ? 'border-slate-300 hover:bg-slate-100' : 'border-white/15 hover:bg-white/10'
                }`}
              >
                <ArrowUp className="w-3 h-3" /> Scroll Up
              </button>
              <button
                type="button"
                disabled={!pw.running}
                onClick={() => handlePlaywrightTool('browser_scroll', { direction: 'down', amount: 650 }).catch((e) => setNotice({ type: 'err', text: e.message }))}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer disabled:opacity-40 ${
                  isLight ? 'border-slate-300 hover:bg-slate-100' : 'border-white/15 hover:bg-white/10'
                }`}
              >
                <ArrowDown className="w-3 h-3" /> Scroll Down
              </button>
              <button
                type="button"
                disabled={!pw.running}
                onClick={async () => {
                  try {
                    const res = await handlePlaywrightTool('browser_extract_text', { maxLength: 5000 });
                    setExtractedView({ title: res.title || 'Page Text', url: res.url || '', text: res.text || '' });
                  } catch (e: any) {
                    setNotice({ type: 'err', text: e.message });
                  }
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer disabled:opacity-40 ${
                  isLight ? 'border-slate-300 hover:bg-slate-100' : 'border-white/15 hover:bg-white/10'
                }`}
              >
                <Eye className="w-3 h-3" /> Read Text
              </button>
              <button
                type="button"
                disabled={!pw.running}
                onClick={() => handlePlaywrightTool('browser_take_screenshot', { format: 'jpeg' }).catch((e) => setNotice({ type: 'err', text: e.message }))}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer disabled:opacity-40 ${
                  isLight ? 'border-slate-300 hover:bg-slate-100' : 'border-white/15 hover:bg-white/10'
                }`}
              >
                <Camera className="w-3 h-3" /> Refresh View
              </button>
            </div>
          </div>

          {/* Right: Autonomous Task Runner & Live Step Feed */}
          <div className="lg:col-span-4 space-y-4">
            <div className={`p-4 rounded-2xl border space-y-3 ${cardBg}`}>
              <h2 className="text-sm font-bold flex items-center gap-2">
                <Play className="w-4 h-4 text-emerald-500" />
                Run Autonomous Web Task
              </h2>
              <form onSubmit={handleRunPlaywrightTask} className="space-y-2.5">
                <textarea
                  rows={3}
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  placeholder='Example: "Open https://example.com, read the content, and summarize it"'
                  className={`w-full px-3 py-2 rounded-xl border text-xs outline-none resize-none ${inputCls}`}
                />
                <button
                  type="submit"
                  disabled={isPwBusy || !goal.trim()}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer disabled:opacity-45"
                >
                  {isPwBusy ? 'Agent Working Live...' : 'Run & Watch in Browser'}
                </button>
              </form>
              <div className="flex flex-wrap gap-1.5">
                {pwSamples.map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => setGoal(sample)}
                    className={`text-[10px] text-left px-2.5 py-1 rounded-lg border cursor-pointer ${
                      isLight
                        ? 'bg-slate-50 border-slate-200 hover:border-emerald-400 text-slate-700'
                        : 'bg-slate-950/60 border-white/10 hover:border-emerald-400 text-slate-300'
                    }`}
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </div>

            {(pw.lastAnswer || pw.steps.length > 0) && (
              <div className={`p-4 rounded-2xl border space-y-2.5 ${cardBg}`}>
                <h2 className="text-xs font-bold uppercase tracking-wide opacity-75">Agent Live Steps</h2>
                {pw.lastAnswer && (
                  <div className={`p-2.5 rounded-xl border text-xs whitespace-pre-wrap leading-relaxed ${subCardBg}`}>
                    {pw.lastAnswer}
                  </div>
                )}
                <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                  {pw.steps.map((s) => (
                    <div key={`${s.step}_${s.timestamp}`} className={`p-2 rounded-lg border text-[11px] ${subCardBg}`}>
                      <div className="flex items-center justify-between gap-2 font-semibold">
                        <span className="truncate">
                          {s.step}. {s.label}
                        </span>
                        <span className={`text-[9px] uppercase font-bold ${s.ok ? 'text-emerald-500' : 'text-red-500'}`}>
                          {s.ok ? 'OK' : 'ERR'}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {extractedView && (
              <div className={`p-4 rounded-2xl border space-y-1.5 ${cardBg}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold truncate">{extractedView.title}</span>
                  <button type="button" onClick={() => setExtractedView(null)} className="text-[10px] opacity-70 cursor-pointer">
                    Close
                  </button>
                </div>
                <pre className="text-[11px] whitespace-pre-wrap max-h-48 overflow-y-auto font-sans opacity-90">
                  {extractedView.text}
                </pre>
              </div>
            )}

            <div className={`p-3.5 rounded-xl border flex items-center gap-2 text-[11px] ${subCardBg}`}>
              <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
              <span>Public HTTP/HTTPS sites only. Password, OTP, and card fields are protected automatically.</span>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* MODE B: CHROME COMPANION EXTENSION (YOUR SIGNED-IN CHROME)        */}
      {/* ================================================================= */}
      {status.activeEngine === 'extension' && (
        <>
          {status.pendingApproval && (
            <div className="p-4 rounded-2xl border-2 border-amber-500 bg-amber-500/10 shadow-xl space-y-3">
              <div className="flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <h2 className="text-sm font-black text-amber-500">Approval Required Before Continuing</h2>
                  <p className={`text-xs mt-0.5 ${isLight ? 'text-slate-800' : 'text-slate-200'}`}>
                    <strong>{status.pendingApproval.summary}</strong> — {status.pendingApproval.reason}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isResolvingApproval}
                  onClick={() => handleApproval(true)}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  Approve &amp; Execute
                </button>
                <button
                  type="button"
                  disabled={isResolvingApproval}
                  onClick={() => handleApproval(false)}
                  className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  Reject &amp; Stop
                </button>
              </div>
            </div>
          )}

          {/* Setup & Pairing */}
          <div className={`p-5 rounded-2xl border space-y-4 ${cardBg}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-sky-500" />
                  Pair Your Signed-In Chrome Browser
                </h2>
                <p className={`text-[11px] mt-0.5 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  Install the upgraded autonomous MV3 Side Panel agent (v2.0) with a smooth virtual cursor, dedicated orange <strong>AI Agent</strong> tab group, and optional standalone Gemini key or zero-key Vixora pairing.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href="/api/browser-agent/extension.zip"
                  download="vixora-chrome-companion.zip"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download Extension (.zip)
                </a>
                <select
                  value={status.confirmMode}
                  onChange={(e) => handleConfirmMode(e.target.value === 'every' ? 'every' : 'sensitive')}
                  className={`px-2.5 py-2 rounded-xl border text-xs font-semibold outline-none ${inputCls}`}
                >
                  <option value="sensitive">Ask on sensitive actions</option>
                  <option value="every">Confirm every action</option>
                </select>
                {status.pairedDeviceCount > 0 && !confirmUnpair && (
                  <button
                    type="button"
                    onClick={() => setConfirmUnpair(true)}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-red-500/30 bg-red-500/10 text-red-500 text-xs font-semibold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Unpair
                  </button>
                )}
                {confirmUnpair && (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleRevokeAll}
                      className="px-3 py-2 rounded-xl bg-red-600 text-white text-xs font-bold cursor-pointer"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmUnpair(false)}
                      className="px-2.5 py-2 rounded-xl border border-white/15 text-xs cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className={`p-3 rounded-xl border text-xs space-y-1 ${subCardBg}`}>
                <p className="font-black uppercase text-[10px] text-sky-500">1. Download &amp; Unzip</p>
                <p>Unzip <code className="font-mono text-[11px]">vixora-chrome-companion.zip</code> to a permanent folder.</p>
              </div>
              <div className={`p-3 rounded-xl border text-xs space-y-1 ${subCardBg}`}>
                <p className="font-black uppercase text-[10px] text-sky-500">2. Load in Chrome</p>
                <p>Visit <code className="font-mono text-[11px]">chrome://extensions</code> &rarr; Developer mode &rarr; Load unpacked.</p>
              </div>
              <div className={`p-3 rounded-xl border text-xs space-y-2 ${subCardBg}`}>
                <p className="font-black uppercase text-[10px] text-sky-500">3. Pair with Code</p>
                <button
                  type="button"
                  onClick={() => handleGeneratePairingCode()}
                  disabled={isIssuingCode}
                  className="w-full py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {isIssuingCode ? 'Generating...' : 'Generate 6-Digit Code'}
                </button>
                {status.pairingCode && (
                  <div className="flex items-center justify-between px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-500/30">
                    <span className="font-mono text-sm font-black tracking-widest text-emerald-500">
                      {status.pairingCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy('pair_code', status.pairingCode || '')}
                      className="text-[11px] font-semibold text-emerald-500 cursor-pointer flex items-center gap-1"
                    >
                      {copiedKey === 'pair_code' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      Copy
                    </button>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2">
              <span className={`text-[11px] font-semibold shrink-0 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                Server URL:
              </span>
              <code className={`flex-1 px-3 py-1.5 rounded-lg border text-[11px] font-mono break-all ${inputCls}`}>
                {serverOrigin}
              </code>
              <button
                type="button"
                onClick={() => handleCopy('server_url', serverOrigin)}
                className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-white/15 text-[11px] font-semibold cursor-pointer"
              >
                {copiedKey === 'server_url' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                Copy URL
              </button>
            </div>
            <p className={`text-[11px] flex items-center gap-1.5 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              <Lock className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
              Your cookies, OTPs, and passwords never leave Chrome.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className={`lg:col-span-7 p-5 rounded-2xl border space-y-4 ${cardBg}`}>
              <h2 className="text-sm font-bold flex items-center gap-2">
                <Play className="w-4 h-4 text-sky-500" />
                Run Task in Your Signed-In Chrome
              </h2>
              <form onSubmit={handleRunExtensionTask} className="space-y-2.5">
                <textarea
                  rows={3}
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  placeholder='Example: "Summarize my active YouTube Studio tab"'
                  className={`w-full px-3.5 py-2.5 rounded-xl border text-xs outline-none resize-none ${inputCls}`}
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="submit"
                    disabled={!status.connected || isExtBusy || !goal.trim()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold cursor-pointer disabled:opacity-45"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {isExtBusy ? 'Running in Chrome...' : 'Run in My Chrome'}
                  </button>
                  {isExtBusy && (
                    <button
                      type="button"
                      onClick={handleStopTask}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-600 text-white text-xs font-bold cursor-pointer"
                    >
                      <Square className="w-3.5 h-3.5" /> Stop
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!status.connected || isCapturing}
                    onClick={handleCaptureExtScreenshot}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-white/15 text-xs font-semibold cursor-pointer disabled:opacity-45"
                  >
                    <Camera className="w-3.5 h-3.5" /> Capture Tab
                  </button>
                </div>
              </form>
              <div className="flex flex-wrap gap-1.5">
                {extSamples.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setGoal(s)}
                    className={`text-[10px] px-2.5 py-1 rounded-lg border cursor-pointer ${subCardBg}`}
                  >
                    {s}
                  </button>
                ))}
              </div>
              {status.activeTask && (
                <div className={`p-3 rounded-xl border space-y-2 ${subCardBg}`}>
                  <div className="flex items-center justify-between gap-2 text-xs font-bold">
                    <span className="truncate">{status.activeTask.goal}</span>
                    <span className="text-[10px] uppercase text-sky-500">{status.activeTask.status}</span>
                  </div>
                  {status.activeTask.finalMessage && <p className="text-xs">{status.activeTask.finalMessage}</p>}
                </div>
              )}
              {isSafeImageDataUrl(screenshotDataUrl) && (
                <img src={screenshotDataUrl} alt="Chrome tab capture" className="w-full rounded-xl border border-white/10" />
              )}
            </div>

            <div className={`lg:col-span-5 p-5 rounded-2xl border space-y-3 ${cardBg}`}>
              <h2 className="text-sm font-bold">Open Chrome Tabs ({status.tabs.length})</h2>
              <form onSubmit={handleOpenExtUrl} className="flex gap-2">
                <input
                  value={openUrlInput}
                  onChange={(e) => setOpenUrlInput(e.target.value)}
                  placeholder="Open URL in Chrome..."
                  className={`flex-1 px-3 py-2 rounded-xl border text-xs outline-none ${inputCls}`}
                />
                <button
                  type="submit"
                  disabled={!status.connected || !openUrlInput.trim()}
                  className="px-3.5 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold cursor-pointer disabled:opacity-45"
                >
                  Open
                </button>
              </form>
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {status.tabs.map((tab) => {
                  const extUrl = safeExternalUrl(tab.url);
                  return (
                    <div key={tab.id} className={`p-2.5 rounded-xl border space-y-1.5 ${subCardBg}`}>
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold truncate">{tab.active ? '● ' : ''}{tab.title}</p>
                          <p className="text-[10px] font-mono opacity-65 truncate">{tab.url}</p>
                        </div>
                        {extUrl && (
                          <a href={extUrl} target="_blank" rel="noopener noreferrer" className="opacity-60 hover:opacity-100">
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => runDirectExtensionCommand('switch_tab', { tabId: tab.id }).catch((e) => setNotice({ type: 'err', text: e.message }))}
                          className="text-[10px] px-2 py-1 rounded border border-white/15 cursor-pointer"
                        >
                          Focus
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReadExtTab(tab.id)}
                          className="text-[10px] px-2 py-1 rounded border border-white/15 cursor-pointer"
                        >
                          Read
                        </button>
                        <button
                          type="button"
                          onClick={() => runDirectExtensionCommand('close_tab', { tabId: tab.id }).catch((e) => setNotice({ type: 'err', text: e.message }))}
                          className="text-[10px] px-2 py-1 rounded border border-red-500/30 text-red-500 cursor-pointer ml-auto"
                        >
                          Close
                        </button>
                      </div>
                    </div>
                  );
                })}
                {status.tabs.length === 0 && (
                  <p className="text-xs text-center opacity-60 py-6">
                    {status.connected ? 'No tabs reported yet.' : 'Pair your Chrome extension to see tabs.'}
                  </p>
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {/* Android Mobile Bridge (Native Kotlin Companion — independent of Chrome mode) */}
      <div className={`p-5 rounded-2xl border space-y-3 ${cardBg}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#E67E22]/15 border border-[#E67E22]/30 flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4 text-[#E67E22]" />
            </div>
            <div>
              <h2 className="text-sm font-bold flex items-center gap-2">
                Android Mobile Bridge
                <span
                  className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                    status.android.connected
                      ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-500'
                      : 'bg-slate-500/10 border-slate-500/25 opacity-75'
                  }`}
                >
                  {status.android.connected ? 'Connected' : 'Offline'}
                </span>
                {status.android.emergencyStop && (
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border border-red-500/40 bg-red-500/15 text-red-500">
                    Emergency Stop
                  </span>
                )}
              </h2>
              <p className={`text-[11px] ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                Native Android companion app with <strong className="font-mono text-[10px]">{VIXORA_AGENT_PUBLIC_URL}</strong> built in. Controlled directly by <strong>Vixora Live Voice</strong> and <strong>Text Chat</strong>.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="https://github.com/goodgiftdigital/Agent-Vixora/releases/latest/download/vixora-android.apk"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#E67E22]/40 text-[#E67E22] hover:bg-[#E67E22]/10 text-xs font-bold"
            >
              <Download className="w-3.5 h-3.5" />
              Download latest APK
            </a>
            <button
              type="button"
              onClick={() => handleGeneratePairingCode()}
              disabled={isIssuingCode}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#E67E22] hover:bg-[#cf6d17] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <KeyRound className="w-3.5 h-3.5" />
              {isIssuingCode ? 'Generating...' : 'Generate & Auto-Connect'}
            </button>
            {status.android.connected && (
              <button
                type="button"
                onClick={async () => {
                  const nextActive = !status.android.emergencyStop;
                  await fetch('/api/browser-agent/android/stop', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ active: nextActive }),
                  }).catch(() => {});
                  fetchStatus();
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                  status.android.emergencyStop
                    ? 'bg-emerald-600 text-white'
                    : 'bg-red-600 hover:bg-red-500 text-white'
                }`}
              >
                <Square className="w-3 h-3" />
                {status.android.emergencyStop ? 'Resume' : 'Emergency Stop'}
              </button>
            )}
          </div>
        </div>

        {status.pairingCode && (
          <div className={`p-3.5 rounded-xl border border-[#E67E22]/35 bg-[#E67E22]/10 flex flex-col sm:flex-row items-center gap-4`}>
            {pairQrDataUrl && (
              <img
                src={pairQrDataUrl}
                alt="Scan with Android phone to auto-connect"
                className="w-32 h-32 rounded-xl bg-white p-1.5 border border-[#E67E22]/30 shrink-0"
              />
            )}
            <div className="space-y-2 flex-1 min-w-0 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold">Code (10 min):</span>
                <strong className="font-mono tracking-widest text-base text-[#E67E22]">{status.pairingCode}</strong>
                <button
                  type="button"
                  onClick={() => handleCopy('android_pair_code', status.pairingCode || '')}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-[#E67E22]/40 text-[10px] font-bold text-[#E67E22] cursor-pointer"
                >
                  {copiedKey === 'android_pair_code' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  Copy Code
                </button>
              </div>
              <p className="text-[11px] opacity-80">
                Scan the QR code, tap <strong>Open in Android App</strong> on your phone, or paste the auto-connect link inside the Android app — URL and code fill and pair automatically.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {pairUri && (
                  <>
                    <a
                      href={pairUri}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#E67E22] hover:bg-[#cf6d17] text-white text-[11px] font-bold"
                    >
                      <ExternalLink className="w-3 h-3" />
                      Open in Android App
                    </a>
                    <button
                      type="button"
                      onClick={() => handleCopy('android_pair_uri', pairUri)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-white/20 text-[11px] font-semibold cursor-pointer"
                    >
                      {copiedKey === 'android_pair_uri' ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                      Copy Auto-Connect Link
                    </button>
                  </>
                )}
                {serverOrigin && serverOrigin !== VIXORA_AGENT_PUBLIC_URL && (
                  <button
                    type="button"
                    onClick={() => {
                      const nextTarget = pairTargetUrl === VIXORA_AGENT_PUBLIC_URL ? serverOrigin : VIXORA_AGENT_PUBLIC_URL;
                      setPairTargetUrl(nextTarget);
                      handleGeneratePairingCode(nextTarget);
                    }}
                    className="px-2 py-1.5 rounded-lg border border-white/15 text-[10px] font-semibold cursor-pointer"
                  >
                    Target: {pairTargetUrl === VIXORA_AGENT_PUBLIC_URL ? 'agentvixora.ai.studio' : 'This Preview'}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Vision, Screen Tags, Cursor & Field Editor */}
        {status.android.connected && (
          <div className={`p-3.5 rounded-xl border space-y-3 ${subCardBg}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-[#E67E22]" />
                Vixora Vision, Screen Tags &amp; Live Cursor
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleAndroidCommand('tag_screen', { showOverlay: true })}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#E67E22]/15 border border-[#E67E22]/35 text-[#E67E22] text-[10px] font-bold cursor-pointer"
                >
                  <Tag className="w-3 h-3" />
                  Tag Screen
                </button>
                <button
                  type="button"
                  onClick={() => handleAndroidCommand('clear_tags')}
                  className="px-2.5 py-1 rounded-lg border border-white/15 text-[10px] font-semibold cursor-pointer"
                >
                  Clear Tags
                </button>
                <button
                  type="button"
                  onClick={handleRunAndroidVision}
                  disabled={isRunningVision}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600/20 border border-emerald-500/35 text-emerald-400 text-[10px] font-bold cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="w-3 h-3" />
                  {isRunningVision ? 'Analyzing...' : 'Vision Analyze'}
                </button>
                <button
                  type="button"
                  onClick={() => handleAndroidCommand('cursor_hide')}
                  className="px-2.5 py-1 rounded-lg border border-white/15 text-[10px] font-semibold cursor-pointer"
                >
                  Hide Cursor
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-[11px]">
              <input
                type="text"
                value={editTagInput}
                onChange={(e) => setEditTagInput(e.target.value.replace(/[^\d]/g, '').slice(0, 3))}
                placeholder="Tag #"
                className={`sm:col-span-2 px-2.5 py-1.5 rounded-lg border text-xs outline-none ${inputCls}`}
              />
              <select
                value={editModeInput}
                onChange={(e) => setEditModeInput(e.target.value as any)}
                className={`sm:col-span-2 px-2 py-1.5 rounded-lg border text-xs outline-none ${inputCls}`}
              >
                <option value="replace">Replace</option>
                <option value="append">Append</option>
                <option value="clear">Clear</option>
              </select>
              <input
                type="text"
                value={editTextInput}
                onChange={(e) => setEditTextInput(e.target.value)}
                placeholder="New text for tagged field..."
                disabled={editModeInput === 'clear'}
                className={`sm:col-span-6 px-2.5 py-1.5 rounded-lg border text-xs outline-none ${inputCls}`}
              />
              <button
                type="button"
                onClick={() => {
                  const params: Record<string, any> = { mode: editModeInput };
                  if (editTagInput) params.tag = Number(editTagInput);
                  if (editModeInput !== 'clear') params.text = editTextInput;
                  handleAndroidCommand('edit_field', params);
                }}
                className="sm:col-span-2 px-2.5 py-1.5 rounded-lg bg-[#E67E22] hover:bg-[#cf6d17] text-white text-[11px] font-bold cursor-pointer"
              >
                Edit Field
              </button>
            </div>

            {visionOutput && (
              <div className="p-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/5 text-[11px] whitespace-pre-wrap leading-relaxed">
                {visionOutput}
              </div>
            )}
          </div>
        )}

        {/* Autonomous Android Agent Task Manager */}
        <div className={`p-3.5 rounded-xl border space-y-3 ${subCardBg}`}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#E67E22]" />
              Android Agent Tasks ({status.androidTasks.length})
            </span>
          </div>
          <form onSubmit={handleCreateAndroidTask} className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={androidTaskGoal}
              onChange={(e) => setAndroidTaskGoal(e.target.value)}
              placeholder="e.g. Open Chrome, search Goodgift Digital, and summarize the top result"
              className={`flex-1 px-3 py-1.5 rounded-lg border text-xs outline-none ${inputCls}`}
            />
            <button
              type="submit"
              disabled={!androidTaskGoal.trim() || !status.android.connected}
              className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#E67E22] hover:bg-[#cf6d17] text-white text-xs font-bold cursor-pointer disabled:opacity-45"
            >
              <Play className="w-3 h-3" />
              Create &amp; Run
            </button>
          </form>

          {status.androidTasks.length > 0 && (
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {status.androidTasks.slice(0, 10).map((t) => (
                <div key={t.id} className="p-2.5 rounded-lg border border-white/10 bg-black/15 space-y-1.5 text-[11px]">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold">{t.goal}</p>
                      <p className="text-[10px] opacity-65">{t.lastSummary || t.status} • {t.steps.length} step(s)</p>
                      {t.status === 'scheduled' && t.scheduledFor && (
                        <p className="text-[10px] text-sky-400 inline-flex items-center gap-1 mt-0.5">
                          <Clock className="w-3 h-3" />
                          Scheduled: {new Date(t.scheduledFor).toLocaleString()}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <span
                        className={`text-[9px] font-bold uppercase px-1.5 py-0.5 rounded ${
                          t.status === 'awaiting_verification'
                            ? 'bg-amber-500/20 text-amber-400'
                            : t.status === 'scheduled'
                            ? 'bg-sky-500/20 text-sky-400'
                            : 'bg-[#E67E22]/15 text-[#E67E22]'
                        }`}
                      >
                        {t.status.replace('_', ' ')}
                      </span>
                      {t.status === 'running' || t.status === 'awaiting_verification' ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleControlAndroidTask(t.id, 'pause')}
                            className="p-1 rounded border border-amber-500/30 text-amber-400 cursor-pointer"
                            title="Pause"
                          >
                            <Pause className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleControlAndroidTask(t.id, 'stop')}
                            className="p-1 rounded border border-red-500/30 text-red-400 cursor-pointer"
                            title="Stop"
                          >
                            <Square className="w-3 h-3" />
                          </button>
                        </>
                      ) : t.status !== 'completed' ? (
                        <button
                          type="button"
                          onClick={() => handleControlAndroidTask(t.id, 'resume')}
                          className="p-1 rounded border border-emerald-500/30 text-emerald-400 cursor-pointer"
                          title="Run"
                        >
                          <Play className="w-3 h-3" />
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => handleControlAndroidTask(t.id, 'delete')}
                        className="p-1 rounded border border-white/15 opacity-70 hover:text-red-400 cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Synced Mobile Chat & Real-Time Verification */}
        <div className={`p-3.5 rounded-xl border space-y-3 ${subCardBg}`}>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold flex items-center gap-1.5">
              <MessageSquare className="w-3.5 h-3.5 text-[#E67E22]" />
              Synced Mobile Chat &amp; Live Voice Transcripts ({status.androidChat.length})
            </span>
            {status.androidChat.length > 0 && (
              <button
                type="button"
                onClick={handleClearAndroidChat}
                className="text-[10px] opacity-65 hover:opacity-100 hover:text-red-400 cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          {status.pendingAndroidVerification && (
            <div className="p-3 rounded-lg border border-amber-500/50 bg-amber-500/10 space-y-2 text-[11px]">
              <p className="font-bold text-amber-400 flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5" />
                Vixora Needs Verification ({status.pendingAndroidVerification.source})
              </p>
              <p className="font-semibold">{status.pendingAndroidVerification.question}</p>
              {status.pendingAndroidVerification.context && (
                <p className="text-[10px] opacity-75">{status.pendingAndroidVerification.context}</p>
              )}
              <div className="flex flex-wrap gap-1.5">
                {status.pendingAndroidVerification.options.map((opt, idx) => {
                  const isCancel = /cancel|deny|stop|no/i.test(opt);
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => handleRespondAndroidVerification(status.pendingAndroidVerification!.id, !isCancel, opt)}
                      className={`px-2.5 py-1 rounded-md text-[10px] font-bold cursor-pointer ${
                        idx === 0 && !isCancel
                          ? 'bg-[#E67E22] hover:bg-[#cf6d17] text-white'
                          : isCancel
                          ? 'border border-red-500/40 text-red-400'
                          : 'border border-white/20'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={verificationReplyInput}
                  onChange={(e) => setVerificationReplyInput(e.target.value)}
                  placeholder="Or type custom reply..."
                  className={`flex-1 px-2.5 py-1 rounded-md border text-[11px] outline-none ${inputCls}`}
                />
                <button
                  type="button"
                  disabled={!verificationReplyInput.trim()}
                  onClick={() => handleRespondAndroidVerification(status.pendingAndroidVerification!.id, true, verificationReplyInput.trim())}
                  className="px-2.5 py-1 rounded-md bg-[#E67E22] text-white text-[10px] font-bold disabled:opacity-45 cursor-pointer"
                >
                  Reply
                </button>
              </div>
            </div>
          )}

          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
            {status.androidChat.length === 0 ? (
              <p className="text-[11px] opacity-60">
                Messages and Live Voice turns from the Android app appear here in real time.
              </p>
            ) : (
              status.androidChat.slice(-20).map((m) => (
                <div
                  key={m.id}
                  className={`p-2 rounded-lg border text-[11px] ${
                    m.role === 'user'
                      ? 'border-[#E67E22]/35 bg-[#E67E22]/10 ml-6'
                      : 'border-white/10 bg-black/15 mr-6'
                  }`}
                >
                  <div className="flex items-center gap-1.5 mb-0.5 text-[9px] font-bold uppercase opacity-70">
                    <span>{m.role === 'user' ? 'User' : m.role === 'system' ? 'System' : 'Vixora'}</span>
                    {m.channel === 'voice' && (
                      <span className="inline-flex items-center gap-0.5 text-emerald-400">
                        <Mic className="w-2.5 h-2.5" /> Voice
                      </span>
                    )}
                    {m.actionBadge && <span className="text-[#E67E22]">• {m.actionBadge}</span>}
                  </div>
                  <p className="whitespace-pre-wrap">{m.text}</p>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleSendAndroidChat} className="flex gap-2">
            <input
              type="text"
              value={androidChatInput}
              onChange={(e) => setAndroidChatInput(e.target.value)}
              placeholder="Send a live chat message to Vixora Android..."
              className={`flex-1 px-3 py-1.5 rounded-lg border text-xs outline-none ${inputCls}`}
            />
            <button
              type="submit"
              disabled={!androidChatInput.trim() || isSendingAndroidChat}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#E67E22] hover:bg-[#cf6d17] text-white text-xs font-bold cursor-pointer disabled:opacity-45"
            >
              <Send className="w-3 h-3" />
              {isSendingAndroidChat ? 'Sending...' : 'Send'}
            </button>
          </form>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px]">
          <div className={`p-3 rounded-xl border ${subCardBg}`}>
            <p className="font-bold uppercase text-[10px] opacity-65">Active Phone</p>
            <p className="font-semibold mt-0.5 truncate">
              {status.android.connected
                ? status.android.label || status.android.model || 'Android Device'
                : 'No phone connected'}
            </p>
            {status.android.connected && status.android.model && (
              <p className="opacity-65 truncate">
                {status.android.model} {status.android.osVersion ? `• Android ${status.android.osVersion}` : ''}
              </p>
            )}
          </div>
          <div className={`p-3 rounded-xl border ${subCardBg}`}>
            <p className="font-bold uppercase text-[10px] opacity-65">Permissions</p>
            <p className="font-semibold mt-0.5">
              Accessibility: {status.android.accessibilityEnabled ? 'Enabled' : 'Off'}
            </p>
            <p className="opacity-65">
              Screen capture: {status.android.screenCaptureActive ? 'Active (consented)' : 'Off'}
            </p>
          </div>
          <div className={`p-3 rounded-xl border ${subCardBg}`}>
            <p className="font-bold uppercase text-[10px] opacity-65">Foreground App</p>
            <p className="font-semibold mt-0.5 truncate">
              {status.android.lastScreen?.windowTitle || status.android.lastScreen?.packageName || '—'}
            </p>
            <p className="opacity-65 truncate">
              {status.android.networkType ? `Network: ${status.android.networkType}` : 'Waiting for telemetry'}
              {typeof status.android.batteryLevel === 'number' ? ` • ${status.android.batteryLevel}%` : ''}
            </p>
          </div>
        </div>

        {/* Built-In Agent URL + Interactive Android Setup Wizard */}
        <div className={`p-3.5 rounded-xl border space-y-3 ${subCardBg}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[11px] font-bold">Android Setup Wizard</span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#E67E22]/15 text-[#E67E22] border border-[#E67E22]/30 truncate">
                {VIXORA_AGENT_PUBLIC_URL}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => handleCopy('vixora_agent_url', VIXORA_AGENT_PUBLIC_URL)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-white/15 text-[10px] font-semibold cursor-pointer"
              >
                {copiedKey === 'vixora_agent_url' ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                Copy URL
              </button>
              <button
                type="button"
                onClick={() => setShowAndroidWizard((prev) => !prev)}
                className="px-2 py-1 rounded-lg border border-white/15 text-[10px] font-semibold cursor-pointer"
              >
                {showAndroidWizard ? 'Hide Guide' : 'Show Guide'}
              </button>
            </div>
          </div>

          {showAndroidWizard && (
            <div className="space-y-2.5 text-[11px]">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <div className={`p-2.5 rounded-lg border ${status.pairingCode || status.android.connected || status.android.pairedAndroidCount > 0 ? 'border-emerald-500/35 bg-emerald-500/5' : 'border-white/10'}`}>
                  <p className="font-bold text-[10px] uppercase text-[#E67E22]">
                    1. Built-In Vixora Agent URL
                  </p>
                  <p className="opacity-80 mt-0.5">
                    The Android app comes pre-configured with <code className="font-mono text-[10px]">{VIXORA_AGENT_PUBLIC_URL}</code>. Open the app and complete Step 1 of its built-in Setup Wizard.
                  </p>
                </div>

                <div className={`p-2.5 rounded-lg border ${status.android.connected ? 'border-emerald-500/35 bg-emerald-500/5' : status.pairingCode ? 'border-[#E67E22]/40 bg-[#E67E22]/5' : 'border-white/10'}`}>
                  <p className="font-bold text-[10px] uppercase text-[#E67E22]">
                    2. One-Tap Auto-Connect {status.android.connected ? '✓' : ''}
                  </p>
                  <p className="opacity-80 mt-0.5">
                    Click <strong>Generate &amp; Auto-Connect</strong> above, then scan the QR code or tap <strong>Open in Android App</strong> — the app auto-fills the URL and 6-digit code and connects automatically.
                  </p>
                </div>

                <div className={`p-2.5 rounded-lg border ${status.android.accessibilityEnabled ? 'border-emerald-500/35 bg-emerald-500/5' : 'border-white/10'}`}>
                  <p className="font-bold text-[10px] uppercase text-[#E67E22]">
                    3. Enable Accessibility {status.android.accessibilityEnabled ? '✓' : ''}
                  </p>
                  <p className="opacity-80 mt-0.5">
                    In Android Settings → Accessibility → Installed apps → <strong>GGD AI Agent Bridge</strong> → On. On Samsung Galaxy A16 (Android 13–15), if blocked as <em>Restricted setting</em>: Settings → Apps → GGD Mobile Bridge → <strong>⋮</strong> → <strong>Allow restricted settings</strong>.
                  </p>
                </div>

                <div className={`p-2.5 rounded-lg border ${status.android.connected && status.android.accessibilityEnabled ? 'border-emerald-500/35 bg-emerald-500/5' : 'border-white/10'}`}>
                  <p className="font-bold text-[10px] uppercase text-[#E67E22]">
                    4. Vision, Cursor, Tags &amp; Tasks
                  </p>
                  <p className="opacity-80 mt-0.5">
                    Use the <strong>Agent</strong> tab inside the Android app, the panels above, or ask Vixora Voice/Chat: <em>&ldquo;Analyze my phone screen with Vision&rdquo;</em>, <em>&ldquo;Tag everything on screen&rdquo;</em>, <em>&ldquo;Edit tag #3 to say Hello&rdquo;</em>, or <em>&ldquo;Create a task on my phone&rdquo;</em>.
                  </p>
                </div>
              </div>
              {serverOrigin && serverOrigin !== VIXORA_AGENT_PUBLIC_URL && (
                <p className="text-[10px] opacity-65">
                  Testing on this preview server instead? Use <code className="font-mono">{serverOrigin}</code> in Step 1 of the Android Setup Wizard.
                </p>
              )}
            </div>
          )}
        </div>

        {isSafeImageDataUrl(status.android.lastFrameDataUrl) && (
          <div className={`p-3 rounded-xl border space-y-2 ${subCardBg}`}>
            <p className="text-[10px] font-bold uppercase opacity-65">Last Consented Android Screen Frame</p>
            <img
              src={status.android.lastFrameDataUrl}
              alt="Consented Android screen capture frame"
              className="max-h-72 mx-auto rounded-lg border border-white/10"
            />
          </div>
        )}

        {status.pairedDevices.some((d) => d.deviceType === 'android') && (
          <div className="space-y-1.5">
            <p className="text-[10px] font-bold uppercase opacity-65">Paired Android Devices</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {status.pairedDevices
                .filter((d) => d.deviceType === 'android')
                .map((device) => (
                  <div
                    key={device.id}
                    className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 text-[11px] ${subCardBg}`}
                  >
                    <div className="min-w-0">
                      <p className="font-semibold truncate">{device.label}</p>
                      <p className="text-[10px] opacity-65 truncate">
                        {[device.model, device.osVersion ? `Android ${device.osVersion}` : null].filter(Boolean).join(' • ') || device.id}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch('/api/browser-agent/revoke', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({ deviceId: device.id }),
                        }).catch(() => {});
                        fetchStatus();
                      }}
                      className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-500/30 text-red-500 text-[10px] font-semibold cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                      Revoke
                    </button>
                  </div>
                ))}
            </div>
          </div>
        )}
      </div>

      {/* Activity Log (Shared across both engines) */}
      <div className={`p-4 rounded-2xl border space-y-2.5 ${cardBg}`}>
        <h2 className="text-xs font-bold uppercase tracking-wide opacity-75">Recent Browser Activity</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
          {status.logs.length === 0 ? (
            <p className="text-xs opacity-60 py-2">No browser actions recorded yet.</p>
          ) : (
            status.logs.slice(0, 14).map((entry) => (
              <div key={entry.id} className={`p-2 rounded-lg border text-[11px] flex items-start justify-between gap-2 ${subCardBg}`}>
                <div className="min-w-0">
                  <p className="font-semibold">
                    {entry.action} {entry.source && <span className="text-[9px] uppercase opacity-55">({entry.source})</span>}
                  </p>
                  <p className="opacity-75 truncate">{entry.detail}</p>
                </div>
                <span className="text-[9px] opacity-55 shrink-0 tabular-nums">
                  {new Date(entry.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
