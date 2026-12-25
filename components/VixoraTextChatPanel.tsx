import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  VIXORA_AGENT_TOOLS,
  VixoraAppContext,
  CodingProgressData,
  CodingResultData
} from '../services/vixoraAgentTools';
import {
  AgentStreamEvent,
  CodingAgentSettings,
  CODING_AGENT_SETTINGS_STORAGE_KEY,
  DEFAULT_CODING_AGENT_SETTINGS,
  DEFAULT_CODING_AGENT_SYSTEM_INSTRUCTION,
  PREVIOUS_DEFAULT_CODING_AGENT_SYSTEM_INSTRUCTION,
  VIXORA_OWN_REPO_FULL_NAME,
  VIXORA_OWN_REPO_URL
} from '../services/codingAgentConfig';
import { CodingAgentProgressCard, CodingAgentRunState } from './CodingAgentProgressCard';
import { CodingAgentSettingsModal } from './CodingAgentSettingsModal';
import { LovableDeveloperPreview, DeveloperPreviewProject } from './LovableDeveloperPreview';
import { resolveSkillPlan } from '../services/intentClassifier';
import {
  syncFirebaseFetchChatSessions,
  syncFirebaseSaveChatSession,
  syncFirebaseDeleteChatSession,
  syncFirebaseFetchConversationSnapshot,
  syncFirebaseSaveConversationSnapshot
} from '../services/firebaseService';
import vixoraAgentAvatar from '../src/assets/images/vixora_agent_avatar_1786108775324.jpg';

export interface VideoResultData {
  id: string;
  topic: string;
  scriptText: string;
  videoUrl: string;
  downloadUrl?: string;
  isCompiledPackage?: boolean;
  previewImageUrl?: string;
  aspectRatio: 'vertical' | 'horizontal' | 'square';
  duration: string;
  scenes: Array<{
    id: string | number;
    title: string;
    thumbnail: string;
    videoUrl?: string;
    query?: string;
    duration?: number;
  }>;
  voiceoverUrl?: string;
  voiceName?: string;
  createdAt: string;
}

export interface VideoProgressData {
  step: number;
  totalSteps: number;
  stepName: string;
  detail: string;
  percent: number;
  isComplete: boolean;
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'vixora';
  text: string;
  timestamp: string;
  actionBadge?: string;
  imageUrl?: string;
  attachedFile?: { name: string; text?: string };
  isThinking?: boolean;
  navigatedTab?: string;
  agentId?: string;
  videoCreationProgress?: VideoProgressData;
  videoResult?: VideoResultData;
  codingProgress?: CodingProgressData;
  codingResult?: CodingResultData;
  agentLoopRun?: CodingAgentRunState;
}

export interface AgentPersona {
  id: 'vixora_coach' | 'video_director' | 'script_master' | 'growth_strategist' | 'voice_producer';
  name: string;
  shortName: string;
  title: string;
  tagline: string;
  icon: string;
  badge: string;
  color: string;
  gradient: string;
  welcomeText: string;
  suggestedPrompts: Array<{
    title: string;
    desc: string;
    prompt: string;
    icon: string;
  }>;
}

export interface ChatSession {
  id: string;
  title: string;
  agentId: AgentPersona['id'];
  messages: ChatMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface VixoraTextChatPanelProps {
  isOpen: boolean;
  onClose: () => void;
  appContext: VixoraAppContext;
  apiKey: string;
  themeMode?: 'light' | 'dark';
  isFullTab?: boolean;
  onStartLiveAssistant?: () => void;
  initialPrompt?: string;
  onDevPreviewStateChange?: (isOpen: boolean) => void;
}

export const CLAUDE_STYLE_AGENTS: AgentPersona[] = [
  {
    id: 'vixora_coach',
    name: 'Vixora AI Assistant',
    shortName: 'Vixora',
    title: 'Executive Producer, GitHub & Vercel Engineer',
    tagline: 'Ultimate All-in-One AI for Videos, Apps, Websites, GitHub, Vercel & Self-Healing',
    icon: 'fa-bolt-lightning',
    badge: 'VIDEO + CODE + VERCEL',
    color: 'text-amber-500',
    gradient: 'from-amber-500 via-orange-500 to-red-500',
    welcomeText: "How far my creator! 👋 I am Vixora, your Ultimate AI Studio Assistant, Video Producer, and Autonomous Software Engineer! I can cook complete viral videos, build and deploy full websites & web apps live on Vercel, manage & modify your GitHub and Vixora repos, and run self-diagnostics to fix code issues automatically. What are we building, deploying, or cooking today?",
    suggestedPrompts: [
      {
        title: 'Create In-App Mini App',
        desc: 'Build custom tools inside Vixora (no GitHub)',
        prompt: 'Create a mini app inside the app for a Creator Sponsorship Rate & RPM Profit Calculator',
        icon: 'fa-cubes'
      },
      {
        title: 'Build & Deploy on Vercel',
        desc: 'Architect, code & launch live on Vercel',
        prompt: 'Build a modern SaaS landing website for an AI Fitness Coach and deploy it live on Vercel',
        icon: 'fa-rocket'
      },
      {
        title: 'Manage & Deploy GitHub Repos',
        desc: 'List repos, edit code or deploy to Vercel',
        prompt: 'List my GitHub repositories and show which ones are Vixora projects',
        icon: 'fa-code-branch'
      },
      {
        title: 'Cook a 30s Viral Video',
        desc: 'Autopilot generation for Finance & Wealth',
        prompt: 'Cook a viral 30-second TikTok video about 5 Money Rules for Wealth on autopilot',
        icon: 'fa-wand-magic-sparkles'
      }
    ]
  }
];

// --- HELPERS FOR AUTOMATED AGENT VIDEO CREATION ---

export const isTeacherNgoziVideoIntent = (text: string) => {
  const t = text.toLowerCase();
  return (
    t.includes('teacher ngozi') ||
    t.includes('little learners') ||
    t.includes('ngozi lab') ||
    t.includes('ngozi video') ||
    /\bphonics\b/.test(t) ||
    (t.includes('read') && t.includes('speak') && t.includes('learn') && t.includes('grow'))
  );
};

export const isVideoCreationIntent = (text: string) => {
  const t = text.toLowerCase();
  if (isTeacherNgoziVideoIntent(t)) return false;
  return (
    (t.includes('cook') && (t.includes('video') || t.includes('tiktok') || t.includes('short') || t.includes('reel'))) ||
    (t.includes('create') && (t.includes('video') || t.includes('short') || t.includes('reel'))) ||
    (t.includes('make') && (t.includes('video') || t.includes('short') || t.includes('reel'))) ||
    (t.includes('generate') && (t.includes('video') || t.includes('short') || t.includes('reel'))) ||
    t.includes('autopilot video') ||
    t.includes('video on autopilot')
  );
};

export const extractTopicFromPrompt = (text: string) => {
  let cleaned = text
    .replace(/^(cook|create|make|generate|build)\s+(a|an)?\s*(viral)?\s*(\d+s|\d+\s*second|\d+\s*sec)?\s*(vertical|horizontal|square)?\s*(tiktok|youtube|instagram)?\s*(shorts?|reels?|video)\s*(about|on|for)?/i, '')
    .replace(/\s+(on autopilot|in 1 click|automatically|with voiceover|with music).*$/i, '')
    .replace(/^about\s+/i, '')
    .replace(/^on\s+/i, '')
    .trim();
  return cleaned || text.slice(0, 50);
};

export const isInAppMiniAppIntent = (text: string) => {
  const t = text.toLowerCase();
  if (isVideoCreationIntent(t) || isTeacherNgoziVideoIntent(t)) return false;
  // Never hijack explicit workspace source code edits or explicit GitHub repo requests
  if (/\.(tsx?|jsx?|css|py|ts|js)\b/i.test(t) || t.includes('server.ts') || t.includes('app.tsx')) {
    return false;
  }
  const explicitlyWantsGitHubOnly =
    (t.includes('github') || t.includes('vercel') || t.includes('new repo') || t.includes('create repo')) &&
    !t.includes('not on github') &&
    !t.includes('not on gith') &&
    !t.includes('no github') &&
    !t.includes('without github') &&
    !t.includes('inside the app') &&
    !t.includes('inside app') &&
    !t.includes('inside vixora');
  if (explicitlyWantsGitHubOnly) return false;

  const mentionsMiniApp = /\bmini[\s-]?app\b|\bminiapp\b|\bmicro[\s-]?app\b/i.test(t);
  const mentionsInAppFeature =
    /\b(inside the app|inside this app|inside vixora|in-app|in app|within the app)\b/i.test(t) &&
    /\b(create|build|make|add|generate|feature|tool|app|widget|tracker|calculator|planner|game|converter|dashboard)\b/i.test(t);

  return mentionsMiniApp || mentionsInAppFeature;
};

export const isCloudRunAppIntent = (text: string) => {
  const t = text.toLowerCase();
  if (isVideoCreationIntent(t) || isTeacherNgoziVideoIntent(t)) return false;
  return (
    (/\b(cloud run|cloudrun)\b/i.test(t) &&
      /\b(build|create|make|launch|host|app|website|api|service|endpoint)\b/i.test(t)) ||
    /\bbuild (an|a) .*?app on cloud run\b/i.test(t)
  );
};

export const isWorkspaceCodingIntent = (text: string) => {
  const t = text.toLowerCase();
  if (isVideoCreationIntent(t) || isTeacherNgoziVideoIntent(t)) return false;
  if (isInAppMiniAppIntent(t) || isCloudRunAppIntent(t)) return false;
  if (
    /\b(remember|forget|recall|train|custom model|custom ai model|teach you)\b/i.test(t) &&
    !/\.(tsx?|jsx?|css|html|py|json|ts|js)\b/i.test(t)
  ) {
    return false;
  }
  if (
    t.includes('github') ||
    t.includes('vercel') ||
    t.includes('commit') ||
    t.includes('push to ') ||
    t.includes('deploy') ||
    t.includes('new repo') ||
    t.includes('create repo') ||
    t.includes('list repo')
  ) {
    return false;
  }
  if (
    t.includes('voiceover') ||
    t.includes('script writer') ||
    t.includes('background music') ||
    t.includes('flyer ad') ||
    t.includes('thumbnail')
  ) {
    return false;
  }
  return (
    (/\b(fix|fixing|debug|refactor|upgrade|modify|edit|update|inspect|audit|review|check|search|find|list|diagnose|explain|implement|add|create|build)\b/i.test(t) &&
      /\b(code|codebase|project|workspace|file|files|component|components|function|hook|api|route|endpoint|server|frontend|backend|app|ui|bug|error|errors|typescript|tsc|lint|build|import|state|form|button|modal|page|tab|style|styles|css|tailwind|react|next|node|python|layout|sidebar|header|footer|preview|dark mode)\b/i.test(t)) ||
    /\.(tsx?|jsx?|css|html|py|json|ts|js)\b/i.test(t)
  );
};

// --- CHAT VIDEO PROGRESS CARD COMPONENT ---

export const ChatVideoProgressCard: React.FC<{ progress: VideoProgressData }> = ({ progress }) => {
  const steps = [
    { num: 1, label: 'Hook Strategy', icon: 'fa-brain' },
    { num: 2, label: 'Viral Script', icon: 'fa-scroll' },
    { num: 3, label: 'HD B-Roll', icon: 'fa-film' },
    { num: 4, label: 'Voiceover', icon: 'fa-microphone' },
    { num: 5, label: 'Master Render', icon: 'fa-wand-magic-sparkles' }
  ];

  return (
    <div className="w-full mt-3 p-3.5 sm:p-4 rounded-2xl bg-gradient-to-br from-slate-900/95 via-slate-950/95 to-slate-900/95 border border-orange-500/40 shadow-2xl space-y-3 animate-rise">
      {/* HEADER: BADGE & PROGRESS PERCENT */}
      <div className="flex items-center justify-between text-xs">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-lg bg-orange-500/20 text-orange-400 border border-orange-500/40 flex items-center justify-center text-[10px] animate-pulse">
            <i className="fa-solid fa-robot"></i>
          </div>
          <div>
            <span className="font-black uppercase tracking-wider text-[10px] text-orange-400 flex items-center gap-1.5">
              <span>Vixora Autonomous Agent</span>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping"></span>
            </span>
            <p className="text-[8.5px] text-slate-400 font-bold uppercase tracking-wider">
              Automated Video Engine Active
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-orange-500/15 border border-orange-500/40 text-orange-400 font-mono font-black text-xs">
          <span className="w-2 h-2 rounded-full bg-orange-400 animate-ping"></span>
          <span>{progress.percent}%</span>
        </div>
      </div>

      {/* GLOWING PROGRESS BAR */}
      <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden relative">
        <div
          className="h-full bg-gradient-to-r from-amber-500 via-orange-500 to-red-500 rounded-full transition-all duration-500 relative"
          style={{ width: `${Math.max(8, progress.percent)}%` }}
        >
          <div className="absolute inset-0 bg-white/20 animate-pulse"></div>
        </div>
      </div>

      {/* CURRENT STEP & LIVE LOG */}
      <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/5 space-y-1">
        <div className="flex items-center justify-between text-[10px]">
          <span className="font-black text-white uppercase tracking-tight flex items-center gap-1.5">
            <i className="fa-solid fa-spinner animate-spin text-orange-400"></i>
            Step {progress.step} of {progress.totalSteps}: {progress.stepName}
          </span>
          <span className="text-[8.5px] px-1.5 py-0.2 rounded bg-orange-500/20 text-orange-300 font-black uppercase">
            In Progress
          </span>
        </div>
        <p className="text-[10px] text-slate-300 font-medium leading-relaxed italic">
          "{progress.detail}"
        </p>
      </div>

      {/* 5-STEP HORIZONTAL MILESTONE TRACKER */}
      <div className="grid grid-cols-5 gap-1 pt-0.5">
        {steps.map(s => {
          const isDone = s.num < progress.step || (s.num === 5 && progress.percent >= 100);
          const isCurrent = s.num === progress.step && progress.percent < 100;
          return (
            <div
              key={s.num}
              className={`p-1.5 rounded-xl border flex flex-col items-center justify-center text-center transition-all ${
                isDone
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                  : isCurrent
                  ? 'bg-orange-500/20 border-orange-500 text-orange-300 shadow-md scale-102 animate-pulse'
                  : 'bg-white/[0.02] border-white/5 text-slate-500'
              }`}
            >
              <i
                className={`fa-solid ${
                  isDone ? 'fa-check' : isCurrent ? 'fa-circle-notch animate-spin' : s.icon
                } text-[10px] mb-0.5`}
              ></i>
              <span className="text-[7px] font-black uppercase truncate max-w-full">
                {s.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// --- CHAT VIDEO RESULT CARD COMPONENT ---

export const ChatVideoResultCard: React.FC<{
  result: VideoResultData;
  onOpenSequencer: (data: VideoResultData) => void;
  themeMode?: 'light' | 'dark';
}> = ({ result, onOpenSequencer, themeMode = 'dark' }) => {
  const [isPlaying, setIsPlaying] = useState(false);
  const [activeSceneIdx, setActiveSceneIdx] = useState(0);
  const [previewMode, setPreviewMode] = useState<'compiled' | 'scene'>(result.videoUrl ? 'compiled' : 'scene');
  const [showFullScript, setShowFullScript] = useState(false);
  const [isCopiedScript, setIsCopiedScript] = useState(false);
  const [isAudioPlaying, setIsAudioPlaying] = useState(false);
  const [isExportingVideo, setIsExportingVideo] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportedVideoData, setExportedVideoData] = useState<{
    videoUrl: string;
    downloadUrl: string;
    filename: string;
  } | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);

  const currentScene = result.scenes[activeSceneIdx] || result.scenes[0];
  const compiledPlayableUrl = exportedVideoData?.videoUrl || result.videoUrl;
  const videoSrc =
    previewMode === 'compiled' && compiledPlayableUrl
      ? compiledPlayableUrl
      : currentScene?.videoUrl || compiledPlayableUrl;
  const directDownloadHref =
    exportedVideoData?.downloadUrl ||
    result.downloadUrl ||
    result.videoUrl;
  const defaultDownloadFilename = `${result.topic.slice(0, 28).replace(/[^a-zA-Z0-9_-]+/g, '_') || 'vixora_video'}_compiled.mp4`;

  const toggleVideoPlay = () => {
    if (!videoRef.current) return;
    if (videoRef.current.paused) {
      videoRef.current.play().catch(() => {});
      setIsPlaying(true);
    } else {
      videoRef.current.pause();
      setIsPlaying(false);
    }
  };

  const toggleAudioPlay = () => {
    if (!audioRef.current) return;
    if (audioRef.current.paused) {
      audioRef.current.play().catch(() => {});
      setIsAudioPlaying(true);
    } else {
      audioRef.current.pause();
      setIsAudioPlaying(false);
    }
  };

  const handleCopyScript = () => {
    try {
      navigator.clipboard.writeText(result.scriptText);
      setIsCopiedScript(true);
      setTimeout(() => setIsCopiedScript(false), 2500);
    } catch {}
  };

  const handleExportVideo = async () => {
    if (isExportingVideo) return;
    setIsExportingVideo(true);
    setExportError(null);
    try {
      const res = await fetch('/api/videos/compile-export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: result.topic,
          script: result.scriptText,
          aspect_ratio: result.aspectRatio,
          duration: result.duration,
          resolution: '1080p',
          scenes: result.scenes.map(s => ({
            title: s.title,
            thumbnail: s.thumbnail,
            videoUrl: s.videoUrl,
            duration: s.duration
          })),
          voiceoverDataUrl: result.voiceoverUrl || undefined,
          voice: result.voiceName || 'Kore'
        })
      });
      const data = await res.json();
      if (!res.ok || !data?.ok || !data?.result?.downloadUrl) {
        throw new Error(data?.error || 'Export render failed');
      }
      setExportedVideoData({
        videoUrl: data.result.videoUrl,
        downloadUrl: data.result.downloadUrl,
        filename: data.result.filename || defaultDownloadFilename
      });
      setPreviewMode('compiled');
    } catch (err: any) {
      setExportError(err?.message || 'Failed to render export video.');
    } finally {
      setIsExportingVideo(false);
    }
  };

  return (
    <div className="w-full mt-3 rounded-2xl overflow-hidden border border-orange-500/50 bg-slate-950/95 shadow-2xl text-white animate-rise">
      {/* 1. TOP VIDEO HEADER BAR */}
      <div className="p-3 bg-gradient-to-r from-orange-600/30 via-amber-600/20 to-slate-900/60 border-b border-white/10 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-orange-500 text-white flex items-center justify-center text-xs shrink-0 shadow-md">
            <i className="fa-solid fa-clapperboard"></i>
          </div>
          <div className="min-w-0">
            <h4 className="text-xs font-black uppercase tracking-tight text-white truncate">
              {result.topic}
            </h4>
            <div className="flex items-center gap-1.5 text-[8.5px] font-bold text-slate-300 flex-wrap">
              <span className="px-1.5 py-0.2 rounded bg-orange-500/20 text-orange-400 border border-orange-500/30">
                {result.aspectRatio === 'vertical' ? '9:16 Shorts' : result.aspectRatio === 'horizontal' ? '16:9 YouTube' : '1:1 Square'}
              </span>
              <span>•</span>
              <span>{result.duration}</span>
              <span>•</span>
              <span>{result.scenes.length} Scenes</span>
              <span>•</span>
              <span className="text-emerald-400 font-mono">
                {exportedVideoData ? '1080p Export Ready' : result.isCompiledPackage ? 'Compiled MP4 Ready' : 'HD Ready'}
              </span>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onOpenSequencer(result)}
          className="px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 text-white text-[9.5px] font-black uppercase tracking-wider flex items-center gap-1.5 shadow-md hover:scale-105 active:scale-95 transition-all shrink-0 cursor-pointer"
          title="Open in Creator Studio Sequencer"
        >
          <i className="fa-solid fa-sliders text-[8px]"></i>
          <span>Edit in Studio</span>
        </button>
      </div>

      {/* 2. MAIN VIDEO PREVIEW PLAYER (Compiled Result First, Interactive & Playable) */}
      <div className="relative w-full aspect-[16/9] sm:aspect-[16/10] bg-black flex items-center justify-center overflow-hidden group">
        {videoSrc ? (
          <video
            key={videoSrc}
            ref={videoRef}
            src={videoSrc}
            poster={currentScene?.thumbnail || result.previewImageUrl}
            controls
            playsInline
            loop
            onPlay={() => setIsPlaying(true)}
            onPause={() => setIsPlaying(false)}
            className="w-full h-full object-contain bg-black cursor-pointer"
          />
        ) : (
          <img
            src={currentScene?.thumbnail || result.previewImageUrl}
            alt={result.topic}
            className="w-full h-full object-cover"
          />
        )}

        {/* Top-left playback source indicator + quick switch back to compiled */}
        <div className="absolute top-2 left-2 right-2 flex items-center justify-between gap-2 pointer-events-none">
          <span className="px-2 py-0.5 rounded-md bg-black/80 backdrop-blur-md text-white border border-white/15 text-[9px] font-bold truncate max-w-[240px]">
            {previewMode === 'compiled'
              ? `Compiled Master Cut (${result.scenes.length} Scenes + Captions${result.voiceoverUrl ? ' + Voice' : ''})`
              : `Scene ${activeSceneIdx + 1}: ${currentScene?.title || currentScene?.query || result.topic}`}
          </span>
          {previewMode === 'scene' && compiledPlayableUrl && (
            <button
              type="button"
              onClick={() => {
                setPreviewMode('compiled');
                if (videoRef.current) {
                  videoRef.current.currentTime = 0;
                  videoRef.current.play().catch(() => {});
                }
              }}
              className="pointer-events-auto px-2 py-0.5 rounded-md bg-orange-500 hover:bg-orange-400 text-white text-[9px] font-black uppercase tracking-wider shadow cursor-pointer"
            >
              Play Compiled Cut
            </button>
          )}
        </div>
      </div>

      {/* 3. SCENE BEATS STRIP (Horizontal Scrollable Storyboard) */}
      <div className="p-2.5 bg-slate-950/80 border-t border-b border-white/10">
        <div className="flex items-center justify-between mb-1.5 px-1">
          <span className="text-[9px] font-black uppercase text-slate-400 tracking-wider">
            Compiled Scenes ({result.scenes.length} Clips)
          </span>
          <div className="flex items-center gap-2">
            {previewMode === 'scene' && compiledPlayableUrl && (
              <button
                type="button"
                onClick={() => setPreviewMode('compiled')}
                className="text-[8.5px] text-emerald-400 hover:text-emerald-300 font-black uppercase cursor-pointer"
              >
                Back to Compiled Video
              </button>
            )}
            <span className="text-[8.5px] text-orange-400 font-bold">
              Tap clip to inspect
            </span>
          </div>
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1 scrollbar-none">
          {result.scenes.map((scene, idx) => {
            const isSelected = previewMode === 'scene' && idx === activeSceneIdx;
            return (
              <button
                key={scene.id || idx}
                type="button"
                onClick={() => {
                  setPreviewMode('scene');
                  setActiveSceneIdx(idx);
                  if (videoRef.current) {
                    videoRef.current.currentTime = 0;
                    videoRef.current.play().catch(() => {});
                    setIsPlaying(true);
                  }
                }}
                className={`relative w-20 h-14 rounded-xl overflow-hidden border shrink-0 transition-all text-left group cursor-pointer ${
                  isSelected
                    ? 'border-orange-500 shadow-md ring-2 ring-orange-500/50 scale-102'
                    : 'border-white/10 hover:border-white/30 opacity-75 hover:opacity-100'
                }`}
              >
                <img
                  src={scene.thumbnail}
                  alt={scene.title}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent"></div>
                <span className="absolute bottom-1 left-1 text-[8px] font-black text-white">
                  #{idx + 1}
                </span>
                {isSelected && (
                  <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-orange-400 animate-ping"></span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. VOICEOVER NARRATION AUDIO PLAYER (If Available) */}
      {result.voiceoverUrl && (
        <div className="px-3 py-2 bg-slate-900/60 border-b border-white/10 flex items-center justify-between gap-2">
          <audio
            ref={audioRef}
            src={result.voiceoverUrl}
            onPlay={() => setIsAudioPlaying(true)}
            onPause={() => setIsAudioPlaying(false)}
            onEnded={() => setIsAudioPlaying(false)}
            className="hidden"
          />
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={toggleAudioPlay}
              className="w-7 h-7 rounded-lg bg-emerald-500/20 hover:bg-emerald-500 text-emerald-400 hover:text-white border border-emerald-500/40 flex items-center justify-center text-xs transition-all active:scale-95 shrink-0 cursor-pointer"
              title={isAudioPlaying ? 'Pause Audio' : 'Listen to Voiceover'}
            >
              <i className={`fa-solid ${isAudioPlaying ? 'fa-pause' : 'fa-play ml-0.5'}`}></i>
            </button>
            <div className="min-w-0">
              <p className="text-[9px] font-black uppercase tracking-tight text-white flex items-center gap-1.5 truncate">
                <span>Voiceover Narration</span>
                <span className="text-emerald-400">({result.voiceName || 'Kore'})</span>
              </p>
              <p className="text-[8px] text-slate-400 truncate">
                Synced into compiled audio track
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 text-[9px] font-mono text-slate-400 shrink-0">
            <i className={`fa-solid fa-waveform-lines text-xs ${isAudioPlaying ? 'text-emerald-400 animate-pulse' : 'text-slate-500'}`}></i>
          </div>
        </div>
      )}

      {/* 5. VIRAL SCRIPT DRAWER & INTERACTIVE STUDIO CONTROLS */}
      <div className="p-3 bg-slate-950/40 space-y-2.5">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setShowFullScript(!showFullScript)}
            className="flex items-center gap-1.5 text-[10px] font-black uppercase text-orange-400 hover:text-orange-300 transition-colors cursor-pointer"
          >
            <i className={`fa-solid ${showFullScript ? 'fa-chevron-up' : 'fa-chevron-down'} text-[8px]`}></i>
            <span>{showFullScript ? 'Hide Written Script' : 'View Viral Script'}</span>
          </button>

          <button
            type="button"
            onClick={handleCopyScript}
            className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[9px] font-bold text-slate-300 hover:text-white flex items-center gap-1 transition-all active:scale-95 cursor-pointer"
          >
            <i className={`fa-solid ${isCopiedScript ? 'fa-check text-emerald-400' : 'fa-copy'}`}></i>
            <span>{isCopiedScript ? 'Copied!' : 'Copy Script'}</span>
          </button>
        </div>

        {showFullScript && (
          <div className="p-2.5 rounded-xl bg-black/50 border border-white/10 text-[11px] leading-relaxed text-slate-200 select-text whitespace-pre-wrap font-sans max-h-48 overflow-y-auto scrollbar-none animate-fade-in">
            {result.scriptText}
          </div>
        )}

        {exportError && (
          <div className="px-3 py-2 rounded-xl bg-red-500/15 border border-red-500/40 text-red-300 text-[10px] font-bold">
            {exportError}
          </div>
        )}

        {exportedVideoData && (
          <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[10px] font-bold text-emerald-300">
              <i className="fa-solid fa-circle-check"></i>
              <span>1080p MP4 Export Ready</span>
            </div>
            <a
              href={exportedVideoData.downloadUrl}
              download={exportedVideoData.filename}
              className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 shadow transition-all"
            >
              <i className="fa-solid fa-download"></i>
              <span>Download Video</span>
            </a>
          </div>
        )}

        {/* 6. EXPLICIT CHAT VIDEO ACTIONS: [Export Video] | [Download] | [Edit in Studio] */}
        <div className="pt-1 grid grid-cols-1 sm:grid-cols-3 gap-2">
          <button
            type="button"
            onClick={handleExportVideo}
            disabled={isExportingVideo}
            className="py-2.5 px-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 disabled:opacity-60 text-slate-950 text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-lg active:scale-98 transition-all cursor-pointer"
          >
            <i className={`fa-solid ${isExportingVideo ? 'fa-circle-notch animate-spin' : 'fa-file-export'}`}></i>
            <span>{isExportingVideo ? 'Exporting 1080p...' : 'Export Video'}</span>
          </button>

          {directDownloadHref ? (
            <a
              href={directDownloadHref}
              download={exportedVideoData?.filename || defaultDownloadFilename}
              target="_blank"
              rel="noopener noreferrer"
              className="py-2.5 px-3 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all active:scale-98 cursor-pointer"
            >
              <i className="fa-solid fa-download text-orange-400"></i>
              <span>Download</span>
            </a>
          ) : (
            <button
              type="button"
              disabled
              className="py-2.5 px-3 rounded-xl bg-white/5 border border-white/10 text-slate-500 text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 opacity-60 cursor-not-allowed"
            >
              <i className="fa-solid fa-download"></i>
              <span>Download</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onOpenSequencer(result)}
            className="py-2.5 px-3 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 text-white text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-lg active:scale-98 transition-all cursor-pointer"
          >
            <i className="fa-solid fa-sliders"></i>
            <span>Edit in Studio</span>
          </button>
        </div>
      </div>
    </div>
  );
};

// --- CHAT CODING & GITHUB PROGRESS CARD COMPONENT ---

export const ChatCodingProgressCard: React.FC<{ progress: CodingProgressData }> = ({ progress }) => {
  const modeLabel =
    progress.mode === 'mini-app'
      ? 'In-App Mini App Builder'
      : progress.mode === 'self-heal'
      ? 'Self-Healing Engineer'
      : progress.mode === 'modify'
      ? 'GitHub Repo Editor'
      : progress.mode === 'repo'
      ? 'GitHub Repo Manager'
      : progress.mode === 'vercel'
      ? 'Vercel Deploy Engine'
      : 'Full-Stack App Builder';

  return (
    <div className="w-full mt-3 p-3.5 sm:p-4 rounded-2xl bg-gradient-to-br from-slate-900/95 via-slate-950/95 to-indigo-950/60 border border-cyan-500/40 shadow-2xl space-y-3 animate-rise">
      <div className="flex items-center justify-between text-xs">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded-lg bg-cyan-500/20 text-cyan-400 border border-cyan-500/40 flex items-center justify-center text-[10px] animate-pulse">
            <i className="fa-solid fa-code"></i>
          </div>
          <div>
            <span className="font-black uppercase tracking-wider text-[10px] text-cyan-400 flex items-center gap-1.5">
              <span>Vixora Coding Agent</span>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping"></span>
            </span>
            <p className="text-[8.5px] text-slate-400 font-bold uppercase tracking-wider">
              {modeLabel}
            </p>
          </div>
        </div>
        <div className="px-2.5 py-1 rounded-full bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 font-mono font-black text-xs">
          {progress.percent}%
        </div>
      </div>

      <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-cyan-400 via-blue-500 to-indigo-500 rounded-full transition-all duration-500"
          style={{ width: `${Math.max(10, progress.percent)}%` }}
        />
      </div>

      <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/5 space-y-1">
        <div className="flex items-center justify-between text-[10px]">
          <span className="font-black text-white uppercase tracking-tight flex items-center gap-1.5">
            <i className="fa-solid fa-circle-notch animate-spin text-cyan-400"></i>
            Step {progress.step}/{progress.totalSteps}: {progress.stepName}
          </span>
        </div>
        <p className="text-[10px] text-slate-300 font-medium leading-relaxed">
          {progress.detail}
        </p>
      </div>
    </div>
  );
};

// --- CHAT CODING & GITHUB RESULT CARD COMPONENT ---

export const ChatCodingResultCard: React.FC<{
  result: CodingResultData;
  onQuickPrompt?: (prompt: string) => void;
  onOpenFullPreview?: (fullscreen?: boolean) => void;
  onOpenMiniApp?: (miniAppId: string) => void;
}> = ({ result, onQuickPrompt, onOpenFullPreview, onOpenMiniApp }) => {
  const [activeView, setActiveView] = useState<'preview' | 'code' | 'repos' | 'vercel'>(
    result.previewHtml
      ? 'preview'
      : result.vercelProjects && result.vercelProjects.length > 0
      ? 'vercel'
      : result.repos && result.repos.length > 0 && result.kind === 'repos'
      ? 'repos'
      : 'code'
  );
  const [selectedFileIdx, setSelectedFileIdx] = useState(0);
  const [copiedCode, setCopiedCode] = useState(false);

  const files = result.files || [];
  const activeFile = files[selectedFileIdx] || files[0];

  const handleCopyCode = () => {
    if (!activeFile) return;
    try {
      navigator.clipboard.writeText(activeFile.content);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2000);
    } catch {}
  };

  return (
    <div className="w-full mt-3 rounded-2xl overflow-hidden border border-cyan-500/40 bg-slate-950/95 shadow-2xl text-white animate-rise">
      {/* Header */}
      <div className="p-3 bg-gradient-to-r from-cyan-600/25 via-blue-600/20 to-slate-900/80 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-cyan-500 text-slate-950 flex items-center justify-center text-xs shrink-0 shadow-md">
            <i className={`fa-solid ${result.kind === 'self-heal' ? 'fa-screwdriver-wrench' : 'fa-code-branch'}`}></i>
          </div>
          <div className="min-w-0">
            <h4 className="text-xs font-black uppercase tracking-tight text-white truncate">
              {result.title}
            </h4>
            <div className="flex flex-wrap items-center gap-1.5 text-[8.5px] font-bold text-slate-300">
              {result.fullName && (
                <span className="px-1.5 py-0.2 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 font-mono">
                  {result.fullName}
                </span>
              )}
              {result.branch && <span>branch: {result.branch}</span>}
              {result.commitSha && (
                <span className="text-emerald-400 font-mono">
                  #{result.commitSha.slice(0, 7)}
                </span>
              )}
              {result.readyState && (
                <span
                  className={`px-1.5 py-0.2 rounded font-black uppercase ${
                    result.readyState === 'READY'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : result.readyState === 'ERROR' || result.readyState === 'CANCELED'
                      ? 'bg-red-500/20 text-red-300 border border-red-500/30'
                      : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                  }`}
                >
                  Vercel: {result.readyState}
                </span>
              )}
              {result.diagnostics && (
                <span
                  className={`px-1.5 py-0.2 rounded font-black uppercase ${
                    result.diagnostics.ok
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                  }`}
                >
                  {result.diagnostics.ok ? 'TypeCheck Passed' : `${result.diagnostics.errors.length} Issues Found`}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
          {result.kind === 'mini-app' && result.miniAppId && onOpenMiniApp && (
            <button
              type="button"
              onClick={() => onOpenMiniApp(result.miniAppId!)}
              className="px-2.5 py-1 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-[9px] font-black uppercase tracking-wider flex items-center gap-1 shadow-md cursor-pointer whitespace-nowrap shrink-0"
              title="Open and use this Mini App inside Vixora Mini Apps Studio"
            >
              <i className="fa-solid fa-cubes"></i>
              <span>Open Mini App</span>
            </button>
          )}
          {onOpenFullPreview && (result.previewHtml || files.length > 0 || result.liveUrl || result.pagesUrl) && (
            <>
              <button
                type="button"
                onClick={() => onOpenFullPreview(false)}
                className="px-2.5 py-1 rounded-lg bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 text-white text-[9px] font-black uppercase tracking-wider flex items-center gap-1 shadow-md cursor-pointer whitespace-nowrap shrink-0"
                title="Open in Lovable-style Split-Pane Developer Preview"
              >
                <i className="fa-solid fa-table-columns"></i>
                <span>Full Preview</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenFullPreview(true)}
                className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-[9px] font-black uppercase tracking-wider flex items-center gap-1 text-white cursor-pointer whitespace-nowrap shrink-0"
                title="Expand Fullscreen Developer Preview"
              >
                <i className="fa-solid fa-expand text-[8px]"></i>
                <span>Fullscreen</span>
              </button>
            </>
          )}
          {result.liveUrl && (
            <a
              href={result.liveUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-[9px] font-black uppercase tracking-wider flex items-center gap-1 shadow-md"
            >
              <i className="fa-solid fa-rocket"></i>
              <span>Live Site</span>
            </a>
          )}
          {result.inspectorUrl && (
            <a
              href={result.inspectorUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-[9px] font-black uppercase tracking-wider flex items-center gap-1 text-white"
            >
              <i className="fa-solid fa-triangle-exclamation text-[8px] rotate-180"></i>
              <span>Inspector</span>
            </a>
          )}
          {result.repoUrl && (
            <a
              href={result.repoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-[9px] font-black uppercase tracking-wider flex items-center gap-1 text-white"
            >
              <i className="fa-brands fa-github"></i>
              <span>Repo</span>
            </a>
          )}
          {result.commitUrl && (
            <a
              href={result.commitUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-[9px] font-black uppercase tracking-wider flex items-center gap-1 text-cyan-300"
            >
              <i className="fa-solid fa-code-commit"></i>
              <span>Commit</span>
            </a>
          )}
          {result.pagesUrl && (
            <a
              href={result.pagesUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-[9px] font-black uppercase tracking-wider flex items-center gap-1 text-emerald-300"
            >
              <i className="fa-solid fa-globe"></i>
              <span>Pages</span>
            </a>
          )}
        </div>
      </div>

      {/* View Switcher Tabs */}
      {(result.previewHtml || files.length > 0 || (result.repos && result.repos.length > 0) || (result.vercelProjects && result.vercelProjects.length > 0)) && (
        <div className="px-3 pt-2 bg-slate-900/60 border-b border-white/10 flex items-center gap-2 overflow-x-auto scrollbar-none">
          {result.previewHtml && (
            <button
              type="button"
              onClick={() => setActiveView('preview')}
              className={`px-3 py-1.5 text-[10px] font-black uppercase tracking-wider rounded-t-lg border-b-2 transition-all cursor-pointer shrink-0 ${
                activeView === 'preview'
                  ? 'border-cyan-400 text-cyan-300 bg-white/5'
                  : 'border-transparent text-slate-400 hover:text-white'
              }`}
            >
              <i className="fa-solid fa-desktop mr-1.5"></i>Live Preview
            </button>
          )}
          {files.length > 0 && (
            <button
              type="button"
              onClick={() => setActiveView('code')}
              className={`px-3 py-1.5 text-[10px] font-black uppercase tracking-wider rounded-t-lg border-b-2 transition-all cursor-pointer shrink-0 ${
                activeView === 'code'
                  ? 'border-cyan-400 text-cyan-300 bg-white/5'
                  : 'border-transparent text-slate-400 hover:text-white'
              }`}
            >
              <i className="fa-solid fa-file-code mr-1.5"></i>Files ({files.length})
            </button>
          )}
          {result.repos && result.repos.length > 0 && (
            <button
              type="button"
              onClick={() => setActiveView('repos')}
              className={`px-3 py-1.5 text-[10px] font-black uppercase tracking-wider rounded-t-lg border-b-2 transition-all cursor-pointer shrink-0 ${
                activeView === 'repos'
                  ? 'border-cyan-400 text-cyan-300 bg-white/5'
                  : 'border-transparent text-slate-400 hover:text-white'
              }`}
            >
              <i className="fa-brands fa-github mr-1.5"></i>Repositories ({result.repos.length})
            </button>
          )}
          {result.vercelProjects && result.vercelProjects.length > 0 && (
            <button
              type="button"
              onClick={() => setActiveView('vercel')}
              className={`px-3 py-1.5 text-[10px] font-black uppercase tracking-wider rounded-t-lg border-b-2 transition-all cursor-pointer shrink-0 ${
                activeView === 'vercel'
                  ? 'border-emerald-400 text-emerald-300 bg-white/5'
                  : 'border-transparent text-slate-400 hover:text-white'
              }`}
            >
              <i className="fa-solid fa-rocket mr-1.5"></i>Vercel Projects ({result.vercelProjects.length})
            </button>
          )}
        </div>
      )}

      {/* Diagnostics / Root Cause Summary */}
      {(result.diagnosis || result.diagnostics) && (
        <div className="p-3 bg-slate-900/50 border-b border-white/10 space-y-1.5 text-[11px]">
          {result.diagnosis && (
            <p className="text-slate-200 leading-relaxed">
              <span className="font-black uppercase text-[9px] text-cyan-400 mr-1.5">Diagnosis:</span>
              {result.diagnosis}
            </p>
          )}
          {result.diagnostics && !result.diagnostics.ok && result.diagnostics.errors.length > 0 && (
            <pre className="p-2 rounded-lg bg-black/60 border border-red-500/30 text-red-300 font-mono text-[9.5px] overflow-x-auto max-h-28">
              {result.diagnostics.errors.join('\n')}
            </pre>
          )}
        </div>
      )}

      {/* Live Website / App Interactive Iframe Preview */}
      {activeView === 'preview' && result.previewHtml && (
        <div className="w-full bg-white">
          <iframe
            title={result.title}
            srcDoc={result.previewHtml}
            sandbox="allow-scripts allow-forms"
            className="w-full h-[360px] sm:h-[420px] border-0 bg-white"
          />
        </div>
      )}

      {/* Code & Files Inspector */}
      {activeView === 'code' && files.length > 0 && (
        <div className="p-3 space-y-2 bg-slate-950">
          <div className="flex items-center justify-between gap-2">
            <div className="flex gap-1.5 overflow-x-auto scrollbar-none pb-1">
              {files.map((f, idx) => (
                <button
                  key={f.path}
                  type="button"
                  onClick={() => setSelectedFileIdx(idx)}
                  className={`px-2.5 py-1 rounded-lg text-[9.5px] font-mono border shrink-0 cursor-pointer ${
                    idx === selectedFileIdx
                      ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300 font-bold'
                      : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  {f.path}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handleCopyCode}
              className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[9px] font-bold text-slate-300 shrink-0 cursor-pointer"
            >
              <i className={`fa-solid ${copiedCode ? 'fa-check text-emerald-400' : 'fa-copy'} mr-1`}></i>
              {copiedCode ? 'Copied' : 'Copy'}
            </button>
          </div>
          {activeFile?.reason && (
            <p className="text-[10px] text-cyan-300 italic">{activeFile.reason}</p>
          )}
          <pre className="p-3 rounded-xl bg-black/70 border border-white/10 text-[10px] leading-relaxed text-slate-200 font-mono overflow-auto max-h-64">
            {activeFile?.content}
          </pre>
        </div>
      )}

      {/* GitHub Repositories List */}
      {activeView === 'repos' && result.repos && result.repos.length > 0 && (
        <div className="p-3 space-y-1.5 max-h-72 overflow-y-auto bg-slate-950">
          {result.repos.map(repo => (
            <div
              key={repo.full_name}
              className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10 flex flex-wrap items-center justify-between gap-2"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <a
                    href={repo.html_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] font-bold text-cyan-300 hover:underline truncate"
                  >
                    {repo.full_name}
                  </a>
                  <span className="px-1.5 py-0.2 rounded text-[8px] font-bold uppercase bg-white/10 text-slate-300">
                    {repo.private ? 'Private' : 'Public'}
                  </span>
                  {repo.is_vixora_repo && (
                    <span className="px-1.5 py-0.2 rounded text-[8px] font-black uppercase bg-orange-500/20 text-orange-300 border border-orange-500/40">
                      Vixora Repo
                    </span>
                  )}
                </div>
                {repo.description && (
                  <p className="text-[9.5px] text-slate-400 truncate mt-0.5">{repo.description}</p>
                )}
              </div>
              {onQuickPrompt && (
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onQuickPrompt(`Inspect the file tree of GitHub repo ${repo.full_name}`)}
                    className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 text-[9px] font-bold text-slate-200 cursor-pointer"
                  >
                    Inspect
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onQuickPrompt(
                        repo.is_vixora_repo
                          ? `Sync my latest Vixora Studio updates to GitHub repo ${repo.full_name}`
                          : `Modify GitHub repo ${repo.full_name} to add a clean responsive improvements update`
                      )
                    }
                    className="px-2 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-[9px] font-bold text-cyan-300 cursor-pointer"
                  >
                    {repo.is_vixora_repo ? 'Sync Vixora' : 'Modify'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onQuickPrompt(`Deploy GitHub repo ${repo.full_name} to Vercel`)}
                    className="px-2 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-[9px] font-bold text-emerald-300 cursor-pointer"
                  >
                    Deploy Vercel
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Vercel Projects List */}
      {activeView === 'vercel' && result.vercelProjects && result.vercelProjects.length > 0 && (
        <div className="p-3 space-y-1.5 max-h-72 overflow-y-auto bg-slate-950">
          {result.vercelProjects.map(proj => (
            <div
              key={proj.id}
              className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10 flex flex-wrap items-center justify-between gap-2"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[11px] font-bold text-white truncate">{proj.name}</span>
                  {proj.framework && (
                    <span className="px-1.5 py-0.2 rounded text-[8px] font-bold uppercase bg-white/10 text-slate-300">
                      {proj.framework}
                    </span>
                  )}
                  {proj.readyState && (
                    <span
                      className={`px-1.5 py-0.2 rounded text-[8px] font-black uppercase ${
                        proj.readyState === 'READY'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-amber-500/20 text-amber-300'
                      }`}
                    >
                      {proj.readyState}
                    </span>
                  )}
                </div>
                {proj.latestUrl && (
                  <a
                    href={proj.latestUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[9.5px] text-emerald-400 hover:underline truncate block mt-0.5"
                  >
                    {proj.latestUrl}
                  </a>
                )}
              </div>
              {proj.latestUrl && (
                <a
                  href={proj.latestUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-[9px] font-bold text-emerald-300 shrink-0"
                >
                  Open Live
                </a>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export const VixoraTextChatPanel: React.FC<VixoraTextChatPanelProps> = ({
  isOpen,
  onClose,
  appContext,
  apiKey,
  themeMode = 'dark',
  isFullTab = false,
  onStartLiveAssistant,
  initialPrompt,
  onDevPreviewStateChange
}) => {
  // --- MULTI-SESSION CHAT STATE (Server + Firestore Persisted) ---
  const [sessions, setSessions] = useState<ChatSession[]>(() => {
    const defaultAgent = CLAUDE_STYLE_AGENTS[0];
    return [
      {
        id: 'session_' + Date.now(),
        title: 'New Conversation',
        agentId: 'vixora_coach',
        messages: [
          {
            id: 'msg_welcome',
            sender: 'vixora',
            text: defaultAgent.welcomeText,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            agentId: defaultAgent.id
          }
        ],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      }
    ];
  });

  const [activeSessionId, setActiveSessionId] = useState<string>(() => {
    return sessions[0]?.id || 'session_default';
  });
  const [confirmClearAllSessions, setConfirmClearAllSessions] = useState(false);
  const sessionsHydratedRef = useRef(false);
  const sessionsSyncTimerRef = useRef<number | null>(null);

  // Sidebar Controls (Left-Side Navigation)
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(() => {
    // Default open on wide screens, closed on small mobile
    if (typeof window !== 'undefined') {
      return window.innerWidth >= 1024;
    }
    return true;
  });
  const [sidebarSearchQuery, setSidebarSearchQuery] = useState<string>('');
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [editingTitleText, setEditingTitleText] = useState<string>('');

  // Active Session & Agent Derivation
  const activeSession = sessions.find(s => s.id === activeSessionId) || sessions[0];
  const activeAgent = CLAUDE_STYLE_AGENTS.find(a => a.id === activeSession?.agentId) || CLAUDE_STYLE_AGENTS[0];
  const messages = activeSession?.messages || [];

  // Chat Input & Interaction State
  const [inputQuery, setInputQuery] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [isAddMenuOpen, setIsAddMenuOpen] = useState(false);
  const [isAgentMenuOpen, setIsAgentMenuOpen] = useState(false);
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const [attachedFile, setAttachedFile] = useState<{ name: string; text: string } | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);

  // Lovable-style Full Developer Preview Workbench State
  const [isDevPreviewOpen, setIsDevPreviewOpen] = useState<boolean>(false);
  const [isDevPreviewFullscreen, setIsDevPreviewFullscreen] = useState<boolean>(false);
  const [selectedPreviewId, setSelectedPreviewId] = useState<string | null>(null);
  const [previewReloadSignal, setPreviewReloadSignal] = useState<number>(0);

  // Coding Agent Loop Settings & Mode
  const [isCodingSettingsOpen, setIsCodingSettingsOpen] = useState<boolean>(false);
  const [agentExecutionMode, setAgentExecutionMode] = useState<'auto' | 'coder'>('auto');
  const [codingSettings, setCodingSettings] = useState<CodingAgentSettings>(() => {
    try {
      const raw = localStorage.getItem(CODING_AGENT_SETTINGS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const savedInstruction = typeof parsed.systemInstruction === 'string' ? parsed.systemInstruction.trim() : '';
        const shouldUpgradeDefault =
          !savedInstruction || savedInstruction === PREVIOUS_DEFAULT_CODING_AGENT_SYSTEM_INSTRUCTION.trim();
        return {
          model: typeof parsed.model === 'string' && parsed.model ? parsed.model : DEFAULT_CODING_AGENT_SETTINGS.model,
          temperature:
            typeof parsed.temperature === 'number' && !Number.isNaN(parsed.temperature)
              ? parsed.temperature
              : DEFAULT_CODING_AGENT_SETTINGS.temperature,
          systemInstruction: shouldUpgradeDefault
            ? DEFAULT_CODING_AGENT_SYSTEM_INSTRUCTION
            : savedInstruction
        };
      }
    } catch {}
    return DEFAULT_CODING_AGENT_SETTINGS;
  });

  useEffect(() => {
    try {
      localStorage.setItem(CODING_AGENT_SETTINGS_STORAGE_KEY, JSON.stringify(codingSettings));
    } catch {}
  }, [codingSettings]);

  const previewProjects = useMemo<DeveloperPreviewProject[]>(() => {
    return messages
      .filter(
        m =>
          m.codingResult &&
          (m.codingResult.previewHtml ||
            (m.codingResult.files && m.codingResult.files.length > 0) ||
            m.codingResult.liveUrl ||
            m.codingResult.pagesUrl)
      )
      .map(m => ({
        id: m.id,
        timestamp: m.timestamp,
        result: m.codingResult!
      }));
  }, [messages]);

  useEffect(() => {
    onDevPreviewStateChange?.(isDevPreviewOpen);
  }, [isDevPreviewOpen, onDevPreviewStateChange]);

  // GitHub Coding Agent State
  const [githubStatus, setGithubStatus] = useState<{
    connected: boolean;
    login?: string;
    avatarUrl?: string;
    reposCount?: number;
  }>({ connected: false });
  const [isGitHubModalOpen, setIsGitHubModalOpen] = useState(false);
  const [githubTokenInput, setGithubTokenInput] = useState('');
  const [githubReposList, setGithubReposList] = useState<any[]>([]);
  const [githubConnectError, setGithubConnectError] = useState<string | null>(null);
  const [isGitHubLoading, setIsGitHubLoading] = useState(false);

  // Vercel Secret Status (read-only status from server secret VERCEL_TOKEN)
  const [vercelStatus, setVercelStatus] = useState<{
    configured: boolean;
    connected: boolean;
    username?: string;
    error?: string;
  }>({ configured: false, connected: false });

  const imageInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const activeCodingRunIdRef = useRef<string | null>(null);
  const renameInputRef = useRef<HTMLInputElement>(null);

  const refreshVercelStatus = async () => {
    try {
      const res = await fetch('/api/vercel/status');
      const data = await res.json();
      setVercelStatus({
        configured: !!data.configured,
        connected: !!data.connected,
        username: data.user?.username || data.user?.name,
        error: data.error
      });
    } catch {
      setVercelStatus({ configured: false, connected: false });
    }
  };

  const refreshGitHubStatus = async () => {
    try {
      const res = await fetch('/api/github/status');
      const data = await res.json();
      if (data.connected && data.user) {
        setGithubStatus({
          connected: true,
          login: data.user.login,
          avatarUrl: data.user.avatar_url,
          reposCount: (data.user.public_repos || 0) + (data.user.total_private_repos || 0)
        });
      } else {
        setGithubStatus({ connected: false });
      }
    } catch {
      setGithubStatus({ connected: false });
    }
  };

  const loadGitHubReposForModal = async () => {
    setIsGitHubLoading(true);
    setGithubConnectError(null);
    try {
      const res = await fetch('/api/github/repos');
      const data = await res.json();
      if (data.ok && Array.isArray(data.repos)) {
        setGithubReposList(data.repos);
      } else if (data.error) {
        setGithubConnectError(data.error);
      }
    } catch (err: any) {
      setGithubConnectError(err?.message || 'Failed to load repositories.');
    } finally {
      setIsGitHubLoading(false);
    }
  };

  const handleConnectGitHubToken = async (tokenValue: string) => {
    const clean = tokenValue.trim();
    if (!clean) return;
    setIsGitHubLoading(true);
    setGithubConnectError(null);
    try {
      const res = await fetch('/api/github/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: clean })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setGithubConnectError(data.error || 'GitHub authentication failed.');
        return false;
      }
      setGithubTokenInput('');
      await refreshGitHubStatus();
      await loadGitHubReposForModal();
      return true;
    } catch (err: any) {
      setGithubConnectError(err?.message || 'Failed to connect GitHub token.');
      return false;
    } finally {
      setIsGitHubLoading(false);
    }
  };

  const handleDisconnectGitHub = async () => {
    try {
      await fetch('/api/github/config', { method: 'DELETE' });
      setGithubStatus({ connected: false });
      setGithubReposList([]);
    } catch {}
  };

  useEffect(() => {
    refreshGitHubStatus();
    refreshVercelStatus();
    let cancelled = false;
    Promise.all([
      fetch('/api/chat/sessions').then(r => r.json()).catch(() => null),
      syncFirebaseFetchChatSessions().catch(() => []),
      syncFirebaseFetchConversationSnapshot().catch(() => [])
    ])
      .then(([srvRes, fbSessions, fbTurns]) => {
        if (cancelled) return;
        const srvSessions: ChatSession[] =
          srvRes?.ok && Array.isArray(srvRes.sessions) ? srvRes.sessions : [];
        const mergedMap = new Map<string, ChatSession>();
        [...((fbSessions as ChatSession[]) || []), ...srvSessions].forEach(s => {
          if (s?.id && Array.isArray(s.messages)) {
            mergedMap.set(s.id, s);
          }
        });
        const mergedList = Array.from(mergedMap.values()).sort(
          (a, b) => new Date(b.updatedAt || b.createdAt).getTime() - new Date(a.updatedAt || a.createdAt).getTime()
        );
        if (mergedList.length > 0) {
          setSessions(mergedList);
          setActiveSessionId(mergedList[0].id);
        }
        // Hydrate server retentive conversation log from Firestore snapshot if present
        if (Array.isArray(fbTurns) && fbTurns.length > 0) {
          fetch('/api/memory/conversations/sync', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ turns: fbTurns })
          }).catch(() => {});
        }
        sessionsHydratedRef.current = true;
      })
      .catch(() => {
        sessionsHydratedRef.current = true;
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Sync sessions to server & Firestore (no localStorage artifact reliance)
  useEffect(() => {
    if (!sessionsHydratedRef.current) return;
    if (sessionsSyncTimerRef.current) window.clearTimeout(sessionsSyncTimerRef.current);
    sessionsSyncTimerRef.current = window.setTimeout(() => {
      fetch('/api/chat/sessions/sync', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessions })
      }).catch(() => {});
      if (activeSession?.id) {
        syncFirebaseSaveChatSession(activeSession as any).catch(() => {});
      }
    }, 500);
    return () => {
      if (sessionsSyncTimerRef.current) window.clearTimeout(sessionsSyncTimerRef.current);
    };
  }, [sessions, activeSession]);

  // Scroll to bottom on new messages
  useEffect(() => {
    if (isOpen || isFullTab) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [isOpen, isFullTab, messages, isProcessing]);

  // Handle initialPrompt prop if passed
  useEffect(() => {
    if (initialPrompt) {
      setInputQuery(initialPrompt);
    }
  }, [initialPrompt]);

  // Focus rename input when editing starts
  useEffect(() => {
    if (editingSessionId && renameInputRef.current) {
      renameInputRef.current.focus();
      renameInputRef.current.select();
    }
  }, [editingSessionId]);

  // --- SESSION MANAGEMENT HANDLERS (ChatGPT & Claude Style) ---

  const handleCreateNewChat = (specificAgentId?: AgentPersona['id']) => {
    const targetAgentId = specificAgentId || activeAgent.id;
    const agent = CLAUDE_STYLE_AGENTS.find(a => a.id === targetAgentId) || CLAUDE_STYLE_AGENTS[0];
    const newSessionId = 'session_' + Date.now();
    const newSession: ChatSession = {
      id: newSessionId,
      title: 'New Conversation',
      agentId: agent.id,
      messages: [
        {
          id: 'msg_' + Date.now(),
          sender: 'vixora',
          text: agent.welcomeText,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          agentId: agent.id
        }
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    setSessions(prev => [newSession, ...prev]);
    setActiveSessionId(newSessionId);
    setInputQuery('');
    setAttachedImage(null);
    setAttachedFile(null);
    setIsAddMenuOpen(false);
    setIsAgentMenuOpen(false);

    // On mobile, close sidebar after starting chat for full keyboard access
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setIsSidebarOpen(false);
    }
  };

  const handleSwitchSession = (sessionId: string) => {
    setActiveSessionId(sessionId);
    setSelectedPreviewId(null);
    setInputQuery('');
    setAttachedImage(null);
    setAttachedFile(null);
    setIsAddMenuOpen(false);
    setIsAgentMenuOpen(false);

    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setIsSidebarOpen(false);
    }
  };

  const handleDeleteSession = (e: React.MouseEvent, sessionId: string) => {
    e.stopPropagation();
    fetch(`/api/chat/sessions/${encodeURIComponent(sessionId)}`, { method: 'DELETE' }).catch(() => {});
    syncFirebaseDeleteChatSession(sessionId).catch(() => {});
    if (sessions.length <= 1) {
      handleCreateNewChat();
      return;
    }
    const updated = sessions.filter(s => s.id !== sessionId);
    setSessions(updated);
    if (activeSessionId === sessionId) {
      setActiveSessionId(updated[0]?.id || 'session_default');
    }
  };

  const handleStartRename = (e: React.MouseEvent, session: ChatSession) => {
    e.stopPropagation();
    setEditingSessionId(session.id);
    setEditingTitleText(session.title);
  };

  const handleSaveRename = (sessionId: string) => {
    const clean = editingTitleText.trim() || 'Conversation';
    setSessions(prev =>
      prev.map(s => (s.id === sessionId ? { ...s, title: clean, updatedAt: new Date().toISOString() } : s))
    );
    setEditingSessionId(null);
  };

  const handleClearAllSessions = () => {
    const prevIds = sessions.map(s => s.id);
    fetch('/api/chat/sessions', { method: 'DELETE' }).catch(() => {});
    prevIds.forEach(id => syncFirebaseDeleteChatSession(id).catch(() => {}));
    const defaultAgent = CLAUDE_STYLE_AGENTS[0];
    const freshSession: ChatSession = {
      id: 'session_' + Date.now(),
      title: 'New Conversation',
      agentId: defaultAgent.id,
      messages: [
        {
          id: 'msg_welcome',
          sender: 'vixora',
          text: defaultAgent.welcomeText,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          agentId: defaultAgent.id
        }
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    setSessions([freshSession]);
    setActiveSessionId(freshSession.id);
    setConfirmClearAllSessions(false);
  };

  const handleSwitchAgentForCurrentSession = (agentId: AgentPersona['id']) => {
    const agent = CLAUDE_STYLE_AGENTS.find(a => a.id === agentId) || CLAUDE_STYLE_AGENTS[0];
    setSessions(prev =>
      prev.map(s => {
        if (s.id === activeSessionId) {
          const switchNote: ChatMessage = {
            id: `sw_${Date.now()}`,
            sender: 'vixora',
            text: `✨ Switched conversation agent to ${agent.name}. ${agent.tagline}`,
            timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            actionBadge: `Agent: ${agent.name}`,
            agentId: agent.id
          };
          return {
            ...s,
            agentId: agent.id,
            messages: [...s.messages, switchNote],
            updatedAt: new Date().toISOString()
          };
        }
        return s;
      })
    );
    setIsAgentMenuOpen(false);
  };

  // --- CHAT INTERACTION & AI GENERATION ---

  const interruptAi = () => {
    const activeRunId = activeCodingRunIdRef.current;
    activeCodingRunIdRef.current = null;
    if (activeRunId) {
      fetch('/api/coder/agent-stop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ runId: activeRunId }),
        keepalive: true
      }).catch(() => {});
    }

    if (abortControllerRef.current) {
      try {
        abortControllerRef.current.abort();
      } catch (e) {}
      abortControllerRef.current = null;
    }
    setIsProcessing(false);
    const stoppedMsg: ChatMessage = {
      id: `int_${Date.now()}`,
      sender: 'vixora',
      text: '⚡ [Response stopped by creator. Ready for your next instruction!]',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      actionBadge: 'Interrupted by Creator'
    };

    setSessions(prev =>
      prev.map(s => {
        if (s.id !== activeSessionId) return s;
        const hasActiveLoop = s.messages.some(m => m.isThinking && m.agentLoopRun);
        if (hasActiveLoop) {
          return {
            ...s,
            messages: s.messages.map(m =>
              m.isThinking && m.agentLoopRun
                ? {
                    ...m,
                    isThinking: false,
                    text: 'Coding agent run stopped immediately by user.',
                    agentLoopRun: {
                      ...m.agentLoopRun,
                      isRunning: false,
                      aborted: true,
                      currentStatus: 'Stopped by user'
                    }
                  }
                : m
            ),
            updatedAt: new Date().toISOString()
          };
        }
        return {
          ...s,
          messages: [...s.messages.filter(m => !m.isThinking), stoppedMsg],
          updatedAt: new Date().toISOString()
        };
      })
    );
  };

  const handleCopyMessage = (msg: ChatMessage) => {
    try {
      navigator.clipboard.writeText(msg.text);
      setCopiedMsgId(msg.id);
      setTimeout(() => setCopiedMsgId(null), 2500);
    } catch (e) {}
  };

  const handleSendMessage = async (customText?: string) => {
    const textToSend = (customText || inputQuery).trim();
    if (!textToSend && !attachedImage && !attachedFile) return;

    if (isProcessing) {
      if (abortControllerRef.current) {
        try {
          abortControllerRef.current.abort();
        } catch (e) {}
        abortControllerRef.current = null;
      }
      setIsProcessing(false);
    }

    const currentController = new AbortController();
    abortControllerRef.current = currentController;

    let fullPromptText = textToSend;
    let displayUserText = textToSend;

    let connectedViaInlinePat = false;
    // Intercept pasted GitHub PATs cleanly so raw tokens are saved server-side & never stored in chat logs
    const patMatch = textToSend.match(/(?:github_pat_[A-Za-z0-9_]+|ghp_[A-Za-z0-9]+)/);
    if (patMatch) {
      const extractedPat = patMatch[0];
      const connectedOk = Boolean(await handleConnectGitHubToken(extractedPat));
      connectedViaInlinePat = connectedOk;
      const masked = '[GitHub Token Connected Securely]';
      displayUserText = textToSend.replace(extractedPat, masked).trim() || masked;
      fullPromptText = textToSend
        .replace(
          extractedPat,
          connectedOk
            ? 'My GitHub account is now connected via token.'
            : 'I attempted to connect a GitHub token.'
        )
        .trim();
    }

    if (attachedFile) {
      fullPromptText += `\n\n[Attached File Content (${attachedFile.name})]:\n${attachedFile.text.slice(0, 3000)}`;
    }

    const userMsgId = `usr_${Date.now()}`;
    const userMsg: ChatMessage = {
      id: userMsgId,
      sender: 'user',
      text: displayUserText || (attachedImage ? 'Uploaded an image for analysis' : 'Uploaded a file'),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      imageUrl: attachedImage || undefined,
      attachedFile: attachedFile ? { name: attachedFile.name } : undefined
    };

    const thinkingMsgId = `think_${Date.now()}`;
    const thinkingMsg: ChatMessage = {
      id: thinkingMsgId,
      sender: 'vixora',
      text: `${activeAgent.shortName} is thinking & preparing action...`,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      isThinking: true,
      agentId: activeAgent.id
    };

    // Auto-update session title from first user prompt if still default
    let sessionNewTitle = activeSession?.title;
    if (activeSession?.title === 'New Conversation' && displayUserText) {
      sessionNewTitle = displayUserText.slice(0, 35) + (displayUserText.length > 35 ? '...' : '');
    }

    // Update active session with user message + thinking state
    setSessions(prev =>
      prev.map(s => {
        if (s.id === activeSessionId) {
          return {
            ...s,
            title: sessionNewTitle || s.title,
            messages: [...s.messages.filter(m => !m.isThinking), userMsg, thinkingMsg],
            updatedAt: new Date().toISOString()
          };
        }
        return s;
      })
    );

    setInputQuery('');
    setAttachedImage(null);
    setAttachedFile(null);
    setIsAddMenuOpen(false);
    setIsProcessing(true);

    try {
      const skillPlan = resolveSkillPlan(fullPromptText, {
        hasActiveAppPreview: previewProjects.length > 0,
        activeAgentId: activeAgent.id
      });
      const routedIntent = skillPlan.routedIntent;

      // Run autonomous workspace coding loop ONLY for real Vixora self-edit / file inspection requests (never for pure conversation)
      const shouldRunCodingLoop =
        activeAgent.id === 'vixora_coach' &&
        routedIntent.intent !== 'conversational_chat' &&
        (routedIntent.intent === 'workspace_self_edit' ||
          (agentExecutionMode === 'coder' &&
            routedIntent.intent !== 'lovable_fullstack_app' &&
            routedIntent.intent !== 'in_app_mini_app' &&
            routedIntent.intent !== 'video_creation' &&
            routedIntent.intent !== 'teacher_ngozi_video'));

      if (shouldRunCodingLoop) {
        const codingRunId = `run_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        activeCodingRunIdRef.current = codingRunId;

        const initialRunState: CodingAgentRunState = {
          isRunning: true,
          phase: 'planning',
          currentStatus: 'Initializing autonomous coding agent...',
          tasks: [
            { id: 'task_1', label: 'Inspect relevant project files', status: 'in_progress' },
            { id: 'task_2', label: 'Implement requested changes', status: 'pending' },
            { id: 'check_work', label: 'Check the work', status: 'pending' }
          ],
          activities: [],
          modifiedFiles: [],
          checksRun: []
        };

        const patchThinkingRun = (
          updater: (prev: CodingAgentRunState) => CodingAgentRunState,
          overrideMessage?: Partial<ChatMessage>
        ) => {
          setSessions(prev =>
            prev.map(s => {
              if (s.id !== activeSessionId) return s;
              return {
                ...s,
                messages: s.messages.map(m => {
                  if (m.id !== thinkingMsgId) return m;
                  const nextRun = updater(m.agentLoopRun || initialRunState);
                  return {
                    ...m,
                    agentLoopRun: nextRun,
                    ...overrideMessage
                  };
                }),
                updatedAt: new Date().toISOString()
              };
            })
          );
        };

        patchThinkingRun(() => initialRunState, { text: 'Inspecting project and planning...' });

        const historySnapshot = messages
          .filter(m => !m.isThinking && m.text)
          .slice(-6)
          .map(m => ({
            role: (m.sender === 'user' ? 'user' : 'model') as 'user' | 'model',
            text: m.text
          }));

        const sseRes = await fetch('/api/coder/agent-run', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: currentController.signal,
          body: JSON.stringify({
            runId: codingRunId,
            prompt: fullPromptText,
            history: historySnapshot,
            model: codingSettings.model,
            temperature: codingSettings.temperature,
            systemInstruction: codingSettings.systemInstruction
          })
        });

        if (!sseRes.ok || !sseRes.body) {
          const errJson = await sseRes.json().catch(() => ({}));
          throw new Error(errJson.error || `Coding agent stream failed (${sseRes.status})`);
        }

        const reader = sseRes.body.getReader();
        const onClientAbort = () => {
          reader.cancel().catch(() => {});
        };
        currentController.signal.addEventListener('abort', onClientAbort, { once: true });

        const decoder = new TextDecoder();
        let buffer = '';
        let receivedDone = false;

        const handleStreamEvent = (evt: AgentStreamEvent) => {
          if (currentController.signal.aborted) return;
          if (evt.type === 'task_list') {
            patchThinkingRun(prev => ({ ...prev, tasks: evt.tasks }));
          } else if (evt.type === 'status') {
            patchThinkingRun(prev => ({
              ...prev,
              currentStatus: evt.message,
              phase: evt.phase || prev.phase
            }));
          } else if (evt.type === 'tool_call') {
            patchThinkingRun(prev => {
              const existingIdx = prev.activities.findIndex(a => a.id === evt.id);
              const entry = {
                id: evt.id,
                message: evt.detail ? `${evt.summary} (${evt.detail})` : evt.summary,
                timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
                tool: evt.tool,
                state: evt.state
              };
              const nextActivities =
                existingIdx >= 0
                  ? prev.activities.map((a, idx) => (idx === existingIdx ? entry : a))
                  : [...prev.activities, entry];
              return {
                ...prev,
                activities: nextActivities
              };
            });
          } else if (evt.type === 'preview_ready') {
            setPreviewReloadSignal(n => n + 1);
            setIsDevPreviewOpen(true);
            if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
              setIsSidebarOpen(false);
            }
            patchThinkingRun(prev => ({
              ...prev,
              modifiedFiles: evt.modifiedFiles
            }));
          } else if (evt.type === 'done') {
            receivedDone = true;
            activeCodingRunIdRef.current = null;

            const standaloneHtml = evt.modifiedFiles.find(
              f => /\.html?$/i.test(f.path) && f.path !== 'index.html' && !/<script[^>]+src=["'][^"']*\.(tsx?|jsx)["']/i.test(f.content)
            );
            const attachedCodingResult: CodingResultData | undefined = standaloneHtml
              ? {
                  kind: 'build',
                  title: standaloneHtml.path,
                  summary: evt.summary || `Updated ${standaloneHtml.path} preview.`,
                  files: evt.modifiedFiles.map(f => ({ path: f.path, content: f.content, reason: f.reason })),
                  previewHtml: standaloneHtml.content
                }
              : undefined;

            if (evt.modifiedFiles.length > 0 && !evt.aborted) {
              setPreviewReloadSignal(n => n + 1);
            }

            patchThinkingRun(
              prev => ({
                ...prev,
                isRunning: false,
                currentStatus: evt.aborted
                  ? 'Stopped by user'
                  : evt.error
                  ? 'Completed with errors'
                  : 'Complete — reviewed and checked',
                modifiedFiles: evt.modifiedFiles.map(f => ({ path: f.path, reason: f.reason })),
                checksRun: evt.checksRun,
                aborted: evt.aborted,
                error: evt.error
              }),
              {
                isThinking: false,
                text: evt.summary,
                codingResult: attachedCodingResult,
                actionBadge: evt.aborted
                  ? 'Stopped'
                  : evt.modifiedFiles.length > 0
                  ? `Updated ${evt.modifiedFiles.length} file${evt.modifiedFiles.length === 1 ? '' : 's'} (awaiting your commit approval)`
                  : 'Code Inspection Complete'
              }
            );
            if (attachedCodingResult) {
              setSelectedPreviewId(thinkingMsgId);
            }
          }
        };

        try {
          while (!currentController.signal.aborted) {
            const { done, value } = await reader.read();
            if (done || currentController.signal.aborted) break;
            buffer += decoder.decode(value, { stream: true });
            const frames = buffer.split('\n\n');
            buffer = frames.pop() || '';
            for (const frame of frames) {
              if (currentController.signal.aborted) break;
              const dataLines = frame
                .split('\n')
                .filter(line => line.startsWith('data:'))
                .map(line => line.slice(5).trim());
              if (dataLines.length === 0) continue;
              try {
                const parsed = JSON.parse(dataLines.join('\n')) as AgentStreamEvent;
                handleStreamEvent(parsed);
              } catch {
                // ignore malformed SSE chunk
              }
            }
          }
        } finally {
          currentController.signal.removeEventListener('abort', onClientAbort);
          if (activeCodingRunIdRef.current === codingRunId) {
            activeCodingRunIdRef.current = null;
          }
        }

        if (!receivedDone && !currentController.signal.aborted) {
          patchThinkingRun(
            prev => ({ ...prev, isRunning: false, currentStatus: 'Finished' }),
            { isThinking: false, text: 'Coding agent session ended.' }
          );
        }
        return;
      }

      // Fetch relevant structured multi-domain memories, retentive last conversation (chat + voice), MCP servers & custom AI models context
      let recalledMemoryBlock = '';
      let recalledConversationBlock = '';
      let connectedMcpBlock = '';
      let customModelsSummary = '';
      try {
        const [memRes, modRes] = await Promise.all([
          fetch('/api/memory/recall', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: currentController.signal,
            body: JSON.stringify({ query: fullPromptText, limit: 8 })
          }).then(r => r.json()).catch(() => null),
          fetch('/api/models', { signal: currentController.signal }).then(r => r.json()).catch(() => null)
        ]);
        if (memRes?.ok) {
          if (memRes.promptBlock) recalledMemoryBlock = memRes.promptBlock;
          if (memRes.conversationBlock) recalledConversationBlock = memRes.conversationBlock;
          if (memRes.mcpBlock) connectedMcpBlock = memRes.mcpBlock;
        }
        if (modRes?.ok && Array.isArray(modRes.models) && modRes.models.length > 0) {
          customModelsSummary = modRes.models
            .slice(0, 8)
            .map((m: any) => `${m.name} (/${m.slug}, ${m.domain}${m.isPublished ? ', published' : ''})`)
            .join('; ');
        }
      } catch {}

      const sharedRetentiveBlock = `
ACTIVE MULTI-SKILL ORCHESTRATION PLAN (Skills: ${skillPlan.skills.join(', ')} | Intent: "${routedIntent.intent}"):
${skillPlan.guidanceBlock}

RETENTIVE CONVERSATION MEMORY (SHARED ACROSS TEXT CHAT & LIVE VOICE CALLS — NEVER FORGET):
${recalledConversationBlock || 'No previous conversation turns recorded yet.'}
- Use 'recallLastConversation' anytime you need to search earlier chat or live voice call details.

CONNECTED CUSTOM MCP SERVERS:
${connectedMcpBlock || 'No custom MCP servers connected yet.'}
- Use 'manageMcpServers' to connect a custom MCP URL, list servers, discover tools, execute remote MCP tools, or delete a server.

STRUCTURED MEMORY CONTEXT:
${recalledMemoryBlock || 'No structured memories recalled for this query yet.'}

ANDROID MOBILE BRIDGE (CONTROL CONNECTED PHONE):
- You can control the user's paired Android phone using 'controlAndroidDevice' (status, open_setup, vision_analyze, tag_screen, clear_tags, cursor_move, cursor_hide, inspect_screen, get_screen_text, find_elements, tap, tap_coordinates, scroll, swipe, input_text, edit_field [replace/append/clear], press_back, press_home, open_recents, open_app, open_url, chrome_navigate, chrome_get_page, chrome_scroll, chrome_click, chrome_input, request_screen_frame, stop_screen_capture, create_task, list_tasks, pause_task, resume_task, stop_task, delete_task, emergency_stop, resume).
- The native Android app has https://agentvixora.ai.studio built in, supports QR / vixora://pair one-tap auto-connect pairing (zero manual URL typing), an animated orange visual cursor, numbered #tag overlays, Vision screen analysis, and an in-app Agent/Tasks manager.`;

      // Build Specialized Agent System Instructions
      let systemInstruction = '';
      if (activeAgent.id === 'vixora_coach') {
        systemInstruction = `${codingSettings.systemInstruction}

CONVERSATION VS. ACTION RULE (CRITICAL):
- Detected client intent classification: "${routedIntent.intent}" (primary skill: "${skillPlan.primarySkill}").
- When the user is chatting casually, greeting, asking questions, brainstorming, recalling earlier conversations, or asking you to explain how something works ("conversational_chat"), reply conversationally and clearly WITHOUT triggering builds, deployments, or code generation tools unless explicitly asked!
- When the user asks to perform an action, build an app, create a video, synthesize voiceover, design a flyer, connect an MCP server, or manage data/apps, execute the matching tool(s) immediately — chaining multiple skills whenever helpful.

VIXORA ALL-STUDIO CAPABILITIES, LOVABLE FULL-STACK BUILDER, APP REGISTRY, MCP & STRUCTURED MEMORY:
Address the user (${appContext.userFullName || 'Creator'}) clearly. No asterisks (*).
- Retentive Memory & Last Conversation Recall: Use 'recallLastConversation' to retrieve past chats & live voice calls, and 'manageStructuredMemory' to store/recall durable facts, preferences, business/agency rules, or corrections across all domains.
- Custom MCP Server URL Integration: Use 'manageMcpServers' to connect custom MCP servers by URL, discover tools, execute remote MCP tools, or manage servers.
- Lovable-Style Full-Stack App Builder & Cloud Run Hosting: Use 'buildCloudRunApp' whenever the user wants to build, iterate on, or publish a full-stack web app, website, SaaS dashboard, portal, or interactive tool (auto-persisted via server JSON DB at /apps/<slug>/api/_data/items, synced to Unified App Registry & Firestore, and previewable side-by-side).
- Unified App Registry (Cloud Run + Vercel + Mini Apps + External URLs): Use 'manageAppRegistry' to list, register a live Vercel/hosted URL, publish/unpublish, open, or remove any created/hosted app.
- In-App Mini Apps (NO GITHUB): Use 'createInAppMiniApp' or 'manageInAppMiniApps' when asked specifically for a lightweight single-file mini app inside Vixora Studio.
- Custom AI Model Studio: Use 'manageCustomModels' to create, train, publish, list, or run custom AI models.
- Teacher Ngozi's Little Learners Lab: Use 'createTeacherNgoziLessonVideo' for kids educational & phonics videos.
- Autopilot & Manual Video Studio (NO web search research): Use 'configureAndCreateAutopilotVideo', 'editVideoScript', 'changeCaptionStyle', 'directVideoMotionGraphics', and 'changeMusicSettings'.
- Voiceover Studio & Audio TTS: Use 'generateVoiceoverAudio' to synthesize speech and 'changeVoiceoverSettings' to switch voices (Kore, Kore_Ngozi, Aoede, Puck, Charon, Fenrir, Zephyr).
- Flyer Ad Studio, Goodgift Digital Agency & Growth SEO: Use 'generateFlyerImage', 'manageGoodgiftAgency', and 'manageContentGrowth'.
- Explicit GitHub / Vercel Deployments: 'manageGitHubRepositories', 'buildWebsiteOrAppOnGitHub', 'modifyGitHubRepository', 'selfDiagnoseAndUpdateVixora', 'deployToVercel'.
- Paired Browser & Native Android Phone Control: 'controlUserBrowser' (Playwright Chromium / Chrome Companion), 'controlAndroidDevice' (paired Android phone with built-in https://agentvixora.ai.studio & Setup Wizard).
- Navigation: 'navigateToTab' supports studio, chat, browser, ai-models, memory, cloud-run, mini-apps, goodgift-agency, ngozi-lab, videos, scripts, voiceover, bgmusic, growth, flyer-ad, tools, developer, profile, contact.
${sharedRetentiveBlock}

CUSTOM AI MODELS AVAILABLE: ${customModelsSummary || 'None created yet'}
Installed in-app Mini Apps (${appContext.miniApps?.length || 0}): ${appContext.miniApps && appContext.miniApps.length > 0 ? appContext.miniApps.map(m => `${m.name} [${m.id}]`).join(', ') : 'None yet'}.
Registered Hosted Apps (${appContext.registeredApps?.length || 0}): ${appContext.registeredApps && appContext.registeredApps.length > 0 ? appContext.registeredApps.slice(0, 8).map(r => `${r.name} [${r.provider}: ${r.liveUrl}]`).join(', ') : 'None registered yet'}.
Current GitHub status: ${githubStatus.connected || connectedViaInlinePat ? `Connected${githubStatus.login ? ` as @${githubStatus.login}` : ''}` : 'Not connected yet'}.
Current Vercel secret status: ${vercelStatus.connected ? `Ready (@${vercelStatus.username})` : vercelStatus.configured ? 'Secret set (check auth)' : 'VERCEL_TOKEN secret not set yet'}.`;
      } else if (activeAgent.id === 'video_director') {
        systemInstruction = `You are the 'Viral Video Director' agent inside Vixora Studio. Reply conversationally when chatting, and invoke studio tools (configureAndCreateAutopilotVideo, directVideoMotionGraphics, changeCaptionStyle, navigateToTab, recallLastConversation) when asked to execute.${sharedRetentiveBlock}`;
      } else if (activeAgent.id === 'script_master') {
        systemInstruction = `You are the 'Script Master & Copywriter' agent inside Vixora Studio. No asterisks (*). Reply conversationally when discussing ideas, and trigger editVideoScript, generateScript, or recallLastConversation when asked to write into the studio.${sharedRetentiveBlock}`;
      } else if (activeAgent.id === 'growth_strategist') {
        systemInstruction = `You are the 'Growth & SEO Strategist' agent inside Vixora Studio. Invoke manageContentGrowth, manageGoodgiftAgency, or recallLastConversation when requested, or chat clearly without unnecessary tool calls.${sharedRetentiveBlock}`;
      } else {
        systemInstruction = `You are the 'Voice & Audio Architect' agent inside Vixora Studio. Use generateVoiceoverAudio, changeVoiceoverSettings, changeMusicSettings, and recallLastConversation when asked to produce audio, or answer questions conversationally.${sharedRetentiveBlock}`;
      }

      // Format conversation history for Gemini API
      const historyTurns = messages
        .filter(m => !m.isThinking)
        .slice(-10)
        .map(m => ({
          role: m.sender === 'user' ? 'user' : 'model',
          parts: [{ text: m.text }]
        }));

      // Add current user prompt turn
      const currentParts: any[] = [{ text: fullPromptText }];
      if (attachedImage) {
        const base64Data = attachedImage.split(',')[1];
        const mimeMatch = attachedImage.match(/data:([^;]+);base64/);
        const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
        if (base64Data) {
          currentParts.push({
            inlineData: {
              data: base64Data,
              mimeType
            }
          });
        }
      }
      historyTurns.push({ role: 'user', parts: currentParts });

      let responseText = '';
      let actionBadgeText: string | undefined;
      let generatedImageUrl: string | undefined;
      let targetNavTab: string | undefined;
      let createdVideoResult: VideoResultData | undefined;
      let createdCodingResult: CodingResultData | undefined;
      let createdNgoziLesson = false;

      // Real-time Context with Live Stepper Progress Callbacks
      const chatContext: VixoraAppContext = {
        ...appContext,
        interactionSource: 'chat',
        abortSignal: currentController.signal,
        onCodingProgress: (prog) => {
          if (currentController.signal.aborted) return;
          setSessions(prev =>
            prev.map(s => {
              if (s.id === activeSessionId) {
                return {
                  ...s,
                  messages: s.messages.map(m =>
                    m.id === thinkingMsgId
                      ? {
                          ...m,
                          codingProgress: prog,
                          text: `⚙️ Step ${prog.step}/${prog.totalSteps}: ${prog.stepName} — ${prog.detail}`
                        }
                      : m
                  ),
                  updatedAt: new Date().toISOString()
                };
              }
              return s;
            })
          );
        },
        createAutomatedVideoWithAgent: async (opts) => {
          if (!appContext.createAutomatedVideoWithAgent) {
            throw new Error("Automated video engine is not ready.");
          }
          return appContext.createAutomatedVideoWithAgent({
            ...opts,
            signal: opts.signal || currentController.signal,
            onProgress: (prog) => {
              if (currentController.signal.aborted) return;
              setSessions(prev =>
                prev.map(s => {
                  if (s.id === activeSessionId) {
                    return {
                      ...s,
                      messages: s.messages.map(m =>
                        m.id === thinkingMsgId
                          ? {
                              ...m,
                              videoCreationProgress: prog,
                              text: `⚡ Step ${prog.step}/${prog.totalSteps}: ${prog.stepName} — ${prog.detail}`
                            }
                          : m
                      ),
                      updatedAt: new Date().toISOString()
                    };
                  }
                  return s;
                })
              );
            }
          });
        }
      };

      // Execute via backend Gemini generation proxy endpoint
      const agentToolsConfig = [
        {
          functionDeclarations: VIXORA_AGENT_TOOLS.map(t => ({
            name: t.name,
            description: t.description,
            parameters: t.parameters
          }))
        }
      ];

      try {
        const apiRes = await fetch('/api/gemini/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: currentController.signal,
          body: JSON.stringify({
            model: 'gemini-3.1-flash-lite',
            contents: historyTurns,
            config: {
              systemInstruction,
              tools: agentToolsConfig
            }
          })
        });

        const apiData = await apiRes.json();
        if (!apiRes.ok || !apiData.ok) {
          throw new Error(apiData.error || 'Server-side AI chat generation failed');
        }
        const responseTextVal = apiData.text || '';
        const modelContent = apiData.candidates?.[0]?.content;
        const functionCalls =
          modelContent?.parts?.filter((p: any) => p.functionCall).map((p: any) => p.functionCall) || [];

        if (currentController.signal.aborted) return;
        responseText = responseTextVal;

        // Execute all requested function calls and echo back the exact modelContent (with thoughtSignature)
        if (functionCalls.length > 0 && modelContent?.parts?.length) {
          const functionResponseParts: any[] = [];
          const executedSummaries: string[] = [];

          for (const fc of functionCalls) {
            if (currentController.signal.aborted) return;
            const tool = VIXORA_AGENT_TOOLS.find(t => t.name === fc.name);
            if (tool) {
              const toolResult = await tool.execute(fc.args, chatContext);
              if (currentController.signal.aborted) return;
              actionBadgeText = `⚡ ${toolResult.message}`;
              if (toolResult.data?.imageUrl) {
                generatedImageUrl = toolResult.data.imageUrl;
              }
              if (toolResult.data?.videoResult) {
                createdVideoResult = toolResult.data.videoResult;
              }
              if (toolResult.data?.codingResult) {
                createdCodingResult = toolResult.data.codingResult;
              }
              if (fc.name === 'createTeacherNgoziLessonVideo' && toolResult.success) {
                createdNgoziLesson = true;
                targetNavTab = 'ngozi-lab';
              }
              if (fc.name === 'navigateToTab' && fc.args?.tab) {
                targetNavTab = String(fc.args.tab);
              }
              executedSummaries.push(`${fc.name}: ${toolResult.message}`);
              functionResponseParts.push({
                functionResponse: {
                  ...(fc.id ? { id: fc.id } : {}),
                  name: fc.name,
                  response: { result: toolResult.message }
                }
              });
            } else {
              functionResponseParts.push({
                functionResponse: {
                  ...(fc.id ? { id: fc.id } : {}),
                  name: fc.name,
                  response: { error: `Tool "${fc.name}" is not available.` }
                }
              });
            }
          }

          if (functionResponseParts.length > 0 && !currentController.signal.aborted) {
            try {
              const secondPassTurns = [
                ...historyTurns,
                modelContent,
                {
                  role: 'user',
                  parts: functionResponseParts
                }
              ];

              const secondApiRes = await fetch('/api/gemini/generate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: currentController.signal,
                body: JSON.stringify({
                  model: 'gemini-3.1-flash-lite',
                  contents: secondPassTurns,
                  config: {
                    systemInstruction,
                    tools: agentToolsConfig
                  }
                })
              });
              const secondData = await secondApiRes.json();
              if (currentController.signal.aborted) return;
              if (secondApiRes.ok && secondData.text) {
                responseText = secondData.text;
              } else if (!responseText && executedSummaries.length > 0) {
                responseText = `No wahala! ${executedSummaries.join(' | ')}`;
              }
            } catch (err) {
              if (currentController.signal.aborted) return;
              if (!responseText && executedSummaries.length > 0) {
                responseText = `No wahala! ${executedSummaries.join(' | ')}`;
              }
            }
          }
        }
      } catch (firstPassErr: any) {
        if (currentController.signal.aborted) return;
        console.warn('First pass chat model call fallback:', firstPassErr);
        try {
          const fallbackApiRes = await fetch('/api/gemini/generate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: currentController.signal,
            body: JSON.stringify({
              model: 'gemini-4-hydrogen',
              contents: historyTurns,
              config: { systemInstruction }
            })
          });
          const fallbackData = await fallbackApiRes.json();
          if (currentController.signal.aborted) return;
          if (fallbackApiRes.ok && fallbackData.text) {
            responseText = fallbackData.text;
          } else if (fallbackData?.error) {
            responseText = `Notice: ${fallbackData.error}`;
          }
        } catch (secondPassErr) {
          if (currentController.signal.aborted) return;
          console.warn('Second pass fallback warning:', secondPassErr);
        }
      }

      if (currentController.signal.aborted) return;

      // DIRECT AGENT AUTOMATION: Only trigger automatic fallback execution for non-conversational action intents
      if (routedIntent.intent !== 'conversational_chat' && !createdVideoResult && routedIntent.intent === 'video_creation' && chatContext.createAutomatedVideoWithAgent) {
        const topic = extractTopicFromPrompt(fullPromptText);
        const lower = fullPromptText.toLowerCase();
        const ratio = lower.includes('horizontal') || lower.includes('16:9') || lower.includes('landscape')
          ? 'horizontal'
          : lower.includes('square') || lower.includes('1:1')
          ? 'square'
          : 'vertical';
        const duration = lower.includes('15s') || lower.includes('15 sec')
          ? '15s'
          : lower.includes('60s') || lower.includes('60 sec') || lower.includes('1 min')
          ? '60s'
          : '30s';

        try {
          const videoRes = await chatContext.createAutomatedVideoWithAgent({
            topic,
            aspectRatio: ratio,
            duration,
            signal: currentController.signal
          });
          if (currentController.signal.aborted) return;
          createdVideoResult = videoRes;
          actionBadgeText = `🎬 Compiled Video Ready: ${topic}`;
          responseText = `Your compiled video for "${topic}" is packaged and ready to watch right here!\n\n1. System & Pipeline Summary: Assembled ${videoRes.scenes.length} synchronized HD scenes, burned timed captions, and mixed ${videoRes.voiceName || 'Kore'} narration into a single playable MP4.\n2. Interactive Studio Controls: Use Export Video to render a 1080p downloadable master, Download for instant local saving, or Edit in Studio to fine-tune scenes in the timeline.`;
        } catch (agentErr: any) {
          if (currentController.signal.aborted) return;
          console.warn("Direct agent video generation error:", agentErr);
        }
      }

      // DIRECT TEACHER NGOZI VIDEO LAB AUTOMATION
      if (routedIntent.intent !== 'conversational_chat' && !createdNgoziLesson && !createdVideoResult && routedIntent.intent === 'teacher_ngozi_video') {
        const ngoziTool = VIXORA_AGENT_TOOLS.find(t => t.name === 'createTeacherNgoziLessonVideo');
        if (ngoziTool) {
          try {
            const toolResult = await ngoziTool.execute({ topicOrScript: fullPromptText }, chatContext);
            if (currentController.signal.aborted) return;
            if (toolResult.success) {
              createdNgoziLesson = true;
              targetNavTab = 'ngozi-lab';
              actionBadgeText = `⚡ ${toolResult.message}`;
              if (!responseText || responseText.trim().length < 20) {
                responseText = toolResult.message;
              }
            }
          } catch (ngoziErr: any) {
            if (currentController.signal.aborted) return;
            console.warn('Direct Teacher Ngozi lesson build error:', ngoziErr);
          }
        }
      }

      // DIRECT LOVABLE-STYLE FULL-STACK CLOUD RUN APP AUTOMATION
      if (routedIntent.intent !== 'conversational_chat' && !createdCodingResult && !createdVideoResult && !createdNgoziLesson && routedIntent.intent === 'lovable_fullstack_app') {
        const cloudRunTool = VIXORA_AGENT_TOOLS.find(t => t.name === 'buildCloudRunApp');
        if (cloudRunTool) {
          try {
            const activePreview = selectedPreviewId
              ? previewProjects.find(p => p.id === selectedPreviewId)
              : previewProjects[previewProjects.length - 1];
            const existingSlugMatch = (activePreview?.result?.liveUrl || '').match(/\/apps\/([a-z0-9-]+)/i);
            const toolResult = await cloudRunTool.execute(
              {
                prompt: fullPromptText,
                appIdOrSlug: existingSlugMatch?.[1],
                publish: true
              },
              chatContext
            );
            if (currentController.signal.aborted) return;
            if (toolResult.success && toolResult.data?.codingResult) {
              createdCodingResult = toolResult.data.codingResult;
              actionBadgeText = `⚡ ${toolResult.message}`;
              if (!responseText || responseText.trim().length < 20) {
                responseText = toolResult.message;
              }
            }
          } catch (crErr: any) {
            if (currentController.signal.aborted) return;
            console.warn('Direct Cloud Run app build error:', crErr);
          }
        }
      }

      // DIRECT IN-APP MINI APP AUTOMATION: Guarantee in-app mini app creation when requested cleanly
      if (routedIntent.intent !== 'conversational_chat' && !createdCodingResult && !createdVideoResult && !createdNgoziLesson && routedIntent.intent === 'in_app_mini_app') {
        const miniAppTool = VIXORA_AGENT_TOOLS.find(t => t.name === 'createInAppMiniApp');
        if (miniAppTool) {
          try {
            const toolResult = await miniAppTool.execute({ prompt: fullPromptText }, chatContext);
            if (currentController.signal.aborted) return;
            if (toolResult.success && toolResult.data?.codingResult) {
              createdCodingResult = toolResult.data.codingResult;
              actionBadgeText = `⚡ ${toolResult.message}`;
              if (!responseText || responseText.trim().length < 20) {
                responseText = `I built and installed "${toolResult.data.codingResult.title}" right inside your Vixora Mini Apps Studio (no GitHub used). You can try it directly below or click Open Mini App to launch it full-screen inside Vixora.`;
              }
            }
          } catch (miniErr: any) {
            if (currentController.signal.aborted) return;
            console.warn("Direct mini app creation error:", miniErr);
          }
        }
      }

      // Smart fallback intent resolution if empty
      if (!responseText) {
        const lower = fullPromptText.toLowerCase();
        if (lower.includes('profile') || lower.includes('key') || lower.includes('setting')) {
          appContext.setActiveTab('profile');
          targetNavTab = 'profile';
          actionBadgeText = '⚡ Navigated to Profile & API Key Settings';
          responseText = "I've opened your Profile settings where you can manage your Gemini and Fish.Audio API keys.";
        } else if (lower.includes('video') || lower.includes('autopilot') || lower.includes('generate')) {
          appContext.setActiveTab('autopilot');
          targetNavTab = 'autopilot';
          actionBadgeText = '⚡ Navigated to AI Autopilot Studio';
          responseText = "No wahala! I have switched you directly to the AI Autopilot Studio so we can cook your video.";
        } else if (lower.includes('script')) {
          appContext.setActiveTab('scripts');
          targetNavTab = 'scripts';
          actionBadgeText = '⚡ Navigated to Script Writer';
          responseText = "I've brought you right to the Script Writer studio! Enter your topic to draft a viral video script.";
        } else if (lower.includes('voice') || lower.includes('speech')) {
          appContext.setActiveTab('voiceover');
          targetNavTab = 'voiceover';
          actionBadgeText = '⚡ Navigated to Voice Studio';
          responseText = "Switched to AI Voice Studio! You can choose Kore, Ngozi, Chidinma, or any preferred narrator voice.";
        } else {
          responseText = `I hear you crystal clear! As your ${activeAgent.name}, I am ready to craft your next viral video, script, or growth strategy.`;
        }
      }

      const agentMsg: ChatMessage = {
        id: `vix_${Date.now()}`,
        sender: 'vixora',
        text: responseText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        actionBadge: actionBadgeText,
        imageUrl: generatedImageUrl,
        navigatedTab: targetNavTab,
        agentId: activeAgent.id,
        videoResult: createdVideoResult,
        codingResult: createdCodingResult
      };

      setSessions(prev =>
        prev.map(s => {
          if (s.id === activeSessionId) {
            return {
              ...s,
              messages: s.messages.filter(m => m.id !== thinkingMsgId).concat(agentMsg),
              updatedAt: new Date().toISOString()
            };
          }
          return s;
        })
      );

      if (
        createdCodingResult &&
        (createdCodingResult.previewHtml ||
          (createdCodingResult.files && createdCodingResult.files.length > 0) ||
          createdCodingResult.liveUrl ||
          createdCodingResult.pagesUrl)
      ) {
        setSelectedPreviewId(agentMsg.id);
        setIsDevPreviewOpen(true);
        if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
          setIsSidebarOpen(false);
        }
      }

      // Persist both user and assistant turns into shared retentive conversation memory (server + Firestore) for Live Voice recall
      const activeTitle = activeSession?.title || 'Text Chat';
      Promise.all([
        fetch('/api/memory/conversations/record', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            channel: 'chat',
            role: 'user',
            text: fullPromptText,
            sessionId: activeSessionId,
            sessionTitle: activeTitle,
            agentId: activeAgent.id
          })
        }).catch(() => null),
        fetch('/api/memory/conversations/record', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            channel: 'chat',
            role: 'model',
            text: responseText,
            sessionId: activeSessionId,
            sessionTitle: activeTitle,
            agentId: activeAgent.id
          })
        }).then(r => (r && r.ok ? r.json() : null)).catch(() => null)
      ])
        .then(([, modelRes]) => {
          if (modelRes?.ok && Array.isArray(modelRes.snapshot?.lastTurns)) {
            syncFirebaseSaveConversationSnapshot(modelRes.snapshot.lastTurns).catch(() => {});
          }
        })
        .catch(() => {});

      // Non-blocking autonomous learning pass across all domains
      const autoLearnEnabled = (() => {
        try {
          const val = localStorage.getItem('vixora_autolearn_enabled_v1');
          return val === null ? true : val === 'true';
        } catch {
          return true;
        }
      })();
      if (autoLearnEnabled && fullPromptText.length >= 8) {
        fetch('/api/memory/auto-learn', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            userMessage: fullPromptText,
            assistantReply: responseText.slice(0, 600),
            channel: 'chat',
            contextSummary: `Agent: ${activeAgent.name}`
          })
        })
          .then(r => r.json())
          .then(d => {
            if (d?.ok && Array.isArray(d.learned) && d.learned.length > 0) {
              appContext.onMemoryUpdated?.();
            }
          })
          .catch(() => {});
      }
    } catch (err: any) {
      if (currentController.signal.aborted) return;
      console.error('Chat generation error:', err);
      const errMessage = String(err?.message || 'I encountered a transient connection hiccup. Please ask again or check your internet connection.');
      const isCodingLoopActive =
        activeAgent.id === 'vixora_coach' &&
        (agentExecutionMode === 'coder' || isWorkspaceCodingIntent(fullPromptText));

      if (isCodingLoopActive) {
        setSessions(prev =>
          prev.map(s => {
            if (s.id !== activeSessionId) return s;
            const hasLoopMsg = s.messages.some(m => m.id === thinkingMsgId && m.agentLoopRun);
            if (!hasLoopMsg) return s;
            return {
              ...s,
              messages: s.messages.map(m =>
                m.id === thinkingMsgId && m.agentLoopRun
                  ? {
                      ...m,
                      isThinking: false,
                      text: `Coding agent failed: ${errMessage}`,
                      actionBadge: 'Coding Loop Error',
                      agentLoopRun: {
                        ...m.agentLoopRun,
                        isRunning: false,
                        error: errMessage,
                        currentStatus: 'Run failed'
                      }
                    }
                  : m
              ),
              updatedAt: new Date().toISOString()
            };
          })
        );
      } else {
        const errorMsg: ChatMessage = {
          id: `err_${Date.now()}`,
          sender: 'vixora',
          text: errMessage,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          actionBadge: "Connection Alert",
          agentId: activeAgent.id
        };
        setSessions(prev =>
          prev.map(s => {
            if (s.id === activeSessionId) {
              return {
                ...s,
                messages: s.messages.filter(m => m.id !== thinkingMsgId).concat(errorMsg),
                updatedAt: new Date().toISOString()
              };
            }
            return s;
          })
        );
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = evt => {
      setAttachedImage(evt.target?.result as string);
      setIsAddMenuOpen(false);
    };
    reader.readAsDataURL(file);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = evt => {
      setAttachedFile({ name: file.name, text: evt.target?.result as string });
      setIsAddMenuOpen(false);
    };
    reader.readAsText(file);
  };

  if (!isOpen && !isFullTab) return null;

  // Filtered session list for search
  const filteredSessions = sessions.filter(s =>
    sidebarSearchQuery ? s.title.toLowerCase().includes(sidebarSearchQuery.toLowerCase()) : true
  );

  return (
    <div
      className={
        isFullTab
          ? "w-full h-full flex flex-col relative animate-fade-in"
          : "fixed inset-0 z-[250] bg-slate-950/75 backdrop-blur-md flex justify-end animate-fade-in"
      }
      onClick={isFullTab ? undefined : onClose}
    >
      {/* OUTER WORKSPACE WRAPPER */}
      <div
        className={
          isFullTab
            ? `w-full h-full flex flex-row rounded-3xl border shadow-2xl relative overflow-hidden ${
                themeMode === 'light'
                  ? 'bg-slate-50 border-slate-200 text-slate-900'
                  : 'bg-slate-900 border-white/10 text-white'
              }`
            : `w-full max-w-5xl h-full flex flex-row shadow-2xl border-l transition-all duration-300 relative overflow-hidden ${
                themeMode === 'light'
                  ? 'bg-slate-50 border-slate-200 text-slate-900'
                  : 'bg-slate-900 border-white/10 text-white'
              }`
        }
        onClick={e => e.stopPropagation()}
      >
        {/* ================================================================= */}
        {/* 1. LEFT-SIDE NAVIGATION SIDEBAR (ChatGPT & Claude Agent Style)    */}
        {/* ================================================================= */}
        <aside
          className={`h-full flex flex-col border-r transition-all duration-300 z-30 shrink-0 ${
            themeMode === 'light'
              ? 'bg-white border-slate-200/90 text-slate-900'
              : 'bg-slate-950 border-white/10 text-white'
          } ${
            isSidebarOpen
              ? 'w-72 sm:w-80 fixed lg:relative inset-y-0 left-0 shadow-2xl lg:shadow-none'
              : 'w-0 -translate-x-full lg:translate-x-0 lg:w-0 overflow-hidden border-none'
          }`}
        >
          {/* SIDEBAR HEADER: APP BRAND & NEW CHAT ACTION */}
          <div className="p-3.5 border-b border-slate-200 dark:border-white/10 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-orange-500 to-amber-400 p-0.5 flex items-center justify-center shadow-md">
                  <div className="w-full h-full bg-slate-950 rounded-[6px] flex items-center justify-center">
                    <i className="fa-solid fa-comments text-ggd-orange text-xs"></i>
                  </div>
                </div>
                <div className="leading-tight">
                  <span className="text-xs font-black uppercase tracking-tight text-ggd-orange">Vixora AI</span>
                  <span className="text-[9px] font-bold text-slate-400 ml-1">Agents</span>
                </div>
              </div>

              {/* Close sidebar button on mobile */}
              <button
                type="button"
                onClick={() => setIsSidebarOpen(false)}
                className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/5 transition-colors"
                title="Collapse sidebar"
              >
                <i className="fa-solid fa-chevron-left text-xs"></i>
              </button>
            </div>

            {/* CHATGPT / CLAUDE STYLE: + NEW CHAT BUTTON */}
            <button
              type="button"
              onClick={() => handleCreateNewChat()}
              className="w-full py-2.5 px-3.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-500 hover:from-orange-400 hover:to-amber-400 text-white text-xs font-black uppercase tracking-wider flex items-center justify-between shadow-lg active:scale-98 transition-all cursor-pointer group"
            >
              <div className="flex items-center gap-2">
                <div className="w-5 h-5 rounded-lg bg-white/20 flex items-center justify-center text-xs">
                  <i className="fa-solid fa-plus text-[11px]"></i>
                </div>
                <span>New Chat</span>
              </div>
              <span className="text-[9px] px-1.5 py-0.5 rounded bg-black/20 text-white/90 font-mono font-bold">
                +Thread
              </span>
            </button>

            {/* SEARCH CHATS INPUT */}
            <div className="relative">
              <input
                type="text"
                value={sidebarSearchQuery}
                onChange={e => setSidebarSearchQuery(e.target.value)}
                placeholder="Search conversations..."
                className={`w-full py-1.5 pl-8 pr-7 text-[11px] rounded-xl border outline-none font-medium transition-colors ${
                  themeMode === 'light'
                    ? 'bg-slate-100 border-slate-200 text-slate-800 placeholder-slate-400 focus:bg-white focus:border-orange-400'
                    : 'bg-white/5 border-white/10 text-white placeholder-slate-500 focus:bg-slate-900 focus:border-orange-500'
                }`}
              />
              <i className="fa-solid fa-magnifying-glass text-[10px] text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2"></i>
              {sidebarSearchQuery && (
                <button
                  type="button"
                  onClick={() => setSidebarSearchQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-[10px]"
                >
                  <i className="fa-solid fa-xmark"></i>
                </button>
              )}
            </div>
          </div>

          {/* CLAUDE STYLE AGENT PERSONA SELECTOR */}
          <div className="p-2 border-b border-slate-200 dark:border-white/10">
            <div className="flex items-center justify-between px-2 py-1 text-[9px] font-black uppercase tracking-wider text-slate-400">
              <span>Choose Agent</span>
              <span className="text-ggd-orange">5 Personas</span>
            </div>
            <div className="grid grid-cols-5 gap-1 pt-1">
              {CLAUDE_STYLE_AGENTS.map(agent => {
                const isSelected = activeAgent.id === agent.id;
                return (
                  <button
                    key={agent.id}
                    type="button"
                    onClick={() => {
                      if (activeSession?.messages.length <= 1) {
                        handleSwitchAgentForCurrentSession(agent.id);
                      } else {
                        handleCreateNewChat(agent.id);
                      }
                    }}
                    title={`${agent.name} - ${agent.title}`}
                    className={`py-1.5 px-1 rounded-xl flex flex-col items-center justify-center gap-1 transition-all text-center border cursor-pointer ${
                      isSelected
                        ? 'bg-gradient-to-br from-orange-500/20 to-amber-500/20 border-orange-500 text-orange-400 shadow-md scale-102'
                        : themeMode === 'light'
                        ? 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-600'
                        : 'bg-white/5 hover:bg-white/10 border-white/5 text-slate-400 hover:text-white'
                    }`}
                  >
                    <i className={`fa-solid ${agent.icon} text-xs`}></i>
                    <span className="text-[7.5px] font-black uppercase truncate max-w-full">
                      {agent.shortName}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* CHAT THREADS LIST (Grouped & Scrollable) */}
          <div className="flex-1 overflow-y-auto p-2 space-y-1 scrollbar-none">
            <div className="px-2 py-1 text-[9px] font-black uppercase tracking-wider text-slate-400 flex items-center justify-between">
              <span>Recent Chats</span>
              <span>{filteredSessions.length}</span>
            </div>

            {filteredSessions.length === 0 ? (
              <div className="p-4 text-center text-slate-400 text-xs font-medium">
                <i className="fa-regular fa-comment-dots text-lg mb-1 block opacity-50"></i>
                <p className="text-[10px]">No conversations found</p>
              </div>
            ) : (
              filteredSessions.map(session => {
                const isActive = session.id === activeSessionId;
                const sessionAgent =
                  CLAUDE_STYLE_AGENTS.find(a => a.id === session.agentId) || CLAUDE_STYLE_AGENTS[0];
                const isRenaming = editingSessionId === session.id;

                return (
                  <div
                    key={session.id}
                    onClick={() => handleSwitchSession(session.id)}
                    className={`group relative p-2.5 rounded-xl border flex items-center justify-between gap-2 transition-all cursor-pointer ${
                      isActive
                        ? themeMode === 'light'
                          ? 'bg-orange-500/10 border-orange-400 text-slate-900 shadow-sm font-semibold'
                          : 'bg-orange-500/15 border-orange-500/60 text-white shadow-md font-semibold'
                        : themeMode === 'light'
                        ? 'bg-slate-50/70 hover:bg-slate-100 border-slate-200/80 text-slate-700'
                        : 'bg-white/[0.02] hover:bg-white/5 border-white/5 text-slate-300 hover:text-white'
                    }`}
                  >
                    {/* Left: Agent Icon + Title */}
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <div
                        className={`w-6 h-6 rounded-lg flex items-center justify-center text-[10px] shrink-0 ${
                          isActive
                            ? 'bg-orange-500 text-white'
                            : themeMode === 'light'
                            ? 'bg-slate-200 text-slate-600'
                            : 'bg-white/10 text-slate-400'
                        }`}
                      >
                        <i className={`fa-solid ${sessionAgent.icon}`}></i>
                      </div>

                      {isRenaming ? (
                        <input
                          ref={renameInputRef}
                          type="text"
                          value={editingTitleText}
                          onChange={e => setEditingTitleText(e.target.value)}
                          onKeyDown={e => {
                            if (e.key === 'Enter') handleSaveRename(session.id);
                            if (e.key === 'Escape') setEditingSessionId(null);
                          }}
                          onBlur={() => handleSaveRename(session.id)}
                          onClick={e => e.stopPropagation()}
                          className="w-full text-xs bg-transparent border-b border-orange-400 outline-none text-white py-0.5"
                        />
                      ) : (
                        <div className="min-w-0 flex-1">
                          <p className="text-xs truncate tracking-tight">{session.title}</p>
                          <p className="text-[8.5px] text-slate-400 truncate flex items-center gap-1">
                            <span>{sessionAgent.shortName}</span>
                            <span>·</span>
                            <span>{session.messages.length} msgs</span>
                          </p>
                        </div>
                      )}
                    </div>

                    {/* Right: Hover Action Icons (Rename & Delete) */}
                    <div
                      className={`flex items-center gap-1 shrink-0 ${
                        isActive ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                      } transition-opacity`}
                    >
                      <button
                        type="button"
                        onClick={e => handleStartRename(e, session)}
                        className="w-6 h-6 rounded-lg flex items-center justify-center text-slate-400 hover:text-orange-400 hover:bg-orange-500/10 transition-colors"
                        title="Rename conversation"
                      >
                        <i className="fa-solid fa-pen text-[10px]"></i>
                      </button>
                      <button
                        type="button"
                        onClick={e => handleDeleteSession(e, session.id)}
                        className="w-6 h-6 rounded-lg flex items-center justify-center text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                        title="Delete conversation"
                      >
                        <i className="fa-solid fa-trash-can text-[10px]"></i>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* SIDEBAR FOOTER: LIVE VOICE & CLEAR ACTIONS */}
          <div className="p-3 border-t border-slate-200 dark:border-white/10 space-y-2 bg-slate-950/40">
            {onStartLiveAssistant && (
              <button
                type="button"
                onClick={() => {
                  if (!isFullTab) onClose();
                  onStartLiveAssistant();
                }}
                className="w-full py-2 px-3 rounded-xl bg-purple-600/20 hover:bg-purple-600/30 text-purple-300 border border-purple-500/30 text-[10px] font-black uppercase tracking-wider flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <i className="fa-solid fa-phone text-xs animate-pulse text-purple-400"></i>
                <span>Live Voice Call</span>
              </button>
            )}

            <div className="flex items-center justify-between text-[9px] text-slate-500 pt-1">
              <span>{sessions.length} Threads Total</span>
              {confirmClearAllSessions ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleClearAllSessions}
                    className="text-red-400 font-bold hover:text-red-300 cursor-pointer"
                  >
                    Confirm Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearAllSessions(false)}
                    className="text-slate-400 hover:text-white cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClearAllSessions(true)}
                  className="hover:text-red-400 transition-colors cursor-pointer"
                >
                  Clear All
                </button>
              )}
            </div>
          </div>
        </aside>

        {/* Mobile Sidebar Backdrop Overlay */}
        {isSidebarOpen && (
          <div
            className="lg:hidden fixed inset-0 z-20 bg-slate-950/70 backdrop-blur-sm"
            onClick={() => setIsSidebarOpen(false)}
          />
        )}

        {/* ================================================================= */}
        {/* 2. MAIN CHAT AREA (Right of Left-Side Navigation)                 */}
        {/* ================================================================= */}
        <main
          className={`h-full flex flex-col min-w-0 relative overflow-hidden transition-all duration-200 ${
            isDevPreviewOpen
              ? 'w-full lg:w-[40%] lg:min-w-[350px] lg:max-w-[520px] shrink-0'
              : 'flex-1'
          }`}
        >
          {/* MAIN CHAT TOP HEADER */}
          <header
            className={`p-3 sm:p-4 border-b flex items-center justify-between gap-3 shrink-0 ${
              themeMode === 'light' ? 'bg-white border-slate-200' : 'bg-slate-950/80 border-white/10'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              {/* SIDEBAR TOGGLE BUTTON (Like ChatGPT & Claude) */}
              <button
                type="button"
                onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                className={`p-2 rounded-xl border text-xs transition-all active:scale-95 cursor-pointer flex items-center justify-center ${
                  isSidebarOpen
                    ? 'bg-orange-500/10 border-orange-400/40 text-orange-400'
                    : themeMode === 'light'
                    ? 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
                    : 'bg-white/5 hover:bg-white/10 border-white/10 text-white'
                }`}
                title={isSidebarOpen ? 'Collapse chat sidebar' : 'Open chat sidebar'}
              >
                <i className="fa-solid fa-table-columns text-sm"></i>
              </button>

              {/* ACTIVE AGENT AVATAR & IDENTITY */}
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl overflow-hidden border border-orange-500/50 p-0.5 shadow-md bg-slate-900 shrink-0 relative">
                  {activeAgent.id === 'vixora_coach' ? (
                    <img
                      src={vixoraAgentAvatar}
                      alt="Vixora AI"
                      className="w-full h-full object-cover rounded-lg"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div
                      className={`w-full h-full rounded-lg bg-gradient-to-tr ${activeAgent.gradient} flex items-center justify-center text-white text-xs`}
                    >
                      <i className={`fa-solid ${activeAgent.icon}`}></i>
                    </div>
                  )}
                  <span className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 border-2 border-slate-900 rounded-full"></span>
                </div>

                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h3 className="text-xs sm:text-sm font-black uppercase tracking-tight truncate">
                      {activeAgent.name}
                    </h3>
                    <span className="px-1.5 py-0.2 rounded-full text-[7.5px] font-black uppercase bg-orange-500/15 border border-orange-500/30 text-orange-400 shrink-0">
                      {activeAgent.badge}
                    </span>
                  </div>
                  <p className="text-[9px] text-slate-400 truncate max-w-[200px] sm:max-w-md font-medium">
                    {activeSession?.title || activeAgent.tagline}
                  </p>
                </div>
              </div>
            </div>

            {/* HEADER RIGHT ACTIONS */}
            <div className="flex items-center gap-1.5 shrink-0">
              {/* Coding Agent Settings Button */}
              <button
                type="button"
                onClick={() => setIsCodingSettingsOpen(true)}
                className={`py-1.5 px-2.5 rounded-xl border text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  themeMode === 'light'
                    ? 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-800'
                    : 'bg-white/5 hover:bg-white/10 border-white/15 text-slate-200'
                }`}
                title="Coding Agent Model, Temperature & System Instruction Settings"
              >
                <i className="fa-solid fa-sliders text-[10px]"></i>
                <span className="hidden sm:inline">Settings</span>
              </button>

              {/* Lovable-Style Full Developer Preview Toggle */}
              <button
                type="button"
                onClick={() => {
                  const nextOpen = !isDevPreviewOpen;
                  setIsDevPreviewOpen(nextOpen);
                  if (!nextOpen) {
                    setIsDevPreviewFullscreen(false);
                  } else if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
                    setIsSidebarOpen(false);
                  }
                }}
                className={`py-1.5 px-2.5 rounded-xl border text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  isDevPreviewOpen
                    ? 'bg-orange-500 border-orange-500 text-white shadow-md'
                    : themeMode === 'light'
                    ? 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-800'
                    : 'bg-white/5 hover:bg-white/10 border-white/15 text-slate-200'
                }`}
                title="Toggle Full Developer Preview Workbench"
              >
                <i className="fa-solid fa-window-maximize text-[10px]"></i>
                <span>Preview{previewProjects.length > 0 ? ` (${previewProjects.length})` : ''}</span>
              </button>

              {/* GitHub Coding Agent Connection Pill */}
              <button
                type="button"
                onClick={() => {
                  setIsGitHubModalOpen(true);
                  if (githubStatus.connected) loadGitHubReposForModal();
                }}
                className={`py-1.5 px-2.5 rounded-xl border text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  githubStatus.connected
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400 hover:bg-emerald-500/25'
                    : 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300 hover:bg-cyan-500/25'
                }`}
                title="GitHub Coding Agent & Repositories"
              >
                <i className="fa-brands fa-github text-xs"></i>
                <span className="hidden sm:inline">
                  {githubStatus.connected ? `@${githubStatus.login}` : 'Connect GitHub'}
                </span>
              </button>

              {/* Agent Quick Switcher Dropdown Button */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setIsAgentMenuOpen(!isAgentMenuOpen)}
                  className={`py-1.5 px-2.5 rounded-xl border text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer ${
                    isAgentMenuOpen
                      ? 'bg-orange-500 text-white border-orange-500'
                      : themeMode === 'light'
                      ? 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-800'
                      : 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-300'
                  }`}
                  title="Switch Claude / Vixora Agent"
                >
                  <i className={`fa-solid ${activeAgent.icon}`}></i>
                  <span className="hidden sm:inline">Agent: {activeAgent.shortName}</span>
                  <i className="fa-solid fa-chevron-down text-[8px]"></i>
                </button>

                {/* Agent Dropdown Menu */}
                {isAgentMenuOpen && (
                  <div
                    className={`absolute right-0 top-full mt-2 w-64 rounded-2xl border shadow-2xl p-2 z-40 space-y-1 backdrop-blur-xl animate-rise ${
                      themeMode === 'light'
                        ? 'bg-white border-slate-200 text-slate-900'
                        : 'bg-slate-900 border-white/15 text-white'
                    }`}
                  >
                    <p className="text-[9px] font-black uppercase text-slate-400 px-2 py-1">
                      Switch Claude AI Agent
                    </p>
                    {CLAUDE_STYLE_AGENTS.map(agent => (
                      <button
                        key={agent.id}
                        type="button"
                        onClick={() => handleSwitchAgentForCurrentSession(agent.id)}
                        className={`w-full p-2 rounded-xl text-left flex items-start gap-2.5 transition-all cursor-pointer ${
                          activeAgent.id === agent.id
                            ? 'bg-orange-500/15 border border-orange-500/40 text-orange-400'
                            : themeMode === 'light'
                            ? 'hover:bg-slate-100 text-slate-700'
                            : 'hover:bg-white/5 text-slate-300'
                        }`}
                      >
                        <div
                          className={`w-6 h-6 rounded-lg bg-gradient-to-tr ${agent.gradient} text-white flex items-center justify-center text-[10px] shrink-0 mt-0.5`}
                        >
                          <i className={`fa-solid ${agent.icon}`}></i>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[11px] font-black uppercase">{agent.name}</p>
                          <p className="text-[8.5px] text-slate-400 line-clamp-1">{agent.tagline}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Start New Chat quick button */}
              <button
                type="button"
                onClick={() => handleCreateNewChat()}
                className={`p-2 rounded-xl border text-xs transition-all active:scale-95 cursor-pointer ${
                  themeMode === 'light'
                    ? 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
                    : 'bg-white/5 hover:bg-white/10 border-white/10 text-white'
                }`}
                title="Start a new chat thread"
              >
                <i className="fa-solid fa-pen-to-square"></i>
              </button>

              {/* Close Drawer button if not in full tab */}
              {!isFullTab && (
                <button
                  type="button"
                  onClick={onClose}
                  className={`w-8 h-8 rounded-xl flex items-center justify-center border transition-all cursor-pointer ${
                    themeMode === 'light'
                      ? 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
                      : 'bg-white/5 hover:bg-white/10 border-white/10 text-white'
                  }`}
                  title="Close chat modal"
                >
                  <i className="fa-solid fa-xmark text-xs"></i>
                </button>
              )}
            </div>
          </header>

          {/* CHAT MESSAGES SCROLL AREA */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 scrollbar-none">
            {/* EMPTY STATE / SUGGESTED STARTERS (When starting a new conversation) */}
            {messages.length <= 1 && (
              <div className="max-w-2xl mx-auto py-6 space-y-6 animate-fade-in text-center">
                {/* Agent Hero Banner */}
                <div className="space-y-3">
                  <div
                    className={`w-16 h-16 rounded-3xl mx-auto p-1 bg-gradient-to-tr ${activeAgent.gradient} shadow-xl flex items-center justify-center text-white`}
                  >
                    {activeAgent.id === 'vixora_coach' ? (
                      <img
                        src={vixoraAgentAvatar}
                        alt="Vixora"
                        className="w-full h-full object-cover rounded-[20px]"
                      />
                    ) : (
                      <i className={`fa-solid ${activeAgent.icon} text-2xl`}></i>
                    )}
                  </div>
                  <div>
                    <h2 className="text-lg sm:text-xl font-black uppercase tracking-tight">
                      {activeAgent.name}
                    </h2>
                    <p className="text-xs text-ggd-orange font-bold uppercase tracking-wider">
                      {activeAgent.title}
                    </p>
                    <p
                      className={`text-xs mt-1.5 max-w-md mx-auto leading-relaxed ${
                        themeMode === 'light' ? 'text-slate-600' : 'text-slate-400'
                      }`}
                    >
                      {activeAgent.tagline}
                    </p>
                  </div>
                </div>

                {/* Quick Starter Prompt Cards (ChatGPT / Claude style) */}
                <div className="space-y-2 text-left">
                  <p className="text-[10px] font-black uppercase tracking-wider text-slate-400 text-center">
                    Suggested Creator Prompts
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {activeAgent.suggestedPrompts.map((starter, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleSendMessage(starter.prompt)}
                        className={`p-3.5 rounded-2xl border text-left flex items-start gap-3 transition-all hover:scale-[1.01] active:scale-98 cursor-pointer shadow-sm group ${
                          themeMode === 'light'
                            ? 'bg-white hover:bg-orange-50/50 border-slate-200 hover:border-orange-300'
                            : 'bg-white/[0.03] hover:bg-orange-500/10 border-white/10 hover:border-orange-500/40'
                        }`}
                      >
                        <div
                          className={`w-8 h-8 rounded-xl bg-orange-500/15 text-orange-400 flex items-center justify-center text-xs shrink-0 mt-0.5 group-hover:bg-orange-500 group-hover:text-white transition-colors`}
                        >
                          <i className={`fa-solid ${starter.icon}`}></i>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-black uppercase tracking-tight text-white group-hover:text-orange-400 transition-colors">
                            {starter.title}
                          </p>
                          <p className="text-[10px] text-slate-400 line-clamp-2 mt-0.5 leading-snug">
                            {starter.desc}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* MESSAGE BUBBLES */}
            {messages.map(msg => {
              const isUser = msg.sender === 'user';
              const msgAgent =
                CLAUDE_STYLE_AGENTS.find(a => a.id === msg.agentId) || activeAgent;

              return (
                <div
                  key={msg.id}
                  className={`flex gap-3 max-w-3xl ${isUser ? 'ml-auto flex-row-reverse' : 'mr-auto'} group`}
                >
                  {/* Sender Avatar */}
                  <div className="w-8 h-8 rounded-xl overflow-hidden shrink-0 mt-1 shadow-md">
                    {isUser ? (
                      <div className="w-full h-full bg-gradient-to-tr from-slate-700 to-slate-900 border border-white/20 text-white flex items-center justify-center text-xs font-black uppercase">
                        {appContext.userFullName?.charAt(0) || 'U'}
                      </div>
                    ) : msgAgent.id === 'vixora_coach' ? (
                      <img
                        src={vixoraAgentAvatar}
                        alt="Vixora"
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div
                        className={`w-full h-full bg-gradient-to-tr ${msgAgent.gradient} text-white flex items-center justify-center text-xs`}
                      >
                        <i className={`fa-solid ${msgAgent.icon}`}></i>
                      </div>
                    )}
                  </div>

                  {/* Message Bubble Container */}
                  <div className={`space-y-1.5 max-w-[85%] sm:max-w-xl text-left ${isUser ? 'items-end' : 'items-start'}`}>
                    {/* Name & Timestamp Header */}
                    <div className={`flex items-center gap-2 text-[9px] ${isUser ? 'justify-end' : 'justify-start'}`}>
                      <span className="font-black uppercase text-slate-400">
                        {isUser ? appContext.userFullName || 'You' : msgAgent.name}
                      </span>
                      <span className="text-slate-500">{msg.timestamp}</span>
                    </div>

                    {/* Bubble Content */}
                    <div
                      className={`p-3.5 sm:p-4 rounded-2xl text-xs sm:text-[13px] leading-relaxed shadow-lg relative ${
                        isUser
                          ? 'bg-gradient-to-r from-orange-600 to-amber-600 text-white rounded-tr-none'
                          : themeMode === 'light'
                          ? 'bg-white border border-slate-200 text-slate-900 rounded-tl-none'
                          : 'bg-slate-950/80 border border-white/10 text-slate-100 rounded-tl-none'
                      }`}
                    >
                      {/* Attached Image Preview */}
                      {msg.imageUrl && (
                        <div className="mb-2.5 rounded-xl overflow-hidden border border-white/10 max-w-xs">
                          <img
                            src={msg.imageUrl}
                            alt="Attached"
                            className="w-full h-auto object-cover max-h-48"
                          />
                        </div>
                      )}

                      {/* Attached File Badge */}
                      {msg.attachedFile && (
                        <div className="mb-2 px-2.5 py-1.5 rounded-lg bg-black/20 border border-white/10 inline-flex items-center gap-1.5 text-[10px] font-bold">
                          <i className="fa-solid fa-file-text text-ggd-orange"></i>
                          <span>{msg.attachedFile.name}</span>
                        </div>
                      )}

                      {/* Thinking spinner / Live Agent Stepper Progress Card */}
                      {msg.agentLoopRun ? (
                        <div className="space-y-2">
                          {!msg.isThinking && msg.text && (
                            <div className="whitespace-pre-wrap select-text font-normal">
                              {msg.text}
                            </div>
                          )}
                          <CodingAgentProgressCard
                            run={msg.agentLoopRun}
                            onStop={msg.agentLoopRun.isRunning ? interruptAi : undefined}
                            onOpenPreview={() => {
                              setIsDevPreviewOpen(true);
                              if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
                                setIsSidebarOpen(false);
                              }
                            }}
                            themeMode={themeMode}
                          />
                        </div>
                      ) : msg.isThinking ? (
                        msg.videoCreationProgress ? (
                          <ChatVideoProgressCard progress={msg.videoCreationProgress} />
                        ) : msg.codingProgress ? (
                          <ChatCodingProgressCard progress={msg.codingProgress} />
                        ) : (
                          <div className="flex items-center gap-2 text-slate-400 py-1">
                            <i className="fa-solid fa-circle-notch animate-spin text-orange-400"></i>
                            <span>{msg.text}</span>
                          </div>
                        )
                      ) : (
                        <div className="whitespace-pre-wrap select-text font-normal">
                          {msg.text}
                        </div>
                      )}

                      {/* Interactive Video Creation Result Card */}
                      {msg.videoResult && (
                        <ChatVideoResultCard
                          result={msg.videoResult}
                          onOpenSequencer={(data) => {
                            if (appContext.loadVideoIntoSequencer) {
                              appContext.loadVideoIntoSequencer(data);
                            } else {
                              appContext.setActiveTab('videos');
                            }
                          }}
                          themeMode={themeMode}
                        />
                      )}

                      {/* Interactive Coding & GitHub Result Card */}
                      {msg.codingResult && (
                        <ChatCodingResultCard
                          result={msg.codingResult}
                          onQuickPrompt={(p) => handleSendMessage(p)}
                          onOpenMiniApp={(miniAppId) => {
                            if (appContext.onOpenMiniApp) {
                              appContext.onOpenMiniApp(miniAppId);
                            } else {
                              appContext.setActiveTab('mini-apps');
                            }
                          }}
                          onOpenFullPreview={(fullscreen = false) => {
                            setSelectedPreviewId(msg.id);
                            setIsDevPreviewOpen(true);
                            setIsDevPreviewFullscreen(fullscreen);
                            if (typeof window !== 'undefined' && window.innerWidth >= 1024) {
                              setIsSidebarOpen(false);
                            }
                          }}
                        />
                      )}

                      {/* Action Badge if Function Called */}
                      {msg.actionBadge && (
                        <div className="mt-2.5 pt-2 border-t border-white/10 flex items-center justify-between gap-2">
                          <span className="px-2 py-0.5 rounded-md bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 text-[9px] font-black uppercase flex items-center gap-1.5">
                            <i className="fa-solid fa-bolt"></i>
                            <span>{msg.actionBadge}</span>
                          </span>
                          {msg.navigatedTab && (
                            <button
                              type="button"
                              onClick={() => appContext.setActiveTab(msg.navigatedTab!)}
                              className="text-[9px] font-bold text-orange-400 hover:underline flex items-center gap-1"
                            >
                              <span>View Tab</span>
                              <i className="fa-solid fa-arrow-right text-[8px]"></i>
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Copy action on hover */}
                    {!msg.isThinking && (
                      <div className={`flex items-center gap-2 ${isUser ? 'justify-end' : 'justify-start'}`}>
                        <button
                          type="button"
                          onClick={() => handleCopyMessage(msg)}
                          className="opacity-0 group-hover:opacity-100 transition-opacity text-[10px] text-slate-400 hover:text-white flex items-center gap-1 p-1"
                          title="Copy message"
                        >
                          <i className={`fa-solid ${copiedMsgId === msg.id ? 'fa-check text-emerald-400' : 'fa-copy'}`}></i>
                          <span className="text-[8.5px]">{copiedMsgId === msg.id ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            <div ref={messagesEndRef} />
          </div>

          {/* ATTACHED ASSETS PREVIEWS */}
          {(attachedImage || attachedFile) && (
            <div className="px-4 py-2 bg-slate-950/60 border-t border-white/10 flex items-center gap-3 overflow-x-auto">
              {attachedImage && (
                <div className="relative w-12 h-12 rounded-xl overflow-hidden border border-orange-500/50 shrink-0">
                  <img src={attachedImage} alt="Preview" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setAttachedImage(null)}
                    className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-red-600 text-white flex items-center justify-center text-[8px]"
                  >
                    <i className="fa-solid fa-xmark"></i>
                  </button>
                </div>
              )}
              {attachedFile && (
                <div className="relative px-3 py-2 rounded-xl bg-slate-800 border border-white/10 flex items-center gap-2 text-xs font-bold text-white shrink-0">
                  <i className="fa-solid fa-file-text text-ggd-orange"></i>
                  <span className="max-w-[140px] truncate text-[10px]">{attachedFile.name}</span>
                  <button
                    type="button"
                    onClick={() => setAttachedFile(null)}
                    className="w-4 h-4 rounded-full bg-red-600 text-white flex items-center justify-center text-[8px] ml-1"
                  >
                    <i className="fa-solid fa-xmark"></i>
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ACTION SHEET / TOOLS POPOVER MENU */}
          {isAddMenuOpen && (
            <div
              className={`absolute bottom-20 left-4 right-4 z-40 border rounded-3xl p-4 shadow-2xl animate-rise max-h-96 overflow-y-auto space-y-3 ${
                themeMode === 'light'
                  ? 'bg-white border-slate-200 text-slate-900'
                  : 'bg-slate-900 border-white/15 text-white'
              }`}
            >
              <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-white/10">
                <h4 className="text-xs font-black uppercase tracking-wider text-ggd-orange flex items-center gap-2">
                  <i className="fa-solid fa-plus-circle"></i>
                  <span>Add Assets & Invoke AI Tools</span>
                </h4>
                <button
                  type="button"
                  onClick={() => setIsAddMenuOpen(false)}
                  className="w-6 h-6 rounded-full bg-slate-100 dark:bg-white/10 flex items-center justify-center text-xs text-slate-600 dark:text-white hover:bg-slate-200"
                >
                  <i className="fa-solid fa-xmark"></i>
                </button>
              </div>

              {/* UPLOAD ACTIONS */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  className={`p-3 rounded-2xl border flex items-center gap-2.5 text-left active:scale-95 transition-all ${
                    themeMode === 'light'
                      ? 'bg-slate-50 hover:bg-slate-100 border-slate-200'
                      : 'bg-white/5 hover:bg-white/10 border-white/10'
                  }`}
                >
                  <div className="w-8 h-8 rounded-xl bg-orange-500/20 text-ggd-orange flex items-center justify-center text-xs">
                    <i className="fa-solid fa-image"></i>
                  </div>
                  <div>
                    <p className={`text-[11px] font-bold ${themeMode === 'light' ? 'text-slate-900' : 'text-white'}`}>
                      Upload Image
                    </p>
                    <p className="text-[8.5px] text-slate-400">Attach photo/graphic</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className={`p-3 rounded-2xl border flex items-center gap-2.5 text-left active:scale-95 transition-all ${
                    themeMode === 'light'
                      ? 'bg-slate-50 hover:bg-slate-100 border-slate-200'
                      : 'bg-white/5 hover:bg-white/10 border-white/10'
                  }`}
                >
                  <div className="w-8 h-8 rounded-xl bg-purple-500/20 text-purple-600 dark:text-purple-400 flex items-center justify-center text-xs">
                    <i className="fa-solid fa-file-lines"></i>
                  </div>
                  <div>
                    <p className={`text-[11px] font-bold ${themeMode === 'light' ? 'text-slate-900' : 'text-white'}`}>
                      Upload File
                    </p>
                    <p className="text-[8.5px] text-slate-400">Script or doc text</p>
                  </div>
                </button>
              </div>

              {/* MINI APPS STUDIO & TOOLS LIBRARY LINKS */}
              <div className="pt-1 space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddMenuOpen(false);
                    appContext.setActiveTab('mini-apps');
                  }}
                  className={`w-full p-3 rounded-2xl border flex items-center justify-between text-left transition-all active:scale-95 group shadow-lg ${
                    themeMode === 'light'
                      ? 'bg-violet-50 hover:bg-violet-100 border-violet-200'
                      : 'bg-gradient-to-r from-violet-500/15 to-indigo-500/15 hover:from-violet-500/25 hover:to-indigo-500/25 border-violet-500/30'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 text-white flex items-center justify-center text-xs shrink-0 shadow-md">
                      <i className="fa-solid fa-cubes"></i>
                    </div>
                    <div>
                      <p
                        className={`text-[11px] font-black group-hover:text-violet-500 transition-colors ${
                          themeMode === 'light' ? 'text-slate-900' : 'text-white'
                        }`}
                      >
                        Mini Apps Studio ({appContext.miniApps?.length || 0})
                      </p>
                      <p className="text-[8.5px] text-slate-400">Open &amp; build custom mini apps inside Vixora</p>
                    </div>
                  </div>
                  <i className="fa-solid fa-arrow-right text-xs text-violet-500 group-hover:translate-x-1 transition-transform"></i>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsAddMenuOpen(false);
                    appContext.setActiveTab('tools');
                  }}
                  className={`w-full p-3 rounded-2xl border flex items-center justify-between text-left transition-all active:scale-95 group shadow-lg ${
                    themeMode === 'light'
                      ? 'bg-emerald-50 hover:bg-emerald-100 border-emerald-200'
                      : 'bg-gradient-to-r from-emerald-500/15 to-teal-500/15 hover:from-emerald-500/25 hover:to-teal-500/25 border-emerald-500/30'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center text-xs shrink-0 shadow-md">
                      <i className="fa-solid fa-shapes"></i>
                    </div>
                    <div>
                      <p
                        className={`text-[11px] font-black group-hover:text-emerald-500 transition-colors ${
                          themeMode === 'light' ? 'text-slate-900' : 'text-white'
                        }`}
                      >
                        Tools Library
                      </p>
                      <p className="text-[8.5px] text-slate-400">Open full suite of AI creation tools</p>
                    </div>
                  </div>
                  <i className="fa-solid fa-arrow-right text-xs text-emerald-500 group-hover:translate-x-1 transition-transform"></i>
                </button>
              </div>
            </div>
          )}

          {/* HIDDEN FILE INPUTS */}
          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            onChange={handleImageSelect}
            className="hidden"
          />
          <input
            ref={fileInputRef}
            type="file"
            accept=".txt,.pdf,.md,.doc,.docx"
            onChange={handleFileSelect}
            className="hidden"
          />

          {/* BOTTOM CHAT INPUT BAR (ChatGPT & Claude Style) */}
          <footer
            className={`p-2.5 sm:p-4 border-t shrink-0 sticky bottom-0 z-20 shadow-xl backdrop-blur-xl pb-4 sm:pb-4 ${
              themeMode === 'light' ? 'bg-white/95 border-slate-200' : 'bg-slate-950/95 border-white/10'
            }`}
          >
            <form
              onSubmit={e => {
                e.preventDefault();
                handleSendMessage();
              }}
              className="flex items-center gap-1.5 sm:gap-2 max-w-4xl mx-auto w-full"
            >
              {/* + MENU FOR TOOLS & ATTACHMENTS */}
              <button
                type="button"
                onClick={() => setIsAddMenuOpen(!isAddMenuOpen)}
                title="Add Image, File, or Tool"
                className={`w-10 h-10 sm:w-11 sm:h-11 rounded-2xl flex items-center justify-center border text-base transition-all shrink-0 active:scale-90 cursor-pointer ${
                  isAddMenuOpen
                    ? 'bg-ggd-orange border-ggd-orange text-white rotate-45'
                    : themeMode === 'light'
                    ? 'bg-slate-100 border-slate-300 text-slate-700 hover:bg-slate-200'
                    : 'bg-white/10 border-white/15 text-white hover:bg-white/20'
                }`}
              >
                <i className="fa-solid fa-plus"></i>
              </button>

              {/* LIVE VOICE CALL BUTTON */}
              {onStartLiveAssistant && (
                <button
                  type="button"
                  onClick={() => {
                    if (!isFullTab) onClose();
                    onStartLiveAssistant();
                  }}
                  title="Start Live Voice Assistant Call"
                  className="px-2.5 sm:px-3 py-2.5 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-white font-black uppercase text-[10px] tracking-wider flex items-center justify-center gap-1 shadow-md active:scale-90 shrink-0 border border-amber-300/40 cursor-pointer"
                >
                  <i className="fa-solid fa-microphone-lines text-xs animate-pulse"></i>
                  <span className="hidden md:inline">Call</span>
                </button>
              )}

              {/* TEXT INPUT FIELD */}
              <input
                type="text"
                value={inputQuery}
                onChange={e => setInputQuery(e.target.value)}
                placeholder={
                  isProcessing
                    ? 'Type to interrupt and ask something new...'
                    : `Message ${activeAgent.name}...`
                }
                className={`min-w-0 flex-1 px-3 sm:px-4 py-2.5 sm:py-3 rounded-2xl border text-xs sm:text-[13px] font-medium outline-none transition-all ${
                  themeMode === 'light'
                    ? 'bg-slate-100 border-slate-300 text-slate-900 focus:bg-white focus:border-ggd-orange'
                    : 'bg-white/5 border-white/10 text-white focus:bg-slate-900 focus:border-ggd-orange'
                }`}
              />

              {/* STOP BUTTON OR SEND BUTTON */}
              {isProcessing ? (
                <button
                  type="button"
                  onClick={interruptAi}
                  title="Interrupt AI response"
                  className="px-3.5 sm:px-4 py-2.5 sm:py-3 rounded-2xl bg-red-600 hover:bg-red-500 text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-lg active:scale-95 animate-pulse shrink-0 cursor-pointer border border-red-400/40 min-w-[72px]"
                >
                  <i className="fa-solid fa-hand text-sm"></i>
                  <span className="text-[10px] font-black uppercase">Stop</span>
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!inputQuery.trim() && !attachedImage && !attachedFile}
                  title="Send message"
                  className={`px-3.5 sm:px-5 py-2.5 sm:py-3 rounded-2xl text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 shrink-0 shadow-lg transition-all min-w-[72px] sm:min-w-[85px] cursor-pointer ${
                    !inputQuery.trim() && !attachedImage && !attachedFile
                      ? themeMode === 'light'
                        ? 'bg-orange-100 text-orange-600 border border-orange-300 opacity-90 cursor-not-allowed'
                        : 'bg-orange-500/20 text-orange-300 border border-orange-500/40 opacity-90 cursor-not-allowed'
                      : 'bg-gradient-to-r from-orange-500 via-amber-500 to-orange-600 hover:from-orange-400 hover:to-amber-400 text-white shadow-orange-500/30 border border-orange-300 active:scale-95'
                  }`}
                >
                  <span className="font-extrabold text-[11px] sm:text-xs">Send</span>
                  <i className="fa-solid fa-paper-plane text-xs"></i>
                </button>
              )}
            </form>
            <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400 max-w-4xl mx-auto mt-2 px-1">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setAgentExecutionMode(m => (m === 'auto' ? 'coder' : 'auto'))}
                  className={`px-2 py-0.5 rounded-md border font-semibold cursor-pointer whitespace-nowrap shrink-0 ${
                    agentExecutionMode === 'coder'
                      ? 'bg-orange-500/20 border-orange-500/40 text-orange-300'
                      : themeMode === 'light'
                      ? 'bg-slate-100 border-slate-300 text-slate-700'
                      : 'bg-white/5 border-white/10 text-slate-300'
                  }`}
                  title="Switch between Auto detection and forced Coding Agent loop"
                >
                  Mode: {agentExecutionMode === 'coder' ? 'Coding Agent' : 'Auto'}
                </button>
                <button
                  type="button"
                  onClick={() => setIsCodingSettingsOpen(true)}
                  className="hover:text-orange-400 transition-colors cursor-pointer font-mono truncate max-w-[200px]"
                  title="Configure Coding Agent model and temperature"
                >
                  {codingSettings.model} · temp {codingSettings.temperature.toFixed(1)}
                </button>
              </div>
              <span className="truncate">Agent: {activeAgent.name}</span>
            </div>
          </footer>
        </main>

        {/* ================================================================= */}
        {/* 2B. LOVABLE-STYLE FULL DEVELOPER PREVIEW WORKBENCH (SPLIT/FULL)   */}
        {/* ================================================================= */}
        {isDevPreviewOpen && (
          <div
            className={
              isDevPreviewFullscreen
                ? ''
                : 'absolute inset-0 z-[260] flex flex-col lg:static lg:inset-auto lg:z-auto lg:flex-1 lg:h-full lg:min-w-0'
            }
          >
            <LovableDeveloperPreview
              projects={previewProjects}
              selectedProjectId={selectedPreviewId}
              onSelectProject={id => setSelectedPreviewId(id)}
              isFullscreen={isDevPreviewFullscreen}
              onToggleFullscreen={() => setIsDevPreviewFullscreen(prev => !prev)}
              onClose={() => {
                setIsDevPreviewOpen(false);
                setIsDevPreviewFullscreen(false);
              }}
              onAskAi={promptText => handleSendMessage(promptText)}
              onRegistryUpdated={() => appContext.onRegistryUpdated?.()}
              previewReloadSignal={previewReloadSignal}
              themeMode={themeMode}
            />
          </div>
        )}
      </div>

      {/* ================================================================= */}
      {/* 2C. CODING AGENT SETTINGS MODAL (Model, Temperature, System Prompt) */}
      {/* ================================================================= */}
      <CodingAgentSettingsModal
        isOpen={isCodingSettingsOpen}
        onClose={() => setIsCodingSettingsOpen(false)}
        settings={codingSettings}
        onSave={next => setCodingSettings(next)}
        themeMode={themeMode}
      />

      {/* ================================================================= */}
      {/* 3. GITHUB CODING AGENT & REPOSITORY MANAGER MODAL                 */}
      {/* ================================================================= */}
      {isGitHubModalOpen && (
        <div
          className="fixed inset-0 z-[320] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in"
          onClick={() => setIsGitHubModalOpen(false)}
        >
          <div
            className={`w-full max-w-2xl max-h-[88vh] flex flex-col rounded-3xl border shadow-2xl overflow-hidden ${
              themeMode === 'light'
                ? 'bg-white border-slate-200 text-slate-900'
                : 'bg-slate-900 border-white/15 text-white'
            }`}
            onClick={e => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-white/10 bg-gradient-to-r from-cyan-600/20 via-blue-600/15 to-slate-950 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-cyan-500 text-slate-950 flex items-center justify-center text-lg shadow-lg">
                  <i className="fa-brands fa-github"></i>
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-black uppercase tracking-tight">
                    GitHub Coding &amp; Vixora Repo Engine
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Connect GitHub to build web apps, modify Vixora repos, and run self-healing updates
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsGitHubModalOpen(false)}
                className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-xs cursor-pointer"
                title="Close modal"
              >
                <i className="fa-solid fa-xmark"></i>
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              {/* Connection Status & PAT Form */}
              <div className="p-4 rounded-2xl border border-white/10 bg-slate-950/60 space-y-3">
                {githubStatus.connected ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      {githubStatus.avatarUrl && (
                        <img
                          src={githubStatus.avatarUrl}
                          alt={githubStatus.login || 'GitHub'}
                          className="w-10 h-10 rounded-xl border border-emerald-500/40"
                        />
                      )}
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-black text-white">@{githubStatus.login}</span>
                          <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                            Connected
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400">
                          {githubStatus.reposCount ?? githubReposList.length} repositories accessible
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={loadGitHubReposForModal}
                        disabled={isGitHubLoading}
                        className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-[10px] font-black uppercase tracking-wider cursor-pointer disabled:opacity-50"
                      >
                        <i className={`fa-solid fa-rotate mr-1 ${isGitHubLoading ? 'animate-spin' : ''}`}></i>
                        Refresh
                      </button>
                      <button
                        type="button"
                        onClick={handleDisconnectGitHub}
                        className="px-3 py-1.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-300 text-[10px] font-black uppercase tracking-wider cursor-pointer"
                      >
                        Disconnect
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2">
                    <p className="text-xs font-bold text-slate-200">
                      Connect your GitHub Personal Access Token (PAT)
                    </p>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      Stored securely server-side so Vixora can create repos, deploy websites to GitHub Pages, modify your Vixora repos, and commit self-healed fixes.
                    </p>
                  </div>
                )}

                <form
                  onSubmit={async e => {
                    e.preventDefault();
                    await handleConnectGitHubToken(githubTokenInput);
                  }}
                  className="flex flex-col sm:flex-row gap-2"
                >
                  <input
                    type="password"
                    value={githubTokenInput}
                    onChange={e => setGithubTokenInput(e.target.value)}
                    placeholder={
                      githubStatus.connected
                        ? 'Replace GitHub Personal Access Token (ghp_... or github_pat_...)'
                        : 'Paste GitHub Personal Access Token (ghp_... or github_pat_...)'
                    }
                    className="flex-1 px-3 py-2 rounded-xl bg-slate-900 border border-white/15 text-xs text-white placeholder-slate-500 outline-none focus:border-cyan-400 font-mono"
                  />
                  <button
                    type="submit"
                    disabled={isGitHubLoading || !githubTokenInput.trim()}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-xs font-black uppercase tracking-wider shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    {isGitHubLoading ? 'Connecting...' : githubStatus.connected ? 'Update Token' : 'Connect GitHub'}
                  </button>
                </form>

                {githubConnectError && (
                  <p className="text-[11px] text-red-400 font-medium">{githubConnectError}</p>
                )}
              </div>

              {/* Vercel Secret Status Banner (Read-Only from Server Secrets) */}
              <div className="p-3.5 rounded-2xl border border-emerald-500/25 bg-slate-950/60 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-black border border-white/20 text-white flex items-center justify-center text-xs shrink-0">
                    ▲
                  </div>
                  <div>
                    <p className="text-xs font-black uppercase text-white flex items-center gap-2">
                      <span>Vercel Deployment Engine</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[8.5px] font-black uppercase ${
                          vercelStatus.connected
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                        }`}
                      >
                        {vercelStatus.connected
                          ? `Ready (@${vercelStatus.username})`
                          : 'Needs VERCEL_TOKEN Secret'}
                      </span>
                    </p>
                    <p className="text-[10.5px] text-slate-400">
                      {vercelStatus.connected
                        ? 'Authenticated via server-side VERCEL_TOKEN secret — ask Vixora to deploy any site or repo!'
                        : 'Add VERCEL_TOKEN to your project Secrets so Vixora can deploy apps & websites directly to Vercel.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={refreshVercelStatus}
                  className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[9.5px] font-black uppercase tracking-wider text-slate-200 cursor-pointer"
                >
                  Check Secret
                </button>
              </div>

              {/* Vixora App Own Self-Repository Card */}
              <div className="p-3.5 rounded-2xl border border-orange-500/35 bg-gradient-to-r from-orange-500/15 via-amber-500/10 to-slate-950/60 flex flex-wrap items-center justify-between gap-2.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-orange-500 text-white">
                      App Self-Repo
                    </span>
                    <a
                      href={VIXORA_OWN_REPO_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-black text-orange-300 hover:underline font-mono truncate"
                    >
                      {VIXORA_OWN_REPO_FULL_NAME}
                    </a>
                  </div>
                  <p className="text-[10.5px] text-slate-300 mt-0.5">
                    Assigned home repository for automatic Vixora Studio updates, self-healing patches &amp; workspace sync
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      setIsGitHubModalOpen(false);
                      handleSendMessage(`Inspect the file tree of Vixora's own repository ${VIXORA_OWN_REPO_FULL_NAME}`);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-bold text-white cursor-pointer"
                  >
                    Inspect
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsGitHubModalOpen(false);
                      setInputQuery(`Update Vixora repo ${VIXORA_OWN_REPO_FULL_NAME} to `);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-orange-500/25 hover:bg-orange-500/35 border border-orange-500/40 text-[10px] font-bold text-orange-200 cursor-pointer"
                  >
                    Update App
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsGitHubModalOpen(false);
                      handleSendMessage(`Sync the latest Vixora Studio workspace to ${VIXORA_OWN_REPO_FULL_NAME}`);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-[10px] font-bold text-emerald-200 cursor-pointer"
                  >
                    Sync Workspace
                  </button>
                </div>
              </div>

              {/* Autonomous Engineering Quick Actions */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsGitHubModalOpen(false);
                    handleSendMessage(
                      'Run a full TypeScript diagnostic check on Vixora Studio and fix any errors or issues you find.'
                    );
                  }}
                  className="p-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 text-left flex items-center gap-3 transition-all cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center text-sm shrink-0">
                    <i className="fa-solid fa-screwdriver-wrench"></i>
                  </div>
                  <div>
                    <p className="text-xs font-black uppercase text-white">Self-Diagnose Vixora</p>
                    <p className="text-[10px] text-slate-300">Run tsc check &amp; auto-patch</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsGitHubModalOpen(false);
                    setInputQuery(
                      'Build a modern, responsive web app / website for [describe your idea] and deploy it live on Vercel'
                    );
                  }}
                  className="p-3 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 text-left flex items-center gap-3 transition-all cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-xl bg-emerald-500 text-slate-950 flex items-center justify-center text-sm shrink-0">
                    <i className="fa-solid fa-rocket"></i>
                  </div>
                  <div>
                    <p className="text-xs font-black uppercase text-white">Deploy Site to Vercel</p>
                    <p className="text-[10px] text-slate-300">Build website &amp; launch live URL</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setIsGitHubModalOpen(false);
                    setInputQuery(
                      'Build a modern, responsive web app / website for [describe your idea] and push it to a new GitHub repo with live Pages'
                    );
                  }}
                  className="p-3 rounded-2xl border border-cyan-500/30 bg-cyan-500/10 hover:bg-cyan-500/20 text-left flex items-center gap-3 transition-all cursor-pointer"
                >
                  <div className="w-9 h-9 rounded-xl bg-cyan-500 text-slate-950 flex items-center justify-center text-sm shrink-0">
                    <i className="fa-solid fa-laptop-code"></i>
                  </div>
                  <div>
                    <p className="text-xs font-black uppercase text-white">Build on GitHub</p>
                    <p className="text-[10px] text-slate-300">Generate code, push repo &amp; preview</p>
                  </div>
                </button>
              </div>

              {/* Repository Browser */}
              {githubStatus.connected && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-300">
                      Your GitHub Repositories ({githubReposList.length})
                    </h4>
                    <span className="text-[10px] text-slate-400">Select a repo to inspect, modify, or deploy</span>
                  </div>

                  {isGitHubLoading && githubReposList.length === 0 ? (
                    <div className="p-6 text-center text-slate-400 text-xs">
                      <i className="fa-solid fa-circle-notch animate-spin text-cyan-400 mr-2"></i>
                      Loading repositories...
                    </div>
                  ) : githubReposList.length === 0 ? (
                    <div className="p-5 rounded-2xl border border-white/10 bg-white/[0.02] text-center text-xs text-slate-400">
                      No repositories found yet. Ask Vixora in chat to create a new website or app repository!
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                      {githubReposList.map((repo: any) => (
                        <div
                          key={repo.full_name}
                          className="p-3 rounded-2xl border border-white/10 bg-white/[0.03] flex flex-wrap items-center justify-between gap-2"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <a
                                href={repo.html_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-xs font-bold text-cyan-300 hover:underline truncate"
                              >
                                {repo.full_name}
                              </a>
                              <span className="px-1.5 py-0.2 rounded text-[8px] font-bold uppercase bg-white/10 text-slate-300">
                                {repo.private ? 'Private' : 'Public'}
                              </span>
                              {repo.is_vixora_repo && (
                                <span className="px-1.5 py-0.2 rounded text-[8px] font-black uppercase bg-orange-500/20 text-orange-300 border border-orange-500/40">
                                  Vixora Repo
                                </span>
                              )}
                            </div>
                            {repo.description && (
                              <p className="text-[10px] text-slate-400 truncate mt-0.5">{repo.description}</p>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                            <button
                              type="button"
                              onClick={() => {
                                setIsGitHubModalOpen(false);
                                handleSendMessage(`Inspect the file tree of GitHub repo ${repo.full_name}`);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[10px] font-bold text-white cursor-pointer"
                            >
                              Inspect
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setIsGitHubModalOpen(false);
                                setInputQuery(`Modify GitHub repo ${repo.full_name} to `);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-[10px] font-bold text-cyan-300 cursor-pointer"
                            >
                              Modify
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setIsGitHubModalOpen(false);
                                handleSendMessage(`Deploy GitHub repo ${repo.full_name} to Vercel`);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-[10px] font-bold text-emerald-300 cursor-pointer"
                            >
                              Vercel
                            </button>
                            {repo.is_vixora_repo && (
                              <button
                                type="button"
                                onClick={() => {
                                  setIsGitHubModalOpen(false);
                                  handleSendMessage(
                                    `Sync the latest Vixora Studio codebase to GitHub repo ${repo.full_name}`
                                  );
                                }}
                                className="px-2.5 py-1 rounded-lg bg-orange-500/20 hover:bg-orange-500/30 border border-orange-500/40 text-[10px] font-bold text-orange-300 cursor-pointer"
                              >
                                Sync Vixora
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
