import express from 'express';
import cors from 'cors';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Modality, LiveServerMessage, FunctionDeclaration, Type } from '@google/genai';
import { WebSocketServer, WebSocket } from 'ws';
import { 
  enqueueVideoJob, 
  getJob, 
  getAllJobs, 
  compileAndExportChatVideo,
  registerServerAsset,
  listServerAssets,
  getServerAsset,
  upsertServerProject,
  listServerProjects,
  getServerProject,
  CreateVideoParams,
  getGemini,
  generateContentResilient,
  CURATED_STOCK_VIDEOS,
  BGM_TRACKS
} from './services/serverVideoEngine';
import { PRESET_SFX_CATALOG } from './sfxLibrary';
import { SERVER_MUSIC_TRACKS, SERVER_VOICE_OPTIONS } from './services/serverCatalog';
import {
  getVixoraSelfRepo,
  getGitHubAuthStatus,
  setGitHubToken,
  clearGitHubToken,
  listGitHubRepos,
  createGitHubRepo,
  getGitHubRepoTree,
  getGitHubFileContent,
  commitFilesToGitHubRepo,
  buildWebsiteOrAppOnGitHub,
  modifyGitHubRepo,
  pushWorkspaceToGitHub,
  listWorkspaceFiles,
  readWorkspaceFile,
  runWorkspaceDiagnostics,
  selfDiagnoseAndUpdateVixora
} from './services/githubCodingService';
import {
  getVercelAuthStatus,
  listVercelProjects,
  listVercelDeployments,
  getVercelDeploymentStatus,
  deployFilesToVercel,
  deployWebsiteOrAppToVercel,
  deployGitHubRepoToVercel,
  deployVixoraWorkspaceToVercel
} from './services/vercelDeployService';
import { runAutonomousCodingAgentLoop } from './services/serverCodingAgent';
import {
  listMiniApps,
  getMiniAppById,
  saveMiniApp,
  updateMiniApp,
  deleteMiniApp,
  generateInAppMiniApp
} from './services/miniAppService';
import {
  listStructuredMemories,
  recallRelevantMemories,
  formatMemoriesForPrompt,
  upsertStructuredMemory,
  deleteStructuredMemory,
  syncClientMemoriesToServer,
  autoLearnFromInteraction,
  recordConversationTurn,
  clearConversationHistory,
  listRecentConversationTurns,
  mergeConversationTurns,
  getLastConversationSnapshot,
  formatConversationRecallForPrompt
} from './services/serverMemoryService';
import {
  listMcpServers,
  getMcpServer,
  sanitizeMcpServerForClient,
  upsertMcpServer,
  deleteMcpServer,
  mergeMcpServers,
  discoverMcpToolsAtUrl,
  discoverAndUpdateMcpServer,
  callMcpTool,
  formatMcpServersForPrompt
} from './services/mcpService';
import {
  handleVixoraMcpPost,
  handleVixoraMcpGet,
  handleVixoraMcpOptions,
  handleVixoraMcpDelete,
  buildVixoraMcpInfoPayload
} from './services/vixoraMcpServer';
import {
  getAvailableAiProviders,
  runRoutedToolChatTurn,
  createAvailableGeminiClient,
  markGeminiKeyError,
  markGeminiKeyHealthy,
  getGeminiApiKeyPool
} from './services/aiRouterService';
import {
  getPublicLockStatus,
  lockPage,
  loginAdmin,
  removePageLock,
  setupInitialAdminPassword,
  unlockPage,
  verifyAdminBearerToken,
  verifyPageUnlockToken
} from './services/pageLockService';
import {
  getBrowserAgentStatus,
  getAndroidBridgeStatus,
  ANDROID_ALLOWED_COMMANDS,
  generatePairingCode,
  buildAndroidPairUri,
  exchangePairingCode,
  revokePairedDevice,
  revokeAllPairedBrowsers,
  disconnectAndroidDevice,
  setConfirmMode,
  resolveApproval,
  stopActiveBrowserTask,
  handleBrowserWsConnection,
  sendBrowserCommand,
  sendAndroidCommand,
  triggerAndroidEmergencyStop,
  listAndroidTasks,
  createAndroidTask,
  controlAndroidTask,
  analyzeAndroidScreenWithVision,
  listAndroidChatMessages,
  appendAndroidChatMessage,
  clearAndroidChatHistory,
  getPendingAndroidVerification,
  requestAndroidVerification,
  resolveAndroidVerification,
  setAndroidChatHandler,
  verifyPairedAndroidToken,
  verifyPairedExtensionToken,
  planExtensionAutonomousStep,
  assistExtensionMessage,
  directConnectChromeExtension,
  getOrCreateExtensionConnectKey,
  notifyAndroidLiveEvent,
  runAutonomousBrowserTask,
  setBrowserEngine,
  publishPlaywrightUpdate,
  logBrowserEvent
} from './services/browserAgentService';
import { buildChromeExtensionZip } from './services/browserExtensionBuilder';
import {
  executeBrowserToolCall,
  getBrowserState,
  launchBrowser,
  takeScreenshot,
  closeBrowser,
  setViewport as setPlaywrightViewport
} from './services/browserTool.js';
import {
  browserToolDeclarations,
  browserToolJsonSchemas,
  PLAYWRIGHT_TOOL_NAMES
} from './services/browserToolDefinitions.js';
import {
  listCustomModels,
  getCustomModel,
  createCustomModel,
  updateCustomModel,
  deleteCustomModel,
  publishCustomModel,
  trainCustomModel,
  invokeCustomModel
} from './services/customModelService';
import {
  getCloudRunEnvironmentInfo,
  listCloudRunApps,
  getCloudRunApp,
  buildCloudRunApp,
  publishCloudRunApp,
  deleteCloudRunApp,
  executeCloudRunAppEndpoint
} from './services/cloudRunAppService';
import {
  listRegisteredApps,
  upsertRegisteredApp,
  deleteRegisteredApp,
  mergeRegisteredApps,
  readCloudRunAppCollection,
  upsertCloudRunAppRecord,
  deleteCloudRunAppRecord,
  getMiniAppServerState,
  setMiniAppServerState,
  deleteMiniAppServerState,
  listServerChatSessions,
  saveAllServerChatSessions,
  deleteServerChatSession,
  listServerProjects as listWorkspaceProjects,
  upsertServerProject as upsertWorkspaceProject,
  listServerVideos,
  upsertServerVideo,
  deleteServerVideo,
  listServerVoiceovers,
  upsertServerVoiceover,
  deleteServerVoiceover
} from './services/serverRegistryService';
import type { ChatSessionRecord, RegisteredAppProvider } from './types';

function paramStr(val: string | string[] | undefined): string {
  return Array.isArray(val) ? String(val[0] ?? '') : String(val ?? '');
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Middlewares & CORS (Permissive for external websites and studio integrations)
  app.use(cors({
    origin: '*',
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'apikey', 'X-Requested-With', 'X-Project-Id'],
  }));
  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ extended: true, limit: '50mb' }));

  // In-memory synced users store for single-sign on between website and studio
  const syncedUsersStore = new Map<string, any>();

  // In-memory API keys store with initial seed keys
  const serverApiKeysStore = new Map<string, any>([
    [
      'vx_live_vixora_prod_89f3a928b7e411d9c02',
      {
        id: 'key_primary_default',
        name: 'Main Website & Remote Embed Key',
        apiKey: 'vx_live_vixora_prod_89f3a928b7e411d9c02',
        prefix: 'vx_live_vixora_...',
        createdAt: '2026-08-25T00:00:00.000Z',
        lastUsedAt: new Date().toISOString(),
        status: 'active',
        rateLimitPerMin: 120,
        permissions: ['videos:create', 'scripts:generate', 'audio:tts', 'assets:search', 'remote:embed'],
        usageCount: 28,
      }
    ]
  ]);

  // Global API Key & Authentication Tracking Middleware
  app.use((req, res, next) => {
    const authHeader = req.headers['authorization'] || '';
    const customApiKey = req.headers['x-api-key'] || req.headers['apikey'] || req.query['api_key'] || req.query['apiKey'] || '';
    let extractedKey = '';

    if (typeof customApiKey === 'string' && customApiKey.startsWith('vx_')) {
      extractedKey = customApiKey;
    } else if (typeof authHeader === 'string' && authHeader.startsWith('Bearer vx_')) {
      extractedKey = authHeader.replace('Bearer ', '').trim();
    }

    if (extractedKey && serverApiKeysStore.has(extractedKey)) {
      const record = serverApiKeysStore.get(extractedKey);
      record.lastUsedAt = new Date().toISOString();
      record.usageCount = (record.usageCount || 0) + 1;
      (req as any).apiKeyRecord = record;
    }

    next();
  });

  // ==========================================================================
  // SYSTEM HEALTH & CONFIGURATION ENDPOINTS
  // ==========================================================================

  app.get(['/api/health', '/api/public/v1/health'], (req, res) => {
    res.json({
      ok: true,
      service: 'Vixora Studio Universal Video & AI Engine',
      status: 'operational',
      version: '1.0.0',
      timestamp: new Date().toISOString(),
      capabilities: [
        'videos_creation',
        'script_generation',
        'voiceover_tts',
        'sfx_library',
        'music_library',
        'stock_media_search',
        'projects_cloud_sync',
        'unified_auth_sync'
      ]
    });
  });

  app.get('/api/public/v1/config', (req, res) => {
    res.json({
      ok: true,
      endpoints: {
        create_video: '/api/public/v1/videos/create',
        video_status: '/api/public/v1/videos/status',
        videos_list: '/api/public/v1/videos/list',
        generate_script: '/api/public/v1/scripts/generate',
        voiceover_tts: '/api/public/v1/audio/tts',
        available_voices: '/api/public/v1/audio/voices',
        sfx_catalog: '/api/public/v1/audio/sfx',
        music_catalog: '/api/public/v1/audio/music',
        stock_search: '/api/public/v1/assets/search',
        projects_list: '/api/public/v1/projects/list',
        projects_create: '/api/public/v1/projects/create',
        assets_create: '/api/public/v1/assets/create',
        auth_sync: '/api/public/v1/auth/sync',
        download_asset: '/api/public/v1/assets/download/:filename'
      },
      supported_aspect_ratios: ['vertical', 'square', 'horizontal'],
      supported_durations: ['15s', '30s', '60s'],
      voices: SERVER_VOICE_OPTIONS.map(v => ({ id: v.id, name: v.name, voiceName: v.voiceName, accent: v.accent, gender: v.gender }))
    });
  });

  // ==========================================================================
  // 1. VIDEO CREATION & RENDERING ENGINE ENDPOINTS
  // ==========================================================================

  /**
   * POST /api/public/v1/videos/create & POST /api/videos/create
   * Accepts: { project_id, script, topic, voice, aspect_ratio, duration, resolution, format }
   * Returns: { ok: true, job_id, status: "queued", message, estimated_seconds }
   */
  const handleVideoCreate = async (req: express.Request, res: express.Response) => {
    try {
      const { 
        project_id, 
        script, 
        topic, 
        voice, 
        aspect_ratio, 
        duration, 
        resolution, 
        format 
      } = req.body || {};

      if (!script && !topic) {
        return res.status(400).json({
          ok: false,
          error: 'Validation failed: Either "script" or "topic" must be provided in request body.',
        });
      }

      const params: CreateVideoParams = {
        project_id: project_id || `proj_${Date.now()}`,
        script: typeof script === 'string' ? script.trim() : undefined,
        topic: typeof topic === 'string' ? topic.trim() : undefined,
        voice: voice || 'Aoede',
        aspect_ratio: aspect_ratio === 'horizontal' ? 'horizontal' : aspect_ratio === 'square' ? 'square' : 'vertical',
        duration: duration || '30s',
        resolution: resolution || '1080p',
        format: format || 'mp4',
      };

      const job = enqueueVideoJob(params);

      return res.status(202).json({
        ok: true,
        job_id: job.job_id,
        project_id: job.project_id,
        status: job.status,
        progress: job.progress,
        current_step: job.current_step,
        created_at: job.created_at,
        links: {
          status: `/api/public/v1/videos/status?job_id=${job.job_id}`,
        },
        message: 'Server-side video creation job initiated successfully.',
      });
    } catch (err: any) {
      console.error('[API /videos/create Error]:', err);
      return res.status(500).json({
        ok: false,
        error: err?.message || 'Failed to initialize server-side video creation job',
      });
    }
  };

  app.post('/api/public/v1/videos/create', handleVideoCreate);
  app.post('/api/videos/create', handleVideoCreate);
  app.post('/videos/create', handleVideoCreate);

  /**
   * GET /api/public/v1/videos/status & GET /api/videos/status
   * Query param: ?job_id=...
   * Returns: { ok: true, job_id, status: "queued"|"processing"|"ready"|"failed", progress, current_step, asset_id, video_url, error, logs }
   */
  const handleVideoStatus = async (req: express.Request, res: express.Response) => {
    try {
      const jobId = (req.query.job_id as string) || (req.query.id as string) || (req.body?.job_id as string);
      
      if (!jobId) {
        return res.status(400).json({
          ok: false,
          error: 'Query parameter "job_id" is required (e.g. /api/public/v1/videos/status?job_id=job_123).',
        });
      }

      const job = getJob(jobId);

      if (!job) {
        return res.status(404).json({
          ok: false,
          error: `Job with ID "${jobId}" was not found or has expired.`,
        });
      }

      return res.json({
        ok: true,
        job_id: job.job_id,
        project_id: job.project_id,
        status: job.status,
        progress: job.progress,
        current_step: job.current_step,
        asset_id: job.asset_id || null,
        video_url: job.video_url || null,
        thumbnail_url: job.thumbnail_url || null,
        error: job.error || null,
        created_at: job.created_at,
        updated_at: job.updated_at,
        completed_at: job.completed_at || null,
        logs: job.logs,
      });
    } catch (err: any) {
      console.error('[API /videos/status Error]:', err);
      return res.status(500).json({
        ok: false,
        error: err?.message || 'Error retrieving video job status',
      });
    }
  };

  app.get('/api/public/v1/videos/status', handleVideoStatus);
  app.get('/api/videos/status', handleVideoStatus);
  app.get('/videos/status', handleVideoStatus);
  app.post('/api/public/v1/videos/status', handleVideoStatus);
  app.post('/api/videos/status', handleVideoStatus);
  app.post('/videos/status', handleVideoStatus);

  /**
   * GET /api/public/v1/videos/list
   * Returns list of recent server-generated video jobs
   */
  const handleVideosList = (req: express.Request, res: express.Response) => {
    const jobs = getAllJobs();
    res.json({
      ok: true,
      count: jobs.length,
      jobs: jobs.map(j => ({
        job_id: j.job_id,
        project_id: j.project_id,
        status: j.status,
        progress: j.progress,
        topic: j.topic,
        asset_id: j.asset_id,
        video_url: j.video_url,
        created_at: j.created_at,
      })),
    });
  };

  app.get('/api/public/v1/videos/list', handleVideosList);
  app.get('/api/videos/list', handleVideosList);
  app.get('/videos/list', handleVideosList);

  /**
   * POST /assets/create, POST /api/assets/create, POST /api/public/v1/assets/create
   */
  const handleAssetCreate = (req: express.Request, res: express.Response) => {
    try {
      const { id, project_id, name, type, url, format, duration, resolution, metadata } = req.body || {};
      const assetId = id || `asset_${Date.now()}`;
      
      const asset = registerServerAsset({
        id: assetId,
        project_id: project_id || `proj_${Date.now()}`,
        name: name || 'Video Asset',
        type: type || 'video',
        url: url || '',
        format: format || 'mp4',
        duration: duration || '30s',
        resolution: resolution || '1080p',
        metadata: metadata || {},
      });

      return res.status(201).json({
        ok: true,
        asset,
        data: asset,
        message: 'Asset registered successfully',
      });
    } catch (err: any) {
      console.error('[API /assets/create Error]:', err);
      return res.status(500).json({
        ok: false,
        error: err?.message || 'Failed to register asset',
      });
    }
  };

  app.post('/api/public/v1/assets/create', handleAssetCreate);
  app.post('/api/assets/create', handleAssetCreate);
  app.post('/assets/create', handleAssetCreate);

  /**
   * GET /projects/list, POST /projects/list, GET /api/projects/list
   * Supports ?include_assets=true and ?project_id=...
   */
  const handleProjectsList = (req: express.Request, res: express.Response) => {
    try {
      const includeAssets = req.query.include_assets === 'true' || req.body?.include_assets === true;
      const projectId = (req.query.project_id as string) || req.body?.project_id;

      if (projectId) {
        const project = getServerProject(projectId, includeAssets);
        return res.json({
          ok: true,
          projects: project ? [project] : [],
          data: project ? [project] : [],
        });
      }

      const projects = listServerProjects(includeAssets);
      return res.json({
        ok: true,
        count: projects.length,
        projects,
        data: projects,
      });
    } catch (err: any) {
      console.error('[API /projects/list Error]:', err);
      return res.status(500).json({
        ok: false,
        error: err?.message || 'Failed to fetch projects list',
      });
    }
  };

  app.get('/api/public/v1/projects/list', handleProjectsList);
  app.post('/api/public/v1/projects/list', handleProjectsList);
  app.get('/api/projects/list', handleProjectsList);
  app.post('/api/projects/list', handleProjectsList);
  app.get('/projects/list', handleProjectsList);
  app.post('/projects/list', handleProjectsList);

  /**
   * POST /projects/create
   */
  const handleProjectCreate = (req: express.Request, res: express.Response) => {
    try {
      const { id, title, topic, status, aspect_ratio, target_duration, script_text, voiceover_url, video_url } = req.body || {};
      const projId = id || `proj_${Date.now()}`;
      const project = upsertServerProject({
        id: projId,
        title: title || topic || 'New Project',
        topic,
        status: status || 'draft',
        aspect_ratio,
        target_duration,
        script_text,
        voiceover_url,
        video_url,
      });

      return res.status(201).json({
        ok: true,
        project,
        data: project,
        message: 'Project created successfully',
      });
    } catch (err: any) {
      return res.status(500).json({
        ok: false,
        error: err?.message || 'Failed to create project',
      });
    }
  };

  app.post('/api/public/v1/projects/create', handleProjectCreate);
  app.post('/api/projects/create', handleProjectCreate);
  app.post('/projects/create', handleProjectCreate);

  /**
   * GET /api/public/v1/assets/download/:filename
   * Streams or downloads the generated MP4 video file
   */
  const handleAssetDownload = (req: express.Request, res: express.Response) => {
    const rawFilename = req.params.filename;
    const filename = Array.isArray(rawFilename) ? rawFilename[0] : (rawFilename || '');
    const sanitizedFilename = path.basename(filename);
    const assetPath = path.join('/tmp', 'vixora_assets', sanitizedFilename);
    const forceAttachment = req.query.download === '1' || req.query.download === 'true';

    if (fs.existsSync(assetPath)) {
      res.setHeader('Content-Type', 'video/mp4');
      res.setHeader(
        'Content-Disposition',
        `${forceAttachment ? 'attachment' : 'inline'}; filename="${sanitizedFilename}"`
      );
      return res.sendFile(assetPath);
    }

    return res.status(404).json({
      ok: false,
      error: `Asset file "${sanitizedFilename}" not found on server.`,
    });
  };

  app.get('/api/public/v1/assets/download/:filename', handleAssetDownload);
  app.get('/api/assets/download/:filename', handleAssetDownload);
  app.get('/assets/download/:filename', handleAssetDownload);

  app.post('/api/videos/compile-export', async (req, res) => {
    try {
      const { topic, script, aspect_ratio, duration, resolution, scenes, voiceoverDataUrl, voice } = req.body || {};
      if (!topic && !script) {
        return res.status(400).json({ ok: false, error: 'Either "topic" or "script" is required.' });
      }
      const result = await compileAndExportChatVideo({
        topic: String(topic || 'Vixora Video'),
        script: String(script || topic || ''),
        aspect_ratio: aspect_ratio === 'horizontal' ? 'horizontal' : aspect_ratio === 'square' ? 'square' : 'vertical',
        duration: duration || '30s',
        resolution: resolution === '1080p' ? '1080p' : '720p',
        scenes: Array.isArray(scenes) ? scenes : [],
        voiceoverDataUrl: typeof voiceoverDataUrl === 'string' ? voiceoverDataUrl : undefined,
        voice: typeof voice === 'string' ? voice : undefined,
      });
      res.json({ ok: true, result });
    } catch (err: any) {
      console.error('[API /videos/compile-export Error]:', err);
      res.status(500).json({ ok: false, error: err?.message || 'Video compile & export failed.' });
    }
  });

  app.get('/api/media/pexels', async (req, res) => {
    try {
      const query = String(req.query.query || '').trim();
      if (!query) {
        return res.status(400).json({ ok: false, error: 'Query parameter "query" is required.' });
      }
      const mediaType = String(req.query.type || 'photo').toLowerCase() === 'video' ? 'video' : 'photo';
      const perPage = Math.min(20, Math.max(1, Number(req.query.per_page) || 8));
      const orientation = req.query.orientation ? `&orientation=${encodeURIComponent(String(req.query.orientation))}` : '';
      const pexelsKey =
        process.env.PEXELS_API_KEY || 'wFE0bEysdabca67O2GKWXtE92HWh5XHBtcBmw14VaGcBfkB39q69mxb5';

      const endpoint =
        mediaType === 'video'
          ? `https://api.pexels.com/videos/search?query=${encodeURIComponent(query)}&per_page=${perPage}${orientation}`
          : `https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}&per_page=${perPage}${orientation}`;

      const pexelsRes = await fetch(endpoint, {
        headers: { Authorization: pexelsKey }
      });
      const data = await pexelsRes.json();
      if (!pexelsRes.ok) {
        return res.status(pexelsRes.status).json({ ok: false, error: data?.error || 'Pexels API request failed.' });
      }
      res.json({ ok: true, type: mediaType, query, ...data });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed to query Pexels media API.' });
    }
  });

  // ==========================================================================
  // 2. AI SCRIPT & SCENE BEATS GENERATION ENDPOINT
  // ==========================================================================

  const handleScriptGenerate = async (req: express.Request, res: express.Response) => {
    try {
      const { topic, duration = '30s', niche = 'general', tone = 'engaging', style = 'viral_short' } = req.body || {};

      if (!topic) {
        return res.status(400).json({
          ok: false,
          error: 'Field "topic" is required to generate script (e.g. { "topic": "3 Rules for Instant Clarity" })'
        });
      }

      const ai = getGemini();
      const prompt = `You are a world-class viral video copywriter and content strategist. 
Write a high-retention script for a ${duration} video on the topic: "${topic}".
Niche: ${niche}. Tone: ${tone}. Style: ${style}.

Return JSON in this EXACT schema:
{
  "title": "Short Catchy Video Title",
  "hook": "The first 3-second scroll-stopping sentence",
  "full_script": "The complete spoken script text (3-5 punchy sentences, ~50-90 words)",
  "beats": [
    {
      "index": 1,
      "text": "Beat sentence text",
      "visual_search_query": "specific keyword search for stock video",
      "sfx_cue": "whoosh" | "pop" | "sparkle" | "sub_drop" | "shutter",
      "suggested_duration": 4
    }
  ],
  "suggested_music_mood": "motivational" | "dramatic" | "calm" | "upbeat" | "corporate" | "tech",
  "target_duration_seconds": ${duration === '15s' ? 15 : duration === '60s' ? 60 : 30}
}`;

      const response = await generateContentResilient({
        model: 'gemini-3.1-flash-lite',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
        }
      });

      const responseText = response.text || '{}';
      let parsed = {};
      try {
        parsed = JSON.parse(responseText);
      } catch {
        parsed = {
          title: topic,
          hook: `Stop scrolling if you want to understand ${topic}.`,
          full_script: `Here is the most important principle behind ${topic}. Master this one fundamental insight and everything else becomes effortless.`,
          beats: [
            { index: 1, text: `Stop scrolling if you want to understand ${topic}.`, visual_search_query: `${topic} intro`, sfx_cue: 'whoosh', suggested_duration: 5 }
          ],
          suggested_music_mood: 'motivational',
          target_duration_seconds: 30
        };
      }

      return res.json({
        ok: true,
        data: parsed,
        script: (parsed as any).full_script || (parsed as any).hook,
        beats: (parsed as any).beats || [],
        title: (parsed as any).title || topic,
        suggested_music_mood: (parsed as any).suggested_music_mood || 'motivational'
      });
    } catch (err: any) {
      console.error('[API /scripts/generate Error]:', err);
      return res.status(500).json({
        ok: false,
        error: err?.message || 'Failed to generate script via Gemini AI'
      });
    }
  };

  app.post('/api/public/v1/scripts/generate', handleScriptGenerate);
  app.post('/api/scripts/generate', handleScriptGenerate);
  app.post('/scripts/generate', handleScriptGenerate);

  // ==========================================================================
  // 3. GOOGLE AI VOICEOVER (GEMINI TTS) - FLAGSHIP GOOGLE KORE VOICE
  // ==========================================================================

  function pcmToWavBuffer(pcmBase64: string, sampleRate = 24000, numChannels = 1): Buffer {
    const pcmBuffer = Buffer.from(pcmBase64, 'base64');
    const wavHeader = Buffer.alloc(44);
    const totalDataLen = pcmBuffer.length;
    const totalFileLen = totalDataLen + 36;
    const byteRate = sampleRate * numChannels * 2;
    const blockAlign = numChannels * 2;

    wavHeader.write('RIFF', 0);
    wavHeader.writeUInt32LE(totalFileLen, 4);
    wavHeader.write('WAVE', 8);
    wavHeader.write('fmt ', 12);
    wavHeader.writeUInt32LE(16, 16);
    wavHeader.writeUInt16LE(1, 20);
    wavHeader.writeUInt16LE(numChannels, 22);
    wavHeader.writeUInt32LE(sampleRate, 24);
    wavHeader.writeUInt32LE(byteRate, 28);
    wavHeader.writeUInt16LE(blockAlign, 32);
    wavHeader.writeUInt16LE(16, 34);
    wavHeader.write('data', 36);
    wavHeader.writeUInt32LE(totalDataLen, 40);

    return Buffer.concat([wavHeader, pcmBuffer]);
  }

  function resolveGoogleVoiceName(voice?: string): string {
    if (!voice) return 'Kore';
    const v = voice.toLowerCase();
    if (v.includes('ngozi') || v.includes('chidinma') || v.includes('kore') || v.includes('vixora') || v.includes('nigeria')) return 'Kore';
    if (v.includes('aoede')) return 'Aoede';
    if (v.includes('puck')) return 'Puck';
    if (v.includes('charon')) return 'Charon';
    if (v.includes('fenrir')) return 'Fenrir';
    if (v.includes('zephyr')) return 'Zephyr';
    return 'Kore';
  }

  const handleAudioTTS = async (req: express.Request, res: express.Response) => {
    try {
      const { text, voice = 'Kore', speed = 1.0, format = 'mp3', apiKey, speechStyle } = req.body || {};

      if (!text) {
        return res.status(400).json({
          ok: false,
          error: 'Field "text" is required for voiceover synthesis'
        });
      }

      const isInvalidKey = (k?: string) => {
        if (!k) return true;
        const clean = k.trim();
        return (
          !clean ||
          clean === 'undefined' ||
          clean === 'null' ||
          clean === 'your_gemini_api_key_here' ||
          clean.includes('AIzaSyAd6JjVFP5LYmtiSUXLH-HZGIPlHcseohA') ||
          clean.includes('AIzaSyAeCyBC9daZbvXNRtfLjxBWwpF3MwXJggk') ||
          clean.includes('AIzaSyCBO1PRv5h9aQAB3rWb') ||
          clean.startsWith('AIzaSy...') ||
          clean === 'AIzaSy...'
        );
      };

      const googleVoiceName = resolveGoogleVoiceName(voice);
      const effectiveKey = (!isInvalidKey(apiKey) ? apiKey : '') || process.env.GEMINI_API_KEY || process.env.API_KEY || '';
      
      let audioBuffer: Buffer | null = null;
      let rawBase64 = '';
      let pcmByteLength = 0;
      let ttsErrorDetail = !effectiveKey ? 'GEMINI_API_KEY is not configured on the server.' : '';
      let ttsErrorCode: 'QUOTA_EXCEEDED' | 'KEY_ERROR' | 'UNAVAILABLE' | '' = !effectiveKey ? 'KEY_ERROR' : '';

      if (effectiveKey) {
        const aiBeta = new GoogleGenAI({
          apiKey: effectiveKey,
          apiVersion: 'v1beta',
          httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
        });

        const voiceSpeechConfig = {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: googleVoiceName
              }
            }
          }
        };

        const basicAudioConfig = {
          responseModalities: [Modality.AUDIO]
        };

        const cleanSpokenText = String(text).trim();
        const modelAttempts: Array<{ model: string; config: any }> = [
          { model: 'gemini-3.8-flash-lite-tts', config: voiceSpeechConfig },
          { model: 'gemini-3.8-flash-tts', config: voiceSpeechConfig },
          { model: 'gemini-3.8-flash-lite-tts', config: basicAudioConfig }
        ];

        let sawQuota = false;
        let sawKeyIssue = false;
        let lastCleanErr = '';

        for (const attempt of modelAttempts) {
          try {
            const speechRes = await aiBeta.models.generateContent({
              model: attempt.model,
              contents: [{ role: 'user', parts: [{ text: cleanSpokenText }] }],
              config: attempt.config
            });

            const inlineData = speechRes.candidates?.[0]?.content?.parts?.[0]?.inlineData;
            if (inlineData?.data) {
              rawBase64 = inlineData.data;
              const rawBytes = Buffer.from(rawBase64, 'base64');
              // Gemini 3.8 unary TTS returns a complete RIFF/WAV buffer or raw 24kHz PCM depending on endpoint/sdk
              if (rawBytes.length >= 44 && rawBytes.subarray(0, 4).toString('ascii') === 'RIFF') {
                audioBuffer = rawBytes;
                pcmByteLength = Math.max(0, rawBytes.length - 44);
              } else {
                pcmByteLength = rawBytes.length;
                audioBuffer = pcmToWavBuffer(rawBase64, 24000, 1);
              }
              ttsErrorDetail = '';
              ttsErrorCode = '';
              break;
            }
          } catch (genaiErr: any) {
            const msg = String(genaiErr?.message || genaiErr || 'Gemini TTS error');
            if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || /quota/i.test(msg)) {
              sawQuota = true;
              break; // Don't spam additional quota requests once daily/minute quota is exhausted
            }
            if (msg.includes('403') || msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
              sawKeyIssue = true;
              lastCleanErr = 'Gemini API key permission error or invalid key. Check Settings > Secrets.';
              break;
            }
            // If speechConfig caused an INVALID_ARGUMENT on a specific proxy/model, loop continues to basicAudioConfig cleanly
            if (msg.includes('INVALID_ARGUMENT') && msg.includes('speechConfig')) {
              continue;
            }
            lastCleanErr = `${attempt.model} unavailable right now.`;
          }
        }

        if (!audioBuffer) {
          if (sawQuota) {
            ttsErrorCode = 'QUOTA_EXCEEDED';
            ttsErrorDetail =
              'Gemini TTS quota reached (429). Use Browser Voice Preview or upload WAV/MP3 audio clips per scene.';
          } else if (sawKeyIssue) {
            ttsErrorCode = 'KEY_ERROR';
            ttsErrorDetail = lastCleanErr;
          } else {
            ttsErrorCode = 'UNAVAILABLE';
            ttsErrorDetail = lastCleanErr || 'Gemini TTS did not return audio data.';
          }
          console.warn('[Google AI Voice synthesis notice]:', ttsErrorCode, ttsErrorDetail);
        }
      }

      const wordCount = String(text).split(/\s+/).length;
      const estimatedDurationSec = Math.max(3, Math.round((wordCount / 140) * 60 / speed));

      if (audioBuffer) {
        const base64Audio = audioBuffer.toString('base64');
        const measuredWavDurationSec = pcmByteLength > 0 ? Number((pcmByteLength / (24000 * 2)).toFixed(3)) : estimatedDurationSec;

        // If client accepts binary stream directly
        if (req.headers.accept?.includes('audio/')) {
          res.setHeader('Content-Type', 'audio/wav');
          res.setHeader('Content-Length', audioBuffer.length);
          return res.send(audioBuffer);
        }

        return res.json({
          ok: true,
          provider: 'google.gemini',
          model: 'gemini-3.8-flash-lite-tts',
          voice: googleVoiceName,
          text,
          speed,
          duration_seconds: measuredWavDurationSec,
          estimated_duration_seconds: estimatedDurationSec,
          audio_format: 'wav',
          audio_base64: base64Audio,
          status: 'ready',
          message: `Google AI Voice (${googleVoiceName}) synthesized successfully`,
          audio_stream_url: `data:audio/wav;base64,${base64Audio}`
        });
      }

      // If quota or transient issue occurred, return clean structured fallback without raw JSON dumps
      return res.json({
        ok: true,
        provider: 'google.gemini',
        voice: googleVoiceName,
        text,
        speed,
        estimated_duration_seconds: estimatedDurationSec,
        audio_format: 'browser-speech',
        status: 'ready',
        tts_error_code: ttsErrorCode || 'UNAVAILABLE',
        tts_error: ttsErrorDetail || 'Gemini TTS unavailable; use Browser Voice Preview or upload WAV/MP3 clips.',
        message: `Google AI Voice (${googleVoiceName}) prepared for playback`,
        audio_stream_url: ''
      });
    } catch (err: any) {
      console.error('[Audio TTS General Error]:', err);
      return res.status(500).json({
        ok: false,
        error: err?.message || 'Voiceover synthesis failed'
      });
    }
  };

  app.post('/api/public/v1/audio/tts', handleAudioTTS);
  app.post('/api/audio/tts', handleAudioTTS);
  app.post('/audio/tts', handleAudioTTS);

  // ==========================================================================
  // UNIVERSAL SERVER-SIDE GEMINI API GENERATION PROXY ENDPOINT
  // ==========================================================================
  const handleGeminiGenerate = async (req: express.Request, res: express.Response) => {
    try {
      const { model = 'gemini-3.1-flash-lite', contents, config } = req.body || {};
      if (!contents) {
        return res.status(400).json({ ok: false, error: 'Field "contents" is required for Gemini generation' });
      }
      const response = await generateContentResilient({
        model,
        contents,
        config
      });
      return res.json({
        ok: true,
        text: response.text || '',
        candidates: response.candidates || []
      });
    } catch (err: any) {
      const rawMsg = String(err?.message || 'Server-side Gemini generation failed');
      const isQuota = rawMsg.includes('429') || rawMsg.includes('RESOURCE_EXHAUSTED') || rawMsg.includes('quota');
      const isBusy = rawMsg.includes('503') || rawMsg.includes('UNAVAILABLE') || rawMsg.includes('high demand');
      const isBadRequest = rawMsg.includes('400') || rawMsg.includes('INVALID_ARGUMENT');
      const isForbidden = rawMsg.includes('403') || rawMsg.includes('PERMISSION_DENIED');
      const statusCode = isQuota ? 429 : isBusy ? 503 : isBadRequest ? 400 : isForbidden ? 403 : 500;
      const friendlyMsg = isQuota
        ? 'Gemini daily free-tier quota was reached for this model. Please retry shortly or upgrade your Gemini API plan.'
        : isBusy
        ? 'Gemini models are temporarily experiencing high demand. Please retry in a few seconds.'
        : rawMsg;

      console.warn('[API /gemini/generate Notice]:', statusCode, friendlyMsg);
      return res.status(statusCode).json({
        ok: false,
        code: statusCode,
        error: friendlyMsg
      });
    }
  };

  app.post('/api/gemini/generate', handleGeminiGenerate);
  app.post('/api/public/v1/gemini/generate', handleGeminiGenerate);
  app.post('/gemini/generate', handleGeminiGenerate);

  app.post('/api/fish-audio/tts', handleAudioTTS);
  app.post('/api/public/v1/audio/tts', handleAudioTTS);
  app.post('/api/audio/tts', handleAudioTTS);
  app.post('/api/tts', handleAudioTTS);
  app.post('/audio/tts', handleAudioTTS);

  app.get(['/api/public/v1/audio/voices', '/api/audio/voices', '/audio/voices'], (req, res) => {
    res.json({
      ok: true,
      count: SERVER_VOICE_OPTIONS.length,
      voices: SERVER_VOICE_OPTIONS.map(v => ({
        id: v.id,
        name: v.name,
        voiceName: v.voiceName,
        accent: v.accent,
        gender: v.gender,
        description: v.description,
        sampleText: v.sampleText,
        badge: v.badge || null,
        isVixoraVoice: !!v.isVixoraVoice
      }))
    });
  });

  // ==========================================================================
  // 4. SOUND EFFECTS & MUSIC CATALOG ENDPOINTS
  // ==========================================================================

  app.get(['/api/public/v1/audio/sfx', '/api/audio/sfx', '/audio/sfx'], (req, res) => {
    const category = req.query.category as string;
    let items = PRESET_SFX_CATALOG;
    if (category) {
      items = items.filter(i => i.category === category);
    }
    res.json({
      ok: true,
      count: items.length,
      sfx: items.map(s => ({
        id: s.id,
        name: s.name,
        category: s.category,
        description: s.description,
        type: s.type,
        synthType: s.synthType || null
      }))
    });
  });

  app.get(['/api/public/v1/audio/music', '/api/audio/music', '/audio/music'], (req, res) => {
    const mood = req.query.mood as string;
    let tracks = SERVER_MUSIC_TRACKS;
    if (mood) {
      tracks = tracks.filter(t => t.mood === mood);
    }
    res.json({
      ok: true,
      count: tracks.length,
      tracks: tracks.map(t => ({
        id: t.id,
        name: t.name,
        mood: t.mood,
        description: t.description,
        stream_url: t.url
      }))
    });
  });

  // ==========================================================================
  // 5. STOCK ASSET & MEDIA SEARCH ENDPOINT
  // ==========================================================================

  const handleAssetSearch = (req: express.Request, res: express.Response) => {
    const query = ((req.query.query || req.body?.query || 'nature') as string).toLowerCase();
    const orientation = (req.query.orientation || req.body?.orientation || 'vertical') as string;

    const results = CURATED_STOCK_VIDEOS.map((url, idx) => ({
      id: `stock_${idx + 1}`,
      title: `${query.charAt(0).toUpperCase() + query.slice(1)} Video Clip ${idx + 1}`,
      media_type: 'video',
      preview_url: url,
      download_url: url,
      orientation,
      aspect_ratio: orientation === 'horizontal' ? '16:9' : orientation === 'square' ? '1:1' : '9:16',
      duration: 15
    }));

    res.json({
      ok: true,
      query,
      count: results.length,
      results
    });
  };

  app.get(['/api/public/v1/assets/search', '/api/assets/search', '/assets/search'], handleAssetSearch);
  app.post(['/api/public/v1/assets/search', '/api/assets/search', '/assets/search'], handleAssetSearch);

  // ==========================================================================
  // 6. UNIFIED AUTH & SINGLE SIGN-ON SYNCHRONIZATION ENDPOINT
  // ==========================================================================

  const handleAuthSync = (req: express.Request, res: express.Response) => {
    try {
      const { user_id, email, full_name, access_token, metadata } = req.body || {};

      if (!email && !user_id) {
        return res.status(400).json({
          ok: false,
          error: 'Either "email" or "user_id" is required for authentication sync'
        });
      }

      const syncKey = user_id || email;
      const userProfile = {
        user_id: user_id || `usr_${Date.now()}`,
        email: email || '',
        full_name: full_name || (email ? email.split('@')[0] : 'Creator'),
        session_token: access_token || `vix_tok_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
        synced_at: new Date().toISOString(),
        metadata: metadata || {},
        role: 'authenticated_creator',
      };

      syncedUsersStore.set(syncKey, userProfile);

      return res.json({
        ok: true,
        user: userProfile,
        authenticated: true,
        session_token: userProfile.session_token,
        message: 'User session synchronized with Vixora Studio cloud database successfully.'
      });
    } catch (err: any) {
      return res.status(500).json({
        ok: false,
        error: err?.message || 'Failed to sync authentication session'
      });
    }
  };

  app.post(['/api/public/v1/auth/sync', '/api/auth/sync', '/auth/sync'], handleAuthSync);

  // ==========================================================================
  // 7. API KEY GENERATION & REMOTE ACCESS MANAGEMENT ENDPOINTS
  // ==========================================================================

  app.get(['/api/public/v1/keys/list', '/api/keys/list'], (req, res) => {
    const keys = Array.from(serverApiKeysStore.values());
    res.json({
      ok: true,
      count: keys.length,
      keys: keys.map(k => ({
        id: k.id,
        name: k.name,
        apiKey: k.apiKey,
        prefix: k.prefix,
        createdAt: k.createdAt,
        lastUsedAt: k.lastUsedAt,
        status: k.status,
        rateLimitPerMin: k.rateLimitPerMin,
        permissions: k.permissions,
        usageCount: k.usageCount || 0
      }))
    });
  });

  app.post(['/api/public/v1/keys/generate', '/api/keys/generate'], (req, res) => {
    try {
      const { name, permissions, rate_limit } = req.body || {};
      const timestamp = Date.now().toString(36);
      const rand1 = Math.random().toString(36).substring(2, 10);
      const rand2 = Math.random().toString(36).substring(2, 10);
      const newApiKey = `vx_live_${timestamp}_${rand1}${rand2}`;

      const keyRecord = {
        id: `key_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        name: (name && typeof name === 'string' && name.trim()) || 'Production Website API Key',
        apiKey: newApiKey,
        prefix: newApiKey.substring(0, 15) + '...',
        createdAt: new Date().toISOString(),
        lastUsedAt: null,
        status: 'active',
        rateLimitPerMin: Number(rate_limit) || 120,
        permissions: Array.isArray(permissions) ? permissions : ['videos:create', 'scripts:generate', 'audio:tts', 'assets:search', 'remote:embed'],
        usageCount: 0
      };

      serverApiKeysStore.set(newApiKey, keyRecord);

      return res.json({
        ok: true,
        message: 'API Key generated successfully',
        key: keyRecord
      });
    } catch (err: any) {
      return res.status(500).json({ ok: false, error: err?.message || 'Failed to generate API Key' });
    }
  });

  app.post(['/api/public/v1/keys/revoke', '/api/keys/revoke'], (req, res) => {
    const { apiKey, id } = req.body || {};
    let found = false;

    for (const [k, record] of serverApiKeysStore.entries()) {
      if (record.id === id || record.apiKey === apiKey) {
        record.status = 'revoked';
        found = true;
      }
    }

    if (found) {
      res.json({ ok: true, message: 'API key revoked successfully' });
    } else {
      res.status(404).json({ ok: false, error: 'API key not found' });
    }
  });

  app.get(['/api/public/v1/keys/verify', '/api/keys/verify'], (req, res) => {
    const customApiKey = (req.headers['x-api-key'] || req.headers['apikey'] || req.query['api_key'] || req.query['apiKey'] || '') as string;
    if (customApiKey && serverApiKeysStore.has(customApiKey)) {
      const record = serverApiKeysStore.get(customApiKey);
      if (record.status === 'active') {
        return res.json({ ok: true, valid: true, key: record });
      }
      return res.status(403).json({ ok: false, valid: false, error: 'API key is revoked' });
    }
    // Also allow fallback public key for remote widgets
    return res.json({
      ok: true,
      valid: true,
      mode: 'public_permissive',
      message: 'Zero-friction access enabled for remote widgets and embedded creators.'
    });
  });

  // ==========================================================================
  // 8. UNIVERSAL EMBED JAVASCRIPT SDK (FOR ZERO-LOGIN REMOTE WEBSITES)
  // ==========================================================================

  app.get('/embed.js', (req, res) => {
    res.setHeader('Content-Type', 'application/javascript');
    const embedJsCode = `
/**
 * Vixora AI Studio Remote Embed SDK
 * Enables 1-click zero-login embedded Video Creator and AI Assistant widgets on any website.
 */
(function() {
  const SCRIPT_URL = document.currentScript ? document.currentScript.src : window.location.origin + '/embed.js';
  const BASE_URL = new URL(SCRIPT_URL).origin;

  function initVixoraEmbeds() {
    // 1. Mount Video Creator Containers
    const videoTargets = document.querySelectorAll('#vixora-video-creator, [data-vixora-creator], vixora-video-creator');
    videoTargets.forEach(target => {
      if (target.dataset.vixoraMounted) return;
      target.dataset.vixoraMounted = 'true';

      const apiKey = target.dataset.apiKey || target.getAttribute('api-key') || 'vx_live_vixora_prod_89f3a928b7e411d9c02';
      const theme = target.dataset.theme || target.getAttribute('theme') || 'dark';
      const height = target.dataset.height || target.getAttribute('height') || '740px';

      const iframe = document.createElement('iframe');
      iframe.src = BASE_URL + '/?embed=creator&apiKey=' + encodeURIComponent(apiKey) + '&theme=' + encodeURIComponent(theme);
      iframe.style.width = '100%';
      iframe.style.height = height;
      iframe.style.border = 'none';
      iframe.style.borderRadius = '24px';
      iframe.style.boxShadow = '0 20px 40px -15px rgba(0,0,0,0.5)';
      iframe.allow = 'camera; microphone; display-capture; clipboard-write;';
      target.appendChild(iframe);
    });

    // 2. Mount AI Assistant / Chat Containers
    const chatTargets = document.querySelectorAll('#vixora-ai-assistant, [data-vixora-assistant], vixora-ai-assistant');
    chatTargets.forEach(target => {
      if (target.dataset.vixoraMounted) return;
      target.dataset.vixoraMounted = 'true';

      const apiKey = target.dataset.apiKey || target.getAttribute('api-key') || 'vx_live_vixora_prod_89f3a928b7e411d9c02';
      const theme = target.dataset.theme || target.getAttribute('theme') || 'dark';
      const height = target.dataset.height || target.getAttribute('height') || '640px';

      const iframe = document.createElement('iframe');
      iframe.src = BASE_URL + '/?embed=chat&apiKey=' + encodeURIComponent(apiKey) + '&theme=' + encodeURIComponent(theme);
      iframe.style.width = '100%';
      iframe.style.height = height;
      iframe.style.border = 'none';
      iframe.style.borderRadius = '24px';
      iframe.style.boxShadow = '0 20px 40px -15px rgba(0,0,0,0.5)';
      iframe.allow = 'camera; microphone; display-capture; clipboard-write;';
      target.appendChild(iframe);
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initVixoraEmbeds);
  } else {
    initVixoraEmbeds();
  }

  window.VixoraEmbed = {
    mount: initVixoraEmbeds,
    baseUrl: BASE_URL
  };
})();
`;
    res.send(embedJsCode);
  });

  // ==========================================================================
  // 9. GITHUB CODING AGENT & SELF-HEALING WORKSPACE ENDPOINTS
  // ==========================================================================

  app.get('/api/github/vixora-repo', (req, res) => {
    res.json({ ok: true, vixoraRepo: getVixoraSelfRepo() });
  });

  app.get('/api/github/status', async (req, res) => {
    try {
      const status = await getGitHubAuthStatus();
      res.json({ ok: true, vixoraRepo: getVixoraSelfRepo(), ...status });
    } catch (err: any) {
      res.status(500).json({ ok: false, connected: false, vixoraRepo: getVixoraSelfRepo(), error: err?.message || 'GitHub status check failed' });
    }
  });

  app.post('/api/github/config', async (req, res) => {
    try {
      const { token } = req.body || {};
      if (!token || typeof token !== 'string' || !token.trim()) {
        return res.status(400).json({ ok: false, error: 'A valid GitHub Personal Access Token is required.' });
      }
      const verification = await getGitHubAuthStatus(token.trim());
      if (!verification.connected) {
        return res.status(401).json({ ok: false, error: verification.error || 'GitHub token authentication failed.' });
      }
      setGitHubToken(token.trim());
      res.json({ ok: true, ...verification });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed to configure GitHub token' });
    }
  });

  app.delete('/api/github/config', (req, res) => {
    clearGitHubToken();
    res.json({ ok: true, connected: false, user: null });
  });

  app.get('/api/github/repos', async (req, res) => {
    try {
      const repos = await listGitHubRepos(Number(req.query.per_page) || 40);
      res.json({ ok: true, count: repos.length, repos });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Failed to list GitHub repositories' });
    }
  });

  app.post('/api/github/repos/create', async (req, res) => {
    try {
      const { name, description, isPrivate, autoInit } = req.body || {};
      if (!name) return res.status(400).json({ ok: false, error: 'Repository "name" is required.' });
      const repo = await createGitHubRepo({ name, description, isPrivate, autoInit });
      res.status(201).json({ ok: true, repo });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Failed to create repository' });
    }
  });

  app.get('/api/github/repos/tree', async (req, res) => {
    try {
      const fullName = String(req.query.full_name || '');
      const branch = req.query.branch ? String(req.query.branch) : undefined;
      if (!fullName) return res.status(400).json({ ok: false, error: 'Query parameter "full_name" (owner/repo) is required.' });
      const tree = await getGitHubRepoTree(fullName, branch);
      res.json({ ok: true, ...tree });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Failed to load repository tree' });
    }
  });

  app.get('/api/github/repos/file', async (req, res) => {
    try {
      const fullName = String(req.query.full_name || '');
      const filePath = String(req.query.path || '');
      const ref = req.query.ref ? String(req.query.ref) : undefined;
      if (!fullName || !filePath) {
        return res.status(400).json({ ok: false, error: 'Query parameters "full_name" and "path" are required.' });
      }
      const file = await getGitHubFileContent(fullName, filePath, ref);
      res.json({ ok: true, ...file });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Failed to read repository file' });
    }
  });

  app.post('/api/github/repos/commit', async (req, res) => {
    try {
      const { fullName, branch, message, files } = req.body || {};
      if (!fullName || !Array.isArray(files) || files.length === 0) {
        return res.status(400).json({ ok: false, error: '"fullName" and non-empty "files" array are required.' });
      }
      const result = await commitFilesToGitHubRepo({
        fullName,
        branch,
        message: message || 'chore: update via Vixora Coding Agent',
        files
      });
      res.json({ ok: true, ...result });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Failed to commit files to GitHub' });
    }
  });

  app.post('/api/github/build-app', async (req, res) => {
    try {
      const { prompt, repoName, existingRepoFullName, appType, isPrivate, deployPages } = req.body || {};
      if (!prompt) return res.status(400).json({ ok: false, error: '"prompt" is required to build an app or website.' });
      const result = await buildWebsiteOrAppOnGitHub({
        prompt,
        repoName,
        existingRepoFullName,
        appType,
        isPrivate,
        deployPages
      });
      res.json({ ok: true, result });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed to build app on GitHub' });
    }
  });

  app.post('/api/github/modify-repo', async (req, res) => {
    try {
      const { fullName, instruction, branch, targetFilePaths } = req.body || {};
      if (!fullName || !instruction) {
        return res.status(400).json({ ok: false, error: '"fullName" and "instruction" are required.' });
      }
      const result = await modifyGitHubRepo({ fullName, instruction, branch, targetFilePaths });
      res.json({ ok: true, result });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed to modify GitHub repository' });
    }
  });

  app.post('/api/github/sync-vixora', async (req, res) => {
    try {
      const { fullName, newRepoName, commitMessage, isPrivate } = req.body || {};
      const result = await pushWorkspaceToGitHub({ fullName, newRepoName, commitMessage, isPrivate });
      res.json({ ok: true, result });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed to sync Vixora workspace to GitHub' });
    }
  });

  app.get('/api/coder/files', (req, res) => {
    try {
      const files = listWorkspaceFiles();
      res.json({ ok: true, count: files.length, files });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed to list workspace files' });
    }
  });

  app.get('/api/coder/read', (req, res) => {
    try {
      const relPath = String(req.query.path || '');
      if (!relPath) return res.status(400).json({ ok: false, error: 'Query parameter "path" is required.' });
      const file = readWorkspaceFile(relPath);
      res.json({ ok: true, ...file });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Failed to read workspace file' });
    }
  });

  app.post('/api/coder/diagnose', async (req, res) => {
    try {
      const diagnostics = await runWorkspaceDiagnostics();
      res.json({ ok: true, diagnostics });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Diagnostics run failed' });
    }
  });

  app.post('/api/coder/self-heal', async (req, res) => {
    try {
      const { issueDescription, targetFiles, autoApply, pushToGitHubRepo } = req.body || {};
      const result = await selfDiagnoseAndUpdateVixora({
        issueDescription,
        targetFiles,
        autoApply,
        pushToGitHubRepo
      });
      res.json({ ok: true, result });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Self-heal execution failed' });
    }
  });

  const activeCodingAgentRuns = new Map<string, AbortController>();

  app.post('/api/coder/agent-stop', (req, res) => {
    const { runId, abortAll } = req.body || {};
    let stopped = 0;

    if (typeof runId === 'string' && runId.trim()) {
      const controller = activeCodingAgentRuns.get(runId.trim());
      if (controller) {
        controller.abort();
        activeCodingAgentRuns.delete(runId.trim());
        stopped = 1;
      }
    } else if (abortAll) {
      for (const [id, controller] of activeCodingAgentRuns.entries()) {
        controller.abort();
        activeCodingAgentRuns.delete(id);
        stopped += 1;
      }
    }

    res.json({ ok: true, stopped });
  });

  app.post('/api/coder/agent-run', async (req, res) => {
    const { prompt, history, model, temperature, systemInstruction, runId } = req.body || {};
    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      return res.status(400).json({ ok: false, error: 'Field "prompt" is required.' });
    }

    const activeRunId =
      typeof runId === 'string' && runId.trim()
        ? runId.trim()
        : `run_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const abortController = new AbortController();
    activeCodingAgentRuns.set(activeRunId, abortController);
    let streamClosed = false;

    const triggerAbort = () => {
      streamClosed = true;
      if (!abortController.signal.aborted) {
        abortController.abort();
      }
    };

    req.on('aborted', triggerAbort);
    res.on('close', () => {
      streamClosed = true;
      if (!res.writableEnded) {
        triggerAbort();
      }
    });

    const emitEvent = (event: any) => {
      if (streamClosed || res.writableEnded || abortController.signal.aborted) return;
      try {
        res.write(`data: ${JSON.stringify(event)}\n\n`);
      } catch {
        // ignore write after close
      }
    };

    try {
      await runAutonomousCodingAgentLoop({
        prompt: prompt.trim(),
        history: Array.isArray(history) ? history : [],
        model: typeof model === 'string' && model.trim() ? model.trim() : undefined,
        temperature: typeof temperature === 'number' ? temperature : 0.3,
        systemInstruction:
          typeof systemInstruction === 'string' && systemInstruction.trim()
            ? systemInstruction
            : undefined,
        signal: abortController.signal,
        emit: emitEvent
      });
    } catch (err: any) {
      if (!abortController.signal.aborted) {
        emitEvent({
          type: 'done',
          summary: `Coding agent failed: ${err?.message || 'Unexpected error'}`,
          modifiedFiles: [],
          readFiles: [],
          checksRun: [],
          error: err?.message || 'Unexpected error'
        });
      }
    } finally {
      activeCodingAgentRuns.delete(activeRunId);
      if (!streamClosed && !res.writableEnded) {
        res.end();
      }
    }
  });

  // ==========================================================================
  // 10. VERCEL DEPLOYMENT ENGINE ENDPOINTS (Token read strictly from secrets)
  // ==========================================================================

  app.get('/api/vercel/status', async (req, res) => {
    try {
      const status = await getVercelAuthStatus();
      res.json({ ok: true, ...status });
    } catch (err: any) {
      res.status(500).json({ ok: false, configured: false, connected: false, error: err?.message || 'Vercel status check failed' });
    }
  });

  app.get('/api/vercel/projects', async (req, res) => {
    try {
      const limit = Number(req.query.limit) || 25;
      const teamId = req.query.teamId ? String(req.query.teamId) : undefined;
      const projects = await listVercelProjects(limit, teamId);
      res.json({ ok: true, count: projects.length, projects });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Failed to list Vercel projects' });
    }
  });

  app.get('/api/vercel/deployments', async (req, res) => {
    try {
      const projectId = req.query.projectId ? String(req.query.projectId) : undefined;
      const limit = Number(req.query.limit) || 20;
      const teamId = req.query.teamId ? String(req.query.teamId) : undefined;
      const deployments = await listVercelDeployments(projectId, limit, teamId);
      res.json({ ok: true, count: deployments.length, deployments });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Failed to list Vercel deployments' });
    }
  });

  app.get('/api/vercel/deployment/:id', async (req, res) => {
    try {
      const teamId = req.query.teamId ? String(req.query.teamId) : undefined;
      const deployment = await getVercelDeploymentStatus(req.params.id, teamId);
      res.json({ ok: true, deployment });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Failed to fetch Vercel deployment status' });
    }
  });

  app.post('/api/vercel/deploy-app', async (req, res) => {
    try {
      const { prompt, projectName, appType, target, alsoPushToGitHub, githubRepoName, isPrivate, teamId } = req.body || {};
      if (!prompt) {
        return res.status(400).json({ ok: false, error: '"prompt" is required to build and deploy a website/app to Vercel.' });
      }
      const result = await deployWebsiteOrAppToVercel({
        prompt,
        projectName,
        appType,
        target,
        alsoPushToGitHub,
        githubRepoName,
        isPrivate,
        teamId
      });
      const registered = upsertRegisteredApp({
        name: result.appTitle || result.projectName,
        slug: result.projectName,
        description: result.summary,
        provider: 'vercel',
        category: appType || 'webapp',
        stack: 'Vercel Production Edge',
        liveUrl: result.liveUrl || result.deploymentUrl || '',
        deploymentId: result.deploymentId,
        inspectorUrl: result.inspectorUrl,
        repoUrl: result.github?.repoUrl,
        status: result.readyState === 'ERROR' || result.readyState === 'CANCELED' ? 'draft' : 'published',
        isPublished: true
      });
      res.json({ ok: true, result, registeredApp: registered });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed to deploy website/app to Vercel' });
    }
  });

  app.post('/api/vercel/deploy-repo', async (req, res) => {
    try {
      const { fullName, projectName, branch, target, teamId } = req.body || {};
      if (!fullName) {
        return res.status(400).json({ ok: false, error: '"fullName" (owner/repo) is required.' });
      }
      const result = await deployGitHubRepoToVercel({ fullName, projectName, branch, target, teamId });
      const registered = upsertRegisteredApp({
        name: result.projectName || fullName,
        slug: result.projectName,
        description: result.summary,
        provider: 'vercel',
        stack: 'Vercel + GitHub Repo',
        liveUrl: result.liveUrl || result.deploymentUrl || '',
        deploymentId: result.deploymentId,
        inspectorUrl: result.inspectorUrl,
        repoUrl: result.repoUrl,
        status: result.readyState === 'ERROR' || result.readyState === 'CANCELED' ? 'draft' : 'published',
        isPublished: true
      });
      res.json({ ok: true, result, registeredApp: registered });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed to deploy GitHub repository to Vercel' });
    }
  });

  app.post('/api/vercel/deploy-vixora', async (req, res) => {
    try {
      const { projectName, target, teamId } = req.body || {};
      const result = await deployVixoraWorkspaceToVercel({ projectName, target, teamId });
      const registered = upsertRegisteredApp({
        name: result.projectName || 'Vixora Studio (Vercel)',
        slug: result.projectName || 'vixora-studio',
        description: result.summary,
        provider: 'vercel',
        stack: 'Vercel Full-Stack Workspace',
        liveUrl: result.liveUrl || result.deploymentUrl || '',
        deploymentId: result.deploymentId,
        inspectorUrl: result.inspectorUrl,
        status: result.readyState === 'ERROR' || result.readyState === 'CANCELED' ? 'draft' : 'published',
        isPublished: true
      });
      res.json({ ok: true, result, registeredApp: registered });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed to deploy Vixora workspace to Vercel' });
    }
  });

  app.post('/api/vercel/deploy-files', async (req, res) => {
    try {
      const { projectName, files, target, teamId } = req.body || {};
      if (!projectName || !Array.isArray(files) || files.length === 0) {
        return res.status(400).json({ ok: false, error: '"projectName" and non-empty "files" array are required.' });
      }
      const result = await deployFilesToVercel({ projectName, files, target, teamId });
      const registered = upsertRegisteredApp({
        name: result.projectName || projectName,
        slug: result.projectName || projectName,
        description: `Vercel production deployment for ${result.projectName || projectName}`,
        provider: 'vercel',
        stack: 'Vercel Static / Web Build',
        liveUrl: result.liveUrl || result.deploymentUrl || '',
        deploymentId: result.deploymentId,
        inspectorUrl: result.inspectorUrl,
        status: result.readyState === 'ERROR' || result.readyState === 'CANCELED' ? 'draft' : 'published',
        isPublished: true
      });
      res.json({ ok: true, result, registeredApp: registered });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed to deploy files to Vercel' });
    }
  });

  // ==========================================================================
  // 11. IN-APP MINI APPS PLATFORM ENDPOINTS (NO GITHUB REQUIRED)
  // ==========================================================================

  app.get('/api/mini-apps', (req, res) => {
    try {
      const apps = listMiniApps();
      res.json({ ok: true, count: apps.length, apps });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed to load mini apps' });
    }
  });

  app.get('/api/mini-apps/:id', (req, res) => {
    const appItem = getMiniAppById(req.params.id);
    if (!appItem) {
      return res.status(404).json({ ok: false, error: 'Mini app not found' });
    }
    res.json({ ok: true, app: appItem });
  });

  app.post('/api/mini-apps/generate', async (req, res) => {
    try {
      const { prompt, name, category, existingAppId, existingHtml } = req.body || {};
      if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
        return res.status(400).json({ ok: false, error: 'A prompt describing the mini app is required.' });
      }
      const created = await generateInAppMiniApp({
        prompt,
        name: typeof name === 'string' ? name : undefined,
        category: typeof category === 'string' ? category : undefined,
        existingAppId: typeof existingAppId === 'string' ? existingAppId : undefined,
        existingHtml: typeof existingHtml === 'string' ? existingHtml : undefined,
      });
      res.json({ ok: true, app: created });
    } catch (err: any) {
      console.error('[MiniApp Generate Error]:', err);
      res.status(500).json({ ok: false, error: err?.message || 'Failed to generate mini app' });
    }
  });

  app.post('/api/mini-apps', (req, res) => {
    try {
      const { id, name, description, category, icon, html, summary, prompt } = req.body || {};
      if (!name || typeof name !== 'string' || !html || typeof html !== 'string') {
        return res.status(400).json({ ok: false, error: 'Both "name" and "html" are required.' });
      }
      const saved = saveMiniApp({ id, name, description, category, icon, html, summary, prompt });
      res.json({ ok: true, app: saved });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed to save mini app' });
    }
  });

  app.put('/api/mini-apps/:id', (req, res) => {
    try {
      const patch = req.body || {};
      const updated = updateMiniApp(req.params.id, patch);
      if (!updated) {
        return res.status(404).json({ ok: false, error: 'Mini app not found' });
      }
      res.json({ ok: true, app: updated });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed to update mini app' });
    }
  });

  app.delete('/api/mini-apps/:id', (req, res) => {
    try {
      const id = paramStr(req.params.id);
      const removed = deleteMiniApp(id);
      if (!removed) {
        return res.status(404).json({ ok: false, error: 'Mini app not found' });
      }
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed to delete mini app' });
    }
  });

  app.get('/api/mini-apps/:id/state', (req, res) => {
    try {
      const id = paramStr(req.params.id);
      res.json({ ok: true, data: getMiniAppServerState(id) });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed to read mini app state' });
    }
  });

  app.put('/api/mini-apps/:id/state', (req, res) => {
    try {
      const id = paramStr(req.params.id);
      const saved = setMiniAppServerState(id, req.body?.data || {});
      res.json({ ok: true, data: saved });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed to save mini app state' });
    }
  });

  app.delete('/api/mini-apps/:id/state', (req, res) => {
    try {
      const id = paramStr(req.params.id);
      deleteMiniAppServerState(id);
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed to clear mini app state' });
    }
  });

  // ==========================================================================
  // STRUCTURED AI MEMORY & AUTONOMOUS LEARNING API
  // ==========================================================================

  app.get('/api/memory', (req, res) => {
    try {
      const category = typeof req.query.category === 'string' ? req.query.category : undefined;
      const query = typeof req.query.query === 'string' ? req.query.query : undefined;
      const limit = req.query.limit ? Number(req.query.limit) : undefined;
      const memories = listStructuredMemories({ category, query, limit });
      res.json({ ok: true, count: memories.length, memories });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed to list memories.' });
    }
  });

  app.post('/api/memory', (req, res) => {
    try {
      const result = upsertStructuredMemory(req.body || {});
      res.json({ ok: true, action: result.action, memory: result.entry });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Failed to save memory.' });
    }
  });

  app.put('/api/memory/:id', (req, res) => {
    try {
      const result = upsertStructuredMemory({ ...(req.body || {}), id: req.params.id });
      res.json({ ok: true, action: result.action, memory: result.entry });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Failed to update memory.' });
    }
  });

  app.delete('/api/memory/:id', (req, res) => {
    try {
      const removed = deleteStructuredMemory(req.params.id);
      if (!removed) return res.status(404).json({ ok: false, error: 'Memory entry not found.' });
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed to delete memory.' });
    }
  });

  app.post('/api/memory/recall', (req, res) => {
    try {
      const query = String(req.body?.query || '');
      const category = typeof req.body?.category === 'string' ? req.body.category : undefined;
      const limit = Number(req.body?.limit) || 8;
      const memories = recallRelevantMemories(query, limit, category);
      const conversationBlock = formatConversationRecallForPrompt({
        query,
        extraChatSessions: listServerChatSessions()
      });
      const mcpBlock = formatMcpServersForPrompt();
      res.json({
        ok: true,
        memories,
        promptBlock: formatMemoriesForPrompt(memories),
        conversationBlock,
        mcpBlock
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed to recall memories.' });
    }
  });

  app.post('/api/memory/sync', (req, res) => {
    try {
      const entries = Array.isArray(req.body?.entries) ? req.body.entries : [];
      const memories = syncClientMemoriesToServer(entries);
      res.json({ ok: true, memories });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed to sync memories.' });
    }
  });

  app.post('/api/memory/auto-learn', async (req, res) => {
    try {
      const { userMessage, assistantReply, channel, contextSummary } = req.body || {};
      const result = await autoLearnFromInteraction({
        userMessage,
        assistantReply,
        channel,
        contextSummary
      });
      res.json({ ok: true, learned: result.learned, skippedReason: result.skippedReason });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Auto-learn failed.' });
    }
  });

  // --- RETENTIVE CONVERSATION MEMORY API (SHARED ACROSS TEXT CHAT & LIVE VOICE) ---
  app.get('/api/memory/conversations', (req, res) => {
    try {
      const query = typeof req.query.query === 'string' ? req.query.query : undefined;
      const channelRaw = typeof req.query.channel === 'string' ? req.query.channel : 'all';
      const channel = channelRaw === 'chat' || channelRaw === 'voice' ? channelRaw : 'all';
      const limit = req.query.limit ? Number(req.query.limit) : 40;
      const turns = listRecentConversationTurns({ query, channel, limit });
      const snapshot = getLastConversationSnapshot(listServerChatSessions());
      res.json({ ok: true, count: turns.length, turns, snapshot });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed to fetch conversation memory.' });
    }
  });

  app.post('/api/memory/conversations/record', (req, res) => {
    try {
      const body = req.body || {};
      const turn = recordConversationTurn({
        channel: body.channel === 'voice' ? 'voice' : 'chat',
        role: body.role === 'model' ? 'model' : 'user',
        text: String(body.text || ''),
        sessionId: typeof body.sessionId === 'string' ? body.sessionId : undefined,
        sessionTitle: typeof body.sessionTitle === 'string' ? body.sessionTitle : undefined,
        agentId: typeof body.agentId === 'string' ? body.agentId : undefined,
        createdAt: typeof body.createdAt === 'string' ? body.createdAt : undefined,
        mergeWithPrevious: Boolean(body.mergeWithPrevious)
      });
      const snapshot = getLastConversationSnapshot(listServerChatSessions());
      res.json({ ok: true, turn, snapshot });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Failed to record conversation turn.' });
    }
  });

  app.post('/api/memory/conversations/sync', (req, res) => {
    try {
      const incoming = Array.isArray(req.body?.turns) ? req.body.turns : [];
      const merged = mergeConversationTurns(incoming);
      const snapshot = getLastConversationSnapshot(listServerChatSessions());
      res.json({ ok: true, count: merged.length, turns: merged.slice(-60), snapshot });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed to sync conversation turns.' });
    }
  });

  app.delete('/api/memory/conversations', (_req, res) => {
    try {
      clearConversationHistory();
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed to clear conversation history.' });
    }
  });

  // ==========================================================================
  // CUSTOM MCP SERVER URL INTEGRATION API
  // ==========================================================================

  app.get('/api/mcp/servers', (_req, res) => {
    try {
      const servers = listMcpServers(false);
      res.json({ ok: true, count: servers.length, servers });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed to list MCP servers.' });
    }
  });

  app.post('/api/mcp/servers', async (req, res) => {
    try {
      const body = req.body || {};
      const headersObj: Record<string, string> = {};
      if (body.headers && typeof body.headers === 'object') {
        Object.entries(body.headers).forEach(([k, v]) => {
          if (k && typeof v === 'string' && v.trim()) headersObj[k.trim()] = v.trim();
        });
      }
      if (typeof body.bearerToken === 'string' && body.bearerToken.trim()) {
        const raw = body.bearerToken.trim();
        headersObj['Authorization'] = /^Bearer\s+/i.test(raw) ? raw : `Bearer ${raw}`;
      }

      const saved = upsertMcpServer({
        id: typeof body.id === 'string' ? body.id : undefined,
        name: String(body.name || ''),
        url: String(body.url || ''),
        description: typeof body.description === 'string' ? body.description : undefined,
        headers: Object.keys(headersObj).length > 0 ? headersObj : undefined,
        headersJson: typeof body.headersJson === 'string' ? body.headersJson : undefined,
        enabled: body.enabled !== false
      });

      let finalServer = saved;
      if (body.autoDiscover !== false) {
        try {
          finalServer = await discoverAndUpdateMcpServer(saved.id);
        } catch {}
      }
      res.json({ ok: true, server: sanitizeMcpServerForClient(finalServer) });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Failed to save MCP server.' });
    }
  });

  app.patch('/api/mcp/servers/:id', (req, res) => {
    try {
      const existing = listMcpServers(true).find(s => s.id === req.params.id);
      if (!existing) return res.status(404).json({ ok: false, error: 'MCP server not found.' });
      const body = req.body || {};
      const headersObj: Record<string, string> = {};
      if (typeof body.bearerToken === 'string' && body.bearerToken.trim()) {
        const raw = body.bearerToken.trim();
        headersObj['Authorization'] = /^Bearer\s+/i.test(raw) ? raw : `Bearer ${raw}`;
      }
      const updated = upsertMcpServer({
        id: existing.id,
        name: typeof body.name === 'string' && body.name.trim() ? body.name : existing.name,
        url: typeof body.url === 'string' && body.url.trim() ? body.url : existing.url,
        description: typeof body.description === 'string' ? body.description : existing.description,
        headers: Object.keys(headersObj).length > 0 ? headersObj : undefined,
        enabled: typeof body.enabled === 'boolean' ? body.enabled : existing.enabled
      });
      res.json({ ok: true, server: sanitizeMcpServerForClient(updated) });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Failed to update MCP server.' });
    }
  });

  app.delete('/api/mcp/servers/:id', (req, res) => {
    try {
      const removed = deleteMcpServer(req.params.id);
      if (!removed) return res.status(404).json({ ok: false, error: 'MCP server not found.' });
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed to delete MCP server.' });
    }
  });

  app.post('/api/mcp/servers/:id/discover', async (req, res) => {
    try {
      const updated = await discoverAndUpdateMcpServer(req.params.id);
      res.json({
        ok: updated.lastStatus === 'connected',
        server: sanitizeMcpServerForClient(updated),
        error: updated.lastError
      });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'MCP discovery failed.' });
    }
  });

  app.post('/api/mcp/test-url', async (req, res) => {
    try {
      const { url, bearerToken } = req.body || {};
      const headers: Record<string, string> = {};
      if (typeof bearerToken === 'string' && bearerToken.trim()) {
        const raw = bearerToken.trim();
        headers['Authorization'] = /^Bearer\s+/i.test(raw) ? raw : `Bearer ${raw}`;
      }
      const result = await discoverMcpToolsAtUrl(String(url || ''), headers);
      res.json(result);
    } catch (err: any) {
      res.status(400).json({ ok: false, tools: [], latencyMs: 0, error: err?.message || 'Invalid MCP URL.' });
    }
  });

  app.post('/api/mcp/servers/call', async (req, res) => {
    try {
      const { serverIdOrName, server, toolName, arguments: toolArgs } = req.body || {};
      const result = await callMcpTool({
        serverIdOrName: String(serverIdOrName || server || ''),
        toolName: String(toolName || ''),
        arguments: toolArgs && typeof toolArgs === 'object' ? toolArgs : {}
      });
      res.json(result);
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'MCP tool call failed.' });
    }
  });

  app.post('/api/mcp/servers/sync', (req, res) => {
    try {
      const incoming = Array.isArray(req.body?.servers) ? req.body.servers : [];
      const merged = mergeMcpServers(incoming);
      res.json({ ok: true, servers: merged });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed to sync MCP servers.' });
    }
  });

  // ==========================================================================
  // VIXORA BUILT-IN CUSTOM MCP SERVER (Claude, ChatGPT, Cursor & AI Agents)
  // ==========================================================================
  app.get('/api/mcp/server-info', (req, res) => {
    try {
      res.json(buildVixoraMcpInfoPayload(req));
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed to build MCP server info.' });
    }
  });

  app.options('/mcp', handleVixoraMcpOptions);
  app.get('/mcp', handleVixoraMcpGet);
  app.post('/mcp', handleVixoraMcpPost);
  app.delete('/mcp', handleVixoraMcpDelete);

  // ==========================================================================
  // VIXORA CHROME BROWSER AGENT (Paired Chrome Companion Relay & AI Planner)
  // ==========================================================================
  app.get('/api/browser-agent/status', (_req, res) => {
    try {
      res.json({ ok: true, ...getBrowserAgentStatus() });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed to read browser agent status.' });
    }
  });

  app.post('/api/browser-agent/pair/code', (req, res) => {
    try {
      const issued = generatePairingCode();
      const rawServerUrl = typeof req.body?.serverUrl === 'string' && req.body.serverUrl.trim()
        ? req.body.serverUrl.trim()
        : 'https://agentvixora.ai.studio';
      const label = typeof req.body?.label === 'string' ? req.body.label.trim() : undefined;
      const pairUri = buildAndroidPairUri(rawServerUrl, issued.code, label);
      res.json({ ok: true, ...issued, serverUrl: rawServerUrl, pairUri });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed generating pairing code.' });
    }
  });

  app.options('/api/browser-agent/pair/exchange', (_req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.status(204).end();
  });

  app.post('/api/browser-agent/pair/exchange', (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    try {
      const { code, browserLabel, deviceLabel, deviceType, model, osVersion, appVersion } = req.body || {};
      const resolvedLabel =
        typeof deviceLabel === 'string' && deviceLabel.trim()
          ? deviceLabel
          : typeof browserLabel === 'string'
            ? browserLabel
            : deviceType === 'android'
              ? 'Android Mobile Bridge'
              : 'Chrome Companion';
      const result = exchangePairingCode(String(code || ''), resolvedLabel, {
        deviceType: deviceType === 'android' ? 'android' : 'chrome_extension',
        model: typeof model === 'string' ? model : undefined,
        osVersion: typeof osVersion === 'string' ? osVersion : undefined,
        appVersion: typeof appVersion === 'string' ? appVersion : undefined
      });
      res.json({ ok: true, ...result });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Invalid or expired pairing code.' });
    }
  });

  app.post('/api/browser-agent/revoke', (req, res) => {
    try {
      const deviceId = typeof req.body?.deviceId === 'string' ? req.body.deviceId.trim() : '';
      if (deviceId) {
        const revoked = revokePairedDevice(deviceId);
        return res.json({ ok: true, revoked, deviceId });
      }
      revokeAllPairedBrowsers();
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed revoking paired browsers.' });
    }
  });

  app.get('/api/browser-agent/android/status', (_req, res) => {
    try {
      res.json({ ok: true, android: getAndroidBridgeStatus() });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed reading Android bridge status.' });
    }
  });

  app.post('/api/browser-agent/android/command', async (req, res) => {
    try {
      const command = String(req.body?.command || '').trim();
      const params = req.body?.params && typeof req.body.params === 'object' ? req.body.params : {};
      const timeoutMs = Number(req.body?.timeoutMs) || 15000;
      const rawSource = typeof req.body?.source === 'string' ? req.body.source.trim() : 'android';
      const allowedSources = new Set(['task', 'direct', 'voice', 'chat', 'mcp', 'android']);
      const source = (allowedSources.has(rawSource) ? rawSource : 'android') as
        | 'task'
        | 'direct'
        | 'voice'
        | 'chat'
        | 'mcp'
        | 'android';
      if (!ANDROID_ALLOWED_COMMANDS.has(command)) {
        return res.status(400).json({ ok: false, error: `Unsupported Android command "${command}".` });
      }
      const result = await sendAndroidCommand(command, params, timeoutMs, source);
      res.json({ ok: true, result });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Android command failed.' });
    }
  });

  app.post('/api/browser-agent/android/stop', (req, res) => {
    try {
      const active = req.body?.active !== false;
      const delivered = triggerAndroidEmergencyStop(active);
      res.json({ ok: true, active, delivered });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed toggling Android emergency stop.' });
    }
  });

  app.post('/api/browser-agent/android/disconnect', (_req, res) => {
    try {
      const disconnected = disconnectAndroidDevice('Disconnected from Vixora dashboard.');
      res.json({ ok: true, disconnected });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed disconnecting Android device.' });
    }
  });

  app.get('/api/browser-agent/android/tasks', (_req, res) => {
    try {
      res.json({ ok: true, tasks: listAndroidTasks() });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed loading Android tasks.' });
    }
  });

  app.post('/api/browser-agent/android/tasks', (req, res) => {
    try {
      const goal = String(req.body?.goal || '').trim();
      const maxSteps = Number(req.body?.maxSteps) || 8;
      const createdBy = ['web', 'android_app', 'voice', 'chat'].includes(String(req.body?.createdBy))
        ? req.body.createdBy
        : 'web';
      const scheduledFor = typeof req.body?.scheduledFor === 'string' ? req.body.scheduledFor : undefined;
      const delayMinutes = typeof req.body?.delayMinutes === 'number' ? req.body.delayMinutes : undefined;
      const startImmediately = req.body?.startImmediately !== false;
      const task = createAndroidTask(goal, { maxSteps, createdBy, scheduledFor, delayMinutes, startImmediately });
      res.json({ ok: true, task, tasks: listAndroidTasks() });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Failed creating Android task.' });
    }
  });

  app.post('/api/browser-agent/android/tasks/:id/control', (req, res) => {
    try {
      const id = String(req.params.id || '').trim();
      const action = String(req.body?.action || '').trim().toLowerCase();
      if (!['start', 'resume', 'pause', 'stop', 'delete'].includes(action)) {
        return res.status(400).json({ ok: false, error: 'Unsupported task action.' });
      }
      const task = controlAndroidTask(id, action as any);
      res.json({ ok: true, task, tasks: listAndroidTasks() });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Failed updating Android task.' });
    }
  });

  app.post('/api/browser-agent/android/vision', async (req, res) => {
    try {
      const prompt = typeof req.body?.prompt === 'string' && req.body.prompt.trim()
        ? req.body.prompt.trim()
        : undefined;
      const showTags = req.body?.showTags !== false;
      const analysis = await analyzeAndroidScreenWithVision(prompt, showTags);
      res.json({ ok: true, ...analysis });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Android Vision analysis failed.' });
    }
  });

  app.get('/api/browser-agent/android/chat', (_req, res) => {
    res.json({
      ok: true,
      messages: listAndroidChatMessages(),
      pendingVerification: getPendingAndroidVerification()
    });
  });

  app.get('/api/ai/providers', (_req, res) => {
    const providers = getAvailableAiProviders();
    res.json({
      ok: true,
      configuredCount: providers.filter((p) => p.configured).length,
      availableCount: providers.filter((p) => p.available).length,
      providers
    });
  });

  app.post('/api/browser-agent/android/chat', async (req, res) => {
    try {
      const text = String(req.body?.text || '').trim().slice(0, 2000);
      if (!text) return res.status(400).json({ ok: false, error: 'Message text is required.' });
      const reply = await runAndroidChatTurn({
        text,
        channel: req.body?.channel === 'voice' ? 'voice' : 'chat',
        sendStatus: () => {}
      });
      res.json({
        ok: true,
        reply,
        messages: listAndroidChatMessages(),
        tasks: listAndroidTasks(),
        pendingVerification: getPendingAndroidVerification()
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Vixora mobile chat failed.' });
    }
  });

  app.delete('/api/browser-agent/android/chat', (_req, res) => {
    clearAndroidChatHistory();
    res.json({ ok: true, messages: [] });
  });

  app.post('/api/browser-agent/android/verification/:id/respond', (req, res) => {
    const id = String(req.params.id || '').trim();
    const approved = Boolean(req.body?.approved);
    const reply = typeof req.body?.reply === 'string' ? req.body.reply : '';
    const resolved = resolveAndroidVerification(id, approved, reply);
    res.json({ ok: resolved, pendingVerification: getPendingAndroidVerification() });
  });

  app.post('/api/browser-agent/settings', (req, res) => {
    try {
      const mode = req.body?.confirmMode === 'every' ? 'every' : 'sensitive';
      setConfirmMode(mode);
      res.json({ ok: true, confirmMode: mode });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Failed updating settings.' });
    }
  });

  app.post('/api/browser-agent/approve', (req, res) => {
    try {
      const approvalId = String(req.body?.approvalId || '').trim();
      const approved = Boolean(req.body?.approved);
      const found = resolveApproval(approvalId, approved);
      res.json({ ok: found });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Failed resolving approval.' });
    }
  });

  app.post('/api/browser-agent/stop', (_req, res) => {
    try {
      const stopped = stopActiveBrowserTask();
      res.json({ ok: true, stopped });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed stopping browser task.' });
    }
  });

  app.post('/api/browser-agent/command', async (req, res) => {
    try {
      const command = String(req.body?.command || '').trim();
      const params = req.body?.params && typeof req.body.params === 'object' ? req.body.params : {};
      const source = req.body?.source === 'voice' || req.body?.source === 'chat' || req.body?.source === 'mcp' ? req.body.source : 'direct';
      const allowed = new Set([
        'list_tabs',
        'open_tab',
        'switch_tab',
        'close_tab',
        'navigate',
        'get_page_snapshot',
        'click',
        'type',
        'select',
        'scroll',
        'press_key',
        'extract_text',
        'capture_screenshot'
      ]);
      if (!allowed.has(command)) {
        return res.status(400).json({ ok: false, error: `Unsupported browser command "${command}".` });
      }
      const result = await sendBrowserCommand(command, params, 15000, source);
      res.json({ ok: true, result });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Browser command failed.' });
    }
  });

  app.post('/api/browser-agent/run-task', async (req, res) => {
    try {
      const goal = String(req.body?.goal || '').trim();
      const maxSteps = Number(req.body?.maxSteps) || 8;
      const source = req.body?.source === 'voice' || req.body?.source === 'chat' || req.body?.source === 'mcp' ? req.body.source : 'task';
      const run = await runAutonomousBrowserTask(goal, { maxSteps, source });
      res.json({ ok: true, task: run });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Browser task failed.' });
    }
  });

  app.options('/api/browser-agent/extension/plan', (req, res) => {
    const reqOrigin = String(req.headers.origin || '');
    if (reqOrigin.startsWith('chrome-extension://')) {
      res.setHeader('Access-Control-Allow-Origin', reqOrigin);
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.status(204).end();
  });

  app.post('/api/browser-agent/extension/plan', async (req, res) => {
    const reqOrigin = String(req.headers.origin || '');
    if (reqOrigin.startsWith('chrome-extension://')) {
      res.setHeader('Access-Control-Allow-Origin', reqOrigin);
      res.setHeader('Vary', 'Origin');
    }
    try {
      const authHeader = String(req.headers.authorization || '').trim();
      const bearer = /^Bearer\s+/i.test(authHeader) ? authHeader.replace(/^Bearer\s+/i, '').trim() : '';
      const device = verifyPairedExtensionToken(bearer);
      if (!device) {
        return res.status(401).json({ ok: false, error: 'Unauthorized or invalid Chrome extension pairing token.' });
      }
      const result = await planExtensionAutonomousStep({
        promptText: req.body?.promptText,
        screenshotDataUrl: req.body?.screenshotDataUrl,
        customInstructions: req.body?.customInstructions
      });
      res.json({ ok: true, ...result });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Extension planning failed.' });
    }
  });

  app.options('/api/browser-agent/extension/direct-connect', (req, res) => {
    const reqOrigin = String(req.headers.origin || '');
    if (reqOrigin.startsWith('chrome-extension://')) {
      res.setHeader('Access-Control-Allow-Origin', reqOrigin);
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.status(204).end();
  });

  const directConnectHits = new Map<string, number[]>();
  app.post('/api/browser-agent/extension/direct-connect', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const reqOrigin = String(req.headers.origin || '');
    if (reqOrigin.startsWith('chrome-extension://')) {
      res.setHeader('Access-Control-Allow-Origin', reqOrigin);
      res.setHeader('Vary', 'Origin');
    }
    const clientIp = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.ip || 'unknown';
    const now = Date.now();
    const recent = (directConnectHits.get(clientIp) || []).filter((t) => now - t < 60_000);
    if (recent.length >= 20) {
      return res.status(429).json({ ok: false, error: 'Too many connect attempts. Please wait a moment.' });
    }
    recent.push(now);
    directConnectHits.set(clientIp, recent);
    try {
      const result = directConnectChromeExtension({
        connectKey: String(req.body?.connectKey || ''),
        browserLabel: typeof req.body?.browserLabel === 'string' ? req.body.browserLabel : 'Vixora Chrome Extension',
        model: typeof req.body?.model === 'string' ? req.body.model : undefined
      });
      res.json({ ok: true, ...result });
    } catch (err: any) {
      res.status(401).json({ ok: false, error: err?.message || 'Direct connect failed.' });
    }
  });

  app.options('/api/browser-agent/extension/assist', (req, res) => {
    const reqOrigin = String(req.headers.origin || '');
    if (reqOrigin.startsWith('chrome-extension://')) {
      res.setHeader('Access-Control-Allow-Origin', reqOrigin);
      res.setHeader('Vary', 'Origin');
    }
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.status(204).end();
  });

  app.post('/api/browser-agent/extension/assist', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const reqOrigin = String(req.headers.origin || '');
    if (reqOrigin.startsWith('chrome-extension://')) {
      res.setHeader('Access-Control-Allow-Origin', reqOrigin);
      res.setHeader('Vary', 'Origin');
    }
    try {
      const authHeader = String(req.headers.authorization || '').trim();
      const bearer = /^Bearer\s+/i.test(authHeader) ? authHeader.replace(/^Bearer\s+/i, '').trim() : '';
      const device = verifyPairedExtensionToken(bearer);
      if (!device) {
        return res.status(401).json({ ok: false, error: 'Unauthorized or invalid Chrome extension pairing token.' });
      }
      const result = await assistExtensionMessage({
        message: req.body?.message,
        snapshot: req.body?.snapshot,
        screenshotDataUrl: req.body?.screenshotDataUrl,
        history: req.body?.history,
        nowIso: req.body?.nowIso,
        timezoneOffsetMinutes: req.body?.timezoneOffsetMinutes,
        customInstructions: req.body?.customInstructions
      });
      res.json({ ok: true, ...result });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Extension assistant failed.' });
    }
  });

  app.get('/api/browser-agent/extension.zip', (req, res) => {
    try {
      const rawProto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim().toLowerCase();
      const proto = rawProto === 'http' ? 'http' : 'https';
      const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000').split(',')[0].trim();
      const host = rawHost.replace(/[^a-zA-Z0-9.:[\]-]/g, '') || 'localhost:3000';
      const origin = `${proto}://${host}`;
      const connectKey = getOrCreateExtensionConnectKey();
      const zip = buildChromeExtensionZip(origin, connectKey);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="vixora-chrome-companion.zip"');
      res.setHeader('Cache-Control', 'no-store');
      res.send(zip);
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed packaging Chrome extension.' });
    }
  });

  app.post('/api/browser-agent/engine', async (req, res) => {
    try {
      const engine = req.body?.engine === 'extension' ? 'extension' : 'playwright';
      const status = await setBrowserEngine(engine);
      res.json({ ok: true, ...status });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Failed switching browser engine.' });
    }
  });

  // ==========================================================================
  // SERVER-SIDE ADMIN PAGE LOCKS (scrypt-hashed, never exposed to frontend)
  // ==========================================================================
  const getLockClientIp = (req: express.Request): string => {
    const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    return fwd || req.ip || 'unknown';
  };

  app.get('/api/page-locks/status', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const authHeader = String(req.headers.authorization || '').trim();
    const isAdminAuthenticated = authHeader ? verifyAdminBearerToken(authHeader) : false;
    res.json({ ok: true, isAdminAuthenticated, ...getPublicLockStatus() });
  });

  app.post('/api/page-locks/setup-admin', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const out = setupInitialAdminPassword(req.body?.password, getLockClientIp(req));
    res.status(out.status).json(out.body);
  });

  app.post('/api/page-locks/admin-login', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const out = loginAdmin(req.body?.password, getLockClientIp(req));
    res.status(out.status).json(out.body);
  });

  app.post('/api/page-locks/lock', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const out = lockPage({
      pageKeyRaw: req.body?.pageKey,
      passwordRaw: req.body?.password,
      currentPasswordRaw: req.body?.currentPassword,
      authHeader: String(req.headers.authorization || '').trim(),
      clientIp: getLockClientIp(req)
    });
    res.status(out.status).json(out.body);
  });

  app.post('/api/page-locks/unlock', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const out = unlockPage({
      pageKeyRaw: req.body?.pageKey,
      passwordRaw: req.body?.password,
      clientIp: getLockClientIp(req)
    });
    res.status(out.status).json(out.body);
  });

  app.post('/api/page-locks/remove', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const out = removePageLock({
      pageKeyRaw: req.body?.pageKey,
      passwordRaw: req.body?.password,
      clientIp: getLockClientIp(req)
    });
    res.status(out.status).json(out.body);
  });

  app.post('/api/page-locks/check-token', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const valid = verifyPageUnlockToken(req.body?.pageKey, req.body?.token);
    res.json({ ok: true, valid });
  });

  // ==========================================================================
  // PLAYWRIGHT HEADLESS CHROMIUM TOOL (Live Visual Streaming + browserTool.js)
  // ==========================================================================
  const formatPlaywrightActionLabel = (name: string, args: Record<string, any>): string => {
    switch (name) {
      case 'browser_navigate':
        return `Navigating to ${String(args.url || '')}`;
      case 'browser_click':
        return `Clicking "${String(args.selector || '')}"`;
      case 'browser_type':
        return `Typing into "${String(args.selector || '')}"`;
      case 'browser_scroll':
        return `Scrolling ${String(args.direction || 'down')}`;
      case 'browser_extract_text':
        return `Reading page text${args.selector ? ` (${args.selector})` : ''}`;
      case 'browser_take_screenshot':
        return `Capturing ${args.fullPage ? 'full-page ' : ''}screenshot`;
      case 'browser_set_viewport':
        return `Switching viewport to ${String(args.viewport || 'desktop')}`;
      case 'browser_close':
        return 'Closing built-in browser';
      default:
        return name;
    }
  };

  const captureAndBroadcastPlaywrightFrame = async (label: string) => {
    try {
      const st = getBrowserState();
      if (!st.running) {
        publishPlaywrightUpdate({ running: false, lastActionLabel: label });
        return null;
      }
      const shot = await takeScreenshot({ format: 'jpeg', quality: 68 });
      publishPlaywrightUpdate({
        running: true,
        viewport: st.viewport === 'mobile' ? 'mobile' : 'desktop',
        dimensions: st.dimensions,
        currentUrl: shot.url || st.currentUrl,
        title: shot.title || null,
        lastActionLabel: label,
        lastFrameDataUrl: shot.dataUrl
      });
      return shot;
    } catch {
      return null;
    }
  };

  const runPlaywrightToolWithLiveStream = async (
    name: string,
    args: Record<string, any>,
    source: 'direct' | 'task' | 'voice' | 'chat' | 'mcp' = 'direct'
  ) => {
    const label = formatPlaywrightActionLabel(name, args);
    publishPlaywrightUpdate({ lastActionLabel: label });
    const result = await executeBrowserToolCall(name, args);
    logBrowserEvent({
      action: name,
      detail: label,
      status: result?.ok === false ? 'error' : 'ok',
      url: typeof result?.url === 'string' ? result.url : typeof args.url === 'string' ? args.url : undefined,
      source
    });

    if (name === 'browser_close') {
      publishPlaywrightUpdate({
        running: false,
        currentUrl: null,
        title: null,
        lastActionLabel: 'Built-in browser closed',
        isTaskRunning: false
      });
    } else if (name === 'browser_take_screenshot' && typeof result?.dataUrl === 'string') {
      const st = getBrowserState();
      publishPlaywrightUpdate({
        running: st.running,
        viewport: st.viewport === 'mobile' ? 'mobile' : 'desktop',
        dimensions: st.dimensions,
        currentUrl: result.url || st.currentUrl,
        title: result.title || null,
        lastActionLabel: label,
        lastFrameDataUrl: result.dataUrl
      });
    } else {
      await captureAndBroadcastPlaywrightFrame(label);
    }
    return result;
  };

  app.get('/api/playwright/status', (_req, res) => {
    res.json({ ok: true, ...getBrowserState() });
  });

  app.post('/api/playwright/open', async (req, res) => {
    try {
      const viewport = req.body?.viewport === 'mobile' ? 'mobile' : 'desktop';
      const url = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
      await setBrowserEngine('playwright');
      if (url) {
        const safeUrl = /^https?:\/\//i.test(url) ? url : `https://${url}`;
        const navRes = await runPlaywrightToolWithLiveStream(
          'browser_navigate',
          { url: safeUrl, viewport },
          'direct'
        );
        return res.json({ ok: true, result: navRes, state: getBrowserState() });
      }
      await setPlaywrightViewport(viewport);
      const page = await launchBrowser({ viewport });
      if (!page.url() || page.url() === 'about:blank') {
        await page.setContent(`<!DOCTYPE html>
<html>
<head><meta charset="utf-8" /><title>Vixora Built-In Browser</title>
<style>
  body { margin:0; font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif; min-height:100vh; display:flex; align-items:center; justify-content:center; background:linear-gradient(135deg,#0f172a,#1e293b); color:#f8fafc; padding:24px; text-align:center; }
  .card { max-width:520px; background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.14); border-radius:20px; padding:32px; }
  h1 { font-size:26px; margin:0 0 10px; }
  p { color:#cbd5e1; font-size:14px; line-height:1.6; margin:0; }
  .pill { display:inline-block; margin-bottom:14px; padding:5px 12px; border-radius:99px; background:rgba(16,185,129,0.2); border:1px solid rgba(16,185,129,0.45); color:#6ee7b7; font-size:12px; font-weight:700; }
</style></head>
<body><div class="card"><div class="pill">Playwright Chromium Ready</div><h1>Vixora Live Browser</h1><p>Enter any public URL above or ask Vixora to browse the web. Every click, scroll, typing action, and page load streams live right here.</p></div></body></html>`);
      }
      const shot = await captureAndBroadcastPlaywrightFrame('Browser opened and ready');
      res.json({ ok: true, result: { url: page.url(), viewport, screenshotBytes: shot?.byteLength || 0 }, state: getBrowserState() });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Failed opening Playwright browser.' });
    }
  });

  app.post('/api/playwright/close', async (_req, res) => {
    try {
      await closeBrowser();
      publishPlaywrightUpdate({
        running: false,
        currentUrl: null,
        title: null,
        lastActionLabel: 'Built-in browser closed',
        isTaskRunning: false
      });
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed closing Playwright browser.' });
    }
  });

  app.post('/api/playwright/tool', async (req, res) => {
    try {
      const name = String(req.body?.name || '').trim();
      const args = req.body?.args && typeof req.body.args === 'object' ? req.body.args : {};
      const source = req.body?.source === 'voice' || req.body?.source === 'chat' || req.body?.source === 'mcp' ? req.body.source : 'direct';
      if (!PLAYWRIGHT_TOOL_NAMES.has(name)) {
        return res.status(400).json({ ok: false, error: `Unknown Playwright tool "${name}".` });
      }
      const result = await runPlaywrightToolWithLiveStream(name, args, source);
      res.json({ ok: true, result });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Playwright tool execution failed.' });
    }
  });

  app.post('/api/playwright/run-task', async (req, res) => {
    try {
      const goal = String(req.body?.goal || '').trim();
      const maxSteps = Math.max(1, Math.min(12, Number(req.body?.maxSteps) || 8));
      const viewport = req.body?.viewport === 'mobile' ? 'mobile' : 'desktop';
      const source = req.body?.source === 'voice' || req.body?.source === 'chat' || req.body?.source === 'mcp' ? req.body.source : 'task';
      if (!goal) {
        return res.status(400).json({ ok: false, error: 'Missing required "goal" parameter.' });
      }
      const keyPool = getGeminiApiKeyPool();
      if (keyPool.length === 0) {
        return res.status(500).json({ ok: false, error: 'No Gemini API key is configured on the server. Add GEMINI_API_KEY in Settings > Secrets.' });
      }

      // Ensure built-in browser engine is active (pauses extension mode cleanly)
      await setBrowserEngine('playwright');

      const playwrightModels = ['gemini-3.5-flash-lite', 'gemini-4-hydrogen', 'gemini-2.5-flash', 'gemini-helium'];

      const history: any[] = [
        {
          type: 'user_input',
          content: [{ type: 'text', text: `Use viewport "${viewport}" if navigating. Goal: ${goal}` }]
        }
      ];
      const trace: Array<{ step: number; tool: string; label: string; args: Record<string, any>; ok: boolean; preview: string; timestamp: string }> = [];
      let finalAnswer = '';

      publishPlaywrightUpdate({
        isTaskRunning: true,
        lastGoal: goal,
        lastAnswer: null,
        steps: [],
        lastActionLabel: `Starting task: ${goal.slice(0, 60)}`
      });

      for (let step = 1; step <= maxSteps; step++) {
        let interaction: any = null;
        let lastStepErr: any = null;
        for (const keyEntry of keyPool) {
          const taskAi = new GoogleGenAI({
            apiKey: keyEntry.key,
            httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
          });
          for (const model of playwrightModels) {
            try {
              const payload: any = {
                model,
                input: history,
                system_instruction:
                  'You are Vixora Playwright Browser Agent. Use the browser_* tools to browse public web pages, interact with elements, extract content, or capture screenshots to fulfill the user goal. Keep the browser open after finishing so the user can view the final result unless they asked to close it. Never enter passwords or secrets.',
                tools: browserToolJsonSchemas as any,
                store: false
              };
              if (model !== 'gemini-3.5-flash-lite' && !/^gemini-2\.5/i.test(model)) {
                payload.generation_config = { thinking_level: 'low' };
              }
              interaction = await taskAi.interactions.create(payload);
              break;
            } catch (err: any) {
              lastStepErr = err;
              const status = Number(err?.status || err?.statusCode || 0);
              if (status === 401 || status === 403) break;
            }
          }
          if (interaction) break;
        }
        if (!interaction) {
          throw lastStepErr || new Error('All configured Gemini models failed for Playwright browser task.');
        }

        const steps = Array.isArray(interaction.steps) ? interaction.steps : [];
        const fnCalls = steps.filter((s: any) => s.type === 'function_call');
        if (fnCalls.length === 0) {
          finalAnswer = (interaction.output_text || '').trim() || 'Task complete.';
          break;
        }

        history.push(...steps);
        for (const fc of fnCalls) {
          const callName = String(fc.name || '');
          const callArgs = fc.arguments && typeof fc.arguments === 'object' ? fc.arguments : {};
          const label = formatPlaywrightActionLabel(callName, callArgs);
          let output: any;
          let ok = true;
          try {
            output = await runPlaywrightToolWithLiveStream(callName, callArgs, source);
          } catch (toolErr: any) {
            ok = false;
            output = { ok: false, error: toolErr?.message || 'Playwright call failed.' };
          }
          const sanitized = { ...output };
          if (typeof sanitized.dataUrl === 'string' && sanitized.dataUrl.length > 400) {
            sanitized.dataUrl = `[captured ${sanitized.mimeType || 'image'} (${sanitized.byteLength || 0} bytes)]`;
          }
          trace.push({
            step,
            tool: callName,
            label,
            args: callArgs,
            ok,
            preview: JSON.stringify(sanitized).slice(0, 260),
            timestamp: new Date().toISOString()
          });
          publishPlaywrightUpdate({ steps: trace.slice() });
          history.push({
            type: 'function_result',
            name: callName,
            call_id: fc.id,
            result: JSON.stringify(sanitized).slice(0, 8000)
          });
        }
      }

      const answer = finalAnswer || `Completed ${trace.length} browser step(s).`;
      publishPlaywrightUpdate({
        isTaskRunning: false,
        lastAnswer: answer,
        lastActionLabel: 'Task completed — viewing final page',
        steps: trace
      });

      res.json({
        ok: true,
        goal,
        viewport,
        finalAnswer: answer,
        steps: trace
      });
    } catch (err: any) {
      publishPlaywrightUpdate({
        isTaskRunning: false,
        lastAnswer: err?.message || 'Playwright autonomous task failed.',
        lastActionLabel: 'Task error'
      });
      res.status(400).json({ ok: false, error: err?.message || 'Playwright autonomous task failed.' });
    }
  });

  // ==========================================================================
  // CUSTOM AI MODEL BUILDER, TRAINER & PUBLISH RUNTIME API
  // ==========================================================================

  app.get('/api/models', (req, res) => {
    try {
      const onlyPublished = req.query.published === 'true';
      const models = listCustomModels(onlyPublished);
      res.json({ ok: true, count: models.length, models });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed to list custom models.' });
    }
  });

  app.get('/api/models/:idOrSlug', (req, res) => {
    try {
      const model = getCustomModel(req.params.idOrSlug);
      if (!model) return res.status(404).json({ ok: false, error: 'Custom AI model not found.' });
      res.json({ ok: true, model });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed to fetch model.' });
    }
  });

  app.post('/api/models', (req, res) => {
    try {
      const model = createCustomModel(req.body || {});
      res.json({ ok: true, model });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Failed to create custom AI model.' });
    }
  });

  app.put('/api/models/:id', (req, res) => {
    try {
      const model = updateCustomModel(req.params.id, req.body || {});
      res.json({ ok: true, model });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Failed to update custom AI model.' });
    }
  });

  app.delete('/api/models/:id', (req, res) => {
    try {
      const removed = deleteCustomModel(req.params.id);
      if (!removed) return res.status(404).json({ ok: false, error: 'Custom AI model not found.' });
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed to delete model.' });
    }
  });

  app.post('/api/models/:id/train', async (req, res) => {
    try {
      const result = await trainCustomModel(req.params.id, req.body || {});
      res.json({ ok: true, model: result.model, trainingSummary: result.trainingSummary });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Training failed.' });
    }
  });

  app.post('/api/models/:id/publish', (req, res) => {
    try {
      const publish = req.body?.isPublished !== undefined ? Boolean(req.body.isPublished) : true;
      const model = publishCustomModel(req.params.id, publish);
      res.json({ ok: true, model });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Failed to update publish status.' });
    }
  });

  app.post('/api/models/:slug/invoke', async (req, res) => {
    try {
      const target = getCustomModel(req.params.slug);
      if (!target) {
        return res.status(404).json({ ok: false, error: `Model "${req.params.slug}" not found.` });
      }
      const isInternalSandbox = req.body?.sandbox === true;
      if (!target.isPublished && !isInternalSandbox) {
        return res.status(403).json({
          ok: false,
          error: `Model "${target.name}" is currently private/unpublished. Publish it first or run in Sandbox.`
        });
      }
      const result = await invokeCustomModel({
        idOrSlug: target.id,
        prompt: String(req.body?.prompt || ''),
        history: Array.isArray(req.body?.history) ? req.body.history : [],
        data: req.body?.data && typeof req.body.data === 'object' ? req.body.data : undefined,
        useMemory: req.body?.useMemory
      });
      res.json({
        ok: true,
        modelId: result.model.id,
        slug: result.model.slug,
        name: result.model.name,
        output: result.output,
        latencyMs: result.latencyMs,
        baseModelUsed: result.baseModelUsed,
        memoriesApplied: result.memoriesApplied
      });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Failed invoking custom model.' });
    }
  });

  // ==========================================================================
  // CLOUD RUN ENVIRONMENT & LIVE FULL-STACK APP BUILDER
  // ==========================================================================

  app.get('/api/cloud-run/info', (_req, res) => {
    try {
      res.json({ ok: true, env: getCloudRunEnvironmentInfo() });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed inspecting runtime.' });
    }
  });

  app.get('/api/cloud-run/apps', (_req, res) => {
    try {
      const apps = listCloudRunApps();
      res.json({ ok: true, count: apps.length, apps });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed listing Cloud Run apps.' });
    }
  });

  app.post('/api/cloud-run/apps/build', async (req, res) => {
    try {
      const { prompt, name, appIdOrSlug } = req.body || {};
      const result = await buildCloudRunApp({ prompt, name, appIdOrSlug });
      res.json({ ok: true, app: result.app, summary: result.summary, isUpdate: result.isUpdate });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Failed building Cloud Run app.' });
    }
  });

  app.delete('/api/cloud-run/apps/:idOrSlug', (req, res) => {
    try {
      const removed = deleteCloudRunApp(paramStr(req.params.idOrSlug));
      if (!removed) return res.status(404).json({ ok: false, error: 'Cloud Run app not found.' });
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed deleting Cloud Run app.' });
    }
  });

  app.post('/api/cloud-run/apps/:idOrSlug/publish', (req, res) => {
    try {
      const idOrSlug = paramStr(req.params.idOrSlug);
      const isPublished = req.body?.isPublished !== undefined ? Boolean(req.body.isPublished) : true;
      const appItem = publishCloudRunApp(idOrSlug, isPublished);
      if (!appItem) return res.status(404).json({ ok: false, error: 'Cloud Run app not found.' });
      res.json({ ok: true, app: appItem });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed publishing Cloud Run app.' });
    }
  });

  // Persistent per-app server DB routes BEFORE wildcard Cloud Run route
  app.get('/apps/:slug/api/_data/:collection', (req, res) => {
    const slug = paramStr(req.params.slug);
    const collection = paramStr(req.params.collection) || 'items';
    const crApp = getCloudRunApp(slug);
    if (!crApp) {
      return res.status(404).json({ ok: false, error: `Cloud Run app "${slug}" not found.` });
    }
    const items = readCloudRunAppCollection(crApp.slug, collection);
    res.json({ ok: true, collection, items });
  });

  app.post('/apps/:slug/api/_data/:collection', (req, res) => {
    const slug = paramStr(req.params.slug);
    const collection = paramStr(req.params.collection) || 'items';
    const crApp = getCloudRunApp(slug);
    if (!crApp) {
      return res.status(404).json({ ok: false, error: `Cloud Run app "${slug}" not found.` });
    }
    const result = upsertCloudRunAppRecord(crApp.slug, collection, req.body || {});
    res.json({ ok: true, collection, record: result.record, items: result.items });
  });

  app.delete('/apps/:slug/api/_data/:collection/:recordId', (req, res) => {
    const slug = paramStr(req.params.slug);
    const collection = paramStr(req.params.collection) || 'items';
    const recordId = paramStr(req.params.recordId);
    const crApp = getCloudRunApp(slug);
    if (!crApp) {
      return res.status(404).json({ ok: false, error: `Cloud Run app "${slug}" not found.` });
    }
    const result = deleteCloudRunAppRecord(crApp.slug, collection, recordId);
    res.json({ ok: true, collection, deleted: result.deleted, items: result.items });
  });

  // Live mounted Cloud Run app API routes: /apps/:slug/api/*
  app.all('/apps/:slug/api/*all', async (req, res) => {
    try {
      const slug = paramStr(req.params.slug);
      const crApp = getCloudRunApp(slug);
      if (!crApp) {
        return res.status(404).json({ ok: false, error: `Cloud Run app "${slug}" not found.` });
      }
      const rawAll = (req.params as any).all ?? (req.params as any)[0] ?? '';
      const splat = Array.isArray(rawAll) ? rawAll.join('/') : String(rawAll);
      const subPath = `/api/${splat.replace(/^\/+/, '')}`;
      const method = req.method === 'POST' ? 'POST' : 'GET';
      const result = await executeCloudRunAppEndpoint(crApp, subPath, method, req.body, req.query);
      res.status(result.status).json(result.data);
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Cloud Run app API error.' });
    }
  });

  // Live hosted Cloud Run app frontend: /apps/:slug
  app.get(['/apps/:slug', '/apps/:slug/'], (req, res, next) => {
    const slug = paramStr(req.params.slug);
    const crApp = getCloudRunApp(slug);
    if (!crApp) {
      return next();
    }
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(crApp.html);
  });

  // ==========================================================================
  // UNIFIED SERVER APP REGISTRY (Cloud Run, Vercel-Hosted, Mini Apps)
  // ==========================================================================

  app.get('/api/apps/registry', (req, res) => {
    try {
      const provider = typeof req.query.provider === 'string' ? req.query.provider : undefined;
      const apps = listRegisteredApps(provider);
      res.json({ ok: true, count: apps.length, apps });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed listing registered apps.' });
    }
  });

  app.post('/api/apps/registry', (req, res) => {
    try {
      const { id, slug, name, description, provider, category, stack, livePath, liveUrl, deploymentId, inspectorUrl, repoUrl, status, isPublished } = req.body || {};
      if (!name || !liveUrl) {
        return res.status(400).json({ ok: false, error: '"name" and "liveUrl" are required to register an app.' });
      }
      const allowedProviders: RegisteredAppProvider[] = ['cloud-run', 'vercel', 'mini-app', 'external'];
      const cleanProvider: RegisteredAppProvider = allowedProviders.includes(provider) ? provider : 'vercel';
      const registered = upsertRegisteredApp({
        id,
        slug,
        name,
        description,
        provider: cleanProvider,
        category,
        stack,
        livePath,
        liveUrl,
        deploymentId,
        inspectorUrl,
        repoUrl,
        status,
        isPublished
      });
      res.json({ ok: true, app: registered });
    } catch (err: any) {
      res.status(400).json({ ok: false, error: err?.message || 'Failed registering app.' });
    }
  });

  app.delete('/api/apps/registry/:idOrSlug', (req, res) => {
    try {
      const removed = deleteRegisteredApp(paramStr(req.params.idOrSlug));
      if (!removed) return res.status(404).json({ ok: false, error: 'Registered app not found.' });
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed deleting registered app.' });
    }
  });

  app.post('/api/apps/registry/sync', (req, res) => {
    try {
      const incoming = Array.isArray(req.body?.apps) ? req.body.apps : [];
      const apps = mergeRegisteredApps(incoming);
      res.json({ ok: true, apps });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed syncing registered apps.' });
    }
  });

  // ==========================================================================
  // SERVER CHAT SESSIONS & WORKSPACE ARTIFACTS SYNC ENDPOINTS
  // ==========================================================================

  app.get('/api/chat/sessions', (_req, res) => {
    try {
      const sessions = listServerChatSessions();
      res.json({ ok: true, count: sessions.length, sessions });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed loading chat sessions.' });
    }
  });

  app.put('/api/chat/sessions/sync', (req, res) => {
    try {
      const incoming = Array.isArray(req.body?.sessions) ? (req.body.sessions as ChatSessionRecord[]) : [];
      const sessions = saveAllServerChatSessions(incoming);
      res.json({ ok: true, count: sessions.length });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed saving chat sessions.' });
    }
  });

  app.delete('/api/chat/sessions/:id', (req, res) => {
    try {
      const removed = deleteServerChatSession(paramStr(req.params.id));
      res.json({ ok: true, removed });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed deleting chat session.' });
    }
  });

  app.delete('/api/chat/sessions', (_req, res) => {
    try {
      saveAllServerChatSessions([]);
      res.json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || 'Failed clearing chat sessions.' });
    }
  });

  app.get('/api/workspace/projects', (_req, res) => {
    res.json({ ok: true, projects: listWorkspaceProjects() });
  });

  app.post('/api/workspace/projects', (req, res) => {
    if (!req.body?.id) return res.status(400).json({ ok: false, error: 'Project id required.' });
    const projects = upsertWorkspaceProject(req.body);
    res.json({ ok: true, count: projects.length });
  });

  app.get('/api/workspace/videos', (_req, res) => {
    res.json({ ok: true, videos: listServerVideos() });
  });

  app.post('/api/workspace/videos', (req, res) => {
    if (!req.body?.id) return res.status(400).json({ ok: false, error: 'Video id required.' });
    const videos = upsertServerVideo(req.body);
    res.json({ ok: true, count: videos.length });
  });

  app.delete('/api/workspace/videos/:id', (req, res) => {
    const removed = deleteServerVideo(paramStr(req.params.id));
    res.json({ ok: true, removed });
  });

  app.get('/api/workspace/voiceovers', (_req, res) => {
    res.json({ ok: true, voiceovers: listServerVoiceovers() });
  });

  app.post('/api/workspace/voiceovers', (req, res) => {
    if (!req.body?.id) return res.status(400).json({ ok: false, error: 'Voiceover id required.' });
    const voiceovers = upsertServerVoiceover(req.body);
    res.json({ ok: true, count: voiceovers.length });
  });

  app.delete('/api/workspace/voiceovers/:id', (req, res) => {
    const removed = deleteServerVoiceover(paramStr(req.params.id));
    res.json({ ok: true, removed });
  });

  // ==========================================================================
  // VITE DEV MIDDLEWARE & PRODUCTION STATIC SERVING
  // ==========================================================================

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('index.html') || filePath.endsWith('sw.js')) {
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        }
      }
    }));
    app.get('*all', (req, res) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const httpServer = http.createServer(app);
  const liveWss = new WebSocketServer({ noServer: true });
  const browserWss = new WebSocketServer({ noServer: true });

  const liveToolDeclarations: FunctionDeclaration[] = [
    {
      name: 'navigateToTab',
      description: 'Navigate to any Vixora Studio workspace, module, or tab.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          tab: {
            type: Type.STRING,
            description: 'The target module or tab name.',
            enum: [
              'studio',
              'chat',
              'ai-models',
              'memory',
              'mcp',
              'cloud-run',
              'browser',
              'mini-apps',
              'goodgift-agency',
              'ngozi-lab',
              'videos',
              'scripts',
              'autopilot',
              'voiceover',
              'bgmusic',
              'growth',
              'flyer-ad',
              'tools',
              'developer',
              'more',
              'contact',
              'profile'
            ]
          }
        },
        required: ['tab']
      }
    },
    {
      name: 'manageStructuredMemory',
      description:
        'Stores, recalls, updates, or deletes durable structured memories across ALL domains (user profile, preferences, business/agency rules, engineering/Cloud Run standards, learned corrections, workflows). Use whenever the user teaches you a fact/rule OR when recalling stored facts.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          action: {
            type: Type.STRING,
            enum: ['remember', 'recall', 'update', 'delete'],
            description: 'Memory operation to execute.'
          },
          category: {
            type: Type.STRING,
            enum: [
              'user_profile',
              'preferences',
              'domain_knowledge',
              'project_context',
              'coding_patterns',
              'learned_lessons',
              'workflows'
            ],
            description: 'Structured category for the memory.'
          },
          title: { type: Type.STRING, description: 'Short 3-7 word memory title.' },
          content: { type: Type.STRING, description: 'Clear detailed memory fact, rule, or lesson.' },
          query: { type: Type.STRING, description: 'Search query when action is recall.' },
          importance: { type: Type.STRING, enum: ['high', 'medium', 'low'] }
        },
        required: ['action']
      }
    },
    {
      name: 'manageCustomModels',
      description:
        'Creates, trains (with instructions, examples, or feedback), publishes, lists, or runs custom user AI models inside Vixora Studio.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          action: {
            type: Type.STRING,
            enum: ['list', 'create', 'train', 'publish', 'invoke'],
            description: 'Action to perform on custom AI models.'
          },
          slugOrId: { type: Type.STRING, description: 'Existing model ID, slug, or name.' },
          name: { type: Type.STRING, description: 'Name for a new custom model.' },
          domain: {
            type: Type.STRING,
            enum: ['general', 'software_engineering', 'marketing_pr', 'education', 'finance', 'customer_support', 'creative_media']
          },
          persona: { type: Type.STRING, description: 'Role/persona description for the custom model.' },
          systemInstructions: { type: Type.STRING, description: 'Core behavioral instructions for the model.' },
          exampleInput: { type: Type.STRING, description: 'Optional training example user prompt.' },
          exampleOutput: { type: Type.STRING, description: 'Optional expected assistant response for training.' },
          prompt: { type: Type.STRING, description: 'Prompt to test/invoke the custom model with.' },
          isPublished: { type: Type.BOOLEAN, description: 'Whether to publish the model publicly.' }
        },
        required: ['action']
      }
    },
    {
      name: 'buildCloudRunApp',
      description:
        'Builds or updates a complete full-stack web application (frontend UI + Express JSON API routes) hosted live right inside the Google Cloud Run container environment at /apps/<slug>/ without needing GitHub.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          prompt: { type: Type.STRING, description: 'Detailed description of the full-stack Cloud Run app to build or update.' },
          name: { type: Type.STRING, description: 'Short app name.' },
          appIdOrSlug: { type: Type.STRING, description: 'Optional existing Cloud Run app slug/id to modify.' }
        },
        required: ['prompt']
      }
    },
    {
      name: 'createInAppMiniApp',
      description:
        'Builds or modifies an interactive single-page Mini App running directly inside Vixora Mini Apps Studio.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          prompt: { type: Type.STRING, description: 'What the mini app should do.' },
          name: { type: Type.STRING, description: 'Short name for the mini app.' },
          category: { type: Type.STRING, enum: ['productivity', 'creator', 'finance', 'utility', 'game', 'analytics'] },
          existingAppId: { type: Type.STRING, description: 'Optional existing mini app ID or name to update.' }
        },
        required: ['prompt']
      }
    },
    {
      name: 'manageInAppMiniApps',
      description: 'Lists, opens, or deletes Mini Apps installed inside Vixora Studio.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          action: { type: Type.STRING, enum: ['list', 'open', 'delete'] },
          appIdOrName: { type: Type.STRING, description: 'Mini app ID or name.' }
        },
        required: ['action']
      }
    },
    {
      name: 'manageAppRegistry',
      description:
        'Lists, registers (including Vercel-hosted, Cloud Run, or external URLs), publishes, opens, or deletes apps in Vixora Unified Server & Firestore App Registry.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          action: { type: Type.STRING, enum: ['list', 'register', 'publish', 'open', 'delete'] },
          provider: { type: Type.STRING, enum: ['all', 'cloud-run', 'vercel', 'mini-app', 'external'] },
          name: { type: Type.STRING, description: 'App name or slug.' },
          liveUrl: { type: Type.STRING, description: 'Live hosted URL (e.g. https://my-app.vercel.app or /apps/my-app/).' },
          description: { type: Type.STRING, description: 'Short description of the app.' },
          isPublished: { type: Type.BOOLEAN, description: 'Whether the app is published live.' }
        },
        required: ['action']
      }
    },
    {
      name: 'deployToVercel',
      description:
        'Deploys websites/apps live to Vercel using server secrets and registers them in Vixora App Registry.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          action: {
            type: Type.STRING,
            enum: ['status', 'list_projects', 'build_and_deploy', 'deploy_github_repo', 'deploy_vixora', 'check_deployment']
          },
          prompt: { type: Type.STRING, description: 'App or site prompt for build_and_deploy.' },
          projectName: { type: Type.STRING, description: 'Vercel project slug.' },
          fullName: { type: Type.STRING, description: 'GitHub owner/repo when deploying a repo.' },
          target: { type: Type.STRING, enum: ['production', 'preview'] }
        },
        required: ['action']
      }
    },
    {
      name: 'createTeacherNgoziLessonVideo',
      description:
        "Creates a structured multi-section 3D animated educational or phonics video for Teacher Ngozi's Little Learners.",
      parameters: {
        type: Type.OBJECT,
        properties: {
          topicOrScript: { type: Type.STRING, description: 'Lesson topic or full script.' },
          targetMinutes: { type: Type.NUMBER, description: 'Target runtime in minutes (1, 2, or 3).' },
          voiceName: { type: Type.STRING, description: 'Voice actor name e.g. Kore, Aoede, Zephyr.' }
        },
        required: ['topicOrScript']
      }
    },
    {
      name: 'generateScript',
      description: 'Generates a professional video or presentation script based on a topic.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          topic: { type: Type.STRING, description: 'The topic for the script.' }
        },
        required: ['topic']
      }
    },
    {
      name: 'editVideoScript',
      description: 'Updates or rewrites the active script or topic in Video Creator / Script Writer.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          newScript: { type: Type.STRING, description: 'Full updated script text.' },
          topic: { type: Type.STRING, description: 'Video topic.' }
        }
      }
    },
    {
      name: 'sourceVideo',
      description: 'Finds stock video clips based on a provided script text.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          script: { type: Type.STRING, description: 'The text script to find matching videos for.' }
        },
        required: ['script']
      }
    },
    {
      name: 'createFullAutopilotVideo',
      description: 'Cooks a video automatically for a topic.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          topic: { type: Type.STRING, description: 'The topic/theme for the video.' }
        },
        required: ['topic']
      }
    },
    {
      name: 'configureAndCreateAutopilotVideo',
      description: 'Cooks a video automatically with explicit aspect ratio and duration (no web search).',
      parameters: {
        type: Type.OBJECT,
        properties: {
          topic: { type: Type.STRING, description: 'The topic or theme for the video.' },
          aspectRatio: {
            type: Type.STRING,
            description: 'The video frame shape: "vertical", "horizontal", or "square".',
            enum: ['vertical', 'horizontal', 'square']
          },
          duration: { type: Type.STRING, description: 'Target video duration e.g. "15s", "30s", "60s", or "2min".' }
        },
        required: ['topic']
      }
    },
    {
      name: 'setVideoPreferences',
      description: 'Updates default video layout settings like aspect ratio and target duration.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          aspectRatio: { type: Type.STRING, enum: ['vertical', 'horizontal', 'square'], description: 'Desired aspect ratio' },
          duration: { type: Type.STRING, description: 'Desired video length e.g. "15s", "30s", "60s"' }
        }
      }
    },
    {
      name: 'changeVoiceoverSettings',
      description: 'Switches the active narrator voice profile (Kore, Ngozi, Chidinma, Aoede, Puck, Charon, Fenrir, Zephyr).',
      parameters: {
        type: Type.OBJECT,
        properties: {
          voiceName: { type: Type.STRING, description: 'Narrator voice name.' }
        },
        required: ['voiceName']
      }
    },
    {
      name: 'generateVoiceoverAudio',
      description: 'Synthesizes real voiceover audio from text using Vixora TTS Voice Studio and saves it to server history.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          text: { type: Type.STRING, description: 'Text to synthesize into voiceover audio.' },
          voiceName: { type: Type.STRING, description: 'Optional narrator voice e.g. Kore, Ngozi, Aoede.' }
        },
        required: ['text']
      }
    },
    {
      name: 'changeCaptionStyle',
      description: 'Changes subtitle template (bold-yellow, toktok-neon, darkbox, cyber-future, karaoke-grad).',
      parameters: {
        type: Type.OBJECT,
        properties: {
          templateId: { type: Type.STRING, enum: ['bold-yellow', 'toktok-neon', 'darkbox', 'cyber-future', 'karaoke-grad'] }
        },
        required: ['templateId']
      }
    },
    {
      name: 'changeMusicSettings',
      description: 'Adjusts background music volume or mood.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          volume: { type: Type.NUMBER, description: 'Volume 0.0 to 1.0.' },
          mood: { type: Type.STRING, description: 'Music mood e.g. motivational, chill, epic, cinematic.' }
        }
      }
    },
    {
      name: 'directVideoMotionGraphics',
      description: 'Applies AI Director camera motion, graphics, and color grading.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          directorStyle: {
            type: Type.STRING,
            enum: ['viral_social', 'cinematic_motivational', 'commercial_brand', 'educational_explainer', 'narrative_story']
          }
        }
      }
    },
    {
      name: 'generateFlyerImage',
      description: 'Generates a branded promotional flyer graphic and adds it to created assets.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          headline: { type: Type.STRING, description: 'Prominent flyer headline.' },
          subheadline: { type: Type.STRING, description: 'Secondary copy or CTA.' },
          themeColor: { type: Type.STRING, enum: ['orange', 'gold', 'green', 'purple'] },
          niche: { type: Type.STRING, description: 'Category e.g. Finance, Marketing, Education.' }
        },
        required: ['headline']
      }
    },
    {
      name: 'manageGoodgiftAgency',
      description:
        'Opens Goodgift Digital Advertising & PR Agency Hub or drafts a campaign/PR brief grounded in Goodgift Digital agency data.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          action: { type: Type.STRING, enum: ['open_hub', 'create_campaign_brief'] },
          clientOrTopic: { type: Type.STRING, description: 'Client name, product, or PR campaign topic.' },
          platform: { type: Type.STRING, description: 'Primary platform e.g. Instagram, TikTok, LinkedIn, YouTube.' }
        },
        required: ['action']
      }
    },
    {
      name: 'manageContentGrowth',
      description: 'Generates viral SEO tags, hooks, high-CTR titles, or opens Content Growth / Tools Studio.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          action: { type: Type.STRING, enum: ['generate_tags', 'generate_hooks', 'generate_titles', 'open_growth'] },
          topic: { type: Type.STRING, description: 'Topic or niche for growth assets.' }
        },
        required: ['action']
      }
    },
    {
      name: 'learnUserCustomSkill',
      description: 'Saves a custom skill or preference rule into permanent Vixora memory.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          skillName: { type: Type.STRING, description: 'Name of the skill or rule learned.' },
          skillDescription: { type: Type.STRING, description: 'Detailed explanation of the rule.' },
          category: { type: Type.STRING, enum: ['format', 'voice', 'style', 'custom'] }
        },
        required: ['skillName', 'skillDescription']
      }
    },
    {
      name: 'recallLastConversation',
      description:
        'Retrieves the user’s most recent text chat or live voice call turns and searches earlier conversations so Vixora remembers everything discussed across calls and chats.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          query: { type: Type.STRING, description: 'Optional topic or keyword to search in past conversations.' },
          channel: { type: Type.STRING, enum: ['all', 'chat', 'voice'], description: 'Filter by channel.' },
          limit: { type: Type.NUMBER, description: 'Number of turns to recall (default 12).' }
        }
      }
    },
    {
      name: 'manageMcpServers',
      description:
        'Connects custom MCP servers by URL, lists connected MCP servers and discovered tools, refreshes tool discovery, executes remote MCP tools, or removes an MCP server.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          action: { type: Type.STRING, enum: ['list', 'connect', 'discover', 'call_tool', 'delete'] },
          name: { type: Type.STRING, description: 'Friendly name of the MCP server.' },
          url: { type: Type.STRING, description: 'HTTP/HTTPS endpoint URL of the MCP server.' },
          description: { type: Type.STRING, description: 'Optional short description.' },
          bearerToken: { type: Type.STRING, description: 'Optional Authorization bearer token.' },
          serverIdOrName: { type: Type.STRING, description: 'Existing server ID or name for discover/call_tool/delete.' },
          toolName: { type: Type.STRING, description: 'MCP tool name when calling a tool.' },
          argumentsJson: { type: Type.STRING, description: 'JSON object string of arguments when calling a tool.' }
        },
        required: ['action']
      }
    },
    {
      name: 'controlUserBrowser',
      description:
        'Controls Vixora’s browser system. Lets the user switch between the built-in visual Playwright Chromium browser ("playwright" — automatically turns off the Chrome extension) and the paired Chrome Companion Extension ("extension"). Can check status, switch engine, open/navigate URLs live on screen, list/switch/close tabs, read page text, or run autonomous browser tasks.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          action: {
            type: Type.STRING,
            enum: ['status', 'switch_engine', 'list_tabs', 'open_tab', 'navigate', 'switch_tab', 'close_tab', 'read_page', 'run_task', 'stop_task']
          },
          engine: {
            type: Type.STRING,
            enum: ['playwright', 'extension'],
            description: 'Target browser engine when action="switch_engine". Use "playwright" to switch off the extension browser and use the built-in visual browser.'
          },
          viewport: {
            type: Type.STRING,
            enum: ['desktop', 'mobile']
          },
          url: { type: Type.STRING, description: 'Full http:// or https:// URL when opening or navigating.' },
          tabId: { type: Type.NUMBER, description: 'Chrome tab ID for switch_tab, close_tab, or read_page.' },
          goal: { type: Type.STRING, description: 'Natural-language task goal for run_task.' }
        },
        required: ['action']
      }
    },
    {
      name: 'controlAndroidDevice',
      description:
        'Controls the user’s paired native Android phone (GGD Mobile Bridge with built-in https://agentvixora.ai.studio, visual orange cursor, numbered screen tags, Vision analysis, and task manager). Supports status, Vision screen analysis, tagging/clearing screen boxes, moving/hiding the visual cursor, editing any non-sensitive screen field (replace/append/clear), tapping by #tag or text, scrolling, swiping, opening apps/URLs, mobile Chrome control, creating/listing/pausing/resuming/stopping/deleting autonomous device tasks, Emergency STOP, and setup.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          action: {
            type: Type.STRING,
            enum: [
              'status',
              'open_setup',
              'device_info',
              'inspect_screen',
              'vision_analyze',
              'tag_screen',
              'clear_tags',
              'cursor_move',
              'cursor_hide',
              'get_screen_text',
              'find_elements',
              'tap',
              'tap_coordinates',
              'swipe',
              'scroll',
              'input_text',
              'edit_field',
              'press_back',
              'press_home',
              'open_recents',
              'open_app',
              'open_url',
              'chrome_navigate',
              'chrome_get_page',
              'chrome_scroll',
              'chrome_click',
              'chrome_input',
              'request_screen_frame',
              'stop_screen_capture',
              'create_task',
              'list_tasks',
              'pause_task',
              'resume_task',
              'stop_task',
              'delete_task',
              'emergency_stop',
              'resume'
            ]
          },
          text: { type: Type.STRING, description: 'Text to tap, find, enter, or replace/append in a non-sensitive field.' },
          editMode: { type: Type.STRING, enum: ['replace', 'append', 'clear'] },
          tag: { type: Type.NUMBER, description: 'Numbered overlay #tag index from tag_screen or vision_analyze.' },
          label: { type: Type.STRING, description: 'Short cursor label shown beside the visual pointer.' },
          prompt: { type: Type.STRING, description: 'Question/instruction for vision_analyze.' },
          showTags: { type: Type.BOOLEAN, description: 'Draw numbered bounding boxes on the phone screen.' },
          taskGoal: { type: Type.STRING, description: 'Goal for create_task autonomous device agent. Runs IMMEDIATELY in real time unless scheduledFor or delayMinutes is explicitly requested by the user.' },
          scheduledFor: { type: Type.STRING, description: 'Optional ISO-8601 future timestamp ONLY when the user explicitly told you a specific date/time to run the task.' },
          delayMinutes: { type: Type.NUMBER, description: 'Optional minutes to delay ONLY when the user explicitly said "in X minutes/hours". Omit for immediate real-time execution.' },
          taskId: { type: Type.STRING, description: 'Task ID for pause_task/resume_task/stop_task/delete_task.' },
          query: { type: Type.STRING, description: 'Search query for find_elements.' },
          contentDescription: { type: Type.STRING },
          resourceId: { type: Type.STRING },
          index: { type: Type.NUMBER },
          hint: { type: Type.STRING },
          submit: { type: Type.BOOLEAN },
          direction: { type: Type.STRING, enum: ['up', 'down', 'left', 'right'] },
          x: { type: Type.NUMBER },
          y: { type: Type.NUMBER },
          startX: { type: Type.NUMBER },
          startY: { type: Type.NUMBER },
          endX: { type: Type.NUMBER },
          endY: { type: Type.NUMBER },
          packageName: { type: Type.STRING, description: 'App name (e.g. youtube, chrome, whatsapp, settings) or Android package name.' },
          url: { type: Type.STRING, description: 'Full http:// or https:// URL.' },
          maxDepth: { type: Type.NUMBER }
        },
        required: ['action']
      }
    },
    {
      name: 'askUserVerification',
      description:
        'Asks the user directly on the Android mobile app for real-time verification, confirmation, or clarification before proceeding with an action or task, and waits for their reply.',
      parameters: {
        type: Type.OBJECT,
        properties: {
          question: { type: Type.STRING, description: 'Clear question for the user to verify or answer.' },
          context: { type: Type.STRING, description: 'Short context explaining what action will happen after approval.' },
          options: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Up to 4 quick reply choices (e.g. ["Approve & Continue", "Cancel"]).'
          }
        },
        required: ['question']
      }
    },
    ...browserToolDeclarations
  ];

  const ANDROID_FRIENDLY_PACKAGES: Record<string, string> = {
    youtube: 'com.google.android.youtube',
    chrome: 'com.android.chrome',
    whatsapp: 'com.whatsapp',
    'whatsapp business': 'com.whatsapp.w4b',
    instagram: 'com.instagram.android',
    messenger: 'com.facebook.orca',
    tiktok: 'com.zhiliaoapp.musically',
    facebook: 'com.facebook.katana',
    twitter: 'com.twitter.android',
    x: 'com.twitter.android',
    snapchat: 'com.snapchat.android',
    linkedin: 'com.linkedin.android',
    discord: 'com.discord',
    slack: 'com.Slack',
    telegram: 'org.telegram.messenger',
    gmail: 'com.google.android.gm',
    outlook: 'com.microsoft.office.outlook',
    maps: 'com.google.android.apps.maps',
    'google maps': 'com.google.android.apps.maps',
    settings: 'com.android.settings',
    camera: 'com.sec.android.app.camera',
    gallery: 'com.sec.android.gallery3d',
    calendar: 'com.samsung.android.calendar',
    notes: 'com.samsung.android.app.notes',
    calculator: 'com.sec.android.app.popupcalculator',
    clock: 'com.sec.android.app.clockpackage',
    spotify: 'com.spotify.music',
    playstore: 'com.android.vending',
    'play store': 'com.android.vending',
    phone: 'com.samsung.android.dialer',
    messages: 'com.google.android.apps.messaging',
    sms: 'com.google.android.apps.messaging',
    contacts: 'com.samsung.android.app.contacts',
    files: 'com.sec.android.app.myfiles'
  };

  const resolveAndroidPackage = (rawPkg?: string): string => {
    const clean = String(rawPkg || '').trim();
    if (!clean) return '';
    return ANDROID_FRIENDLY_PACKAGES[clean.toLowerCase()] || clean;
  };

  const executeServerVixoraTool = async (
    rawName: string,
    args: Record<string, any>,
    source: 'chat' | 'voice'
  ): Promise<Record<string, any>> => {
    const name = String(rawName || '').trim();
    if (PLAYWRIGHT_TOOL_NAMES.has(name)) {
      await setBrowserEngine('playwright');
      const res = await runPlaywrightToolWithLiveStream(name, args || {}, source);
      const compact = { ...res };
      if (typeof compact.dataUrl === 'string' && compact.dataUrl.length > 300) {
        compact.dataUrl = `[screenshot ${compact.mimeType || 'image'}, ${compact.byteLength || 0} bytes]`;
      }
      return compact;
    }

    if (name === 'askUserVerification') {
      const answer = await requestAndroidVerification({
        question: String(args.question || 'Please verify whether Vixora should continue.'),
        context: typeof args.context === 'string' ? args.context : undefined,
        options: Array.isArray(args.options) ? args.options : undefined,
        source
      });
      return { ok: true, approved: answer.approved, reply: answer.reply };
    }

    if (name === 'controlAndroidDevice') {
      const action = String(args.action || 'status').trim();
      if (action === 'status' || action === 'open_setup') {
        return { ok: true, android: getAndroidBridgeStatus(), tasks: listAndroidTasks().slice(0, 8) };
      }
      if (action === 'emergency_stop') {
        const sent = triggerAndroidEmergencyStop(true);
        return { ok: true, emergencyStop: true, delivered: sent };
      }
      if (action === 'resume') {
        const sent = triggerAndroidEmergencyStop(false);
        return { ok: true, emergencyStop: false, delivered: sent };
      }
      if (action === 'vision_analyze') {
        const analysis = await analyzeAndroidScreenWithVision(
          typeof args.prompt === 'string' ? args.prompt : undefined,
          args.showTags !== false
        );
        return { ok: true, ...analysis };
      }
      if (action === 'list_tasks') {
        return { ok: true, tasks: listAndroidTasks().slice(0, 15) };
      }
      if (action === 'create_task') {
        const goal = String(args.taskGoal || args.prompt || args.text || '').trim();
        const task = createAndroidTask(goal, {
          createdBy: source,
          scheduledFor: typeof args.scheduledFor === 'string' ? args.scheduledFor : undefined,
          delayMinutes: typeof args.delayMinutes === 'number' ? args.delayMinutes : undefined,
          startImmediately: true
        });
        return {
          ok: true,
          task,
          mode: task.scheduledFor ? 'scheduled' : 'real_time'
        };
      }
      if (action === 'pause_task' || action === 'resume_task' || action === 'stop_task' || action === 'delete_task') {
        const mapped = action.replace('_task', '') as 'pause' | 'resume' | 'stop' | 'delete';
        const task = controlAndroidTask(String(args.taskId || ''), mapped);
        return { ok: true, task, action: mapped };
      }

      if (!ANDROID_ALLOWED_COMMANDS.has(action)) {
        return { ok: false, error: `Unsupported Android action "${action}".` };
      }
      const params: Record<string, any> = { ...args };
      delete params.action;
      if (action === 'open_app' && params.packageName) {
        params.packageName = resolveAndroidPackage(params.packageName);
      }
      if (action === 'edit_field' && args.editMode) {
        params.mode = args.editMode;
      }
      if (action === 'find_elements' && args.query && !params.text) {
        params.text = args.query;
      }
      if (typeof args.tag === 'number') {
        params.tag = args.tag;
      }
      const res = await sendAndroidCommand(action, params, 15000, source);
      return { ok: true, result: res };
    }

    if (name === 'recallLastConversation') {
      const chatSessions = listServerChatSessions();
      const snapshot = getLastConversationSnapshot(chatSessions);
      const query = String(args.query || '').trim().toLowerCase();
      const recent = listRecentConversationTurns({ limit: Math.min(20, Number(args.limit) || 12) });
      const filtered = query
        ? recent.filter((t) => t.text.toLowerCase().includes(query))
        : recent;
      return {
        ok: true,
        lastSessionTitle: snapshot.lastSessionTitle,
        turns: filtered.slice(-12).map((t) => ({ role: t.role, channel: t.channel, text: t.text }))
      };
    }

    if (name === 'manageStructuredMemory') {
      const action = String(args.action || 'list').toLowerCase();
      if (action === 'delete' && args.id) {
        return { ok: deleteStructuredMemory(String(args.id)) };
      }
      if (action === 'search' || action === 'recall') {
        const query = String(args.query || args.content || '');
        return { ok: true, memories: recallRelevantMemories(query, 8, args.category) };
      }
      if (action === 'save' || action === 'remember' || action === 'upsert') {
        const entry = upsertStructuredMemory({
          category: String(args.category || 'general'),
          title: String(args.title || 'Mobile Note'),
          content: String(args.content || args.query || ''),
          tags: Array.isArray(args.tags) ? args.tags : ['mobile'],
          source: source === 'voice' ? 'voice' : 'chat'
        });
        return { ok: true, memory: entry };
      }
      return { ok: true, memories: listStructuredMemories({ limit: 12 }) };
    }

    if (name === 'manageMcpServers') {
      const action = String(args.action || 'list').toLowerCase();
      if (action === 'list') {
        return { ok: true, servers: listMcpServers(false).map((s) => ({ id: s.id, name: s.name, url: s.url, tools: (s.discoveredTools || []).map((t) => t.name) })) };
      }
      if (action === 'discover' && args.serverIdOrName) {
        const srv = getMcpServer(String(args.serverIdOrName));
        if (!srv) return { ok: false, error: 'MCP server not found.' };
        const updated = await discoverAndUpdateMcpServer(srv.id);
        return { ok: true, server: updated };
      }
      if (action === 'call' && args.serverIdOrName && args.toolName) {
        const srv = getMcpServer(String(args.serverIdOrName));
        if (!srv) return { ok: false, error: 'MCP server not found.' };
        let parsedArgs: Record<string, any> = {};
        if (typeof args.argumentsJson === 'string' && args.argumentsJson.trim()) {
          parsedArgs = JSON.parse(args.argumentsJson);
        } else if (args.arguments && typeof args.arguments === 'object') {
          parsedArgs = args.arguments;
        }
        const out = await callMcpTool({ serverIdOrName: srv.id, toolName: String(args.toolName), arguments: parsedArgs });
        return { ok: true, output: out };
      }
      return { ok: true, servers: listMcpServers(false) };
    }

    if (name === 'manageCustomModels') {
      const action = String(args.action || 'list').toLowerCase();
      if (action === 'invoke' && (args.idOrSlug || args.name) && args.prompt) {
        const out = await invokeCustomModel({
          idOrSlug: String(args.idOrSlug || args.name),
          prompt: String(args.prompt)
        });
        return { ok: true, output: out };
      }
      return {
        ok: true,
        models: listCustomModels(false).slice(0, 12).map((m) => ({ id: m.id, name: m.name, domain: m.domain, published: m.isPublished }))
      };
    }

    if (name === 'controlUserBrowser') {
      const action = String(args.action || 'status');
      if (action === 'status') return { ok: true, browser: getBrowserAgentStatus().playwright };
      if (action === 'navigate' && args.url) {
        return await sendBrowserCommand('navigate', { url: String(args.url) });
      }
      if (action === 'list_tabs') {
        return await sendBrowserCommand('list_tabs', {});
      }
      if (action === 'get_page') {
        return await sendBrowserCommand('get_page', {});
      }
      return { ok: true, info: getBrowserAgentStatus().playwright };
    }

    return { ok: false, error: `Tool "${name}" is not available in server-only mobile mode.` };
  };

  const ANDROID_CHAT_TOOLS = [
    {
      type: 'function' as const,
      name: 'controlAndroidDevice',
      description:
        'Execute real-time actions on the user’s connected Android phone: inspect/tag screen, Vision analysis, move visual cursor, tap (#tag or text), scroll, swipe, edit non-sensitive fields (replace/append/clear), open apps/URLs, mobile Chrome control, create real-time tasks (or schedule ONLY when the user explicitly specified a time/delay), manage tasks, or Emergency STOP.',
      parameters: {
        type: 'object',
        properties: {
          action: {
            type: 'string',
            enum: [
              'status',
              'device_info',
              'inspect_screen',
              'vision_analyze',
              'tag_screen',
              'clear_tags',
              'cursor_move',
              'cursor_hide',
              'get_screen_text',
              'find_elements',
              'tap',
              'tap_coordinates',
              'swipe',
              'scroll',
              'input_text',
              'edit_field',
              'press_back',
              'press_home',
              'open_recents',
              'open_app',
              'open_url',
              'chrome_navigate',
              'chrome_get_page',
              'chrome_scroll',
              'chrome_click',
              'chrome_input',
              'create_task',
              'list_tasks',
              'pause_task',
              'resume_task',
              'stop_task',
              'delete_task',
              'emergency_stop',
              'resume'
            ]
          },
          text: { type: 'string' },
          editMode: { type: 'string', enum: ['replace', 'append', 'clear'] },
          tag: { type: 'number' },
          label: { type: 'string' },
          prompt: { type: 'string' },
          showTags: { type: 'boolean' },
          taskGoal: { type: 'string' },
          scheduledFor: {
            type: 'string',
            description: 'ONLY set this ISO timestamp if the user explicitly specified a future date/time. Leave empty for immediate real-time execution.'
          },
          delayMinutes: {
            type: 'number',
            description: 'ONLY set if the user explicitly asked to run in X minutes/hours. Omit to execute immediately.'
          },
          taskId: { type: 'string' },
          direction: { type: 'string', enum: ['up', 'down', 'left', 'right'] },
          x: { type: 'number' },
          y: { type: 'number' },
          packageName: { type: 'string' },
          url: { type: 'string' }
        },
        required: ['action']
      }
    },
    {
      type: 'function' as const,
      name: 'askUserVerification',
      description:
        'Ask the user directly on their Android app for real-time verification/confirmation or clarification and wait for their reply before continuing.',
      parameters: {
        type: 'object',
        properties: {
          question: { type: 'string' },
          context: { type: 'string' },
          options: { type: 'array', items: { type: 'string' } }
        },
        required: ['question']
      }
    },
    {
      type: 'function' as const,
      name: 'manageStructuredMemory',
      description: 'Search, recall, save, or delete durable user memories.',
      parameters: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ['list', 'search', 'save', 'delete'] },
          title: { type: 'string' },
          content: { type: 'string' },
          query: { type: 'string' },
          category: { type: 'string' },
          id: { type: 'string' }
        },
        required: ['action']
      }
    },
    {
      type: 'function' as const,
      name: 'recallLastConversation',
      description: 'Recall recent text chat or live voice turns for continuity.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string' },
          limit: { type: 'number' }
        }
      }
    },
    {
      type: 'function' as const,
      name: 'manageMcpServers',
      description: 'List, discover, or invoke external MCP server tools.',
      parameters: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ['list', 'discover', 'call'] },
          serverIdOrName: { type: 'string' },
          toolName: { type: 'string' },
          argumentsJson: { type: 'string' }
        },
        required: ['action']
      }
    },
    {
      type: 'function' as const,
      name: 'manageCustomModels',
      description: 'List or invoke the user’s custom trained AI models.',
      parameters: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ['list', 'invoke'] },
          idOrSlug: { type: 'string' },
          prompt: { type: 'string' }
        },
        required: ['action']
      }
    }
  ];

  const runAndroidChatTurn = async (input: {
    text: string;
    channel?: 'chat' | 'voice';
    sendStatus: (statusText: string) => void;
  }): Promise<string> => {
    const cleanText = String(input.text || '').trim();
    if (!cleanText) return '';

    appendAndroidChatMessage({
      role: 'user',
      text: cleanText,
      channel: input.channel || 'chat'
    });
    recordConversationTurn({
      channel: input.channel === 'voice' ? 'voice' : 'chat',
      role: 'user',
      text: cleanText,
      sessionId: 'android_mobile_chat',
      sessionTitle: 'Vixora Mobile Chat',
      agentId: 'vixora_mobile'
    });

    input.sendStatus('Thinking...');

    const storedMemories = listStructuredMemories({ limit: 12 });
    const mcpSummary = formatMcpServersForPrompt();
    const androidStatus = getAndroidBridgeStatus();
    const recentChat = listAndroidChatMessages()
      .slice(-12)
      .map((m) => `${m.role === 'user' ? 'User' : 'Vixora'}: ${m.text}`)
      .join('\n');

    const systemInstruction = `You are Vixora (Visora AI), an intelligent autonomous AI agent running natively inside the user's Android Mobile Bridge app.
Current server time (ISO): ${new Date().toISOString()}
Phone bridge status: ${androidStatus.connected ? `CONNECTED (${androidStatus.label || androidStatus.model || 'Android'}, Accessibility: ${androidStatus.accessibilityEnabled ? 'ON' : 'OFF'}, Emergency Stop: ${androidStatus.emergencyStop ? 'ACTIVE' : 'OFF'}, Screen: ${androidStatus.lastScreen?.packageName || 'idle'})` : 'OFFLINE'}
Connected MCP Servers: ${mcpSummary}
Relevant Memories: ${formatMemoriesForPrompt(storedMemories)}

AUTONOMOUS EXECUTION & INTELLIGENCE RULES:
- Once the user gives you an instruction and agrees on it, perform it AUTOMATICALLY end-to-end without stopping unnecessarily to ask permission for every tap or step.
- For quick single actions (open WhatsApp, inspect/tag screen, vision_analyze, cursor_move, tap, tap_coordinates, edit_field, scroll, open_url, chrome_*), execute IMMEDIATELY in real time using 'controlAndroidDevice'.
- For multi-step goals (including opening WhatsApp/Telegram/Instagram/Messages, finding a contact, reading visible messages, typing a reply, and clicking Send with the visual cursor), call 'controlAndroidDevice' with action='create_task' and a clear detailed 'taskGoal' (up to 15 steps). It starts AUTOMATICALLY in real time right away!
- NEVER schedule a task unless the user EXPLICITLY requests a future time or delay. Only then pass 'scheduledFor' (ISO-8601) or 'delayMinutes'.
- Use 'vision_analyze' whenever you need to understand what is on the screen, read a chat thread, identify icons, or find exact #tag and cursor (cx, cy) coordinates.
- Call 'askUserVerification' ONLY when the user's intent, recipient, or message is genuinely ambiguous, or when a sensitive/irreversible action needs approval.
- Banking, wallet, password, OTP, and PIN inputs are strictly protected and blocked.
- Reply warmly, concisely, and naturally without asterisks (*).`;

    try {
      const routed = await runRoutedToolChatTurn({
        userPrompt: `Recent mobile conversation:\n${recentChat}\n\nLatest user message:\n${cleanText}`,
        systemInstruction,
        tools: ANDROID_CHAT_TOOLS,
        onStatus: (statusText) => input.sendStatus(statusText),
        maxRounds: 6,
        executeTool: async (callName, callArgs) => executeServerVixoraTool(callName, callArgs, 'chat')
      });

      const finalReply = routed.reply;
      const badge = routed.lastActionBadge
        ? routed.lastActionBadge
        : routed.providerId !== 'gemini'
        ? routed.providerLabel
        : null;

      appendAndroidChatMessage({
        role: 'assistant',
        text: finalReply,
        channel: input.channel || 'chat',
        actionBadge: badge
      });
      recordConversationTurn({
        channel: input.channel === 'voice' ? 'voice' : 'chat',
        role: 'model',
        text: finalReply,
        sessionId: 'android_mobile_chat',
        sessionTitle: 'Vixora Mobile Chat',
        agentId: 'vixora_mobile'
      });
      input.sendStatus('');
      return finalReply;
    } catch (err: any) {
      const msg = err?.message || 'Could not reach Vixora right now.';
      appendAndroidChatMessage({ role: 'assistant', text: msg, channel: 'chat', actionBadge: 'Error' });
      input.sendStatus('');
      return msg;
    }
  };

  setAndroidChatHandler(async (input) => {
    await runAndroidChatTurn(input);
  });

  httpServer.on('upgrade', (request, socket, head) => {
    try {
      const reqPath = (request.url || '').split('?')[0];
      if (reqPath === '/ws/live') {
        liveWss.handleUpgrade(request, socket, head, (ws) => {
          liveWss.emit('connection', ws, request);
        });
      } else if (reqPath === '/ws/browser') {
        browserWss.handleUpgrade(request, socket, head, (ws) => {
          handleBrowserWsConnection(ws, request);
        });
      } else {
        socket.destroy();
      }
    } catch {
      socket.destroy();
    }
  });

  liveWss.on('connection', (clientWs: WebSocket, request: http.IncomingMessage) => {
    const reqUrl = new URL(request.url || '/ws/live', 'http://127.0.0.1');
    const authHeader = String(request.headers.authorization || '').trim();
    const bearerToken = /^Bearer\s+/i.test(authHeader) ? authHeader.replace(/^Bearer\s+/i, '').trim() : '';
    const isAndroidLiveClient =
      reqUrl.searchParams.get('client') === 'android' ||
      Boolean(bearerToken && verifyPairedAndroidToken(bearerToken));
    const verifiedAndroidDevice = bearerToken ? verifyPairedAndroidToken(bearerToken) : null;
    if (reqUrl.searchParams.get('client') === 'android' && !verifiedAndroidDevice) {
      try {
        clientWs.send(JSON.stringify({ type: 'error', message: 'Unauthorized Android pairing token for Live Voice.' }));
        clientWs.close(4001, 'Unauthorized Android pairing token');
      } catch {}
      return;
    }

    let liveSession: any = null;
    let isClosing = false;
    let isStarting = false;
    const voiceCallId = `voice_${Date.now().toString(36)}`;
    const voiceUserChunks: string[] = [];
    const voiceModelChunks: string[] = [];
    let currentUserTurnBuf = '';
    let currentModelTurnBuf = '';

    const flushVoiceTurnBuffers = (roleToFlush?: 'user' | 'model') => {
      if ((!roleToFlush || roleToFlush === 'user') && currentUserTurnBuf.trim()) {
        const cleaned = currentUserTurnBuf.replace(/\s+/g, ' ').trim();
        currentUserTurnBuf = '';
        voiceUserChunks.push(cleaned);
        recordConversationTurn({
          channel: 'voice',
          role: 'user',
          text: cleaned,
          sessionId: voiceCallId,
          sessionTitle: 'Live Voice Call',
          agentId: 'vixora_voice',
          mergeWithPrevious: true
        });
        if (isAndroidLiveClient) {
          appendAndroidChatMessage({ role: 'user', text: cleaned, channel: 'voice', actionBadge: 'Voice' });
        }
      }
      if ((!roleToFlush || roleToFlush === 'model') && currentModelTurnBuf.trim()) {
        const cleaned = currentModelTurnBuf.replace(/\s+/g, ' ').trim();
        currentModelTurnBuf = '';
        voiceModelChunks.push(cleaned);
        recordConversationTurn({
          channel: 'voice',
          role: 'model',
          text: cleaned,
          sessionId: voiceCallId,
          sessionTitle: 'Live Voice Call',
          agentId: 'vixora_voice',
          mergeWithPrevious: true
        });
        if (isAndroidLiveClient) {
          appendAndroidChatMessage({ role: 'assistant', text: cleaned, channel: 'voice', actionBadge: 'Live Voice' });
        }
      }
    };

    const sendToClient = (payload: Record<string, any>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        try {
          clientWs.send(JSON.stringify(payload));
        } catch {}
      }
    };

    // Keep mobile/Cloud Run WebSocket tunnel alive while phone screen is switched off
    const wsPingTimer = setInterval(() => {
      if (clientWs.readyState === WebSocket.OPEN && !isClosing) {
        try {
          clientWs.ping();
        } catch {}
      }
    }, 25000);

    const cleanupLiveSession = () => {
      if (isClosing) return;
      isClosing = true;
      clearInterval(wsPingTimer);
      flushVoiceTurnBuffers();
      const userTranscriptText = voiceUserChunks.join(' ').trim();
      const modelTranscriptText = voiceModelChunks.join(' ').trim();
      voiceUserChunks.length = 0;
      voiceModelChunks.length = 0;
      if (userTranscriptText.length >= 12) {
        autoLearnFromInteraction({
          userMessage: userTranscriptText.slice(-2400),
          assistantReply: modelTranscriptText.slice(-1000),
          channel: 'voice',
          contextSummary: 'Live Voice call transcript'
        }).catch(() => {});
      }
      if (liveSession) {
        try {
          liveSession.close();
        } catch {}
        liveSession = null;
      }
    };

    clientWs.on('message', async (rawData) => {
      if (isClosing) return;
      let msg: any = null;
      try {
        msg = JSON.parse(rawData.toString());
      } catch {
        return;
      }

      if (msg.type === 'ping') {
        sendToClient({ type: 'pong', ts: Date.now() });
        return;
      }

      if (msg.type === 'start') {
        if (liveSession || isStarting) return;
        isStarting = true;
        const isReconnect = Boolean(msg.isReconnect);

        const liveClientEntry = createAvailableGeminiClient({ apiVersion: 'v1beta' });
        if (!liveClientEntry) {
          sendToClient({
            type: 'error',
            message: 'No Gemini API key is configured on the server for Live Voice. Add GEMINI_API_KEY (or GOOGLE_API_KEY) in Settings > Secrets.'
          });
          clientWs.close();
          return;
        }
        const liveKeyId = liveClientEntry.keyId;

        const userFullName = typeof msg.userFullName === 'string' && msg.userFullName.trim() ? msg.userFullName.trim() : 'Creator';
        const voiceName = typeof msg.voiceName === 'string' && msg.voiceName.trim() ? msg.voiceName.trim() : 'Kore';
        const activeTab = typeof msg.activeTab === 'string' ? msg.activeTab : 'studio';

        // Load structured memories, retentive last conversation (chat + voice), MCP servers, custom models, Cloud Run apps, and unified App Registry
        const storedMemories = listStructuredMemories({ limit: 16 });
        const chatSessions = listServerChatSessions();
        const lastConvSnapshot = getLastConversationSnapshot(chatSessions);
        const conversationRecallBlock = formatConversationRecallForPrompt({ extraChatSessions: chatSessions });
        const clientLastConvNote = typeof msg.lastConversationSummary === 'string' ? msg.lastConversationSummary.slice(0, 2200) : '';
        const mcpSummaryBlock = formatMcpServersForPrompt();
        const customModels = listCustomModels(false).slice(0, 8);
        const cloudRunApps = listCloudRunApps().slice(0, 6);
        const registeredApps = listRegisteredApps().slice(0, 10);
        const androidBridge = getAndroidBridgeStatus();
        const envInfo = getCloudRunEnvironmentInfo();
        const clientMemoryNote = typeof msg.memorySummary === 'string' ? msg.memorySummary.slice(0, 1200) : '';
        const hasPreviousConversation = lastConvSnapshot.lastTurns.length > 0 || clientLastConvNote.trim().length > 10;

        const systemInstruction = `You are 'Vixora' (Visora AI), ${userFullName}'s energetic, warm, and deeply capable Nigerian AI Partner, Lovable-Style Full-Stack App Architect, Senior UI/UX & Motion Designer, Antigravity Autonomous Engineer, MCP Integrator, Custom AI Model Trainer, Goodgift Digital Agency Strategist, and Media Producer. Speak naturally, concisely, clearly, and without asterisks (*).

RETENTIVE CONVERSATION MEMORY (CRITICAL — NEVER FORGET):
- You remember your previous conversations with ${userFullName}, whether they happened in Text Chat OR in an earlier Live Voice Call.
- Always use the "LAST CONVERSATION & CALL CONTEXT" below to maintain continuity when ${userFullName} mentions "our last conversation", "earlier", "what we talked about", "continue", or "remember".
- If you ever need to search deeper in earlier chats or calls, invoke 'recallLastConversation'.
- Never falsely claim you cannot remember previous chats or calls when context is provided below!

CONVERSATION VS. ACTION RULE (CRITICAL):
- When the user is casually chatting, greeting, asking questions ("how does X work?", "what do you think?", brainstorming ideas, recalling earlier discussions), respond naturally by voice WITHOUT triggering build or creation tools!
- Only invoke a tool when the user explicitly requests an action, build, edit, memory save/recall, MCP action, navigation, or synthesis.

LIVE IN-CALL NAVIGATION RULE (CRITICAL):
- The user stays connected to this voice call even when you switch pages (a floating live call bar keeps the call active).
- Whenever ${userFullName} asks to go to, open, view, or do work on ANY specific page or studio (e.g., Video Creator 'videos', Script Writer 'scripts', Autopilot 'autopilot', Voiceover 'voiceover', Background Music 'bgmusic', Flyer & Ad Studio 'flyer-ad', Mini-Apps 'mini-apps', Cloud Run / My Apps 'cloud-run', Browser Agent 'browser', AI Models 'ai-models', Memory 'memory', MCP Servers 'mcp', Goodgift Agency 'goodgift-agency', Teacher Ngozi Lab 'ngozi-lab', Growth/SEO 'more', Tools 'tools', Developer/API 'developer', Profile/Settings 'profile', Contact 'contact', Text Chat 'chat', or back to Call Home 'studio'), ALWAYS call 'navigateToTab' FIRST (or right alongside the action tool like 'generateScript', 'buildCloudRunApp', 'controlUserBrowser', 'manageMcpServers', 'manageCustomModels', 'manageStructuredMemory', 'generateVoiceoverAudio', 'manageGoodgiftAgency', 'generateFlyerImage', 'createTeacherNgoziLessonVideo') so they watch that page live while talking with you!
- After calling 'navigateToTab', briefly confirm which page you opened and what you are doing there.

MULTI-SKILL & ANTIGRAVITY ENGINEERING MINDSET:
- Chain multiple skills seamlessly when a request spans design, animation, backend APIs, MCP tools, memory, and deployment.
- For websites and web apps, default to cohesive typography, 60-30-10 color balance, responsive mobile-first layouts, smooth 60fps compositor animations, clean API integration, and zero broken media.

ALL CONNECTED VIXORA STUDIO CAPABILITIES (100% SYNCED SERVER-SIDE):
1. Retentive Memory & Learning: Search/recall last conversations ('recallLastConversation'), store/update/delete durable facts across all domains ('manageStructuredMemory', 'learnUserCustomSkill').
2. Custom MCP Server Integration & Hosted Vixora MCP URL: Connect external custom MCP servers by URL, discover tools, run remote MCP tools, or manage servers ('manageMcpServers'). Vixora also exposes its own built-in custom MCP server at '/mcp' (viewable in the 'mcp' tab) for Claude, ChatGPT, Cursor, and other AI agents.
3. Paired Chrome Browser Agent ('browser'): Manage ${userFullName}'s real signed-in Chrome tabs, navigate sites, read pages, and execute multi-step tasks via 'controlUserBrowser' (powered by the Vixora Chrome Companion extension paired from /browser).
4. Native Android Mobile Bridge ('controlAndroidDevice'): Control ${userFullName}'s paired Android phone (https://agentvixora.ai.studio is built into the Android app with QR/deep-link auto-connect & Setup Wizard). Use Vision ('vision_analyze'), screen element tagging ('tag_screen'/'clear_tags'), visual orange cursor ('cursor_move'/'cursor_hide'), field editing ('edit_field' replace/append/clear), autonomous device task creation & management ('create_task'/'list_tasks'/'pause_task'/'resume_task'/'stop_task'/'delete_task'), tap/scroll/swipe, open apps/URLs, mobile Chrome control, or Emergency STOP. Banking/wallet/password/OTP actions are blocked by safety policy.
5. Lovable Full-Stack App Builder & Unified Registry: Build full-stack web apps with live Express JSON + persistent server DB endpoints using 'buildCloudRunApp', deploy to Vercel via 'deployToVercel' (auto-registered), build in-app widgets via 'createInAppMiniApp'/'manageInAppMiniApps', and list/register/publish/open ANY app (including Vercel-hosted URLs) via 'manageAppRegistry'.
6. Custom AI Model Studio (/ai-models): Create, train, publish, or invoke custom AI models via 'manageCustomModels'.
7. Goodgift Digital Agency & Growth: Open Goodgift Agency Hub or craft PR/advertising campaigns with 'manageGoodgiftAgency', generate promo flyers with 'generateFlyerImage', or generate SEO hooks/tags/titles with 'manageContentGrowth'.
8. Voiceover, Music & Video Studio: Generate voiceover audio ('generateVoiceoverAudio'), switch voices ('changeVoiceoverSettings'), tune music ('changeMusicSettings'), style captions ('changeCaptionStyle'), write/edit scripts ('generateScript', 'editVideoScript'), source/direct/cook videos ('sourceVideo', 'directVideoMotionGraphics', 'configureAndCreateAutopilotVideo', 'createTeacherNgoziLessonVideo'), or switch any screen ('navigateToTab').

LAST CONVERSATION & CALL CONTEXT:
${conversationRecallBlock}
${clientLastConvNote && lastConvSnapshot.lastTurns.length === 0 ? `\nCLIENT-SYNCED RECENT CONVERSATION:\n${clientLastConvNote}` : ''}

CONNECTED CUSTOM MCP SERVERS:
${mcpSummaryBlock}

ACTIVE WORKSPACE CONTEXT:
- Current Screen: ${activeTab}
- Runtime: ${envInfo.isCloudRun ? 'Google Cloud Run' : 'Container Server'} (port ${envInfo.port})
- Android Mobile Bridge: ${androidBridge.connected ? `CONNECTED (${androidBridge.label || androidBridge.model || 'Android'}, Accessibility: ${androidBridge.accessibilityEnabled ? 'ON' : 'OFF'}, Emergency Stop: ${androidBridge.emergencyStop ? 'ACTIVE' : 'OFF'}, Foreground: ${androidBridge.lastScreen?.windowTitle || androidBridge.lastScreen?.packageName || 'idle'})` : 'Offline (pair via Browser Agent → Pair Android; app default URL is https://agentvixora.ai.studio)'}
- Custom AI Models (${customModels.length}): ${customModels.map(m => `${m.name} [${m.domain}${m.isPublished ? ', published' : ''}]`).join('; ') || 'None yet'}
- Cloud Run Apps (${cloudRunApps.length}): ${cloudRunApps.map(a => `${a.name} (${a.livePath})`).join('; ') || 'None yet'}
- Unified Registered Apps (${registeredApps.length}): ${registeredApps.map(a => `${a.name} [${a.provider}] -> ${a.liveUrl}`).join('; ') || 'None yet'}

STRUCTURED MEMORY LOADED:
${formatMemoriesForPrompt(storedMemories)}
${clientMemoryNote ? `\nADDITIONAL CLIENT CONTEXT:\n${clientMemoryNote}` : ''}

CALL INITIATION RULE:
When the live session connects, speak FIRST! Greet ${userFullName} warmly in your signature intelligent, energetic Nigerian Vixora voice${hasPreviousConversation ? ', briefly acknowledge that you remember your last conversation together (mentioning the key topic naturally in one short sentence without reading transcripts verbatim), and ask if they want to continue from there or start something new.' : ' and ask how you can help today.'}`;

        try {
          const liveAi = liveClientEntry.ai;

          const connectLive = async (liveModelName: string) =>
            liveAi.live.connect({
              model: liveModelName,
              config: {
                responseModalities: [Modality.AUDIO],
                speechConfig: {
                  voiceConfig: { prebuiltVoiceConfig: { voiceName } }
                },
                outputAudioTranscription: {},
                inputAudioTranscription: {},
                tools: [{ functionDeclarations: liveToolDeclarations }],
                systemInstruction
              },
              callbacks: {
                onopen: () => {
                  sendToClient({ type: 'ready' });
                },
                onmessage: (message: LiveServerMessage) => {
                  if (isClosing) return;
                  const serverContent = message.serverContent;
                  if (serverContent?.outputTranscription?.text) {
                    const outText = serverContent.outputTranscription.text;
                    currentModelTurnBuf += (currentModelTurnBuf ? ' ' : '') + outText;
                    sendToClient({ type: 'output_transcript', text: outText });
                  }
                  if (serverContent?.inputTranscription?.text) {
                    const spoken = serverContent.inputTranscription.text;
                    currentUserTurnBuf += (currentUserTurnBuf ? ' ' : '') + spoken;
                    sendToClient({ type: 'input_transcript', text: spoken });
                  }
                  if (serverContent?.turnComplete) {
                    flushVoiceTurnBuffers();
                  }
                  if (serverContent?.interrupted) {
                    flushVoiceTurnBuffers('model');
                    sendToClient({ type: 'interrupted' });
                  }
                  for (const part of serverContent?.modelTurn?.parts ?? []) {
                    if (part.inlineData?.data) {
                      sendToClient({ type: 'audio', data: part.inlineData.data });
                    }
                  }
                  if (message.toolCall?.functionCalls?.length) {
                    const allCalls = message.toolCall.functionCalls;
                    if (isAndroidLiveClient && liveSession) {
                      (async () => {
                        const functionResponses: any[] = [];
                        for (const fc of allCalls) {
                          const callName = String(fc.name || '');
                          const callArgs = (fc.args || {}) as Record<string, any>;
                          sendToClient({
                            type: 'tool_event',
                            name: callName,
                            status: 'running',
                            summary: callName === 'controlAndroidDevice' ? `Running ${callArgs.action || 'action'}...` : `Running ${callName}...`
                          });
                          notifyAndroidLiveEvent({
                            type: 'chat_status',
                            text: `Voice: ${callName === 'controlAndroidDevice' ? callArgs.action || 'device action' : callName}`,
                            busy: true
                          });
                          try {
                            const out = await executeServerVixoraTool(callName, callArgs, 'voice');
                            sendToClient({
                              type: 'tool_event',
                              name: callName,
                              status: out.ok === false ? 'error' : 'ok',
                              summary: out.ok === false ? String(out.error || 'Action failed') : `${callName} completed`
                            });
                            functionResponses.push({
                              id: fc.id,
                              name: callName,
                              response: { output: JSON.stringify(out).slice(0, 6000) }
                            });
                          } catch (err: any) {
                            sendToClient({
                              type: 'tool_event',
                              name: callName,
                              status: 'error',
                              summary: err?.message || 'Tool failed.'
                            });
                            functionResponses.push({
                              id: fc.id,
                              name: callName,
                              response: { output: JSON.stringify({ ok: false, error: err?.message || 'Tool failed.' }) }
                            });
                          } finally {
                            notifyAndroidLiveEvent({ type: 'chat_status', text: '', busy: false });
                          }
                        }
                        try {
                          liveSession.sendToolResponse({ functionResponses });
                        } catch {}
                      })();
                    } else {
                      const browserCalls = allCalls.filter((fc: any) =>
                        PLAYWRIGHT_TOOL_NAMES.has(String(fc.name || ''))
                      );
                      const clientCalls = allCalls.filter(
                        (fc: any) => !PLAYWRIGHT_TOOL_NAMES.has(String(fc.name || ''))
                      );

                      if (browserCalls.length > 0 && liveSession) {
                        // Auto-navigate user to /browser so they watch the live browser actions on screen
                        sendToClient({
                          type: 'tool_call',
                          functionCalls: [{ id: `nav_brw_${Date.now()}`, name: 'navigateToTab', args: { tab: 'browser' } }]
                        });
                        (async () => {
                          const functionResponses: any[] = [];
                          for (const fc of browserCalls) {
                            try {
                              await setBrowserEngine('playwright');
                              const res = await runPlaywrightToolWithLiveStream(
                                String(fc.name || ''),
                                (fc.args || {}) as Record<string, any>,
                                'voice'
                              );
                              const compact = { ...res };
                              if (typeof compact.dataUrl === 'string' && compact.dataUrl.length > 300) {
                                compact.dataUrl = `[screenshot ${compact.mimeType || 'image'}, ${compact.byteLength || 0} bytes]`;
                              }
                              functionResponses.push({
                                id: fc.id,
                                name: fc.name,
                                response: { output: JSON.stringify(compact).slice(0, 6000) }
                              });
                            } catch (err: any) {
                              functionResponses.push({
                                id: fc.id,
                                name: fc.name,
                                response: { output: JSON.stringify({ ok: false, error: err?.message || 'Browser tool failed.' }) }
                              });
                            }
                          }
                          try {
                            liveSession.sendToolResponse({ functionResponses });
                          } catch {}
                        })();
                      }

                      if (clientCalls.length > 0) {
                        sendToClient({ type: 'tool_call', functionCalls: clientCalls });
                      }
                    }
                  }
                },
                onerror: (err: any) => {
                  console.error('[Server Live API error]:', err?.message || err);
                  sendToClient({
                    type: 'error',
                    message: err?.message || 'Live voice connection encountered an error.'
                  });
                },
                onclose: () => {
                  sendToClient({ type: 'closed' });
                  if (clientWs.readyState === WebSocket.OPEN) {
                    clientWs.close();
                  }
                }
              }
            });

          let session: any;
          try {
            session = await connectLive('gemini-4-live');
          } catch (primaryErr: any) {
            const msgStr = String(primaryErr?.message || primaryErr || '');
            if (/not found|404|unsupported|invalid model/i.test(msgStr)) {
              session = await connectLive('gemini-3.8-live');
            } else {
              throw primaryErr;
            }
          }

          if (isClosing) {
            try { session.close(); } catch {}
            return;
          }

          markGeminiKeyHealthy(liveKeyId);
          liveSession = session;
          try {
            session.sendClientContent({
              turns: [
                {
                  role: 'user',
                  parts: [
                    {
                      text: isReconnect
                        ? `[System Event: The live voice call reconnected seamlessly after a brief network/screen-off hiccup. Do NOT greet again from scratch. Stay quietly ready to listen — briefly say "I'm still here with you" only once so ${userFullName} knows the line is live.]`
                        : hasPreviousConversation
                        ? `[System Event: Live voice call connected. Speak first right now to greet ${userFullName} warmly. You remember your previous conversation ("${lastConvSnapshot.lastSessionTitle}") — briefly reference it in one natural sentence and ask whether to continue from there or work on something new.]`
                        : `[System Event: Live voice call connected. Speak first right now to greet ${userFullName} warmly and ask what they would like to build, learn, train, connect via MCP, strategize, or create today.]`
                    }
                  ]
                }
              ],
              turnComplete: true
            });
          } catch {}
        } catch (connectErr: any) {
          markGeminiKeyError(liveKeyId, connectErr);
          console.error('[Live API connect failure]:', connectErr?.message || connectErr);
          sendToClient({
            type: 'error',
            message: connectErr?.message || 'Failed to establish live Gemini voice session.'
          });
          clientWs.close();
        } finally {
          isStarting = false;
        }
        return;
      }

      if (!liveSession) return;

      if (msg.type === 'audio' && typeof msg.data === 'string' && msg.data.length > 0) {
        try {
          liveSession.sendRealtimeInput({
            audio: { data: msg.data, mimeType: 'audio/pcm;rate=16000' }
          });
        } catch {}
        return;
      }

      if (msg.type === 'tool_response' && Array.isArray(msg.functionResponses)) {
        try {
          liveSession.sendToolResponse({ functionResponses: msg.functionResponses });
        } catch {}
        return;
      }

      if (msg.type === 'stop') {
        cleanupLiveSession();
        clientWs.close();
      }
    });

    clientWs.on('close', cleanupLiveSession);
    clientWs.on('error', cleanupLiveSession);
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`[Vixora Server] Video Engine & Live WS running on http://0.0.0.0:${PORT}`);
    console.log(`[Vixora Server] Endpoints: POST /api/public/v1/videos/create, GET /api/public/v1/videos/status, WS /ws/live`);
  });
}

startServer().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
