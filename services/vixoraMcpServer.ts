import type { Request, Response } from 'express';
import {
  listStructuredMemories,
  recallRelevantMemories,
  formatMemoriesForPrompt,
  upsertStructuredMemory,
  deleteStructuredMemory,
  listRecentConversationTurns,
  getLastConversationSnapshot,
  formatConversationRecallForPrompt,
  recordConversationTurn
} from './serverMemoryService';
import {
  listCustomModels,
  invokeCustomModel
} from './customModelService';
import {
  getCloudRunEnvironmentInfo,
  listCloudRunApps,
  buildCloudRunApp
} from './cloudRunAppService';
import {
  listRegisteredApps,
  listServerChatSessions
} from './serverRegistryService';
import {
  listMcpServers,
  formatMcpServersForPrompt
} from './mcpService';
import { generateContentResilient } from './serverVideoEngine';
import {
  getBrowserAgentStatus,
  sendBrowserCommand,
  runAutonomousBrowserTask,
  setBrowserEngine
} from './browserAgentService';

export const VIXORA_MCP_PROTOCOL_VERSION = '2024-11-05';
const SUPPORTED_PROTOCOL_VERSIONS = new Set(['2024-11-05', '2025-03-26', '2025-06-18']);

export const VIXORA_MCP_SERVER_INFO = {
  name: 'vixora-ai-studio',
  title: 'Vixora AI Studio Agent',
  version: '2.0.0',
  description:
    'Universal MCP server for Vixora AI Studio. Connects Claude, ChatGPT, Cursor, and other AI agents to Vixora’s retentive conversation memory (Text Chat + Live Voice Calls), structured memory, Custom AI Models, Cloud Run full-stack app builder, Unified App Registry, Script Writer, and connected external MCP servers.'
};

export interface VixoraMcpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, any>;
}

export const VIXORA_MCP_TOOLS: VixoraMcpToolDefinition[] = [
  {
    name: 'vixora_chat',
    description:
      'Ask Vixora AI anything using its full Structured Memory, Retentive Conversation Memory (from Text Chat and Live Voice Calls), and connected studio context. Optionally logs the exchange into Vixora memory.',
    inputSchema: {
      type: 'object',
      properties: {
        prompt: { type: 'string', description: 'The message or question to send to Vixora AI.' },
        saveToMemory: {
          type: 'boolean',
          description: 'If true (default), saves this exchange so Vixora remembers it in Chat and Live Voice.'
        }
      },
      required: ['prompt']
    }
  },
  {
    name: 'vixora_recall_last_conversation',
    description:
      'Retrieves the user’s most recent Vixora Text Chat and Live Voice Call turns or searches earlier conversations by keyword.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Optional keyword or topic to search in past chats and calls.' },
        channel: {
          type: 'string',
          enum: ['all', 'chat', 'voice'],
          description: 'Filter turns by channel (all, chat, or voice).'
        },
        limit: { type: 'number', description: 'Max number of recent turns to return (1-40, default 14).' }
      }
    }
  },
  {
    name: 'vixora_record_conversation_note',
    description:
      'Records a note or summary from Claude/ChatGPT/another AI agent into Vixora’s shared retentive conversation memory so Vixora immediately remembers it on Text Chat and Live Voice calls.',
    inputSchema: {
      type: 'object',
      properties: {
        text: { type: 'string', description: 'Summary, decision, or conversation note to store.' },
        role: { type: 'string', enum: ['user', 'model'], description: 'Who authored the note (default user).' },
        sourceTitle: { type: 'string', description: 'Label such as "Claude Session" or "ChatGPT Session".' }
      },
      required: ['text']
    }
  },
  {
    name: 'vixora_manage_memory',
    description:
      'List, search, save, or delete entries in Vixora’s multi-domain Structured Memory.',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['list', 'recall', 'save', 'delete'] },
        id: { type: 'string', description: 'Memory ID when deleting or updating.' },
        category: {
          type: 'string',
          enum: [
            'user_profile',
            'preferences',
            'domain_knowledge',
            'project_context',
            'coding_patterns',
            'learned_lessons',
            'workflows'
          ]
        },
        title: { type: 'string', description: 'Short memory title (required for save).' },
        content: { type: 'string', description: 'Canonical memory fact/rule (required for save).' },
        query: { type: 'string', description: 'Search query (for recall).' },
        importance: { type: 'string', enum: ['high', 'medium', 'low'] },
        pinned: { type: 'boolean', description: 'Pin memory to every Vixora prompt.' }
      },
      required: ['action']
    }
  },
  {
    name: 'vixora_list_apps',
    description:
      'Lists all apps registered in Vixora Studio (Cloud Run full-stack apps, Vercel-hosted deployments, in-app Mini Apps, and external URLs).',
    inputSchema: {
      type: 'object',
      properties: {
        provider: {
          type: 'string',
          enum: ['all', 'cloud-run', 'vercel', 'mini-app', 'external'],
          description: 'Optional filter by hosting provider.'
        }
      }
    }
  },
  {
    name: 'vixora_build_cloud_run_app',
    description:
      'Builds or updates a full-stack web application hosted inside Vixora’s Cloud Run server with live JSON API endpoints and returns the live URL.',
    inputSchema: {
      type: 'object',
      properties: {
        prompt: { type: 'string', description: 'Detailed description of the web app or update to build.' },
        name: { type: 'string', description: 'Optional display name for the app.' },
        appIdOrSlug: { type: 'string', description: 'Optional existing app ID or slug to iterate on.' }
      },
      required: ['prompt']
    }
  },
  {
    name: 'vixora_list_custom_models',
    description: 'Lists user-created and published Custom AI Models in Vixora Studio.',
    inputSchema: {
      type: 'object',
      properties: {
        onlyPublished: { type: 'boolean', description: 'When true, returns only published models.' }
      }
    }
  },
  {
    name: 'vixora_invoke_custom_model',
    description: 'Runs a prompt against a specific Custom AI Model created and trained in Vixora Studio.',
    inputSchema: {
      type: 'object',
      properties: {
        modelIdOrSlug: { type: 'string', description: 'ID or slug of the custom AI model.' },
        prompt: { type: 'string', description: 'User prompt to send to the custom model.' }
      },
      required: ['modelIdOrSlug', 'prompt']
    }
  },
  {
    name: 'vixora_generate_script',
    description:
      'Drafts a high-retention social video script (TikTok, YouTube Shorts, Reels, or YouTube) using Vixora’s Script Genius engine.',
    inputSchema: {
      type: 'object',
      properties: {
        topic: { type: 'string', description: 'Topic or angle for the script.' },
        duration: { type: 'string', description: 'Target length, e.g. "30s", "60s", or "2m".' },
        tone: { type: 'string', description: 'Optional tone/style, e.g. "energetic", "storytelling", "educational".' }
      },
      required: ['topic']
    }
  },
  {
    name: 'vixora_list_connected_mcp_servers',
    description:
      'Lists external custom MCP servers currently connected inside Vixora Studio (sanitized metadata — never exposes secret tokens).',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'vixora_get_studio_status',
    description:
      'Returns live Vixora AI Studio runtime status, counts of memories, conversations, custom models, apps, connected MCP servers, and Chrome Browser Agent pairing status.',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'vixora_browser_status',
    description:
      'Checks whether the user’s Chrome browser is connected via the Vixora Chrome Companion extension and lists open Chrome tabs.',
    inputSchema: { type: 'object', properties: {} }
  },
  {
    name: 'vixora_browser_navigate',
    description:
      'Opens or navigates the user’s paired Chrome browser to an http/https URL using their signed-in Chrome session.',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Target http:// or https:// URL.' },
        newTab: { type: 'boolean', description: 'Open in a new tab when true (default false).' }
      },
      required: ['url']
    }
  },
  {
    name: 'vixora_browser_run_task',
    description:
      'Runs an autonomous multi-step task inside the user’s paired signed-in Chrome browser (sensitive actions pause for user approval in Vixora /browser).',
    inputSchema: {
      type: 'object',
      properties: {
        goal: { type: 'string', description: 'What to do inside the user’s Chrome browser.' },
        maxSteps: { type: 'number', description: 'Maximum autonomous steps (1-12, default 8).' }
      },
      required: ['goal']
    }
  },
  {
    name: 'vixora_browser_switch_engine',
    description:
      'Switches Vixora between its built-in Playwright Chromium browser ("playwright" — turns off the Chrome extension) and the paired Chrome Companion Extension ("extension").',
    inputSchema: {
      type: 'object',
      properties: {
        engine: {
          type: 'string',
          enum: ['playwright', 'extension'],
          description: '"playwright" for built-in visual Chromium, "extension" for real signed-in Chrome.'
        }
      },
      required: ['engine']
    }
  }
];

const VIXORA_MCP_RESOURCES = [
  {
    uri: 'vixora://memory/last-conversation',
    name: 'Last Conversation Snapshot',
    description: 'Most recent Text Chat and Live Voice Call turns from Vixora Studio.',
    mimeType: 'text/plain'
  },
  {
    uri: 'vixora://memory/structured',
    name: 'Structured Multi-Domain Memory',
    description: 'All stored structured facts, rules, and preferences in Vixora AI.',
    mimeType: 'application/json'
  },
  {
    uri: 'vixora://apps/registry',
    name: 'Unified App Registry',
    description: 'All Cloud Run, Vercel, Mini App, and external apps registered in Vixora.',
    mimeType: 'application/json'
  },
  {
    uri: 'vixora://models/all',
    name: 'Custom AI Models',
    description: 'All user-created and published custom AI models in Vixora.',
    mimeType: 'application/json'
  }
];

function applyMcpCors(res: Response): void {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization, X-API-Key, Accept, Mcp-Session-Id, MCP-Protocol-Version'
  );
  res.setHeader('Access-Control-Expose-Headers', 'Mcp-Session-Id, MCP-Protocol-Version');
}

function isMcpRequestAuthorized(req: Request): boolean {
  const configuredKey = (process.env.VIXORA_MCP_API_KEY || '').trim();
  if (!configuredKey) return true;

  const authHeader = String(req.headers.authorization || '').trim();
  const bearerToken = authHeader.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : '';
  const headerKey = String(req.headers['x-api-key'] || '').trim();
  const queryToken = typeof req.query?.token === 'string' ? req.query.token.trim() : '';

  return (
    bearerToken === configuredKey ||
    headerKey === configuredKey ||
    queryToken === configuredKey
  );
}

export function resolvePublicMcpUrl(req: Request): string {
  const protoHeader = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
    .split(',')[0]
    .trim();
  const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000')
    .split(',')[0]
    .trim();
  return `${protoHeader}://${hostHeader}/mcp`;
}

function makeTextResult(text: string, structuredContent?: Record<string, any>) {
  return {
    content: [{ type: 'text' as const, text }],
    ...(structuredContent ? { structuredContent } : {})
  };
}

export async function executeVixoraMcpTool(
  toolName: string,
  rawArgs: Record<string, any> = {}
): Promise<{ content: Array<{ type: 'text'; text: string }>; structuredContent?: Record<string, any>; isError?: boolean }> {
  const args = rawArgs && typeof rawArgs === 'object' ? rawArgs : {};

  switch (toolName) {
    case 'vixora_chat': {
      const prompt = String(args.prompt || '').trim();
      if (!prompt) {
        return { isError: true, ...makeTextResult('Missing required "prompt" argument.') };
      }
      const chatSessions = listServerChatSessions();
      const memories = recallRelevantMemories(prompt, 8);
      const convBlock = formatConversationRecallForPrompt({ query: prompt, extraChatSessions: chatSessions });
      const mcpBlock = formatMcpServersForPrompt();
      const models = listCustomModels(false).slice(0, 6);
      const apps = listRegisteredApps().slice(0, 8);

      const sys = `You are Vixora AI Studio Agent accessed remotely via MCP from another AI agent (Claude, ChatGPT, Cursor, etc.). Answer clearly, concisely, and accurately without asterisks (*).

RECENT CONVERSATIONS (TEXT CHAT & LIVE VOICE):
${convBlock}

STRUCTURED MEMORY:
${formatMemoriesForPrompt(memories)}

WORKSPACE:
- Custom Models: ${models.map((m) => `${m.name} (${m.slug})`).join(', ') || 'None'}
- Registered Apps: ${apps.map((a) => `${a.name} [${a.provider}] ${a.liveUrl}`).join(', ') || 'None'}
- Connected External MCP Servers:
${mcpBlock}`;

      const response = await generateContentResilient({
        model: 'gemini-3.1-flash-lite',
        contents: prompt,
        config: { systemInstruction: sys, temperature: 0.5 }
      });
      const output = String(response.text || '').trim() || 'No response text returned.';

      if (args.saveToMemory !== false) {
        recordConversationTurn({
          channel: 'chat',
          role: 'user',
          text: prompt,
          sessionId: 'mcp_bridge',
          sessionTitle: 'Remote MCP Agent',
          agentId: 'vixora_mcp'
        });
        recordConversationTurn({
          channel: 'chat',
          role: 'model',
          text: output,
          sessionId: 'mcp_bridge',
          sessionTitle: 'Remote MCP Agent',
          agentId: 'vixora_mcp'
        });
      }

      return makeTextResult(output, { reply: output, memoriesApplied: memories.length });
    }

    case 'vixora_recall_last_conversation': {
      const query = typeof args.query === 'string' ? args.query : undefined;
      const ch = args.channel === 'chat' || args.channel === 'voice' ? args.channel : 'all';
      const limit = Math.min(40, Math.max(1, Number(args.limit) || 14));
      const chatSessions = listServerChatSessions();
      const snapshot = getLastConversationSnapshot(chatSessions);
      const turns = listRecentConversationTurns({ query, channel: ch, limit });
      const text = query
        ? `Search results for "${query}" (${turns.length} turns):\n` +
          (turns.map((t) => `- [${t.channel}] ${t.role === 'user' ? 'User' : 'Vixora'}: ${t.text}`).join('\n') || 'No matches.')
        : snapshot.summaryText;
      return makeTextResult(text, {
        lastChannel: snapshot.lastChannel,
        lastSessionTitle: snapshot.lastSessionTitle,
        turnCount: turns.length,
        turns
      });
    }

    case 'vixora_record_conversation_note': {
      const noteText = String(args.text || '').trim();
      if (!noteText) {
        return { isError: true, ...makeTextResult('Missing required "text" argument.') };
      }
      const saved = recordConversationTurn({
        channel: 'chat',
        role: args.role === 'model' ? 'model' : 'user',
        text: noteText,
        sessionId: 'mcp_bridge',
        sessionTitle: String(args.sourceTitle || 'Remote MCP Note').slice(0, 140),
        agentId: 'vixora_mcp'
      });
      return makeTextResult(
        `Saved note to Vixora retentive conversation memory (id: ${saved?.id || 'ok'}). Vixora will remember this on both Text Chat and Live Voice calls.`,
        { saved }
      );
    }

    case 'vixora_manage_memory': {
      const action = String(args.action || 'list');
      if (action === 'list') {
        const list = listStructuredMemories({
          category: typeof args.category === 'string' ? args.category : undefined,
          query: typeof args.query === 'string' ? args.query : undefined,
          limit: 20
        });
        return makeTextResult(formatMemoriesForPrompt(list), { count: list.length, memories: list });
      }
      if (action === 'recall') {
        const list = recallRelevantMemories(String(args.query || ''), 8, typeof args.category === 'string' ? args.category : undefined);
        return makeTextResult(formatMemoriesForPrompt(list), { count: list.length, memories: list });
      }
      if (action === 'save') {
        const result = upsertStructuredMemory({
          id: typeof args.id === 'string' ? args.id : undefined,
          category: typeof args.category === 'string' ? args.category : 'domain_knowledge',
          title: String(args.title || ''),
          content: String(args.content || ''),
          source: 'explicit_teach',
          importance:
            args.importance === 'high' || args.importance === 'low' ? args.importance : 'medium',
          pinned: Boolean(args.pinned)
        });
        return makeTextResult(
          `Memory ${result.action}: "${result.entry.title}" (${result.entry.category}).`,
          { action: result.action, memory: result.entry }
        );
      }
      if (action === 'delete') {
        if (!args.id) return { isError: true, ...makeTextResult('Memory "id" is required to delete.') };
        const removed = deleteStructuredMemory(String(args.id));
        return makeTextResult(removed ? `Deleted memory ${args.id}.` : `Memory ${args.id} not found.`, { removed });
      }
      return { isError: true, ...makeTextResult(`Unknown memory action "${action}".`) };
    }

    case 'vixora_list_apps': {
      const provider = typeof args.provider === 'string' && args.provider !== 'all' ? args.provider : undefined;
      const apps = listRegisteredApps(provider);
      const summary = apps.length
        ? apps.map((a) => `- ${a.name} [${a.provider}, ${a.status}] -> ${a.liveUrl}`).join('\n')
        : 'No registered apps yet.';
      return makeTextResult(summary, { count: apps.length, apps });
    }

    case 'vixora_build_cloud_run_app': {
      const prompt = String(args.prompt || '').trim();
      if (!prompt) {
        return { isError: true, ...makeTextResult('Missing required "prompt" argument.') };
      }
      const built = await buildCloudRunApp({
        prompt,
        name: typeof args.name === 'string' ? args.name : undefined,
        appIdOrSlug: typeof args.appIdOrSlug === 'string' ? args.appIdOrSlug : undefined
      });
      return makeTextResult(
        `${built.isUpdate ? 'Updated' : 'Built'} Cloud Run app "${built.app.name}" live at ${built.app.livePath}.\nSummary: ${built.summary}`,
        {
          app: {
            id: built.app.id,
            slug: built.app.slug,
            name: built.app.name,
            livePath: built.app.livePath,
            apiEndpoints: built.app.apiEndpoints
          },
          summary: built.summary
        }
      );
    }

    case 'vixora_list_custom_models': {
      const models = listCustomModels(Boolean(args.onlyPublished));
      const summary = models.length
        ? models.map((m) => `- ${m.name} (slug: ${m.slug}, domain: ${m.domain}, published: ${m.isPublished})`).join('\n')
        : 'No custom AI models created yet.';
      return makeTextResult(summary, {
        count: models.length,
        models: models.map((m) => ({
          id: m.id,
          slug: m.slug,
          name: m.name,
          domain: m.domain,
          isPublished: m.isPublished,
          tagline: m.tagline
        }))
      });
    }

    case 'vixora_invoke_custom_model': {
      const modelIdOrSlug = String(args.modelIdOrSlug || '').trim();
      const prompt = String(args.prompt || '').trim();
      if (!modelIdOrSlug || !prompt) {
        return { isError: true, ...makeTextResult('Both "modelIdOrSlug" and "prompt" are required.') };
      }
      const res = await invokeCustomModel({ idOrSlug: modelIdOrSlug, prompt });
      return makeTextResult(res.output, {
        model: res.model.name,
        latencyMs: res.latencyMs,
        memoriesApplied: res.memoriesApplied,
        output: res.output
      });
    }

    case 'vixora_generate_script': {
      const topic = String(args.topic || '').trim();
      if (!topic) return { isError: true, ...makeTextResult('Missing required "topic" argument.') };
      const duration = String(args.duration || '30s');
      const tone = String(args.tone || 'engaging and energetic');
      const resp = await generateContentResilient({
        model: 'gemini-3.1-flash-lite',
        contents: `Write a high-retention ${duration} video script about "${topic}". Tone: ${tone}. Include a strong 2-second hook, punchy spoken lines, and a clear CTA. Return clean spoken script text without markdown asterisks.`,
        config: { temperature: 0.7 }
      });
      const script = String(resp.text || '').trim();
      return makeTextResult(script, { topic, duration, script });
    }

    case 'vixora_list_connected_mcp_servers': {
      const servers = listMcpServers(false);
      const summary = formatMcpServersForPrompt();
      return makeTextResult(summary, { count: servers.length, servers });
    }

    case 'vixora_get_studio_status': {
      const env = getCloudRunEnvironmentInfo();
      const memories = listStructuredMemories({ limit: 200 });
      const models = listCustomModels(false);
      const apps = listRegisteredApps();
      const cloudApps = listCloudRunApps();
      const mcpServers = listMcpServers(false);
      const snapshot = getLastConversationSnapshot(listServerChatSessions());
      const browser = getBrowserAgentStatus();
      const status = {
        service: VIXORA_MCP_SERVER_INFO.title,
        runtime: env.isCloudRun ? 'Google Cloud Run' : 'Container Server',
        counts: {
          memories: memories.length,
          customModels: models.length,
          publishedModels: models.filter((m) => m.isPublished).length,
          registeredApps: apps.length,
          cloudRunApps: cloudApps.length,
          connectedMcpServers: mcpServers.length,
          recentConversationTurns: snapshot.lastTurns.length
        },
        browserAgent: {
          connected: browser.connected,
          openTabs: browser.tabs.length,
          pairedDevices: browser.pairedDeviceCount
        },
        lastConversation: {
          channel: snapshot.lastChannel,
          title: snapshot.lastSessionTitle,
          timestamp: snapshot.lastTimestamp
        }
      };
      return makeTextResult(JSON.stringify(status, null, 2), status);
    }

    case 'vixora_browser_status': {
      const browser = getBrowserAgentStatus();
      return makeTextResult(
        `Active browser engine: ${browser.activeEngine} (extension ${browser.extensionEnabled ? 'ON' : 'OFF'}).\n` +
          (browser.activeEngine === 'playwright'
            ? `Built-in Playwright Chromium: ${browser.playwright?.running ? `OPEN at ${browser.playwright.currentUrl || 'about:blank'} (${browser.playwright.viewport})` : 'idle (ready to launch)'}.`
            : browser.connected
              ? `Chrome connected (${browser.tabs.length} open tabs):\n${browser.tabs.map((t) => `- [${t.id}]${t.active ? ' (ACTIVE)' : ''} ${t.title} — ${t.url}`).join('\n')}`
              : 'Chrome Extension is not connected yet. Open /browser in Vixora to pair or switch to "playwright".'),
        {
          activeEngine: browser.activeEngine,
          extensionEnabled: browser.extensionEnabled,
          connected: browser.connected,
          tabs: browser.tabs,
          playwright: {
            running: browser.playwright?.running,
            viewport: browser.playwright?.viewport,
            currentUrl: browser.playwright?.currentUrl
          }
        }
      );
    }

    case 'vixora_browser_switch_engine': {
      const engine = args.engine === 'extension' ? 'extension' : 'playwright';
      const status = await setBrowserEngine(engine);
      return makeTextResult(
        engine === 'playwright'
          ? 'Switched to Vixora Built-In Browser (Playwright Chromium). Chrome extension browser mode is now turned off.'
          : 'Switched to Chrome Companion Extension mode. Playwright Chromium was closed.',
        { activeEngine: status.activeEngine, extensionEnabled: status.extensionEnabled }
      );
    }

    case 'vixora_browser_navigate': {
      const url = String(args.url || '').trim();
      const cmd = args.newTab ? 'open_tab' : 'navigate';
      try {
        const res = await sendBrowserCommand(cmd, { url }, 15000, 'mcp');
        return makeTextResult(`Opened ${url} in paired Chrome browser.`, res);
      } catch (err: any) {
        return { isError: true, ...makeTextResult(err?.message || 'Chrome navigation failed.') };
      }
    }

    case 'vixora_browser_run_task': {
      const goal = String(args.goal || '').trim();
      if (!goal) return { isError: true, ...makeTextResult('Missing required "goal" argument.') };
      try {
        const run = await runAutonomousBrowserTask(goal, { maxSteps: Number(args.maxSteps) || 8, source: 'mcp' });
        return makeTextResult(
          run.finalMessage || `Browser task ${run.status} (${run.steps.length} steps).`,
          run
        );
      } catch (err: any) {
        return { isError: true, ...makeTextResult(err?.message || 'Chrome browser task failed.') };
      }
    }

    default:
      return {
        isError: true,
        ...makeTextResult(`Unknown Vixora MCP tool "${toolName}".`)
      };
  }
}

function readMcpResource(uri: string): { contents: Array<{ uri: string; mimeType: string; text: string }> } | null {
  if (uri === 'vixora://memory/last-conversation') {
    const snap = getLastConversationSnapshot(listServerChatSessions());
    return { contents: [{ uri, mimeType: 'text/plain', text: snap.summaryText }] };
  }
  if (uri === 'vixora://memory/structured') {
    const list = listStructuredMemories({ limit: 100 });
    return { contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(list, null, 2) }] };
  }
  if (uri === 'vixora://apps/registry') {
    const apps = listRegisteredApps();
    return { contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(apps, null, 2) }] };
  }
  if (uri === 'vixora://models/all') {
    const models = listCustomModels(false);
    return { contents: [{ uri, mimeType: 'application/json', text: JSON.stringify(models, null, 2) }] };
  }
  return null;
}

function jsonRpcError(id: any, code: number, message: string) {
  return { jsonrpc: '2.0', id: id ?? null, error: { code, message } };
}

export async function handleVixoraMcpPost(req: Request, res: Response): Promise<void> {
  applyMcpCors(res);
  if (!isMcpRequestAuthorized(req)) {
    res.status(401).json(jsonRpcError(null, -32001, 'Unauthorized: invalid or missing Vixora MCP bearer token.'));
    return;
  }

  const body = req.body;
  if (!body || typeof body !== 'object') {
    res.status(400).json(jsonRpcError(null, -32700, 'Invalid JSON-RPC request body.'));
    return;
  }

  // Handle single or batched JSON-RPC requests
  const handleOne = async (msg: any): Promise<any | null> => {
    const id = msg?.id;
    const method = String(msg?.method || '');
    const params = msg?.params || {};

    // Notifications have no id and expect no JSON-RPC response body
    if (method.startsWith('notifications/') || (id === undefined && method !== 'initialize')) {
      return null;
    }

    if (method === 'initialize') {
      const requestedVersion = String(params?.protocolVersion || '');
      const negotiated = SUPPORTED_PROTOCOL_VERSIONS.has(requestedVersion)
        ? requestedVersion
        : VIXORA_MCP_PROTOCOL_VERSION;
      const sessionId = `vixmcp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
      res.setHeader('Mcp-Session-Id', sessionId);
      res.setHeader('MCP-Protocol-Version', negotiated);
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: negotiated,
          capabilities: {
            tools: { listChanged: false },
            resources: { listChanged: false }
          },
          serverInfo: VIXORA_MCP_SERVER_INFO,
          instructions:
            'Use Vixora MCP tools to recall and save conversations across Text Chat and Live Voice calls, manage Structured Memory, invoke custom trained AI models, list registered apps, build Cloud Run apps, and draft viral scripts.'
        }
      };
    }

    if (method === 'ping') {
      return { jsonrpc: '2.0', id, result: {} };
    }

    if (method === 'tools/list') {
      return { jsonrpc: '2.0', id, result: { tools: VIXORA_MCP_TOOLS } };
    }

    if (method === 'tools/call') {
      const name = String(params?.name || '').trim();
      if (!name) return jsonRpcError(id, -32602, 'Tool name is required.');
      try {
        const result = await executeVixoraMcpTool(name, params?.arguments || {});
        return { jsonrpc: '2.0', id, result };
      } catch (err: any) {
        return {
          jsonrpc: '2.0',
          id,
          result: {
            isError: true,
            content: [{ type: 'text', text: err?.message || 'Tool execution failed.' }]
          }
        };
      }
    }

    if (method === 'resources/list') {
      return { jsonrpc: '2.0', id, result: { resources: VIXORA_MCP_RESOURCES } };
    }

    if (method === 'resources/read') {
      const uri = String(params?.uri || '').trim();
      const resource = readMcpResource(uri);
      if (!resource) {
        return jsonRpcError(id, -32002, `Resource not found: ${uri}`);
      }
      return { jsonrpc: '2.0', id, result: resource };
    }

    if (method === 'prompts/list') {
      return { jsonrpc: '2.0', id, result: { prompts: [] } };
    }

    return jsonRpcError(id, -32601, `Method not found: ${method}`);
  };

  if (Array.isArray(body)) {
    const responses = (await Promise.all(body.map(handleOne))).filter(Boolean);
    if (responses.length === 0) {
      res.status(202).end();
      return;
    }
    res.json(responses);
    return;
  }

  const single = await handleOne(body);
  if (single === null) {
    res.status(202).end();
    return;
  }
  res.json(single);
}

export function handleVixoraMcpGet(req: Request, res: Response): void {
  applyMcpCors(res);
  const accept = String(req.headers.accept || '').toLowerCase();
  const mcpUrl = resolvePublicMcpUrl(req);

  // If an SSE-capable MCP client opens a GET stream on /mcp, respond cleanly
  if (accept.includes('text/event-stream')) {
    if (!isMcpRequestAuthorized(req)) {
      res.status(401).json({ ok: false, error: 'Unauthorized' });
      return;
    }
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
    res.write(`event: endpoint\ndata: ${mcpUrl}\n\n`);
    const heartbeat = setInterval(() => {
      try { res.write(': ping\n\n'); } catch {}
    }, 20000);
    req.on('close', () => clearInterval(heartbeat));
    return;
  }

  res.json({
    ok: true,
    server: VIXORA_MCP_SERVER_INFO,
    protocolVersion: VIXORA_MCP_PROTOCOL_VERSION,
    transport: 'streamable-http',
    endpoint: mcpUrl,
    authRequired: Boolean((process.env.VIXORA_MCP_API_KEY || '').trim()),
    toolCount: VIXORA_MCP_TOOLS.length,
    tools: VIXORA_MCP_TOOLS.map((t) => ({ name: t.name, description: t.description })),
    resources: VIXORA_MCP_RESOURCES
  });
}

export function handleVixoraMcpOptions(_req: Request, res: Response): void {
  applyMcpCors(res);
  res.status(204).end();
}

export function handleVixoraMcpDelete(_req: Request, res: Response): void {
  applyMcpCors(res);
  res.status(204).end();
}

export function buildVixoraMcpInfoPayload(req: Request) {
  const mcpUrl = resolvePublicMcpUrl(req);
  const authRequired = Boolean((process.env.VIXORA_MCP_API_KEY || '').trim());
  return {
    ok: true,
    mcpUrl,
    protocolVersion: VIXORA_MCP_PROTOCOL_VERSION,
    transport: 'Streamable HTTP (JSON-RPC 2.0 + SSE)',
    authRequired,
    server: VIXORA_MCP_SERVER_INFO,
    tools: VIXORA_MCP_TOOLS.map((t) => ({ name: t.name, description: t.description })),
    resources: VIXORA_MCP_RESOURCES,
    claudeCodeCmd: authRequired
      ? `claude mcp add --transport http vixora "${mcpUrl}" --header "Authorization: Bearer <VIXORA_MCP_API_KEY>"`
      : `claude mcp add --transport http vixora "${mcpUrl}"`,
    claudeDesktopConfig: JSON.stringify(
      {
        mcpServers: {
          vixora: {
            url: mcpUrl,
            ...(authRequired ? { headers: { Authorization: 'Bearer <VIXORA_MCP_API_KEY>' } } : {})
          }
        }
      },
      null,
      2
    )
  };
}
