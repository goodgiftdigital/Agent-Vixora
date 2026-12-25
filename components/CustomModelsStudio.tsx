import React, { useEffect, useMemo, useState } from 'react';
import {
  Brain,
  Check,
  Code2,
  Copy,
  Database,
  ExternalLink,
  Flame,
  Globe,
  Layers,
  Lock,
  MessageSquare,
  Mic,
  Pin,
  Play,
  Plug,
  Plus,
  RefreshCw,
  Rocket,
  Search,
  Send,
  Server,
  Sparkles,
  Terminal,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  CloudRunAppItem,
  ConversationTurnRecord,
  CustomAiModel,
  CustomModelDomain,
  McpServerConfig,
  MemoryCategory,
  RegisteredAppItem,
  RegisteredAppProvider,
  VixoraMemoryEntry,
} from '../types';
import {
  syncFirebaseDeleteCustomModel,
  syncFirebaseDeleteMcpServer,
  syncFirebaseDeleteMemory,
  syncFirebaseDeleteRegisteredApp,
  syncFirebaseFetchConversationSnapshot,
  syncFirebaseFetchMcpServers,
  syncFirebaseFetchRegisteredApps,
  syncFirebaseSaveCloudRunApp,
  syncFirebaseSaveCustomModel,
  syncFirebaseSaveMcpServer,
  syncFirebaseSaveMemory,
  syncFirebaseSaveRegisteredApp,
} from '../services/firebaseService';

export interface CustomModelsStudioProps {
  themeMode: 'light' | 'dark';
  initialSection?: 'models' | 'memory' | 'cloud-run' | 'mcp';
  standaloneModelSlug?: string;
  onMemoriesChanged?: (memories: VixoraMemoryEntry[]) => void;
  onModelsChanged?: (models: CustomAiModel[]) => void;
}

const DOMAIN_OPTIONS: Array<{ value: CustomModelDomain; label: string }> = [
  { value: 'general', label: 'General & Executive AI' },
  { value: 'software_engineering', label: 'Software & Cloud Run Engineering' },
  { value: 'marketing_pr', label: 'Advertising, Marketing & PR' },
  { value: 'education', label: 'Education & Phonics Tutoring' },
  { value: 'finance', label: 'Finance & Business Ops' },
  { value: 'customer_support', label: 'Customer Support & Sales' },
  { value: 'creative_media', label: 'Creative & Video Production' },
];

const BASE_MODEL_OPTIONS = [
  { value: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen (Balanced Agentic)' },
  { value: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash Lite (Fast Low-Latency)' },
  { value: 'gemini-3.1-pro-preview', label: 'Gemini 3.1 Pro (Deep Reasoning)' },
];

const MEMORY_CATEGORIES: Array<{ value: MemoryCategory | 'all'; label: string }> = [
  { value: 'all', label: 'All Categories' },
  { value: 'user_profile', label: 'User Profile' },
  { value: 'preferences', label: 'Preferences' },
  { value: 'domain_knowledge', label: 'Domain Knowledge' },
  { value: 'project_context', label: 'Project Context' },
  { value: 'coding_patterns', label: 'Coding & Cloud Run' },
  { value: 'learned_lessons', label: 'Learned Corrections' },
  { value: 'workflows', label: 'Workflows' },
];

export const CustomModelsStudio: React.FC<CustomModelsStudioProps> = ({
  themeMode,
  initialSection = 'models',
  standaloneModelSlug,
  onMemoriesChanged,
  onModelsChanged,
}) => {
  const isLight = themeMode === 'light';
  const [section, setSection] = useState<'models' | 'memory' | 'cloud-run' | 'mcp'>(initialSection);

  // Models state
  const [models, setModels] = useState<CustomAiModel[]>([]);
  const [selectedModelId, setSelectedModelId] = useState<string>('');
  const [modelTab, setModelTab] = useState<'configure' | 'train' | 'test' | 'publish'>('configure');
  const [isLoadingModels, setIsLoadingModels] = useState(false);
  const [isSavingModel, setIsSavingModel] = useState(false);
  const [isTrainingModel, setIsTrainingModel] = useState(false);
  const [modelNotice, setModelNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // New model drawer
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: '',
    domain: 'general' as CustomModelDomain,
    tagline: '',
    persona: '',
    systemInstructions: '',
    baseModel: 'gemini-4-hydrogen',
    temperature: 0.4,
    useGlobalMemory: true,
  });

  // Model edits & training inputs
  const [editDraft, setEditDraft] = useState<Partial<CustomAiModel>>({});
  const [newExampleInput, setNewExampleInput] = useState('');
  const [newExampleOutput, setNewExampleOutput] = useState('');
  const [newExampleNotes, setNewExampleNotes] = useState('');
  const [newDocTitle, setNewDocTitle] = useState('');
  const [newDocContent, setNewDocContent] = useState('');

  // Playground state
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState<
    Array<{ id: string; role: 'user' | 'model'; text: string; latencyMs?: number; memoriesApplied?: number }>
  >([]);
  const [isTestingModel, setIsTestingModel] = useState(false);
  const [correctingMsg, setCorrectingMsg] = useState<{ userPrompt: string; badOutput: string } | null>(null);
  const [correctionExpected, setCorrectionExpected] = useState('');
  const [correctionRule, setCorrectionRule] = useState('');

  // Copy states
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Structured Memory state
  const [memories, setMemories] = useState<VixoraMemoryEntry[]>([]);
  const [memoryCategoryFilter, setMemoryCategoryFilter] = useState<MemoryCategory | 'all'>('all');
  const [memorySearch, setMemorySearch] = useState('');
  const [autoLearnEnabled, setAutoLearnEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('vixora_autolearn_enabled_v1');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [newMemoryForm, setNewMemoryForm] = useState({
    category: 'domain_knowledge' as MemoryCategory,
    title: '',
    content: '',
    factsText: '',
    tagsText: '',
    importance: 'medium' as 'high' | 'medium' | 'low',
    pinned: false,
  });
  const [isSavingMemory, setIsSavingMemory] = useState(false);

  // Cloud Run Apps & Unified App Registry state
  const [cloudRunEnv, setCloudRunEnv] = useState<any>(null);
  const [cloudRunApps, setCloudRunApps] = useState<CloudRunAppItem[]>([]);
  const [selectedCloudAppId, setSelectedCloudAppId] = useState<string>('');
  const [cloudRunPrompt, setCloudRunPrompt] = useState('');
  const [cloudRunAppName, setCloudRunAppName] = useState('');
  const [isBuildingCloudApp, setIsBuildingCloudApp] = useState(false);
  const [cloudRunViewTab, setCloudRunViewTab] = useState<'preview' | 'endpoints' | 'bundle'>('preview');
  const [endpointTestResult, setEndpointTestResult] = useState<string>('');
  const [registeredApps, setRegisteredApps] = useState<RegisteredAppItem[]>([]);
  const [registryFilter, setRegistryFilter] = useState<RegisteredAppProvider | 'all'>('all');
  const [showRegisterAppForm, setShowRegisterAppForm] = useState(false);
  const [registerAppForm, setRegisterAppForm] = useState<{
    name: string;
    provider: RegisteredAppProvider;
    liveUrl: string;
    description: string;
  }>({ name: '', provider: 'vercel', liveUrl: '', description: '' });
  const [isRegisteringApp, setIsRegisteringApp] = useState(false);
  const [isPublishingCloudAppId, setIsPublishingCloudAppId] = useState<string | null>(null);

  // Retentive Conversation Memory (Chat & Live Voice) state
  const [conversationTurns, setConversationTurns] = useState<ConversationTurnRecord[]>([]);
  const [conversationChannelFilter, setConversationChannelFilter] = useState<'all' | 'chat' | 'voice'>('all');
  const [conversationQuery, setConversationQuery] = useState('');
  const [lastConversationLabel, setLastConversationLabel] = useState('');
  const [isLoadingConversations, setIsLoadingConversations] = useState(false);

  // Custom MCP Servers state
  const [mcpServers, setMcpServers] = useState<McpServerConfig[]>([]);
  const [mcpForm, setMcpForm] = useState({ name: '', url: '', description: '', bearerToken: '' });
  const [isSavingMcp, setIsSavingMcp] = useState(false);
  const [isDiscoveringMcpId, setIsDiscoveringMcpId] = useState<string | null>(null);
  const [mcpNotice, setMcpNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [mcpRunnerServerId, setMcpRunnerServerId] = useState<string>('');
  const [mcpRunnerToolName, setMcpRunnerToolName] = useState<string>('');
  const [mcpRunnerArgs, setMcpRunnerArgs] = useState<string>('{}');
  const [mcpRunnerOutput, setMcpRunnerOutput] = useState<string>('');
  const [isRunningMcpTool, setIsRunningMcpTool] = useState(false);

  // Vixora Built-in Hosted MCP Server state (for Claude, ChatGPT, Cursor & AI Agents)
  const [mcpServerInfo, setMcpServerInfo] = useState<{
    mcpUrl: string;
    protocolVersion: string;
    transport: string;
    authRequired: boolean;
    toolCount: number;
    resourceCount: number;
    tools: Array<{ name: string; description: string }>;
    claudeCodeCmd: string;
    claudeDesktopConfig: Record<string, any>;
    chatgptHint: string;
  } | null>(null);
  const [isTestingOwnMcp, setIsTestingOwnMcp] = useState(false);
  const [mcpEndpointTestResult, setMcpEndpointTestResult] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  const loadModels = async () => {
    setIsLoadingModels(true);
    try {
      const res = await fetch('/api/models');
      const data = await res.json();
      if (data.ok && Array.isArray(data.models)) {
        setModels(data.models);
        onModelsChanged?.(data.models);
        if (standaloneModelSlug) {
          const matched = data.models.find(
            (m: CustomAiModel) => m.slug.toLowerCase() === standaloneModelSlug.toLowerCase()
          );
          if (matched) setSelectedModelId(matched.id);
        } else if (!selectedModelId && data.models.length > 0) {
          setSelectedModelId(data.models[0].id);
        }
      }
    } catch (err) {
      console.warn('Failed loading models:', err);
    } finally {
      setIsLoadingModels(false);
    }
  };

  const loadMemories = async () => {
    try {
      const res = await fetch('/api/memory');
      const data = await res.json();
      if (data.ok && Array.isArray(data.memories)) {
        setMemories(data.memories);
        onMemoriesChanged?.(data.memories);
      }
    } catch (err) {
      console.warn('Failed loading memories:', err);
    }
  };

  const loadCloudRun = async () => {
    try {
      const [infoRes, appsRes, regRes, fbReg] = await Promise.all([
        fetch('/api/cloud-run/info').then((r) => r.json()).catch(() => null),
        fetch('/api/cloud-run/apps').then((r) => r.json()).catch(() => null),
        fetch('/api/apps/registry').then((r) => r.json()).catch(() => null),
        syncFirebaseFetchRegisteredApps().catch(() => [] as RegisteredAppItem[]),
      ]);
      if (infoRes?.ok) setCloudRunEnv(infoRes.env);
      if (appsRes?.ok && Array.isArray(appsRes.apps)) {
        setCloudRunApps(appsRes.apps);
        if (!selectedCloudAppId && appsRes.apps.length > 0) {
          setSelectedCloudAppId(appsRes.apps[0].id);
        }
      }
      const serverApps: RegisteredAppItem[] = regRes?.ok && Array.isArray(regRes.apps) ? regRes.apps : [];
      const mergedMap = new Map<string, RegisteredAppItem>();
      [...(fbReg || []), ...serverApps].forEach((item) => {
        if (item?.id) mergedMap.set(item.id, item);
      });
      setRegisteredApps(
        Array.from(mergedMap.values()).sort(
          (a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime()
        )
      );
    } catch (err) {
      console.warn('Failed loading Cloud Run & App Registry workspace:', err);
    }
  };

  const loadConversations = async (queryOverride?: string, channelOverride?: 'all' | 'chat' | 'voice') => {
    setIsLoadingConversations(true);
    try {
      const q = (queryOverride ?? conversationQuery).trim();
      const ch = channelOverride ?? conversationChannelFilter;
      const params = new URLSearchParams();
      params.set('limit', '40');
      if (ch !== 'all') params.set('channel', ch);
      if (q) params.set('query', q);
      const res = await fetch(`/api/memory/conversations?${params.toString()}`);
      const data = await res.json();
      if (data?.ok) {
        let turns: ConversationTurnRecord[] = Array.isArray(data.turns) ? data.turns : [];
        if (turns.length === 0 && !q && ch === 'all') {
          const fbTurns = await syncFirebaseFetchConversationSnapshot().catch(() => []);
          if (fbTurns.length > 0) {
            turns = fbTurns;
            fetch('/api/memory/conversations/sync', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ turns: fbTurns }),
            }).catch(() => {});
          }
        }
        setConversationTurns(turns.slice().reverse());
        setLastConversationLabel(
          data.snapshot?.lastChannel
            ? `${data.snapshot.lastChannel === 'voice' ? 'Live Voice Call' : 'Text Chat'} · ${data.snapshot.lastSessionTitle || 'Recent session'}`
            : ''
        );
      }
    } catch (err) {
      console.warn('Failed loading conversation turns:', err);
    } finally {
      setIsLoadingConversations(false);
    }
  };

  const loadMcpServers = async () => {
    try {
      const [srvRes, fbServers] = await Promise.all([
        fetch('/api/mcp/servers').then((r) => r.json()).catch(() => null),
        syncFirebaseFetchMcpServers().catch(() => [] as McpServerConfig[]),
      ]);
      const srvList: McpServerConfig[] = srvRes?.ok && Array.isArray(srvRes.servers) ? srvRes.servers : [];
      if (srvList.length === 0 && fbServers.length > 0) {
        const synced = await fetch('/api/mcp/servers/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ servers: fbServers }),
        }).then((r) => r.json()).catch(() => null);
        if (synced?.ok && Array.isArray(synced.servers)) {
          setMcpServers(synced.servers);
          return;
        }
      }
      const merged = new Map<string, McpServerConfig>();
      [...fbServers, ...srvList].forEach((s) => {
        if (s?.id) merged.set(s.id, s);
      });
      setMcpServers(Array.from(merged.values()));
    } catch (err) {
      console.warn('Failed loading MCP servers:', err);
    }
  };

  const loadMcpServerInfo = async () => {
    try {
      const res = await fetch('/api/mcp/server-info');
      const data = await res.json();
      if (data?.ok && data.mcpUrl) {
        setMcpServerInfo(data);
      }
    } catch (err) {
      console.warn('Failed loading built-in MCP info:', err);
    }
  };

  const handleTestOwnMcpEndpoint = async () => {
    setIsTestingOwnMcp(true);
    setMcpEndpointTestResult(null);
    const start = Date.now();
    try {
      const res = await fetch('/mcp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
      });
      const elapsed = Date.now() - start;
      if (res.status === 401) {
        setMcpEndpointTestResult({
          ok: false,
          text: `Endpoint online (${elapsed}ms) — protected by VIXORA_MCP_API_KEY bearer token.`,
        });
        return;
      }
      const data = await res.json();
      const toolsList = Array.isArray(data?.result?.tools) ? data.result.tools : [];
      if (res.ok && toolsList.length > 0) {
        setMcpEndpointTestResult({
          ok: true,
          text: `Live & ready (${elapsed}ms) — ${toolsList.length} tools exposed: ${toolsList.map((t: any) => t.name).join(', ')}`,
        });
      } else {
        setMcpEndpointTestResult({
          ok: false,
          text: data?.error?.message || `Unexpected response (HTTP ${res.status}).`,
        });
      }
    } catch (err: any) {
      setMcpEndpointTestResult({ ok: false, text: err?.message || 'Failed reaching /mcp endpoint.' });
    } finally {
      setIsTestingOwnMcp(false);
    }
  };

  const handleConnectMcpServer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mcpForm.name.trim() || !mcpForm.url.trim()) return;
    setIsSavingMcp(true);
    setMcpNotice(null);
    try {
      const res = await fetch('/api/mcp/servers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: mcpForm.name.trim(),
          url: mcpForm.url.trim(),
          description: mcpForm.description.trim(),
          bearerToken: mcpForm.bearerToken.trim() || undefined,
          autoDiscover: true,
        }),
      });
      const data = await res.json();
      if (!data?.ok || !data.server) {
        throw new Error(data?.error || 'Could not connect MCP server.');
      }
      const saved: McpServerConfig = data.server;
      setMcpServers((prev) => [saved, ...prev.filter((s) => s.id !== saved.id)]);
      syncFirebaseSaveMcpServer(saved).catch(() => {});
      setMcpForm({ name: '', url: '', description: '', bearerToken: '' });
      setMcpNotice({
        type: saved.lastStatus === 'connected' ? 'ok' : 'err',
        text:
          saved.lastStatus === 'connected'
            ? `Connected "${saved.name}" (${saved.discoveredTools.length} tools discovered).`
            : `Saved "${saved.name}", discovery note: ${saved.lastError || 'check endpoint URL/auth'}`,
      });
    } catch (err: any) {
      setMcpNotice({ type: 'err', text: err?.message || 'Failed to connect MCP server.' });
    } finally {
      setIsSavingMcp(false);
    }
  };

  const handleDiscoverMcpServer = async (server: McpServerConfig) => {
    setIsDiscoveringMcpId(server.id);
    setMcpNotice(null);
    try {
      const res = await fetch(`/api/mcp/servers/${encodeURIComponent(server.id)}/discover`, { method: 'POST' });
      const data = await res.json();
      if (data?.server) {
        const updated: McpServerConfig = data.server;
        setMcpServers((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
        syncFirebaseSaveMcpServer(updated).catch(() => {});
        setMcpNotice({
          type: updated.lastStatus === 'connected' ? 'ok' : 'err',
          text:
            updated.lastStatus === 'connected'
              ? `Refreshed "${updated.name}" — ${updated.discoveredTools.length} tools ready (${updated.lastLatencyMs || 0}ms).`
              : `Discovery failed for "${updated.name}": ${updated.lastError || 'unreachable'}`,
        });
      }
    } catch (err: any) {
      setMcpNotice({ type: 'err', text: err?.message || 'Discovery failed.' });
    } finally {
      setIsDiscoveringMcpId(null);
    }
  };

  const handleToggleMcpServer = async (server: McpServerConfig) => {
    try {
      const res = await fetch(`/api/mcp/servers/${encodeURIComponent(server.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: !server.enabled }),
      });
      const data = await res.json();
      if (data?.ok && data.server) {
        setMcpServers((prev) => prev.map((s) => (s.id === data.server.id ? data.server : s)));
        syncFirebaseSaveMcpServer(data.server).catch(() => {});
      }
    } catch {}
  };

  const handleDeleteMcpServer = async (serverId: string) => {
    try {
      await fetch(`/api/mcp/servers/${encodeURIComponent(serverId)}`, { method: 'DELETE' });
      setMcpServers((prev) => prev.filter((s) => s.id !== serverId));
      syncFirebaseDeleteMcpServer(serverId).catch(() => {});
      if (mcpRunnerServerId === serverId) {
        setMcpRunnerServerId('');
        setMcpRunnerToolName('');
      }
    } catch {}
  };

  const handleRunMcpTool = async () => {
    if (!mcpRunnerServerId || !mcpRunnerToolName.trim()) return;
    setIsRunningMcpTool(true);
    setMcpRunnerOutput('');
    try {
      let parsedArgs: Record<string, any> = {};
      if (mcpRunnerArgs.trim()) {
        parsedArgs = JSON.parse(mcpRunnerArgs);
      }
      const res = await fetch('/api/mcp/servers/call', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          serverIdOrName: mcpRunnerServerId,
          toolName: mcpRunnerToolName.trim(),
          arguments: parsedArgs,
        }),
      });
      const data = await res.json();
      setMcpRunnerOutput(JSON.stringify(data, null, 2));
    } catch (err: any) {
      setMcpRunnerOutput(JSON.stringify({ ok: false, error: err?.message || 'Invalid JSON arguments or tool call failed.' }, null, 2));
    } finally {
      setIsRunningMcpTool(false);
    }
  };

  useEffect(() => {
    loadModels();
    loadMemories();
    loadCloudRun();
    loadConversations();
    loadMcpServers();
    loadMcpServerInfo();
  }, [standaloneModelSlug]);

  const activeModel = useMemo(
    () => models.find((m) => m.id === selectedModelId) || models[0] || null,
    [models, selectedModelId]
  );

  useEffect(() => {
    if (activeModel) {
      setEditDraft({
        name: activeModel.name,
        tagline: activeModel.tagline,
        domain: activeModel.domain,
        persona: activeModel.persona,
        systemInstructions: activeModel.systemInstructions,
        baseModel: activeModel.baseModel,
        temperature: activeModel.temperature,
        useGlobalMemory: activeModel.useGlobalMemory,
      });
      setChatMessages([]);
    }
  }, [activeModel?.id]);

  const filteredMemories = useMemo(() => {
    return memories.filter((m) => {
      if (memoryCategoryFilter !== 'all' && m.category !== memoryCategoryFilter) return false;
      if (memorySearch.trim()) {
        const q = memorySearch.trim().toLowerCase();
        const hay = `${m.title} ${m.content} ${m.facts.join(' ')} ${m.tags.join(' ')}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [memories, memoryCategoryFilter, memorySearch]);

  const activeCloudApp = useMemo(
    () => cloudRunApps.find((a) => a.id === selectedCloudAppId) || cloudRunApps[0] || null,
    [cloudRunApps, selectedCloudAppId]
  );

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {}
  };

  const handleCreateModel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createForm.name.trim()) return;
    setIsSavingModel(true);
    setModelNotice(null);
    try {
      const res = await fetch('/api/models', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(createForm),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Could not create model.');
      const created: CustomAiModel = data.model;
      syncFirebaseSaveCustomModel(created).catch(() => {});
      setModels((prev) => [created, ...prev]);
      setSelectedModelId(created.id);
      setShowCreateForm(false);
      setModelTab('train');
      setCreateForm({
        name: '',
        domain: 'general',
        tagline: '',
        persona: '',
        systemInstructions: '',
        baseModel: 'gemini-4-hydrogen',
        temperature: 0.4,
        useGlobalMemory: true,
      });
      setModelNotice({ type: 'ok', text: `Created "${created.name}". Now add training examples or test it.` });
    } catch (err: any) {
      setModelNotice({ type: 'err', text: err?.message || 'Creation failed.' });
    } finally {
      setIsSavingModel(false);
    }
  };

  const handleSaveModelConfig = async () => {
    if (!activeModel) return;
    setIsSavingModel(true);
    setModelNotice(null);
    try {
      const res = await fetch(`/api/models/${encodeURIComponent(activeModel.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editDraft),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Failed updating model.');
      syncFirebaseSaveCustomModel(data.model).catch(() => {});
      setModels((prev) => prev.map((m) => (m.id === data.model.id ? data.model : m)));
      setModelNotice({ type: 'ok', text: 'Model configuration saved.' });
    } catch (err: any) {
      setModelNotice({ type: 'err', text: err?.message || 'Save failed.' });
    } finally {
      setIsSavingModel(false);
    }
  };

  const handleAddExampleAndTrain = async (distillNow = true) => {
    if (!activeModel) return;
    setIsTrainingModel(true);
    setModelNotice(null);
    try {
      const payload: any = { runAiDistillation: distillNow };
      if (newExampleInput.trim() && newExampleOutput.trim()) {
        payload.examples = [
          {
            input: newExampleInput.trim(),
            expectedOutput: newExampleOutput.trim(),
            notes: newExampleNotes.trim() || undefined,
          },
        ];
      }
      if (newDocTitle.trim() && newDocContent.trim()) {
        payload.knowledgeDocs = [{ title: newDocTitle.trim(), content: newDocContent.trim() }];
      }
      const res = await fetch(`/api/models/${encodeURIComponent(activeModel.id)}/train`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Training failed.');
      syncFirebaseSaveCustomModel(data.model).catch(() => {});
      setModels((prev) => prev.map((m) => (m.id === data.model.id ? data.model : m)));
      setNewExampleInput('');
      setNewExampleOutput('');
      setNewExampleNotes('');
      setNewDocTitle('');
      setNewDocContent('');
      setModelNotice({ type: 'ok', text: data.trainingSummary || 'Model training cycle completed.' });
    } catch (err: any) {
      setModelNotice({ type: 'err', text: err?.message || 'Training failed.' });
    } finally {
      setIsTrainingModel(false);
    }
  };

  const handleTogglePublish = async () => {
    if (!activeModel) return;
    try {
      const res = await fetch(`/api/models/${encodeURIComponent(activeModel.id)}/publish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isPublished: !activeModel.isPublished }),
      });
      const data = await res.json();
      if (data.ok && data.model) {
        syncFirebaseSaveCustomModel(data.model).catch(() => {});
        setModels((prev) => prev.map((m) => (m.id === data.model.id ? data.model : m)));
        setModelNotice({
          type: 'ok',
          text: data.model.isPublished
            ? `Published "${data.model.name}" — REST API & Standalone Embed are now live.`
            : `Set "${data.model.name}" back to private draft.`,
        });
      }
    } catch (err: any) {
      setModelNotice({ type: 'err', text: err?.message || 'Publish update failed.' });
    }
  };

  const handleDeleteModel = async (id: string) => {
    try {
      const res = await fetch(`/api/models/${encodeURIComponent(id)}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.ok) {
        syncFirebaseDeleteCustomModel(id).catch(() => {});
        const next = models.filter((m) => m.id !== id);
        setModels(next);
        if (selectedModelId === id) {
          setSelectedModelId(next[0]?.id || '');
        }
      }
    } catch {}
  };

  const handleSendTestMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!activeModel || !chatInput.trim() || isTestingModel) return;
    const promptText = chatInput.trim();
    setChatInput('');
    const userMsg = { id: `u_${Date.now()}`, role: 'user' as const, text: promptText };
    const nextHistory = [...chatMessages, userMsg];
    setChatMessages(nextHistory);
    setIsTestingModel(true);
    try {
      const res = await fetch(`/api/models/${encodeURIComponent(activeModel.slug)}/invoke`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: promptText,
          history: chatMessages.map((m) => ({ role: m.role, text: m.text })),
          sandbox: true,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Model call failed.');
      setChatMessages((prev) => [
        ...prev,
        {
          id: `m_${Date.now()}`,
          role: 'model',
          text: data.output,
          latencyMs: data.latencyMs,
          memoriesApplied: data.memoriesApplied,
        },
      ]);
      loadModels();
    } catch (err: any) {
      setChatMessages((prev) => [
        ...prev,
        { id: `e_${Date.now()}`, role: 'model', text: `Error: ${err?.message || 'Invocation failed.'}` },
      ]);
    } finally {
      setIsTestingModel(false);
    }
  };

  const handleSubmitCorrectionTraining = async () => {
    if (!activeModel || !correctingMsg || !correctionExpected.trim()) return;
    setIsTrainingModel(true);
    try {
      const res = await fetch(`/api/models/${encodeURIComponent(activeModel.id)}/train`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          feedbackCorrection: {
            userPrompt: correctingMsg.userPrompt,
            badOutput: correctingMsg.badOutput,
            expectedOutput: correctionExpected.trim(),
            lessonRule: correctionRule.trim() || undefined,
          },
          runAiDistillation: true,
        }),
      });
      const data = await res.json();
      if (data.ok && data.model) {
        syncFirebaseSaveCustomModel(data.model).catch(() => {});
        setModels((prev) => prev.map((m) => (m.id === data.model.id ? data.model : m)));
        setCorrectingMsg(null);
        setCorrectionExpected('');
        setCorrectionRule('');
        setModelNotice({ type: 'ok', text: 'Correction added to training set and distilled into model rules!' });
        loadMemories();
      }
    } finally {
      setIsTrainingModel(false);
    }
  };

  const handleSaveNewMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemoryForm.title.trim() || !newMemoryForm.content.trim()) return;
    setIsSavingMemory(true);
    try {
      const facts = newMemoryForm.factsText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      const tags = newMemoryForm.tagsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await fetch('/api/memory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: newMemoryForm.category,
          title: newMemoryForm.title.trim(),
          content: newMemoryForm.content.trim(),
          facts,
          tags,
          source: 'explicit_teach',
          importance: newMemoryForm.importance,
          pinned: newMemoryForm.pinned,
        }),
      });
      const data = await res.json();
      if (data.ok && data.memory) {
        syncFirebaseSaveMemory(data.memory).catch(() => {});
        setNewMemoryForm({
          category: 'domain_knowledge',
          title: '',
          content: '',
          factsText: '',
          tagsText: '',
          importance: 'medium',
          pinned: false,
        });
        loadMemories();
      }
    } finally {
      setIsSavingMemory(false);
    }
  };

  const handleTogglePinMemory = async (entry: VixoraMemoryEntry) => {
    try {
      const res = await fetch(`/api/memory/${encodeURIComponent(entry.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: entry.title,
          content: entry.content,
          category: entry.category,
          pinned: !entry.pinned,
        }),
      });
      const data = await res.json();
      if (data.ok && data.memory) {
        syncFirebaseSaveMemory(data.memory).catch(() => {});
        loadMemories();
      }
    } catch {}
  };

  const handleDeleteMemory = async (id: string) => {
    try {
      await fetch(`/api/memory/${encodeURIComponent(id)}`, { method: 'DELETE' });
      syncFirebaseDeleteMemory(id).catch(() => {});
      loadMemories();
    } catch {}
  };

  const handleBuildCloudRunApp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cloudRunPrompt.trim() || isBuildingCloudApp) return;
    setIsBuildingCloudApp(true);
    try {
      const res = await fetch('/api/cloud-run/apps/build', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: cloudRunPrompt.trim(),
          name: cloudRunAppName.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || 'Failed building Cloud Run app.');
      syncFirebaseSaveCloudRunApp(data.app).catch(() => {});
      if (data.registeredApp) syncFirebaseSaveRegisteredApp(data.registeredApp).catch(() => {});
      setCloudRunPrompt('');
      setCloudRunAppName('');
      await loadCloudRun();
      setSelectedCloudAppId(data.app.id);
    } catch (err: any) {
      setEndpointTestResult(`Error: ${err?.message || 'Cloud Run build failed.'}`);
    } finally {
      setIsBuildingCloudApp(false);
    }
  };

  const handleTogglePublishCloudApp = async (app: CloudRunAppItem) => {
    setIsPublishingCloudAppId(app.id);
    try {
      const res = await fetch(`/api/cloud-run/apps/${encodeURIComponent(app.id)}/publish`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isPublished: !app.isPublished }),
      });
      const data = await res.json();
      if (res.ok && data.ok && data.app) {
        syncFirebaseSaveCloudRunApp(data.app).catch(() => {});
        if (data.registeredApp) syncFirebaseSaveRegisteredApp(data.registeredApp).catch(() => {});
        await loadCloudRun();
      }
    } finally {
      setIsPublishingCloudAppId(null);
    }
  };

  const handleRegisterHostedApp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!registerAppForm.name.trim() || !registerAppForm.liveUrl.trim()) return;
    setIsRegisteringApp(true);
    try {
      const res = await fetch('/api/apps/registry', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: registerAppForm.name.trim(),
          provider: registerAppForm.provider,
          liveUrl: registerAppForm.liveUrl.trim(),
          description: registerAppForm.description.trim() || `${registerAppForm.provider} hosted app`,
          status: 'live',
        }),
      });
      const data = await res.json();
      if (res.ok && data.ok && data.app) {
        syncFirebaseSaveRegisteredApp(data.app).catch(() => {});
        setRegisterAppForm({ name: '', provider: 'vercel', liveUrl: '', description: '' });
        setShowRegisterAppForm(false);
        await loadCloudRun();
      }
    } finally {
      setIsRegisteringApp(false);
    }
  };

  const handleDeleteRegisteredApp = async (item: RegisteredAppItem) => {
    await fetch(`/api/apps/registry/${encodeURIComponent(item.id)}`, { method: 'DELETE' }).catch(() => {});
    syncFirebaseDeleteRegisteredApp(item.id).catch(() => {});
    loadCloudRun();
  };

  const handleDeleteCloudApp = async (id: string) => {
    await fetch(`/api/cloud-run/apps/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => {});
    loadCloudRun();
  };

  const handleTestCloudRunEndpoint = async (app: CloudRunAppItem, ep: { path: string; method: 'GET' | 'POST' }) => {
    try {
      const url = `/apps/${app.slug}${ep.path}`;
      const res = await fetch(url, {
        method: ep.method,
        headers: ep.method === 'POST' ? { 'Content-Type': 'application/json' } : undefined,
        body: ep.method === 'POST' ? JSON.stringify({ test: true, source: 'vixora-cloud-run-workbench' }) : undefined,
      });
      const txt = await res.text();
      setEndpointTestResult(`${ep.method} ${url} -> HTTP ${res.status}\n${txt}`);
    } catch (err: any) {
      setEndpointTestResult(`Error: ${err?.message || 'Request failed'}`);
    }
  };

  const cardBg = isLight
    ? 'bg-white border-slate-200 text-slate-900'
    : 'bg-slate-900/90 border-white/10 text-slate-100';
  const subtleBg = isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/70 border-white/10';
  const inputCls = isLight
    ? 'bg-white border-slate-300 text-slate-900 placeholder-slate-400 focus:border-orange-500'
    : 'bg-slate-950 border-white/15 text-white placeholder-slate-500 focus:border-orange-500';

  // Standalone zero-navbar embed view (?model=<slug>)
  if (standaloneModelSlug) {
    return (
      <div className={`min-h-screen flex flex-col ${isLight ? 'bg-slate-50 text-slate-900' : 'bg-slate-950 text-white'}`}>
        <header className={`px-5 py-3.5 border-b flex items-center justify-between ${cardBg}`}>
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-orange-500 text-white flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm font-bold truncate">{activeModel?.name || standaloneModelSlug}</h1>
              <p className="text-xs text-slate-400 truncate">
                {activeModel?.tagline || 'Custom AI Model powered by Vixora Engine'}
              </p>
            </div>
          </div>
          {activeModel && (
            <span className="text-xs font-medium text-emerald-400 tabular-nums shrink-0">
              {activeModel.isPublished ? 'Published Live' : 'Draft Preview'}
            </span>
          )}
        </header>

        <main className="flex-1 max-w-3xl w-full mx-auto p-4 flex flex-col gap-3">
          {!activeModel && !isLoadingModels ? (
            <div className={`p-6 rounded-xl border text-center ${cardBg}`}>
              <p className="text-sm font-semibold">Custom model "{standaloneModelSlug}" was not found.</p>
            </div>
          ) : (
            <>
              <div className={`flex-1 rounded-xl border p-4 overflow-y-auto space-y-3 min-h-[380px] ${cardBg}`}>
                {chatMessages.length === 0 ? (
                  <div className="py-12 text-center text-sm text-slate-400">
                    Start chatting with {activeModel?.name}.
                  </div>
                ) : (
                  chatMessages.map((m) => (
                    <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                      <div
                        className={`max-w-[85%] rounded-xl px-4 py-2.5 text-sm whitespace-pre-wrap ${
                          m.role === 'user'
                            ? 'bg-orange-500 text-white'
                            : isLight
                            ? 'bg-slate-100 text-slate-900'
                            : 'bg-slate-800 text-slate-100'
                        }`}
                      >
                        {m.text}
                      </div>
                    </div>
                  ))
                )}
              </div>
              <form onSubmit={handleSendTestMessage} className="flex gap-2">
                <input
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder={`Message ${activeModel?.name || 'model'}...`}
                  className={`flex-1 px-4 py-2.5 rounded-xl border text-sm outline-none ${inputCls}`}
                />
                <button
                  type="submit"
                  disabled={isTestingModel || !chatInput.trim()}
                  className="px-4 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-white text-sm font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  <span>{isTestingModel ? 'Thinking...' : 'Send'}</span>
                </button>
              </form>
            </>
          )}
        </main>
      </div>
    );
  }

  const originUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const invokeUrl = activeModel ? `${originUrl}/api/models/${activeModel.slug}/invoke` : '';
  const embedModelUrl = activeModel ? `${originUrl}/?model=${activeModel.slug}` : '';

  return (
    <div className="space-y-5 animate-rise">
      {/* Studio Header & Navigation Tabs */}
      <div className={`p-5 rounded-2xl border shadow-sm ${cardBg}`}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight">
              AI Models, Memory &amp; Cloud Run Studio
            </h1>
            <p className={`text-xs mt-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              Build and train custom domain AI models, organize multi-domain structured memory, and launch full-stack Cloud Run apps.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {[
              { id: 'models' as const, label: 'Custom AI Models', icon: Layers, count: models.length },
              { id: 'memory' as const, label: 'Structured Memory', icon: Brain, count: memories.length },
              { id: 'mcp' as const, label: 'MCP Servers', icon: Plug, count: mcpServers.length },
              { id: 'cloud-run' as const, label: 'Cloud Run Apps', icon: Server, count: cloudRunApps.length },
            ].map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`px-3.5 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                    active
                      ? 'bg-orange-500 border-orange-500 text-white'
                      : isLight
                      ? 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                      : 'bg-slate-950 border-white/10 text-slate-300 hover:bg-white/5'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                  <span className={`tabular-nums text-[11px] ${active ? 'text-white/90' : 'text-slate-400'}`}>
                    {item.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ================================================================= */}
      {/* SECTION 1: CUSTOM AI MODELS BUILDER, TRAINER & PUBLISHER          */}
      {/* ================================================================= */}
      {section === 'models' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Model List Sidebar */}
          <div className={`lg:col-span-4 rounded-2xl border p-4 space-y-3 ${cardBg}`}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold">Your Custom Models</h2>
              <button
                type="button"
                onClick={() => setShowCreateForm((prev) => !prev)}
                className="px-3 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-400 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Model</span>
              </button>
            </div>

            {showCreateForm && (
              <form onSubmit={handleCreateModel} className={`p-3.5 rounded-xl border space-y-2.5 ${subtleBg}`}>
                <p className="text-xs font-bold">Create Custom AI Model</p>
                <input
                  required
                  value={createForm.name}
                  onChange={(e) => setCreateForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="Model name e.g. Legal Contract Analyst"
                  className={`w-full px-3 py-2 rounded-lg border text-xs outline-none ${inputCls}`}
                />
                <select
                  value={createForm.domain}
                  onChange={(e) => setCreateForm((p) => ({ ...p, domain: e.target.value as CustomModelDomain }))}
                  className={`w-full px-3 py-2 rounded-lg border text-xs outline-none ${inputCls}`}
                >
                  {DOMAIN_OPTIONS.map((d) => (
                    <option key={d.value} value={d.value}>
                      {d.label}
                    </option>
                  ))}
                </select>
                <input
                  value={createForm.persona}
                  onChange={(e) => setCreateForm((p) => ({ ...p, persona: e.target.value }))}
                  placeholder="Persona e.g. Senior Contracts Advisor"
                  className={`w-full px-3 py-2 rounded-lg border text-xs outline-none ${inputCls}`}
                />
                <textarea
                  rows={3}
                  value={createForm.systemInstructions}
                  onChange={(e) => setCreateForm((p) => ({ ...p, systemInstructions: e.target.value }))}
                  placeholder="Core instructions: what should this AI do and how should it answer?"
                  className={`w-full px-3 py-2 rounded-lg border text-xs outline-none ${inputCls}`}
                />
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={isSavingModel}
                    className="flex-1 py-2 rounded-lg bg-orange-500 hover:bg-orange-400 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {isSavingModel ? 'Creating...' : 'Create Model'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowCreateForm(false)}
                    className={`px-3 py-2 rounded-lg border text-xs font-medium cursor-pointer ${subtleBg}`}
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
              {models.map((m) => {
                const selected = activeModel?.id === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSelectedModelId(m.id)}
                    className={`w-full text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                      selected
                        ? 'border-orange-500 bg-orange-500/10'
                        : isLight
                        ? 'border-slate-200 hover:bg-slate-50'
                        : 'border-white/10 hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold truncate">{m.name}</span>
                      <span
                        className={`text-[10px] font-semibold shrink-0 ${
                          m.isPublished ? 'text-emerald-400' : 'text-slate-400'
                        }`}
                      >
                        {m.isPublished ? 'Published' : 'Draft'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 line-clamp-2 mt-1">{m.tagline}</p>
                    <div className="flex items-center justify-between mt-2 text-[10px] text-slate-400 tabular-nums">
                      <span>{m.trainingExamples.length} examples · {m.knowledgeDocs.length} docs</span>
                      <span>Readiness {m.readinessScore}%</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Model Workbench */}
          <div className={`lg:col-span-8 rounded-2xl border p-5 space-y-4 ${cardBg}`}>
            {!activeModel ? (
              <div className="py-12 text-center text-sm text-slate-400">
                Create or select a custom AI model to configure, train, test, and publish.
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-4">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h2 className="text-lg font-bold">{activeModel.name}</h2>
                      <span className="text-xs font-mono text-slate-400">/{activeModel.slug}</span>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {activeModel.persona} · {activeModel.trainingIterations} training runs ·{' '}
                      <span className="tabular-nums">{activeModel.invokeCount} API calls</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleTogglePublish}
                      className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                        activeModel.isPublished
                          ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/25'
                          : 'bg-orange-500 hover:bg-orange-400 text-white'
                      }`}
                    >
                      {activeModel.isPublished ? <Globe className="w-3.5 h-3.5" /> : <Rocket className="w-3.5 h-3.5" />}
                      <span>{activeModel.isPublished ? 'Published (Live)' : 'Publish Model'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteModel(activeModel.id)}
                      className="p-2 rounded-xl border border-red-500/30 text-red-400 hover:bg-red-500/10 cursor-pointer"
                      title="Delete custom model"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {modelNotice && (
                  <div
                    className={`px-3.5 py-2.5 rounded-xl border text-xs font-medium ${
                      modelNotice.type === 'ok'
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                        : 'bg-red-500/10 border-red-500/30 text-red-400'
                    }`}
                  >
                    {modelNotice.text}
                  </div>
                )}

                {/* Workbench Sub-tabs */}
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: 'configure' as const, label: '1. Configure Architecture' },
                    { id: 'train' as const, label: '2. Train & Knowledge' },
                    { id: 'test' as const, label: '3. Playground & Teach' },
                    { id: 'publish' as const, label: '4. Publish & API / Embed' },
                  ].map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setModelTab(t.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        modelTab === t.id
                          ? 'bg-orange-500/15 border-orange-500 text-orange-400'
                          : isLight
                          ? 'bg-slate-50 border-slate-200 text-slate-600'
                          : 'bg-slate-950 border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {/* SUB-TAB 1: CONFIGURE */}
                {modelTab === 'configure' && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-400 mb-1">Model Name</label>
                        <input
                          value={editDraft.name || ''}
                          onChange={(e) => setEditDraft((p) => ({ ...p, name: e.target.value }))}
                          className={`w-full px-3 py-2 rounded-lg border text-xs outline-none ${inputCls}`}
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-400 mb-1">Domain Specialty</label>
                        <select
                          value={editDraft.domain || 'general'}
                          onChange={(e) => setEditDraft((p) => ({ ...p, domain: e.target.value as CustomModelDomain }))}
                          className={`w-full px-3 py-2 rounded-lg border text-xs outline-none ${inputCls}`}
                        >
                          {DOMAIN_OPTIONS.map((d) => (
                            <option key={d.value} value={d.value}>
                              {d.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-400 mb-1">Base Gemini Engine</label>
                        <select
                          value={editDraft.baseModel || 'gemini-4-hydrogen'}
                          onChange={(e) => setEditDraft((p) => ({ ...p, baseModel: e.target.value }))}
                          className={`w-full px-3 py-2 rounded-lg border text-xs outline-none ${inputCls}`}
                        >
                          {BASE_MODEL_OPTIONS.map((b) => (
                            <option key={b.value} value={b.value}>
                              {b.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-400 mb-1 tabular-nums">
                          Temperature ({Number(editDraft.temperature ?? 0.4).toFixed(2)})
                        </label>
                        <input
                          type="range"
                          min="0"
                          max="1.2"
                          step="0.05"
                          value={editDraft.temperature ?? 0.4}
                          onChange={(e) => setEditDraft((p) => ({ ...p, temperature: Number(e.target.value) }))}
                          className="w-full accent-orange-500 mt-2"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">Persona &amp; Role</label>
                      <input
                        value={editDraft.persona || ''}
                        onChange={(e) => setEditDraft((p) => ({ ...p, persona: e.target.value }))}
                        className={`w-full px-3 py-2 rounded-lg border text-xs outline-none ${inputCls}`}
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                        System Instructions
                      </label>
                      <textarea
                        rows={5}
                        value={editDraft.systemInstructions || ''}
                        onChange={(e) => setEditDraft((p) => ({ ...p, systemInstructions: e.target.value }))}
                        className={`w-full px-3 py-2 rounded-lg border text-xs outline-none font-mono ${inputCls}`}
                      />
                    </div>

                    <label className="flex items-center gap-2 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editDraft.useGlobalMemory !== false}
                        onChange={(e) => setEditDraft((p) => ({ ...p, useGlobalMemory: e.target.checked }))}
                        className="rounded accent-orange-500"
                      />
                      <span>Attach Vixora Structured Multi-Domain Memory automatically during inference</span>
                    </label>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handleSaveModelConfig}
                        disabled={isSavingModel}
                        className="px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {isSavingModel ? 'Saving...' : 'Save Model Settings'}
                      </button>
                    </div>
                  </div>
                )}

                {/* SUB-TAB 2: TRAIN & KNOWLEDGE */}
                {modelTab === 'train' && (
                  <div className="space-y-4">
                    <div className={`p-4 rounded-xl border space-y-3 ${subtleBg}`}>
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-bold">Add Training Example (Input -&gt; Expected Output)</h3>
                        <span className="text-[11px] text-slate-400 tabular-nums">
                          Readiness: {activeModel.readinessScore}%
                        </span>
                      </div>
                      <input
                        value={newExampleInput}
                        onChange={(e) => setNewExampleInput(e.target.value)}
                        placeholder="Sample user prompt..."
                        className={`w-full px-3 py-2 rounded-lg border text-xs outline-none ${inputCls}`}
                      />
                      <textarea
                        rows={3}
                        value={newExampleOutput}
                        onChange={(e) => setNewExampleOutput(e.target.value)}
                        placeholder="Ideal assistant response you want the model to learn..."
                        className={`w-full px-3 py-2 rounded-lg border text-xs outline-none ${inputCls}`}
                      />
                      <input
                        value={newExampleNotes}
                        onChange={(e) => setNewExampleNotes(e.target.value)}
                        placeholder="Optional guidance note (e.g. 'Always include KPI table')"
                        className={`w-full px-3 py-2 rounded-lg border text-xs outline-none ${inputCls}`}
                      />
                    </div>

                    <div className={`p-4 rounded-xl border space-y-3 ${subtleBg}`}>
                      <h3 className="text-xs font-bold">Attach Domain Knowledge Document</h3>
                      <input
                        value={newDocTitle}
                        onChange={(e) => setNewDocTitle(e.target.value)}
                        placeholder="Document title (e.g. Pricing Policy / Goodgift PR Playbook)"
                        className={`w-full px-3 py-2 rounded-lg border text-xs outline-none ${inputCls}`}
                      />
                      <textarea
                        rows={3}
                        value={newDocContent}
                        onChange={(e) => setNewDocContent(e.target.value)}
                        placeholder="Paste facts, SOPs, product catalog, or policies..."
                        className={`w-full px-3 py-2 rounded-lg border text-xs outline-none ${inputCls}`}
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-slate-400 tabular-nums">
                        {activeModel.trainingExamples.length} examples · {activeModel.knowledgeDocs.length} docs ·{' '}
                        {activeModel.distilledRules.length} distilled rules
                      </span>
                      <button
                        type="button"
                        onClick={() => handleAddExampleAndTrain(true)}
                        disabled={isTrainingModel}
                        className="px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-50"
                      >
                        <Flame className="w-3.5 h-3.5" />
                        <span>{isTrainingModel ? 'Training & Distilling...' : 'Save Data & Train Model'}</span>
                      </button>
                    </div>

                    {activeModel.distilledRules.length > 0 && (
                      <div className={`p-4 rounded-xl border space-y-2 ${subtleBg}`}>
                        <p className="text-xs font-bold text-emerald-400">Compiled Training Rules</p>
                        <ul className="space-y-1 text-xs list-disc list-inside text-slate-300">
                          {activeModel.distilledRules.map((rule, i) => (
                            <li key={i}>{rule}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {activeModel.trainingExamples.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-xs font-bold text-slate-400">Training Dataset ({activeModel.trainingExamples.length})</p>
                        {activeModel.trainingExamples.map((ex) => (
                          <div key={ex.id} className={`p-3 rounded-xl border text-xs space-y-1 ${subtleBg}`}>
                            <p className="font-semibold text-orange-400">Input: {ex.input}</p>
                            <p className="text-slate-300 whitespace-pre-wrap">Target: {ex.expectedOutput}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* SUB-TAB 3: TEST PLAYGROUND & TEACH */}
                {modelTab === 'test' && (
                  <div className="space-y-3">
                    <div className={`rounded-xl border p-4 h-[340px] overflow-y-auto space-y-3 ${subtleBg}`}>
                      {chatMessages.length === 0 ? (
                        <div className="h-full flex flex-col items-center justify-center text-center text-xs text-slate-400">
                          <MessageSquare className="w-6 h-6 mb-2 opacity-60" />
                          <p>Send a prompt to test "{activeModel.name}" with its trained rules and structured memory.</p>
                        </div>
                      ) : (
                        chatMessages.map((msg, idx) => {
                          const prevUser = msg.role === 'model' ? chatMessages[idx - 1] : null;
                          return (
                            <div key={msg.id} className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}>
                              <div
                                className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-xs whitespace-pre-wrap ${
                                  msg.role === 'user'
                                    ? 'bg-orange-500 text-white'
                                    : isLight
                                    ? 'bg-white border border-slate-200 text-slate-900'
                                    : 'bg-slate-800 border border-white/10 text-slate-100'
                                }`}
                              >
                                {msg.text}
                              </div>
                              {msg.role === 'model' && (
                                <div className="flex items-center gap-3 mt-1 text-[10px] text-slate-400 tabular-nums">
                                  {msg.latencyMs !== undefined && <span>{msg.latencyMs} ms</span>}
                                  {msg.memoriesApplied !== undefined && <span>{msg.memoriesApplied} memories applied</span>}
                                  {prevUser && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setCorrectingMsg({ userPrompt: prevUser.text, badOutput: msg.text })
                                      }
                                      className="text-orange-400 hover:underline font-semibold cursor-pointer"
                                    >
                                      Correct &amp; Train
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>

                    {correctingMsg && (
                      <div className={`p-3.5 rounded-xl border border-orange-500/40 space-y-2 ${subtleBg}`}>
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-orange-400">Teach Correction from This Reply</span>
                          <button
                            type="button"
                            onClick={() => setCorrectingMsg(null)}
                            className="text-xs text-slate-400 hover:text-white cursor-pointer"
                          >
                            Close
                          </button>
                        </div>
                        <textarea
                          rows={2}
                          value={correctionExpected}
                          onChange={(e) => setCorrectionExpected(e.target.value)}
                          placeholder="Write how the model SHOULD have answered..."
                          className={`w-full px-3 py-2 rounded-lg border text-xs outline-none ${inputCls}`}
                        />
                        <input
                          value={correctionRule}
                          onChange={(e) => setCorrectionRule(e.target.value)}
                          placeholder="General rule to remember (e.g. 'Keep pricing in NGN and USD')"
                          className={`w-full px-3 py-2 rounded-lg border text-xs outline-none ${inputCls}`}
                        />
                        <button
                          type="button"
                          onClick={handleSubmitCorrectionTraining}
                          disabled={isTrainingModel || !correctionExpected.trim()}
                          className="px-3.5 py-1.5 rounded-lg bg-orange-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          {isTrainingModel ? 'Training...' : 'Save Correction & Retrain'}
                        </button>
                      </div>
                    )}

                    <form onSubmit={handleSendTestMessage} className="flex gap-2">
                      <input
                        value={chatInput}
                        onChange={(e) => setChatInput(e.target.value)}
                        placeholder={`Test ${activeModel.name}...`}
                        className={`flex-1 px-3.5 py-2.5 rounded-xl border text-xs outline-none ${inputCls}`}
                      />
                      <button
                        type="submit"
                        disabled={isTestingModel || !chatInput.trim()}
                        className="px-4 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>{isTestingModel ? 'Running...' : 'Run'}</span>
                      </button>
                    </form>
                  </div>
                )}

                {/* SUB-TAB 4: PUBLISH & API / EMBED */}
                {modelTab === 'publish' && (
                  <div className="space-y-4">
                    <div className={`p-4 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${subtleBg}`}>
                      <div>
                        <p className="text-xs font-bold">
                          Status: {activeModel.isPublished ? 'Published Publicly' : 'Private Draft'}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Publishing enables your standalone chat widget URL and REST endpoint for external apps.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleTogglePublish}
                        className={`px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                          activeModel.isPublished
                            ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                            : 'bg-orange-500 text-white'
                        }`}
                      >
                        {activeModel.isPublished ? 'Unpublish' : 'Publish Now'}
                      </button>
                    </div>

                    <div className={`p-4 rounded-xl border space-y-2 ${subtleBg}`}>
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold">Standalone Chat URL (No Navbar)</span>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => handleCopy('embed_url', embedModelUrl)}
                            className="text-xs text-orange-400 font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            {copiedId === 'embed_url' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                            <span>{copiedId === 'embed_url' ? 'Copied' : 'Copy URL'}</span>
                          </button>
                          <a
                            href={embedModelUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-xs text-slate-400 hover:text-white flex items-center gap-1"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Open</span>
                          </a>
                        </div>
                      </div>
                      <code className="block text-[11px] font-mono break-all text-slate-300">{embedModelUrl}</code>
                    </div>

                    <div className={`p-4 rounded-xl border space-y-2 ${subtleBg}`}>
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold">REST API Endpoint (POST JSON)</span>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopy(
                              'curl_snippet',
                              `curl -X POST "${invokeUrl}" \\\n  -H "Content-Type: application/json" \\\n  -d '{"prompt":"Hello, introduce yourself and help me get started"}'`
                            )
                          }
                          className="text-xs text-orange-400 font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          {copiedId === 'curl_snippet' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{copiedId === 'curl_snippet' ? 'Copied cURL' : 'Copy cURL'}</span>
                        </button>
                      </div>
                      <pre className="text-[11px] font-mono overflow-x-auto text-slate-300 p-2.5 rounded-lg bg-black/40">
{`POST ${invokeUrl}
Content-Type: application/json

{
  "prompt": "Your input message",
  "useMemory": true
}`}
                      </pre>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* SECTION 2: STRUCTURED MULTI-DOMAIN AI MEMORY & AUTO-LEARNING      */}
      {/* ================================================================= */}
      {section === 'memory' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Teach Memory Form */}
          <form onSubmit={handleSaveNewMemory} className={`lg:col-span-4 rounded-2xl border p-4 space-y-3 ${cardBg}`}>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold">Teach Vixora New Memory</h2>
              <label className="flex items-center gap-1.5 text-[11px] font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoLearnEnabled}
                  onChange={(e) => {
                    const next = e.target.checked;
                    setAutoLearnEnabled(next);
                    try {
                      localStorage.setItem('vixora_autolearn_enabled_v1', String(next));
                    } catch {}
                  }}
                  className="accent-orange-500"
                />
                <span>Auto-Learn</span>
              </label>
            </div>
            <p className="text-[11px] text-slate-400">
              Memories are shared across Text Chat, Coding Agent, Live Voice, and Custom AI Models.
            </p>

            <select
              value={newMemoryForm.category}
              onChange={(e) => setNewMemoryForm((p) => ({ ...p, category: e.target.value as MemoryCategory }))}
              className={`w-full px-3 py-2 rounded-lg border text-xs outline-none ${inputCls}`}
            >
              {MEMORY_CATEGORIES.filter((c) => c.value !== 'all').map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>

            <input
              required
              value={newMemoryForm.title}
              onChange={(e) => setNewMemoryForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="Title (e.g. Company Brand Voice / Stack Rule)"
              className={`w-full px-3 py-2 rounded-lg border text-xs outline-none ${inputCls}`}
            />

            <textarea
              required
              rows={3}
              value={newMemoryForm.content}
              onChange={(e) => setNewMemoryForm((p) => ({ ...p, content: e.target.value }))}
              placeholder="Canonical knowledge, preference, or rule..."
              className={`w-full px-3 py-2 rounded-lg border text-xs outline-none ${inputCls}`}
            />

            <textarea
              rows={2}
              value={newMemoryForm.factsText}
              onChange={(e) => setNewMemoryForm((p) => ({ ...p, factsText: e.target.value }))}
              placeholder="Atomic bullet facts (one per line, optional)"
              className={`w-full px-3 py-2 rounded-lg border text-xs outline-none ${inputCls}`}
            />

            <div className="grid grid-cols-2 gap-2">
              <input
                value={newMemoryForm.tagsText}
                onChange={(e) => setNewMemoryForm((p) => ({ ...p, tagsText: e.target.value }))}
                placeholder="Tags (comma-sep)"
                className={`px-3 py-2 rounded-lg border text-xs outline-none ${inputCls}`}
              />
              <select
                value={newMemoryForm.importance}
                onChange={(e) =>
                  setNewMemoryForm((p) => ({ ...p, importance: e.target.value as 'high' | 'medium' | 'low' }))
                }
                className={`px-3 py-2 rounded-lg border text-xs outline-none ${inputCls}`}
              >
                <option value="high">High Priority</option>
                <option value="medium">Medium Priority</option>
                <option value="low">Low Priority</option>
              </select>
            </div>

            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={newMemoryForm.pinned}
                onChange={(e) => setNewMemoryForm((p) => ({ ...p, pinned: e.target.checked }))}
                className="accent-orange-500"
              />
              <span>Pin to every Chat &amp; Live Voice prompt</span>
            </label>

            <button
              type="submit"
              disabled={isSavingMemory}
              className="w-full py-2.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {isSavingMemory ? 'Storing...' : 'Save Structured Memory'}
            </button>
          </form>

          {/* Memory Explorer */}
          <div className={`lg:col-span-8 rounded-2xl border p-5 space-y-4 ${cardBg}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={memorySearch}
                  onChange={(e) => setMemorySearch(e.target.value)}
                  placeholder="Search structured memories by fact, tag, or topic..."
                  className={`w-full pl-8 pr-3 py-2 rounded-xl border text-xs outline-none ${inputCls}`}
                />
              </div>
              <select
                value={memoryCategoryFilter}
                onChange={(e) => setMemoryCategoryFilter(e.target.value as MemoryCategory | 'all')}
                className={`px-3 py-2 rounded-xl border text-xs outline-none ${inputCls}`}
              >
                {MEMORY_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={loadMemories}
                className={`p-2 rounded-xl border cursor-pointer ${subtleBg}`}
                title="Refresh memories"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="space-y-2.5 max-h-[560px] overflow-y-auto pr-1">
              {filteredMemories.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">No structured memories match this filter.</div>
              ) : (
                filteredMemories.map((entry) => (
                  <div key={entry.id} className={`p-4 rounded-xl border space-y-2 ${subtleBg}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold">{entry.title}</span>
                          <span className="text-[10px] font-semibold uppercase tracking-wide text-orange-400">
                            {entry.category.replace('_', ' ')}
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {entry.source.replace('_', ' ')} · {entry.importance}
                          </span>
                        </div>
                        <p className="text-xs text-slate-300 mt-1">{entry.content}</p>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleTogglePinMemory(entry)}
                          className={`p-1.5 rounded-lg border cursor-pointer ${
                            entry.pinned ? 'border-orange-500 text-orange-400 bg-orange-500/10' : 'border-white/10 text-slate-400'
                          }`}
                          title={entry.pinned ? 'Unpin memory' : 'Pin memory'}
                        >
                          <Pin className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteMemory(entry.id)}
                          className="p-1.5 rounded-lg border border-white/10 text-slate-400 hover:text-red-400 cursor-pointer"
                          title="Delete memory"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {entry.facts.length > 0 && (
                      <ul className="text-[11px] text-slate-400 list-disc list-inside space-y-0.5">
                        {entry.facts.map((f, idx) => (
                          <li key={idx}>{f}</li>
                        ))}
                      </ul>
                    )}

                    <div className="flex items-center justify-between text-[10px] text-slate-500 tabular-nums">
                      <span>{entry.tags.join(' · ')}</span>
                      <span>Reinforced {entry.reinforcementCount}x</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Retentive Conversation & Live Voice Call Memory */}
          <div className={`lg:col-span-12 rounded-2xl border p-5 space-y-4 ${cardBg}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold flex items-center gap-2">
                  <Mic className="w-4 h-4 text-orange-400" />
                  <span>Recent Conversations &amp; Live Voice Calls (Retentive Memory)</span>
                </h2>
                <p className={`text-[11px] mt-0.5 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  Automatically recalled across both Text Chat and Live Voice calls so Vixora remembers your last conversation.
                  {lastConversationLabel ? ` Latest: ${lastConversationLabel}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {(['all', 'chat', 'voice'] as const).map((ch) => (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => {
                      setConversationChannelFilter(ch);
                      loadConversations(conversationQuery, ch);
                    }}
                    className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold capitalize cursor-pointer ${
                      conversationChannelFilter === ch
                        ? 'bg-orange-500 border-orange-500 text-white'
                        : `${subtleBg} text-slate-300`
                    }`}
                  >
                    {ch}
                  </button>
                ))}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    value={conversationQuery}
                    onChange={(e) => setConversationQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') loadConversations(conversationQuery, conversationChannelFilter);
                    }}
                    placeholder="Search past chats & calls..."
                    className={`pl-8 pr-3 py-1.5 rounded-lg border text-[11px] outline-none ${inputCls}`}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => loadConversations(conversationQuery, conversationChannelFilter)}
                  className={`p-1.5 rounded-lg border cursor-pointer ${subtleBg}`}
                  title="Refresh conversation memory"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isLoadingConversations ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {conversationTurns.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-400">
                  No conversation turns recorded yet. Chat with Vixora or start a Live Voice call to build retentive memory.
                </div>
              ) : (
                conversationTurns.map((turn) => (
                  <div key={turn.id} className={`p-3 rounded-xl border text-xs space-y-1 ${subtleBg}`}>
                    <div className="flex items-center justify-between gap-2 text-[10px]">
                      <div className="flex items-center gap-2">
                        <span
                          className={`font-bold uppercase tracking-wide ${
                            turn.channel === 'voice' ? 'text-amber-400' : 'text-sky-400'
                          }`}
                        >
                          {turn.channel === 'voice' ? 'VOICE CALL' : 'TEXT CHAT'}
                        </span>
                        <span className="font-semibold text-slate-300">
                          {turn.role === 'user' ? 'You' : 'Vixora'}
                        </span>
                        {turn.sessionTitle && (
                          <span className="text-slate-500 truncate max-w-[180px]">{turn.sessionTitle}</span>
                        )}
                      </div>
                      <span className="text-slate-500 tabular-nums">
                        {new Date(turn.createdAt).toLocaleString()}
                      </span>
                    </div>
                    <p className={`${isLight ? 'text-slate-800' : 'text-slate-200'} leading-relaxed`}>
                      {turn.text}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* SECTION 2.5: CUSTOM MCP SERVER URL INTEGRATION                    */}
      {/* ================================================================= */}
      {section === 'mcp' && (() => {
        const fallbackUrl = typeof window !== 'undefined' ? `${window.location.origin}/mcp` : '/mcp';
        const liveMcpUrl = mcpServerInfo?.mcpUrl || fallbackUrl;
        const claudeCli =
          mcpServerInfo?.claudeCodeCmd ||
          `claude mcp add --transport http vixora ${liveMcpUrl}`;
        const desktopJson = JSON.stringify(
          mcpServerInfo?.claudeDesktopConfig || {
            mcpServers: {
              vixora: {
                url: liveMcpUrl,
              },
            },
          },
          null,
          2
        );

        return (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Vixora Built-in Custom MCP Server URL (for Claude, ChatGPT & AI Agents) */}
          <div className={`lg:col-span-12 rounded-2xl border p-5 space-y-4 ${cardBg}`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-bold flex items-center gap-2">
                    <Server className="w-4 h-4 text-emerald-400" />
                    <span>Vixora Custom MCP Server URL</span>
                  </h2>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border border-emerald-500/40 bg-emerald-500/10 text-emerald-400">
                    <Globe className="w-3 h-3" />
                    {mcpServerInfo?.toolCount ?? 11} Tools Live
                  </span>
                  <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                    mcpServerInfo?.authRequired
                      ? 'border-amber-500/40 bg-amber-500/10 text-amber-400'
                      : 'border-sky-500/40 bg-sky-500/10 text-sky-400'
                  }`}>
                    <Lock className="w-3 h-3" />
                    {mcpServerInfo?.authRequired ? 'Bearer Token Required' : 'Open Access'}
                  </span>
                </div>
                <p className={`text-[11px] mt-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  Use this MCP URL to connect Vixora directly to <strong>Claude</strong>, <strong>ChatGPT</strong>, Cursor, Windsurf, or any Streamable HTTP MCP client (JSON-RPC 2.0).
                </p>
              </div>
              <button
                type="button"
                onClick={handleTestOwnMcpEndpoint}
                disabled={isTestingOwnMcp}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5" />
                {isTestingOwnMcp ? 'Testing /mcp...' : 'Test /mcp Endpoint'}
              </button>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className={`flex-1 px-3.5 py-2.5 rounded-xl border font-mono text-xs break-all select-all ${inputCls}`}>
                {liveMcpUrl}
              </div>
              <button
                type="button"
                onClick={() => handleCopy('vixora_own_mcp_url', liveMcpUrl)}
                className="shrink-0 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-white text-xs font-semibold cursor-pointer"
              >
                {copiedId === 'vixora_own_mcp_url' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copiedId === 'vixora_own_mcp_url' ? 'Copied URL' : 'Copy MCP URL'}
              </button>
            </div>

            {mcpEndpointTestResult && (
              <div className={`p-3 rounded-xl border text-[11px] font-mono break-words ${
                mcpEndpointTestResult.ok
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                  : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
              }`}>
                {mcpEndpointTestResult.text}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className={`rounded-xl border p-3 space-y-2 ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-white/10'}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold flex items-center gap-1.5">
                    <Terminal className="w-3.5 h-3.5 text-orange-400" />
                    Claude Code CLI
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy('vixora_claude_cli', claudeCli)}
                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-orange-400 hover:text-orange-300 cursor-pointer"
                  >
                    {copiedId === 'vixora_claude_cli' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    {copiedId === 'vixora_claude_cli' ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <pre className={`text-[10px] font-mono overflow-x-auto whitespace-pre-wrap break-all ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                  {claudeCli}
                </pre>
                <p className={`text-[10px] ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  <strong>ChatGPT:</strong> Settings &rarr; Connectors / Developer Mode &rarr; Add Remote MCP Server &rarr; paste the URL above.
                </p>
              </div>

              <div className={`rounded-xl border p-3 space-y-2 ${isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/60 border-white/10'}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold flex items-center gap-1.5">
                    <Plug className="w-3.5 h-3.5 text-sky-400" />
                    Claude Desktop / Cursor JSON
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy('vixora_desktop_json', desktopJson)}
                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-sky-400 hover:text-sky-300 cursor-pointer"
                  >
                    {copiedId === 'vixora_desktop_json' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    {copiedId === 'vixora_desktop_json' ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <pre className={`text-[10px] font-mono overflow-x-auto ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                  {desktopJson}
                </pre>
              </div>
            </div>

            <p className={`text-[10px] ${isLight ? 'text-slate-500' : 'text-slate-400'}`}>
              Optional security: add a <code className="font-mono">VIXORA_MCP_API_KEY</code> secret in Settings &rarr; Secrets to require an <code className="font-mono">Authorization: Bearer &lt;token&gt;</code> header on <code className="font-mono">/mcp</code>.
            </p>
          </div>

          {/* Connect MCP Server Form */}
          <form onSubmit={handleConnectMcpServer} className={`lg:col-span-4 rounded-2xl border p-5 space-y-3 ${cardBg}`}>
            <div>
              <h2 className="text-sm font-bold flex items-center gap-2">
                <Plug className="w-4 h-4 text-orange-400" />
                <span>Connect Custom MCP Server</span>
              </h2>
              <p className={`text-[11px] mt-1 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                Connect any remote Model Context Protocol (HTTP/SSE JSON-RPC 2.0) endpoint URL. Vixora discovers tools automatically for Chat &amp; Live Voice.
              </p>
            </div>

            {mcpNotice && (
              <div
                className={`p-2.5 rounded-xl border text-[11px] ${
                  mcpNotice.type === 'ok'
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                    : 'border-red-500/40 bg-red-500/10 text-red-300'
                }`}
              >
                {mcpNotice.text}
              </div>
            )}

            <input
              required
              value={mcpForm.name}
              onChange={(e) => setMcpForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="Server Name (e.g. Notion MCP, CRM Tools)"
              className={`w-full px-3 py-2 rounded-xl border text-xs outline-none ${inputCls}`}
            />
            <input
              required
              type="url"
              value={mcpForm.url}
              onChange={(e) => setMcpForm((p) => ({ ...p, url: e.target.value }))}
              placeholder="https://your-mcp-server.example.com/mcp"
              className={`w-full px-3 py-2 rounded-xl border text-xs font-mono outline-none ${inputCls}`}
            />
            <input
              value={mcpForm.description}
              onChange={(e) => setMcpForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Short description of tools provided"
              className={`w-full px-3 py-2 rounded-xl border text-xs outline-none ${inputCls}`}
            />
            <input
              type="password"
              value={mcpForm.bearerToken}
              onChange={(e) => setMcpForm((p) => ({ ...p, bearerToken: e.target.value }))}
              placeholder="Optional Bearer Token (stored server-side only)"
              className={`w-full px-3 py-2 rounded-xl border text-xs outline-none ${inputCls}`}
            />

            <button
              type="submit"
              disabled={isSavingMcp}
              className="w-full py-2.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {isSavingMcp ? 'Connecting & Discovering...' : 'Connect & Discover Tools'}
            </button>
          </form>

          {/* Connected MCP Servers & Tool Runner */}
          <div className="lg:col-span-8 space-y-4">
            <div className={`rounded-2xl border p-5 space-y-3 ${cardBg}`}>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold">Connected MCP Servers ({mcpServers.length})</h2>
                <button
                  type="button"
                  onClick={loadMcpServers}
                  className={`p-1.5 rounded-lg border cursor-pointer ${subtleBg}`}
                  title="Refresh MCP servers"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>

              {mcpServers.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  No custom MCP servers connected yet. Add an endpoint URL on the left or ask Vixora in chat/voice to connect one.
                </div>
              ) : (
                <div className="space-y-3">
                  {mcpServers.map((srv) => (
                    <div key={srv.id} className={`p-4 rounded-xl border space-y-2.5 ${subtleBg}`}>
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold">{srv.name}</span>
                            <span
                              className={`text-[10px] font-semibold uppercase ${
                                srv.lastStatus === 'connected'
                                  ? 'text-emerald-400'
                                  : srv.lastStatus === 'error'
                                  ? 'text-red-400'
                                  : 'text-slate-400'
                              }`}
                            >
                              {srv.lastStatus}
                            </span>
                            {srv.lastLatencyMs ? (
                              <span className="text-[10px] text-slate-500 tabular-nums">{srv.lastLatencyMs}ms</span>
                            ) : null}
                            <span className="text-[10px] text-slate-400 tabular-nums">
                              {srv.discoveredTools.length} tool{srv.discoveredTools.length === 1 ? '' : 's'}
                            </span>
                          </div>
                          <p className="text-[11px] font-mono text-slate-400 truncate mt-0.5">{srv.url}</p>
                          {srv.description && (
                            <p className="text-[11px] text-slate-300 mt-0.5">{srv.description}</p>
                          )}
                          {srv.lastError && (
                            <p className="text-[11px] text-red-400 mt-1">{srv.lastError}</p>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleDiscoverMcpServer(srv)}
                            disabled={isDiscoveringMcpId === srv.id}
                            className="px-2.5 py-1.5 rounded-lg border border-white/10 text-[11px] font-semibold hover:bg-white/5 cursor-pointer disabled:opacity-50"
                          >
                            {isDiscoveringMcpId === srv.id ? 'Scanning...' : 'Discover Tools'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleMcpServer(srv)}
                            className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                              srv.enabled
                                ? 'border-emerald-500/40 text-emerald-400 bg-emerald-500/10'
                                : 'border-white/10 text-slate-400'
                            }`}
                          >
                            {srv.enabled ? 'Enabled' : 'Disabled'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteMcpServer(srv.id)}
                            className="p-1.5 rounded-lg border border-white/10 text-slate-400 hover:text-red-400 cursor-pointer"
                            title="Delete MCP server"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {srv.discoveredTools.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {srv.discoveredTools.slice(0, 16).map((t) => (
                            <button
                              key={t.name}
                              type="button"
                              onClick={() => {
                                setMcpRunnerServerId(srv.id);
                                setMcpRunnerToolName(t.name);
                              }}
                              className="px-2 py-1 rounded-lg border border-orange-500/30 bg-orange-500/10 text-[10px] font-mono text-orange-300 hover:bg-orange-500/20 cursor-pointer"
                              title={t.description}
                            >
                              {t.name}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Inline Tool Runner */}
            {mcpServers.length > 0 && (
              <div className={`rounded-2xl border p-5 space-y-3 ${cardBg}`}>
                <h3 className="text-xs font-bold flex items-center gap-2">
                  <Terminal className="w-3.5 h-3.5 text-orange-400" />
                  <span>Test Remote MCP Tool</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <select
                    value={mcpRunnerServerId}
                    onChange={(e) => setMcpRunnerServerId(e.target.value)}
                    className={`px-3 py-2 rounded-xl border text-xs outline-none ${inputCls}`}
                  >
                    <option value="">Select MCP Server...</option>
                    {mcpServers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.discoveredTools.length} tools)
                      </option>
                    ))}
                  </select>
                  <input
                    value={mcpRunnerToolName}
                    onChange={(e) => setMcpRunnerToolName(e.target.value)}
                    placeholder="Tool name (click a tool above)"
                    className={`px-3 py-2 rounded-xl border text-xs font-mono outline-none ${inputCls}`}
                  />
                </div>
                <textarea
                  rows={3}
                  value={mcpRunnerArgs}
                  onChange={(e) => setMcpRunnerArgs(e.target.value)}
                  placeholder='{"query": "example"}'
                  className={`w-full px-3 py-2 rounded-xl border text-xs font-mono outline-none ${inputCls}`}
                />
                <button
                  type="button"
                  disabled={isRunningMcpTool || !mcpRunnerServerId || !mcpRunnerToolName.trim()}
                  onClick={handleRunMcpTool}
                  className="px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-400 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {isRunningMcpTool ? 'Calling Tool...' : 'Execute MCP Tool'}
                </button>
                {mcpRunnerOutput && (
                  <pre className="p-3 rounded-xl bg-black/60 border border-white/10 text-[11px] font-mono text-emerald-300 overflow-x-auto max-h-60">
                    {mcpRunnerOutput}
                  </pre>
                )}
              </div>
            )}
          </div>
        </div>
        );
      })()}

      {/* ================================================================= */}
      {/* SECTION 3: CLOUD RUN FULL-STACK APP BUILDER & RUNTIME WORKBENCH   */}
      {/* ================================================================= */}
      {section === 'cloud-run' && (
        <div className="space-y-4">
          {cloudRunEnv && (
            <div className={`p-4 rounded-2xl border grid grid-cols-2 sm:grid-cols-4 gap-3 ${cardBg}`}>
              <div>
                <p className="text-[11px] text-slate-400">Runtime Environment</p>
                <p className="text-xs font-bold mt-0.5">
                  {cloudRunEnv.isCloudRun ? 'Google Cloud Run' : 'Container Runtime'} ({cloudRunEnv.host}:{cloudRunEnv.port})
                </p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400">Service / Revision</p>
                <p className="text-xs font-mono mt-0.5 truncate">{cloudRunEnv.serviceName}</p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400">Persistence Stack</p>
                <p className="text-xs font-semibold mt-0.5">{cloudRunEnv.persistenceBackend}</p>
              </div>
              <div>
                <p className="text-[11px] text-slate-400">Registered Live Apps</p>
                <p className="text-xs font-bold tabular-nums mt-0.5">
                  {registeredApps.length} registered · {cloudRunApps.length} Cloud Run
                </p>
              </div>
            </div>
          )}

          {/* Unified App Registry across Cloud Run, Vercel, Mini Apps & Hosted URLs */}
          <div className={`rounded-2xl border p-4 space-y-3 ${cardBg}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold flex items-center gap-2">
                  <Globe className="w-4 h-4 text-orange-400" />
                  <span>Unified App Registry (Cloud Run + Vercel + Mini Apps)</span>
                </h2>
                <p className="text-[11px] text-slate-400">
                  Every generated or deployed app is persisted on the server and synced to Firestore.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {(['all', 'cloud-run', 'vercel', 'mini-app', 'external'] as const).map((prov) => (
                  <button
                    key={prov}
                    type="button"
                    onClick={() => setRegistryFilter(prov)}
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                      registryFilter === prov
                        ? 'bg-orange-500/15 border-orange-500 text-orange-400'
                        : isLight
                        ? 'bg-slate-50 border-slate-200 text-slate-600'
                        : 'bg-slate-950 border-white/10 text-slate-400'
                    }`}
                  >
                    {prov === 'all' ? 'All' : prov === 'cloud-run' ? 'Cloud Run' : prov === 'vercel' ? 'Vercel' : prov === 'mini-app' ? 'Mini Apps' : 'External'}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setShowRegisterAppForm((v) => !v)}
                  className="px-3 py-1 rounded-lg bg-orange-500 hover:bg-orange-400 text-white text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Register Vercel / Live URL</span>
                </button>
              </div>
            </div>

            {showRegisterAppForm && (
              <form onSubmit={handleRegisterHostedApp} className={`p-3 rounded-xl border grid grid-cols-1 sm:grid-cols-12 gap-2 ${subtleBg}`}>
                <input
                  required
                  value={registerAppForm.name}
                  onChange={(e) => setRegisterAppForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="App Name (e.g. Client Portal)"
                  className={`sm:col-span-3 px-2.5 py-1.5 rounded-lg border text-xs outline-none ${inputCls}`}
                />
                <select
                  value={registerAppForm.provider}
                  onChange={(e) => setRegisterAppForm((p) => ({ ...p, provider: e.target.value as RegisteredAppProvider }))}
                  className={`sm:col-span-2 px-2.5 py-1.5 rounded-lg border text-xs outline-none ${inputCls}`}
                >
                  <option value="vercel">Vercel</option>
                  <option value="cloud-run">Cloud Run</option>
                  <option value="external">External</option>
                </select>
                <input
                  required
                  value={registerAppForm.liveUrl}
                  onChange={(e) => setRegisterAppForm((p) => ({ ...p, liveUrl: e.target.value }))}
                  placeholder="https://my-app.vercel.app"
                  className={`sm:col-span-4 px-2.5 py-1.5 rounded-lg border text-xs outline-none ${inputCls}`}
                />
                <input
                  value={registerAppForm.description}
                  onChange={(e) => setRegisterAppForm((p) => ({ ...p, description: e.target.value }))}
                  placeholder="Short description"
                  className={`sm:col-span-2 px-2.5 py-1.5 rounded-lg border text-xs outline-none ${inputCls}`}
                />
                <button
                  type="submit"
                  disabled={isRegisteringApp}
                  className="sm:col-span-1 px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {isRegisteringApp ? '...' : 'Save'}
                </button>
              </form>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
              {registeredApps
                .filter((a) => registryFilter === 'all' || a.provider === registryFilter)
                .map((item) => (
                  <div key={item.id} className={`p-3 rounded-xl border flex flex-col justify-between gap-2 ${subtleBg}`}>
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold truncate">{item.name}</span>
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-orange-400 shrink-0">
                          {item.provider} · {item.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 line-clamp-1 mt-0.5">{item.description}</p>
                      <p className="text-[10px] font-mono text-emerald-400 truncate mt-1">{item.liveUrl}</p>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-1.5">
                        <a
                          href={item.liveUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2 py-1 rounded-md bg-white/10 hover:bg-white/20 text-[11px] font-semibold flex items-center gap-1"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Open</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => handleCopy(`reg_${item.id}`, item.liveUrl)}
                          className="px-2 py-1 rounded-md bg-white/5 hover:bg-white/15 text-[11px] font-semibold cursor-pointer"
                        >
                          {copiedId === `reg_${item.id}` ? 'Copied' : 'Copy URL'}
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteRegisteredApp(item)}
                        className="p-1 text-slate-400 hover:text-red-400 cursor-pointer"
                        title="Remove from registry"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              {registeredApps.filter((a) => registryFilter === 'all' || a.provider === registryFilter).length === 0 && (
                <div className="col-span-full py-4 text-center text-xs text-slate-400">
                  No apps registered under this filter yet.
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Build New Cloud Run App Form + List */}
            <div className={`lg:col-span-4 rounded-2xl border p-4 space-y-4 ${cardBg}`}>
              <form onSubmit={handleBuildCloudRunApp} className="space-y-2.5">
                <h2 className="text-sm font-bold">Build App in Cloud Run</h2>
                <p className="text-[11px] text-slate-400">
                  Creates a responsive UI + live Express JSON DB &amp; API mounted on Cloud Run at /apps/&lt;slug&gt;/.
                </p>
                <input
                  value={cloudRunAppName}
                  onChange={(e) => setCloudRunAppName(e.target.value)}
                  placeholder="App name (optional, e.g. Invoice Tracker)"
                  className={`w-full px-3 py-2 rounded-lg border text-xs outline-none ${inputCls}`}
                />
                <textarea
                  required
                  rows={4}
                  value={cloudRunPrompt}
                  onChange={(e) => setCloudRunPrompt(e.target.value)}
                  placeholder="Describe the full-stack app, screens, and backend endpoints to build..."
                  className={`w-full px-3 py-2 rounded-lg border text-xs outline-none ${inputCls}`}
                />
                <button
                  type="submit"
                  disabled={isBuildingCloudApp || !cloudRunPrompt.trim()}
                  className="w-full py-2.5 rounded-xl bg-orange-500 hover:bg-orange-400 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Rocket className="w-3.5 h-3.5" />
                  <span>{isBuildingCloudApp ? 'Building & Mounting App...' : 'Build & Launch on Cloud Run'}</span>
                </button>
              </form>

              <div className="space-y-2 pt-2 border-t border-white/10">
                <p className="text-xs font-bold text-slate-400">Cloud Run Apps ({cloudRunApps.length})</p>
                {cloudRunApps.length === 0 ? (
                  <p className="text-xs text-slate-500">No Cloud Run apps built yet.</p>
                ) : (
                  cloudRunApps.map((app) => (
                    <div
                      key={app.id}
                      onClick={() => setSelectedCloudAppId(app.id)}
                      className={`p-3 rounded-xl border cursor-pointer transition-colors ${
                        activeCloudApp?.id === app.id
                          ? 'border-orange-500 bg-orange-500/10'
                          : isLight
                          ? 'border-slate-200 hover:bg-slate-50'
                          : 'border-white/10 hover:bg-white/[0.03]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold truncate">{app.name}</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteCloudApp(app.id);
                          }}
                          className="text-slate-400 hover:text-red-400 p-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-[11px] font-mono text-orange-400 mt-0.5">{app.livePath}</p>
                      <p className="text-[10px] text-slate-400 mt-1 tabular-nums">
                        {app.isPublished ? 'Published Live' : 'Draft'} · {app.apiEndpoints.length} API routes · {app.requestCount} hits
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>

            {/* Active Cloud Run App Preview + Endpoints + Bundle */}
            <div className={`lg:col-span-8 rounded-2xl border p-5 space-y-4 ${cardBg}`}>
              {!activeCloudApp ? (
                <div className="py-16 text-center text-sm text-slate-400">
                  Build an app on the left or ask Vixora via Text Chat or Live Voice to build one on Cloud Run.
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-bold">{activeCloudApp.name}</h2>
                      <p className="text-xs text-slate-400">{activeCloudApp.description}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleTogglePublishCloudApp(activeCloudApp)}
                        disabled={isPublishingCloudAppId === activeCloudApp.id}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                          activeCloudApp.isPublished
                            ? 'bg-emerald-500/15 border-emerald-500 text-emerald-400'
                            : 'bg-white/10 border-white/15 text-slate-200'
                        }`}
                      >
                        {isPublishingCloudAppId === activeCloudApp.id
                          ? 'Updating...'
                          : activeCloudApp.isPublished
                          ? 'Published Live'
                          : 'Publish Live'}
                      </button>
                      <a
                        href={activeCloudApp.livePath}
                        target="_blank"
                        rel="noreferrer"
                        className="px-3 py-1.5 rounded-lg bg-orange-500 text-white text-xs font-semibold flex items-center gap-1.5"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Open Live URL</span>
                      </a>
                    </div>
                  </div>

                  <div className="flex gap-2">
                    {[
                      { id: 'preview' as const, label: 'Live Preview' },
                      { id: 'endpoints' as const, label: `API Routes (${activeCloudApp.apiEndpoints.length})` },
                      { id: 'bundle' as const, label: 'Dockerfile & Server Bundle' },
                    ].map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setCloudRunViewTab(t.id)}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                          cloudRunViewTab === t.id
                            ? 'bg-orange-500/15 border-orange-500 text-orange-400'
                            : isLight
                            ? 'bg-slate-50 border-slate-200 text-slate-600'
                            : 'bg-slate-950 border-white/10 text-slate-400'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>

                  {cloudRunViewTab === 'preview' && (
                    <iframe
                      title={activeCloudApp.name}
                      src={activeCloudApp.livePath}
                      className="w-full h-[460px] rounded-xl border border-white/10 bg-white"
                    />
                  )}

                  {cloudRunViewTab === 'endpoints' && (
                    <div className="space-y-3">
                      {activeCloudApp.apiEndpoints.map((ep, idx) => (
                        <div key={idx} className={`p-3 rounded-xl border flex flex-wrap items-center justify-between gap-2 ${subtleBg}`}>
                          <div>
                            <div className="flex items-center gap-2 text-xs font-mono">
                              <span className="font-bold text-emerald-400">{ep.method}</span>
                              <span>/apps/{activeCloudApp.slug}{ep.path}</span>
                            </div>
                            <p className="text-[11px] text-slate-400 mt-0.5">{ep.description}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleTestCloudRunEndpoint(activeCloudApp, ep)}
                            className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold cursor-pointer"
                          >
                            Test Route
                          </button>
                        </div>
                      ))}
                      {endpointTestResult && (
                        <pre className="p-3 rounded-xl bg-black/60 border border-white/10 text-[11px] font-mono text-emerald-300 overflow-x-auto">
                          {endpointTestResult}
                        </pre>
                      )}
                    </div>
                  )}

                  {cloudRunViewTab === 'bundle' && (
                    <div className="space-y-3">
                      <div className={`p-3 rounded-xl border space-y-1.5 ${subtleBg}`}>
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold font-mono">Dockerfile</span>
                          <button
                            type="button"
                            onClick={() => handleCopy('df', activeCloudApp.dockerfile)}
                            className="text-xs text-orange-400 font-semibold cursor-pointer"
                          >
                            {copiedId === 'df' ? 'Copied' : 'Copy'}
                          </button>
                        </div>
                        <pre className="text-[11px] font-mono text-slate-300 overflow-x-auto">
                          {activeCloudApp.dockerfile}
                        </pre>
                      </div>
                      <div className={`p-3 rounded-xl border space-y-1.5 ${subtleBg}`}>
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold font-mono">server.js</span>
                          <button
                            type="button"
                            onClick={() => handleCopy('srv', activeCloudApp.serverJs)}
                            className="text-xs text-orange-400 font-semibold cursor-pointer"
                          >
                            {copiedId === 'srv' ? 'Copied' : 'Copy'}
                          </button>
                        </div>
                        <pre className="text-[11px] font-mono text-slate-300 overflow-x-auto max-h-60">
                          {activeCloudApp.serverJs}
                        </pre>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
