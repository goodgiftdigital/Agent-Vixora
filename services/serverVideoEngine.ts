import fs from 'fs';
import path from 'path';
import { exec } from 'child_process';
import http from 'http';
import https from 'https';
import { GoogleGenAI, Modality } from '@google/genai';
import { createClient } from '@supabase/supabase-js';

// ============================================================================
// CONFIGURATION & CLIENT INITIALIZATION
// ============================================================================

const SUPABASE_URL = process.env.VITE_SUPABASE_URL || 'https://yyejcbbcqirsigphzxxo.supabase.co';
const SUPABASE_ANON_KEY = process.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_bgmE8p2LPYQn2eVWBUEdMw_6R4GplVZ';
const LOVABLE_API_BASE_URL = process.env.VITE_LOVABLE_API_BASE_URL || 'https://project--0ac951e1-eb85-437f-bffe-bc341e2037d2.lovable.app/api/public/v1';

let supabaseClient: any = null;
export function getSupabase() {
  if (!supabaseClient) {
    supabaseClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  }
  return supabaseClient;
}

let geminiClient: GoogleGenAI | null = null;
export function getGemini(): GoogleGenAI {
  if (!geminiClient) {
    const key = process.env.GEMINI_API_KEY || process.env.API_KEY || '';
    geminiClient = new GoogleGenAI({ 
      apiKey: key,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
    });
  }
  return geminiClient;
}

export function buildResilientModelList(requestedModel?: string): string[] {
  const m = (requestedModel || '').trim();
  if (m.includes('tts')) {
    return Array.from(new Set([m, 'gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts']));
  }
  if (m.includes('image') || m.includes('live') || m.includes('omni') || m.includes('transcribe')) {
    return [m];
  }
  if (m === 'gemini-4-hydrogen') {
    return ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
  }
  if (!m || m === 'gemini-2.5-flash' || m === 'gemini-3.8-flash' || m === 'gemini-3.1-flash-lite') {
    return ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'];
  }
  return Array.from(new Set([m, 'gemini-3.1-flash-lite', 'gemini-4-hydrogen']));
}

export async function generateContentResilient(options: {
  model?: string;
  contents: any;
  config?: any;
  client?: GoogleGenAI;
}) {
  const ai = options.client || getGemini();
  const candidates = buildResilientModelList(options.model);
  let lastError: any = null;

  for (const candidateModel of candidates) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await ai.models.generateContent({
          model: candidateModel,
          contents: options.contents,
          ...(options.config ? { config: options.config } : {}),
        });
      } catch (err: any) {
        lastError = err;
        const msg = String(err?.message || err || '');
        const isTransient503 = msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('high demand');
        const isQuota429 = msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.includes('quota');
        const isNotFound = msg.includes('404') || msg.includes('NOT_FOUND') || msg.includes('not found');

        if (isTransient503 && attempt === 0) {
          await new Promise((r) => setTimeout(r, 550));
          continue;
        }
        if (isQuota429 || isNotFound || isTransient503) {
          break; // advance to next candidate model
        }
        throw err;
      }
    }
  }

  throw lastError || new Error('All Gemini fallback models failed.');
}

// Background Music catalog
export const BGM_TRACKS: Record<string, string> = {
  motivational: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3',
  dramatic: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3',
  calm: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3',
  upbeat: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-4.mp3',
  corporate: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-5.mp3',
  tech: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-8.mp3'
};

// Curated stock videos for instant server fallback
export const CURATED_STOCK_VIDEOS = [
  'https://assets.mixkit.co/videos/preview/mixkit-stars-in-space-background-1611-large.mp4',
  'https://assets.mixkit.co/videos/preview/mixkit-hands-of-a-man-working-on-a-computer-1607-large.mp4',
  'https://assets.mixkit.co/videos/preview/mixkit-digital-animation-of-screens-with-graphs-and-data-31913-large.mp4',
  'https://assets.mixkit.co/videos/preview/mixkit-sun-over-a-green-mountain-range-41864-large.mp4',
  'https://assets.mixkit.co/videos/preview/mixkit-aerial-view-of-city-traffic-at-night-42289-large.mp4'
];

// ============================================================================
// JOB QUEUE & STATUS TRACKING
// ============================================================================

export type VideoJobStatus = 'queued' | 'processing' | 'ready' | 'failed';

export interface VideoJob {
  job_id: string;
  project_id?: string;
  status: VideoJobStatus;
  progress: number; // 0 to 100
  current_step: string;
  topic?: string;
  script?: string;
  aspect_ratio: 'vertical' | 'horizontal' | 'square';
  duration: string;
  voice: string;
  resolution: string;
  format: string;
  created_at: string;
  updated_at: string;
  completed_at?: string;
  asset_id?: string;
  video_url?: string;
  thumbnail_url?: string;
  error?: string;
  logs: string[];
}

export interface ServerAsset {
  id: string;
  project_id?: string;
  name: string;
  type: string;
  url: string;
  format?: string;
  duration?: string;
  resolution?: string;
  metadata?: Record<string, any>;
  created_at: string;
}

export interface ServerProject {
  id: string;
  title: string;
  topic?: string;
  status: string;
  aspect_ratio?: string;
  target_duration?: string;
  created_at: string;
  updated_at: string;
  thumbnail_url?: string;
  script_text?: string;
  voiceover_url?: string;
  video_url?: string;
  assets?: ServerAsset[];
}

const jobStore = new Map<string, VideoJob>();
const assetStore = new Map<string, ServerAsset>();
const projectStore = new Map<string, ServerProject>();

export function getJob(jobId: string): VideoJob | undefined {
  return jobStore.get(jobId);
}

export function getAllJobs(): VideoJob[] {
  return Array.from(jobStore.values());
}

export function updateJob(jobId: string, updates: Partial<VideoJob>): VideoJob {
  const existing = jobStore.get(jobId);
  if (!existing) {
    throw new Error(`Job ${jobId} not found`);
  }
  const updated: VideoJob = {
    ...existing,
    ...updates,
    updated_at: new Date().toISOString(),
    logs: updates.current_step ? [...existing.logs, `[${new Date().toISOString()}] ${updates.current_step}`] : existing.logs,
  };
  jobStore.set(jobId, updated);
  return updated;
}

export function registerServerAsset(assetData: Partial<ServerAsset> & { id: string }): ServerAsset {
  const asset: ServerAsset = {
    id: assetData.id,
    project_id: assetData.project_id || 'default_project',
    name: assetData.name || 'Video Asset',
    type: assetData.type || 'video',
    url: assetData.url || '',
    format: assetData.format || 'mp4',
    duration: assetData.duration || '30s',
    resolution: assetData.resolution || '1080p',
    metadata: assetData.metadata || {},
    created_at: assetData.created_at || new Date().toISOString(),
  };
  assetStore.set(asset.id, asset);

  // Link to project if exists or create project record
  if (asset.project_id) {
    const existingProj = projectStore.get(asset.project_id) || {
      id: asset.project_id,
      title: asset.name,
      status: 'ready',
      created_at: asset.created_at,
      updated_at: asset.created_at,
    };
    upsertServerProject({
      ...existingProj,
      video_url: asset.url,
      updated_at: new Date().toISOString(),
    });
  }

  return asset;
}

export function getServerAsset(id: string): ServerAsset | undefined {
  return assetStore.get(id);
}

export function listServerAssets(projectId?: string): ServerAsset[] {
  const all = Array.from(assetStore.values());
  if (projectId) {
    return all.filter(a => a.project_id === projectId);
  }
  return all;
}

export function upsertServerProject(projectData: Partial<ServerProject> & { id: string }): ServerProject {
  const existing = projectStore.get(projectData.id) || {
    id: projectData.id,
    title: projectData.title || 'Untitled Project',
    status: 'draft',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const updated: ServerProject = {
    ...existing,
    ...projectData,
    updated_at: new Date().toISOString(),
  };

  projectStore.set(updated.id, updated);
  return updated;
}

export function listServerProjects(includeAssets: boolean = false): ServerProject[] {
  const projects = Array.from(projectStore.values());
  if (!includeAssets) {
    return projects;
  }
  return projects.map(proj => ({
    ...proj,
    assets: listServerAssets(proj.id),
  }));
}

export function getServerProject(id: string, includeAssets: boolean = false): ServerProject | undefined {
  const proj = projectStore.get(id);
  if (!proj) return undefined;
  if (!includeAssets) return proj;
  return {
    ...proj,
    assets: listServerAssets(proj.id),
  };
}

// ============================================================================
// PIPELINE HELPER FUNCTIONS
// ============================================================================

const downloadFile = (url: string, dest: string, redirects: number = 0): Promise<string> => {
  return new Promise((resolve, reject) => {
    if (redirects > 5) {
      return reject(new Error(`Too many redirects downloading ${url}`));
    }

    const parsedUrl = new URL(url);
    const protocol = parsedUrl.protocol === 'http:' ? http : https;

    const req = protocol.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': '*/*',
      },
      timeout: 10000,
    }, (response) => {
      // Handle redirects
      if (response.statusCode && response.statusCode >= 300 && response.statusCode < 400 && response.headers.location) {
        let redirectUrl = response.headers.location;
        if (!redirectUrl.startsWith('http')) {
          redirectUrl = new URL(redirectUrl, url).toString();
        }
        return downloadFile(redirectUrl, dest, redirects + 1).then(resolve).catch(reject);
      }

      if (response.statusCode && (response.statusCode < 200 || response.statusCode >= 300)) {
        return reject(new Error(`HTTP ${response.statusCode} for ${url}`));
      }

      const file = fs.createWriteStream(dest);
      response.pipe(file);

      file.on('finish', () => {
        file.close();
        try {
          const stats = fs.statSync(dest);
          if (stats.size < 2000) {
            // Likely an XML error or empty response
            try { fs.unlinkSync(dest); } catch {}
            return reject(new Error(`Downloaded file too small (${stats.size} bytes)`));
          }
          resolve(dest);
        } catch (statErr) {
          reject(statErr);
        }
      });

      file.on('error', (err) => {
        try { fs.unlinkSync(dest); } catch {}
        reject(err);
      });
    });

    req.on('error', (err) => {
      try { fs.unlinkSync(dest); } catch {}
      reject(err);
    });

    req.on('timeout', () => {
      req.destroy();
      try { fs.unlinkSync(dest); } catch {}
      reject(new Error(`Timeout downloading ${url}`));
    });
  });
};

const execCommand = (cmd: string): Promise<{ stdout: string; stderr: string }> => {
  return new Promise((resolve, reject) => {
    exec(cmd, { maxBuffer: 1024 * 1024 * 10 }, (err, stdout, stderr) => {
      if (err) return reject({ error: err, stderr, stdout });
      resolve({ stdout, stderr });
    });
  });
};

// Mood detector for background music
export const extractMoodFromScript = (text: string): string => {
  const content = text.toLowerCase();
  if (content.includes('calm') || content.includes('peace') || content.includes('relax') || content.includes('nature') || content.includes('breathe') || content.includes('soothing')) {
    return 'calm';
  }
  if (content.includes('upbeat') || content.includes('happy') || content.includes('joy') || content.includes('fun') || content.includes('exciting') || content.includes('bright')) {
    return 'upbeat';
  }
  if (content.includes('dramatic') || content.includes('epic') || content.includes('scary') || content.includes('danger') || content.includes('sad') || content.includes('dark')) {
    return 'dramatic';
  }
  if (content.includes('tech') || content.includes('future') || content.includes('cyber') || content.includes('space') || content.includes('cyberpunk') || content.includes('ai')) {
    return 'tech';
  }
  if (content.includes('corporate') || content.includes('business') || content.includes('professional') || content.includes('office') || content.includes('money') || content.includes('finance')) {
    return 'corporate';
  }
  return 'motivational';
};

// ============================================================================
// CORE SERVER-SIDE VIDEO GENERATION PIPELINE
// ============================================================================

export interface CreateVideoParams {
  project_id?: string;
  topic?: string;
  script?: string;
  voice?: string;
  aspect_ratio?: 'vertical' | 'horizontal' | 'square';
  duration?: string;
  resolution?: string;
  format?: string;
}

/**
 * Initializes a new server video job and launches background processing
 */
export function enqueueVideoJob(params: CreateVideoParams): VideoJob {
  const jobId = `job_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  
  const job: VideoJob = {
    job_id: jobId,
    project_id: params.project_id || `proj_${Date.now()}`,
    status: 'queued',
    progress: 5,
    current_step: 'Job queued for server-side generation',
    topic: params.topic,
    script: params.script,
    aspect_ratio: params.aspect_ratio || 'vertical',
    duration: params.duration || '30s',
    voice: params.voice || 'Aoede',
    resolution: params.resolution || '1080p',
    format: params.format || 'mp4',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    logs: [`[${new Date().toISOString()}] Job initialized and added to queue`],
  };

  jobStore.set(jobId, job);

  // Trigger processing asynchronously in background (non-blocking)
  setImmediate(() => {
    runServerVideoPipeline(jobId).catch(err => {
      console.error(`[Server Video Pipeline Error - Job ${jobId}]:`, err);
      updateJob(jobId, {
        status: 'failed',
        progress: 100,
        current_step: 'Failed during video generation',
        error: err?.message || String(err),
      });
    });
  });

  return job;
}

/**
 * Executes the full server-side pipeline:
 * Script generation -> Voiceover -> Stock sourcing -> Timed captions -> FFmpeg compile -> Asset registration
 */
async function runServerVideoPipeline(jobId: string): Promise<void> {
  const job = getJob(jobId);
  if (!job) return;

  const tempDir = path.resolve(`./temp_video_${jobId}`);
  if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir, { recursive: true });
  }

  try {
    // ------------------------------------------------------------------------
    // STEP 1: SCRIPT GENERATION / ENRICHMENT
    // ------------------------------------------------------------------------
    updateJob(jobId, {
      status: 'processing',
      progress: 15,
      current_step: 'Generating dynamic video script and scene beats with Gemini AI...',
    });

    let finalScript = job.script || '';
    if (!finalScript && job.topic) {
      const prompt = `You are an elite short-form video creator. Write a high-retention, viral script for a ${job.duration || '30s'} video about: "${job.topic}".
Return ONLY the spoken narrator script text in 3-5 concise, punchy sentences without markdown bullet headers or director notes.`;
      
      try {
        const response = await generateContentResilient({
          model: 'gemini-3.1-flash-lite',
          contents: prompt,
        });
        finalScript = response.text?.trim() || `Discover the incredible world of ${job.topic}. Here is what you need to know to stay ahead.`;
      } catch {
        finalScript = `Discover the incredible world of ${job.topic}. Here is what you need to know to stay ahead.`;
      }
      updateJob(jobId, { script: finalScript });
    }

    if (!finalScript) {
      finalScript = "Welcome to Vixora. Create high-impact automated videos powered by next-generation AI.";
      updateJob(jobId, { script: finalScript });
    }

    // ------------------------------------------------------------------------
    // STEP 2: FISH AUDIO VOICEOVER SYNTHESIS
    // ------------------------------------------------------------------------
    updateJob(jobId, {
      progress: 35,
      current_step: 'Synthesizing voiceover audio track with Google AI (Kore Voice)...',
    });

    const voiceoverPath = path.join(tempDir, 'voiceover.wav');
    const safeDuration = job.duration === '60s' ? 55 : job.duration === '15s' ? 14 : 28;
    let audioDuration = safeDuration;

    try {
      let googleVoice = 'Kore';
      const v = (job.voice || '').toLowerCase();
      if (v.includes('aoede')) googleVoice = 'Aoede';
      else if (v.includes('puck')) googleVoice = 'Puck';
      else if (v.includes('charon')) googleVoice = 'Charon';
      else if (v.includes('fenrir')) googleVoice = 'Fenrir';
      else if (v.includes('zephyr')) googleVoice = 'Zephyr';

      const speechRes = await generateContentResilient({
        model: 'gemini-3.8-flash-lite-tts',
        contents: finalScript,
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: googleVoice
              }
            }
          }
        }
      });

      const inlineData = speechRes.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      if (inlineData?.data) {
        const rawPcm = Buffer.from(inlineData.data, 'base64');
        const wavHeader = Buffer.alloc(44);
        const totalDataLen = rawPcm.length;
        const totalFileLen = totalDataLen + 36;
        const sampleRate = 24000;
        const numChannels = 1;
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

        const fullWav = Buffer.concat([wavHeader, rawPcm]);
        fs.writeFileSync(voiceoverPath, fullWav);
        const wordCount = finalScript.split(/\s+/).length;
        audioDuration = Math.max(3, Math.round((wordCount / 140) * 60));
      } else {
        await execCommand(`ffmpeg -y -f lavfi -i "sine=frequency=440:duration=${safeDuration}" -af "volume=0.01" "${voiceoverPath}"`);
      }
    } catch (voiceErr) {
      console.warn('[Video engine voiceover generation note]:', voiceErr);
      try {
        await execCommand(`ffmpeg -y -f lavfi -i "sine=frequency=440:duration=${safeDuration}" -af "volume=0.01" "${voiceoverPath}"`);
      } catch {
        audioDuration = safeDuration;
      }
    }

    // ------------------------------------------------------------------------
    // STEP 3: STOCK FOOTAGE SOURCING
    // ------------------------------------------------------------------------
    updateJob(jobId, {
      progress: 55,
      current_step: 'Sourcing high-definition visual clips matching script beats...',
    });

    const sentences = finalScript
      .split(/(?<=[.!?])\s+|\n+/)
      .map(s => s.trim())
      .filter(s => s.length > 3);

    const sourcedClipPaths: string[] = [];
    for (let i = 0; i < Math.min(sentences.length, 5); i++) {
      const clipUrl = CURATED_STOCK_VIDEOS[i % CURATED_STOCK_VIDEOS.length];
      if (!clipUrl) continue;
      const clipDest = path.join(tempDir, `clip_${i}.mp4`);
      try {
        await downloadFile(clipUrl, clipDest);
        if (fs.existsSync(clipDest) && fs.statSync(clipDest).size > 10000) {
          sourcedClipPaths.push(clipDest);
        }
      } catch (dlErr) {
        // Safe to ignore, native studio generator will render
      }
    }

    // ------------------------------------------------------------------------
    // STEP 4: TIMED ADVANCED SUBTITLES (.ASS) GENERATION
    // ------------------------------------------------------------------------
    updateJob(jobId, {
      progress: 70,
      current_step: 'Formatting CapCut-style timed captions and word karaoke highlights...',
    });

    const isVertical = job.aspect_ratio === 'vertical';
    const isSquare = job.aspect_ratio === 'square';
    const width = isVertical ? 1080 : isSquare ? 1080 : 1920;
    const height = isVertical ? 1920 : isSquare ? 1080 : 1080;

    const assFilePath = path.join(tempDir, 'subtitles.ass');
    const totalChars = sentences.reduce((sum, s) => sum + s.length, 0) || 1;

    let assBody = '';
    const formatAssTime = (sec: number) => {
      const hrs = Math.floor(sec / 3600);
      const mins = Math.floor((sec % 3600) / 60);
      const secs = Math.floor(sec % 60);
      const ms = Math.floor((sec % 1) * 100);
      return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}.${ms.toString().padStart(2, '0')}`;
    };

    let elapsed = 0;
    sentences.forEach((sentence, idx) => {
      const weight = sentence.length / totalChars;
      const duration = weight * audioDuration;
      const start = elapsed;
      const end = elapsed + duration;
      elapsed = end;

      const words = sentence.split(/\s+/);
      const totalWordChars = words.reduce((acc, w) => acc + w.length, 0) || 1;
      let wordElapsed = start;

      words.forEach(w => {
        const wDur = (w.length / totalWordChars) * duration;
        const wStart = wordElapsed;
        const wEnd = wordElapsed + wDur;
        wordElapsed = wEnd;

        const startStr = formatAssTime(wStart);
        const endStr = formatAssTime(wEnd);
        const styled = `{\\1c&H00FFFF&}${w}{\\1c&HFFFFFF&}`;
        assBody += `Dialogue: 0,${startStr},${endStr},CapCut,,0,0,0,,${styled}\n`;
      });
    });

    const assHeader = `[Script Info]
Title: Vixora Server Video
ScriptType: v4.00+
PlayResX: ${width}
PlayResY: ${height}

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: CapCut,Arial,${isVertical ? '48' : '36'},&H00FFFFFF,&H000000FF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,4,1,2,40,40,${isVertical ? '280' : '120'},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

    fs.writeFileSync(assFilePath, assHeader + assBody);

    // ------------------------------------------------------------------------
    // STEP 5: VIDEO COMPOSITING & FFMPEG ASSEMBLY
    // ------------------------------------------------------------------------
    updateJob(jobId, {
      progress: 85,
      current_step: 'Rendering video frames and compositing audio tracks...',
    });

    const outputMp4Path = path.join(tempDir, `output_${jobId}.mp4`);
    const detectedMood = extractMoodFromScript(finalScript);
    const bgmUrl = BGM_TRACKS[detectedMood] || BGM_TRACKS.motivational;
    const bgmPath = path.join(tempDir, 'bgm.mp3');

    try {
      await downloadFile(bgmUrl, bgmPath);
    } catch {}

    // Run FFmpeg assembly command with multi-tiered resilient fallback
    const firstClip = sourcedClipPaths[0];
    const isClipValid = firstClip && fs.existsSync(firstClip) && fs.statSync(firstClip).size > 10000;
    let renderSucceeded = false;

    // Strategy A: If a valid video clip was sourced, composite clip with audio and subtitles
    if (isClipValid) {
      try {
        await execCommand(
          `ffmpeg -y -stream_loop -1 -i "${firstClip}" -i "${voiceoverPath}" -t ${audioDuration} -vf "scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},ass=${assFilePath}" -c:v libx264 -preset ultrafast -pix_fmt yuv420p -c:a aac -b:a 128k -shortest "${outputMp4Path}"`
        );
        if (fs.existsSync(outputMp4Path) && fs.statSync(outputMp4Path).size > 1000) {
          renderSucceeded = true;
        }
      } catch (errA) {
        console.warn('[FFmpeg Clip+Sub Render Attempt]: trying fallback without ass filter...', errA);
        try {
          await execCommand(
            `ffmpeg -y -stream_loop -1 -i "${firstClip}" -i "${voiceoverPath}" -t ${audioDuration} -vf "scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height}" -c:v libx264 -preset ultrafast -pix_fmt yuv420p -c:a aac -b:a 128k -shortest "${outputMp4Path}"`
          );
          if (fs.existsSync(outputMp4Path) && fs.statSync(outputMp4Path).size > 1000) {
            renderSucceeded = true;
          }
        } catch (errA2) {
          console.warn('[FFmpeg Clip Direct Render]: failed, switching to native studio canvas generator');
        }
      }
    }

    // Strategy B: Native Studio Visual Gradient Canvas (100% reliable, zero external network dependency)
    if (!renderSucceeded) {
      try {
        await execCommand(
          `ffmpeg -y -f lavfi -i "color=c=#0f172a:s=${width}x${height}:d=${audioDuration},format=yuv420p" -i "${voiceoverPath}" -t ${audioDuration} -vf "ass=${assFilePath}" -c:v libx264 -preset ultrafast -pix_fmt yuv420p -c:a aac -b:a 128k -shortest "${outputMp4Path}"`
        );
        if (fs.existsSync(outputMp4Path) && fs.statSync(outputMp4Path).size > 1000) {
          renderSucceeded = true;
        }
      } catch (errB) {
        console.warn('[FFmpeg Native Studio + ASS]: trying basic studio background without ASS...', errB);
        // Strategy C: Pure video + audio synthesis fallback
        await execCommand(
          `ffmpeg -y -f lavfi -i "color=c=#0f172a:s=${width}x${height}:d=${audioDuration},format=yuv420p" -i "${voiceoverPath}" -t ${audioDuration} -c:v libx264 -preset ultrafast -pix_fmt yuv420p -c:a aac -b:a 128k -shortest "${outputMp4Path}"`
        );
        renderSucceeded = true;
      }
    }

    // ------------------------------------------------------------------------
    // STEP 6: ASSET REGISTRATION & CLOUD STORAGE
    // ------------------------------------------------------------------------
    updateJob(jobId, {
      progress: 95,
      current_step: 'Registering compiled video asset with Lovable Cloud & Supabase...',
    });

    const assetDir = path.join('/tmp', 'vixora_assets');
    if (!fs.existsSync(assetDir)) {
      fs.mkdirSync(assetDir, { recursive: true });
    }

    const assetId = `asset_srv_${jobId}`;
    const persistedMp4Path = path.join(assetDir, `${assetId}.mp4`);
    if (fs.existsSync(outputMp4Path)) {
      fs.copyFileSync(outputMp4Path, persistedMp4Path);
    } else if (sourcedClipPaths.length > 0 && fs.existsSync(sourcedClipPaths[0])) {
      fs.copyFileSync(sourcedClipPaths[0], persistedMp4Path);
    }

    const publicVideoUrl = `/api/public/v1/assets/download/${assetId}.mp4`;
    const thumbnailUrl = `https://images.pexels.com/photos/3183150/pexels-photo-3183150.jpeg?auto=compress&cs=tinysrgb&w=640`;

    // Save asset to local server registry
    registerServerAsset({
      id: assetId,
      project_id: job.project_id,
      name: job.topic || 'Server Generated Video',
      type: 'video',
      url: publicVideoUrl,
      format: job.format,
      duration: `${Math.round(audioDuration)}s`,
      resolution: job.resolution,
      metadata: {
        job_id: jobId,
        aspect_ratio: job.aspect_ratio,
        script: finalScript,
        generated_server_side: true,
      },
    });

    // Upsert project
    if (job.project_id) {
      upsertServerProject({
        id: job.project_id,
        title: job.topic || 'Server Generated Project',
        topic: job.topic,
        status: 'ready',
        aspect_ratio: job.aspect_ratio,
        target_duration: job.duration,
        thumbnail_url: thumbnailUrl,
        script_text: finalScript,
        voiceover_url: `/api/public/v1/assets/download/${assetId}.mp4`,
        video_url: publicVideoUrl,
      });
    }

    // Attempt registration via Lovable Cloud /assets/create API
    try {
      const response = await fetch(`${LOVABLE_API_BASE_URL}/assets/create`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'apikey': SUPABASE_ANON_KEY,
        },
        body: JSON.stringify({
          id: assetId,
          project_id: job.project_id,
          name: job.topic || 'Server Generated Video',
          type: 'video',
          url: publicVideoUrl,
          format: job.format,
          duration: `${Math.round(audioDuration)}s`,
          resolution: job.resolution,
          metadata: {
            job_id: jobId,
            aspect_ratio: job.aspect_ratio,
            script: finalScript,
            generated_server_side: true,
          },
        }),
      });
      if (!response.ok) {
        console.warn(`[Lovable Cloud /assets/create API] Responded with status ${response.status}`);
      }
    } catch (apiErr) {
      console.warn('[Assets Create Registration Note]:', apiErr);
    }

    // Mark job as Ready
    updateJob(jobId, {
      status: 'ready',
      progress: 100,
      current_step: 'Video creation complete and ready for download',
      completed_at: new Date().toISOString(),
      asset_id: assetId,
      video_url: publicVideoUrl,
      thumbnail_url: thumbnailUrl,
    });

  } catch (error: any) {
    console.error(`[Fatal Pipeline Error for Job ${jobId}]:`, error);
    updateJob(jobId, {
      status: 'failed',
      progress: 100,
      current_step: 'Video generation encountered an error',
      error: error?.message || 'Server-side rendering failed',
    });
  } finally {
    // Clean up temporary workspace directory asynchronously
    setTimeout(() => {
      try {
        if (fs.existsSync(tempDir)) {
          fs.rmSync(tempDir, { recursive: true, force: true });
        }
      } catch {}
    }, 60000);
  }
}

export interface CompileChatVideoParams {
  topic: string;
  script: string;
  aspect_ratio?: 'vertical' | 'horizontal' | 'square';
  duration?: string;
  resolution?: '720p' | '1080p';
  scenes?: Array<{ title?: string; thumbnail?: string; videoUrl?: string; duration?: number }>;
  voiceoverDataUrl?: string;
  voice?: string;
}

export async function compileAndExportChatVideo(params: CompileChatVideoParams): Promise<{
  assetId: string;
  filename: string;
  videoUrl: string;
  downloadUrl: string;
  resolution: string;
  durationSeconds: number;
  sceneCount: number;
}> {
  const compileId = `cmp_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const tempDir = path.join('/tmp', `vixora_compile_${compileId}`);
  const assetDir = path.join('/tmp', 'vixora_assets');
  fs.mkdirSync(tempDir, { recursive: true });
  fs.mkdirSync(assetDir, { recursive: true });

  try {
    const ratio = params.aspect_ratio === 'horizontal' ? 'horizontal' : params.aspect_ratio === 'square' ? 'square' : 'vertical';
    const is1080 = params.resolution === '1080p';
    const width = ratio === 'vertical' ? (is1080 ? 1080 : 720) : ratio === 'square' ? (is1080 ? 1080 : 720) : (is1080 ? 1920 : 1280);
    const height = ratio === 'vertical' ? (is1080 ? 1920 : 1280) : ratio === 'square' ? (is1080 ? 1080 : 720) : (is1080 ? 1080 : 720);

    const parsedDur = parseInt(String(params.duration || '30').replace(/\D/g, ''), 10);
    const fallbackSeconds = Number.isFinite(parsedDur) && parsedDur >= 5 ? Math.min(parsedDur, 60) : 25;

    // 1. Decode or synthesize audio track
    const audioWavPath = path.join(tempDir, 'audio.wav');
    let hasVoiceover = false;
    let totalDuration = fallbackSeconds;

    if (params.voiceoverDataUrl && params.voiceoverDataUrl.includes('base64,')) {
      try {
        const [meta, b64] = params.voiceoverDataUrl.split('base64,');
        const ext = meta.includes('wav') ? 'wav' : meta.includes('ogg') ? 'ogg' : 'mp3';
        const rawAudioPath = path.join(tempDir, `raw_voice.${ext}`);
        fs.writeFileSync(rawAudioPath, Buffer.from(b64, 'base64'));
        await execCommand(`ffmpeg -y -i "${rawAudioPath}" -ar 44100 -ac 2 "${audioWavPath}"`);
        if (fs.existsSync(audioWavPath) && fs.statSync(audioWavPath).size > 1000) {
          hasVoiceover = true;
          try {
            const probe = await execCommand(`ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${audioWavPath}"`);
            const probedDur = parseFloat(String(probe.stdout || '').trim());
            if (Number.isFinite(probedDur) && probedDur >= 2) {
              totalDuration = Math.min(Math.max(probedDur, 3), 90);
            }
          } catch {}
        }
      } catch {
        hasVoiceover = false;
      }
    }

    if (!hasVoiceover) {
      await execCommand(`ffmpeg -y -f lavfi -i "anullsrc=r=44100:cl=stereo" -t ${totalDuration} "${audioWavPath}"`);
    }

    // 2. Build ASS timed captions from script
    const cleanScript = (params.script || params.topic || 'Vixora Studio Video').replace(/[*_#]/g, '').trim();
    const sentences = cleanScript
      .split(/(?<=[.!?])\s+|\n+/)
      .map(s => s.trim())
      .filter(s => s.length > 2);
    const captionSentences = sentences.length > 0 ? sentences : [params.topic || 'Vixora Studio Video'];

    const formatAssTime = (sec: number) => {
      const hrs = Math.floor(sec / 3600);
      const mins = Math.floor((sec % 3600) / 60);
      const secs = Math.floor(sec % 60);
      const cs = Math.floor((sec % 1) * 100);
      return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
    };

    const totalChars = captionSentences.reduce((sum, s) => sum + s.length, 0) || 1;
    let assBody = '';
    let elapsed = 0;
    for (const sentence of captionSentences) {
      const segDur = (sentence.length / totalChars) * totalDuration;
      const start = elapsed;
      const end = elapsed + segDur;
      elapsed = end;
      const safeText = sentence.replace(/[{}]/g, '');
      assBody += `Dialogue: 0,${formatAssTime(start)},${formatAssTime(end)},CapCut,,0,0,0,,${safeText}\n`;
    }

    const assPath = path.join(tempDir, 'subtitles.ass');
    const fontSize = ratio === 'vertical' ? (is1080 ? 52 : 36) : (is1080 ? 44 : 30);
    const marginV = ratio === 'vertical' ? (is1080 ? 280 : 180) : (is1080 ? 110 : 75);
    const assHeader = `[Script Info]
Title: ${params.topic || 'Vixora Video'}
ScriptType: v4.00+
PlayResX: ${width}
PlayResY: ${height}

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: CapCut,Arial,${fontSize},&H00FFFFFF,&H0000FFFF,&H00000000,&H80000000,-1,0,0,0,100,100,0,0,1,4,2,2,40,40,${marginV},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;
    fs.writeFileSync(assPath, assHeader + assBody, 'utf8');

    // 3. Download up to 4 scene clips in parallel
    const candidateUrls = (params.scenes || [])
      .map(s => s.videoUrl)
      .filter((u): u is string => typeof u === 'string' && /^https?:\/\//i.test(u))
      .slice(0, 4);

    if (candidateUrls.length === 0) {
      candidateUrls.push(CURATED_STOCK_VIDEOS[0], CURATED_STOCK_VIDEOS[1]);
    }

    const downloadedClips = (
      await Promise.all(
        candidateUrls.map(async (url, idx) => {
          const dest = path.join(tempDir, `scene_${idx}.mp4`);
          try {
            await downloadFile(url, dest);
            if (fs.existsSync(dest) && fs.statSync(dest).size > 8000) {
              return dest;
            }
          } catch {
            return null;
          }
          return null;
        })
      )
    ).filter((p): p is string => Boolean(p));

    const outputPath = path.join(tempDir, `compiled_${compileId}.mp4`);
    let compiledOk = false;

    if (downloadedClips.length > 0) {
      const segDur = Number((totalDuration / downloadedClips.length).toFixed(2));
      const inputs = downloadedClips.map(p => `-stream_loop -1 -t ${segDur} -i "${p}"`).join(' ');
      const filterParts = downloadedClips
        .map(
          (_, idx) =>
            `[${idx}:v]scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},setsar=1,fps=30,format=yuv420p[v${idx}]`
        )
        .join(';');
      const concatInputs = downloadedClips.map((_, idx) => `[v${idx}]`).join('');
      const audioIdx = downloadedClips.length;

      try {
        const cmd = `ffmpeg -y ${inputs} -i "${audioWavPath}" -filter_complex "${filterParts};${concatInputs}concat=n=${downloadedClips.length}:v=1:a=0[vcat];[vcat]ass=${assPath}[vout]" -map "[vout]" -map ${audioIdx}:a -c:v libx264 -preset ultrafast -pix_fmt yuv420p -c:a aac -b:a 128k -t ${totalDuration} -movflags +faststart "${outputPath}"`;
        await execCommand(cmd);
        if (fs.existsSync(outputPath) && fs.statSync(outputPath).size > 5000) {
          compiledOk = true;
        }
      } catch {
        try {
          const cmdNoAss = `ffmpeg -y ${inputs} -i "${audioWavPath}" -filter_complex "${filterParts};${concatInputs}concat=n=${downloadedClips.length}:v=1:a=0[vout]" -map "[vout]" -map ${audioIdx}:a -c:v libx264 -preset ultrafast -pix_fmt yuv420p -c:a aac -b:a 128k -t ${totalDuration} -movflags +faststart "${outputPath}"`;
          await execCommand(cmdNoAss);
          if (fs.existsSync(outputPath) && fs.statSync(outputPath).size > 5000) {
            compiledOk = true;
          }
        } catch {}
      }
    }

    if (!compiledOk) {
      try {
        await execCommand(
          `ffmpeg -y -f lavfi -i "color=c=#0f172a:s=${width}x${height}:d=${totalDuration},format=yuv420p" -i "${audioWavPath}" -vf "ass=${assPath}" -c:v libx264 -preset ultrafast -pix_fmt yuv420p -c:a aac -b:a 128k -shortest -movflags +faststart "${outputPath}"`
        );
      } catch {
        await execCommand(
          `ffmpeg -y -f lavfi -i "color=c=#0f172a:s=${width}x${height}:d=${totalDuration},format=yuv420p" -i "${audioWavPath}" -c:v libx264 -preset ultrafast -pix_fmt yuv420p -c:a aac -b:a 128k -shortest -movflags +faststart "${outputPath}"`
        );
      }
    }

    const assetId = `asset_${compileId}`;
    const filename = `${assetId}.mp4`;
    const persistedPath = path.join(assetDir, filename);
    fs.copyFileSync(outputPath, persistedPath);

    const videoUrl = `/api/public/v1/assets/download/${filename}`;
    const downloadUrl = `/api/public/v1/assets/download/${filename}?download=1`;

    registerServerAsset({
      id: assetId,
      project_id: compileId,
      name: params.topic || 'Compiled Studio Video',
      type: 'video',
      url: videoUrl,
      format: 'mp4',
      duration: `${Math.round(totalDuration)}s`,
      resolution: params.resolution || '720p',
      metadata: {
        aspect_ratio: ratio,
        scene_count: Math.max(1, downloadedClips.length),
        compiled_chat_video: true,
      },
    });

    return {
      assetId,
      filename,
      videoUrl,
      downloadUrl,
      resolution: params.resolution || '720p',
      durationSeconds: Math.round(totalDuration),
      sceneCount: Math.max(1, downloadedClips.length),
    };
  } finally {
    try {
      if (fs.existsSync(tempDir)) {
        fs.rmSync(tempDir, { recursive: true, force: true });
      }
    } catch {}
  }
}
