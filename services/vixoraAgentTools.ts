import { Type } from "@google/genai";
import { RegisteredAppItem } from '../types';
import {
  syncFirebaseSaveCloudRunApp,
  syncFirebaseSaveRegisteredApp,
  syncFirebaseDeleteRegisteredApp
} from './firebaseService';
import {
  NGOZI_BRAND_NAME,
  NGOZI_TEACHER_VOICES,
  NgoziAnimationTheme,
  NgoziLessonLine,
  NgoziTargetMinutes,
  computeRealTimeline,
  generateLessonScriptWithGemini,
  parseTargetMinutesFromText,
  splitScriptWithGemini,
  synthesizeNgoziLineVoice,
  validateLessonAccuracy
} from './teacherNgoziService';

export interface VixoraMiniAppItem {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: 'productivity' | 'creator' | 'finance' | 'utility' | 'game' | 'analytics';
  icon: string;
  html: string;
  summary: string;
  prompt: string;
  createdAt: string;
  updatedAt: string;
}

export interface CodingProgressData {
  step: number;
  totalSteps: number;
  stepName: string;
  detail: string;
  percent: number;
  isComplete: boolean;
  mode?: 'build' | 'modify' | 'self-heal' | 'repo' | 'vercel' | 'mini-app';
}

export interface CodingResultData {
  kind: 'build' | 'modify' | 'self-heal' | 'repos' | 'sync' | 'vercel' | 'mini-app';
  title: string;
  summary: string;
  miniAppId?: string;
  miniAppCategory?: string;
  miniApps?: VixoraMiniAppItem[];
  fullName?: string;
  repoUrl?: string;
  branch?: string;
  commitSha?: string;
  commitUrl?: string;
  pagesUrl?: string;
  liveUrl?: string;
  deploymentUrl?: string;
  inspectorUrl?: string;
  deploymentId?: string;
  readyState?: string;
  vercelProjects?: Array<{
    id: string;
    name: string;
    framework?: string | null;
    latestUrl?: string;
    readyState?: string;
    updatedAt?: number;
  }>;
  files?: Array<{ path: string; content: string; reason?: string }>;
  previewHtml?: string;
  repos?: Array<{
    name: string;
    full_name: string;
    private: boolean;
    description: string;
    html_url: string;
    language: string;
    default_branch: string;
    is_vixora_repo?: boolean;
  }>;
  diagnostics?: {
    ok: boolean;
    errors: string[];
    rawOutput: string;
    checkedAt: string;
  };
  applied?: boolean;
  rolledBack?: boolean;
  diagnosis?: string;
}

export interface VixoraAppContext {
  setActiveTab: (tab: string) => void;
  handleAutopilotVideoGeneration: (topic: string, ratio?: 'vertical' | 'horizontal' | 'square', duration?: string) => void;
  setSelectedVoice: (voice: string) => void;
  setVideoRatio: (ratio: 'vertical' | 'horizontal' | 'square') => void;
  setTargetVideoDuration: (dur: string) => void;
  saveCustomLearnedSkill: (name: string, desc: string, pref?: string, cat?: 'format' | 'voice' | 'style' | 'custom') => void;
  setGeneratedScript: (script: string) => void;
  setScriptTopic: (topic: string) => void;
  setVideoScriptInput: (script: string) => void;
  handleSourceVideos?: (script: string, duration?: string) => Promise<any> | void;
  setGlobalMusicVolume?: (vol: number) => void;
  setGlobalExtractedMood?: (mood: string) => void;
  setCaptionTemplate?: (tpl: string) => void;
  handleDirectVideo?: (style?: any) => Promise<void>;
  addCreatedAsset?: (asset: { id: string; title: string; imageUrl: string; date: string; type: 'flyer' | 'video' }) => void;
  abortSignal?: AbortSignal;
  miniApps?: VixoraMiniAppItem[];
  onSaveMiniApp?: (app: VixoraMiniAppItem) => void;
  onDeleteMiniApp?: (id: string) => void;
  onOpenMiniApp?: (appId: string) => void;
  registeredApps?: RegisteredAppItem[];
  onRegistryUpdated?: (apps?: RegisteredAppItem[]) => void;
  onGenerateVoiceoverAudio?: (text: string, voiceName?: string) => Promise<{ ok: boolean; error?: string }>;
  onManageGoodgiftAgency?: (args: { action?: string; clientOrBrand?: string; platform?: string; goal?: string }) => Promise<string>;
  onManageContentGrowth?: (args: { action?: string; topic?: string; platform?: string }) => Promise<string>;
  onOpenNgoziLesson?: (lesson: {
    title: string;
    rawScript?: string;
    animationTheme?: NgoziAnimationTheme;
    targetMinutes?: NgoziTargetMinutes;
    lines: NgoziLessonLine[];
    voiceName?: string;
    createdAt: string;
  }) => void;
  createAutomatedVideoWithAgent?: (options: {
    topic: string;
    aspectRatio?: 'vertical' | 'horizontal' | 'square';
    duration?: string;
    signal?: AbortSignal;
    onProgress?: (progress: {
      step: number;
      totalSteps: number;
      stepName: string;
      detail: string;
      percent: number;
      isComplete: boolean;
    }) => void;
  }) => Promise<{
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
  }>;
  loadVideoIntoSequencer?: (videoData: any) => void;
  onCodingProgress?: (progress: CodingProgressData) => void;
  onMemoryUpdated?: () => void;
  onModelsUpdated?: () => void;
  onCloudRunAppCreated?: (app: any) => void;
  userFullName?: string;
  currentScriptText?: string;
  currentTopic?: string;
  interactionSource?: 'voice' | 'chat';
}

export interface VixoraToolResult {
  success: boolean;
  message: string;
  executedActionName: string;
  data?: any;
}

export interface VixoraToolDefinition {
  name: string;
  description: string;
  parameters: {
    type: Type;
    properties: Record<string, {
      type: Type;
      description: string;
      enum?: string[];
    }>;
    required?: string[];
  };
  execute: (args: any, ctx: VixoraAppContext) => Promise<VixoraToolResult>;
}

// Helper to generate a crisp promotional flyer using HTML5 Canvas
const createPromotionalFlyerCanvas = (headline: string, subheadline?: string, themeColor?: string, niche?: string): string => {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1350; // Instagram Portrait / Flyer ratio
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Background Gradient
  const grad = ctx.createLinearGradient(0, 0, 1080, 1350);
  if (themeColor === 'gold' || themeColor === 'amber') {
    grad.addColorStop(0, '#1e1b4b');
    grad.addColorStop(0.5, '#31103f');
    grad.addColorStop(1, '#f59e0b');
  } else if (themeColor === 'green' || themeColor === 'emerald') {
    grad.addColorStop(0, '#022c22');
    grad.addColorStop(0.5, '#064e3b');
    grad.addColorStop(1, '#10b981');
  } else if (themeColor === 'purple' || themeColor === 'cyber') {
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.5, '#4c1d95');
    grad.addColorStop(1, '#ec4899');
  } else { // Default Vixora Orange / Dark Navy
    grad.addColorStop(0, '#090d16');
    grad.addColorStop(0.6, '#1e1b4b');
    grad.addColorStop(1, '#f97316');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1080, 1350);

  // Decorative Accent Shapes
  ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
  ctx.beginPath();
  ctx.arc(900, 200, 350, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(100, 1150, 400, 0, Math.PI * 2);
  ctx.fill();

  // Top Badge Header
  ctx.fillStyle = '#f97316';
  ctx.beginPath();
  ctx.roundRect(80, 90, 320, 50, 25);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 22px sans-serif';
  ctx.fillText('⚡ VIXORA AI STUDIO', 110, 123);

  // Niche / Category Pill
  if (niche) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.beginPath();
    ctx.roundRect(420, 90, 280, 50, 25);
    ctx.fill();

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 20px sans-serif';
    ctx.fillText(niche.toUpperCase(), 445, 122);
  }

  // Main Headline Text Wrapping
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 68px sans-serif';
  const words = headline.split(' ');
  let line = '';
  let y = 380;
  const maxWidth = 920;
  const lineHeight = 82;

  for (let n = 0; n < words.length; n++) {
    const testLine = line + words[n] + ' ';
    const metrics = ctx.measureText(testLine);
    if (metrics.width > maxWidth && n > 0) {
      ctx.fillText(line.trim(), 80, y);
      line = words[n] + ' ';
      y += lineHeight;
    } else {
      line = testLine;
    }
  }
  ctx.fillText(line.trim(), 80, y);

  // Subheadline
  if (subheadline) {
    y += 40;
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '500 36px sans-serif';
    const subWords = subheadline.split(' ');
    let subLine = '';
    for (let s = 0; s < subWords.length; s++) {
      const testSub = subLine + subWords[s] + ' ';
      if (ctx.measureText(testSub).width > maxWidth && s > 0) {
        ctx.fillText(subLine.trim(), 80, y);
        subLine = subWords[s] + ' ';
        y += 50;
      } else {
        subLine = testSub;
      }
    }
    ctx.fillText(subLine.trim(), 80, y);
  }

  // Center Feature Box
  ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
  ctx.strokeStyle = 'rgba(249, 115, 22, 0.5)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(80, y + 60, 920, 280, 32);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 32px sans-serif';
  ctx.fillText('🎬 CREATED WITH VIXORA AI AUTOPILOT', 120, y + 140);
  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 26px sans-serif';
  ctx.fillText('• 100% Auto Scripting & HD Stock Video Sync', 120, y + 195);
  ctx.fillText('• CapCut Subtitle Styling & Neural Speech', 120, y + 240);

  // Footer Branding
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 24px sans-serif';
  ctx.fillText('VIXORA STUDIO • AUTOMATED VIDEO ENGINE 2026', 80, 1260);

  return canvas.toDataURL('image/png');
};

/**
 * EXTENSIBLE AGENT TOOLS REGISTRY
 * Each tool is documented with name, description, required parameters schema, and executable action handler.
 */
export const VIXORA_AGENT_TOOLS: VixoraToolDefinition[] = [
  {
    name: 'configureAndCreateAutopilotVideo',
    description: 'Generates and cooks a complete video automatically on autopilot with explicit user settings for topic, aspect ratio, and duration.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        topic: { type: Type.STRING, description: 'The subject, title, or concept for the video.' },
        aspectRatio: { type: Type.STRING, enum: ['vertical', 'horizontal', 'square'], description: 'Video frame ratio: "vertical" (9:16 Shorts/TikTok), "horizontal" (16:9 YouTube), "square" (1:1 Instagram).' },
        duration: { type: Type.STRING, description: 'Target video length e.g. "15s", "30s", "60s", or "2min".' }
      },
      required: ['topic']
    },
    execute: async (args, ctx) => {
      const topic = args.topic;
      const ratio = args.aspectRatio || 'vertical';
      const duration = args.duration || '30s';

      if (ctx.createAutomatedVideoWithAgent) {
        const videoResult = await ctx.createAutomatedVideoWithAgent({
          topic,
          aspectRatio: ratio,
          duration,
          signal: ctx.abortSignal
        });
        return {
          success: true,
          executedActionName: 'configureAndCreateAutopilotVideo',
          message: `Oya! Successfully created video "${topic}" (${ratio}, ${duration}) with complete viral script, voiceover narration, and HD stock scenes.`,
          data: { videoResult }
        };
      }

      ctx.setActiveTab('autopilot');
      ctx.handleAutopilotVideoGeneration(topic, ratio, duration);

      return {
        success: true,
        executedActionName: 'configureAndCreateAutopilotVideo',
        message: `Triggered Autopilot Video Creation for "${topic}" (${ratio} ratio, ${duration} length). Navigated to Autopilot Studio.`
      };
    }
  },
  {
    name: 'navigateToTab',
    description: 'Switches or navigates to a specific screen/tab inside Vixora AI Studio app (e.g. mini-apps, profile, settings, api keys, studio, autopilot, videos, scripts, voiceover, coach, tools, developer, contact).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        tab: { 
          type: Type.STRING, 
          description: 'The target tab name to open e.g. "mini-apps", "profile", "studio", "autopilot", "videos", "scripts", "voiceover", "coach", "tools", "developer", "contact", "settings".' 
        }
      },
      required: ['tab']
    },
    execute: async (args, ctx) => {
      const raw = (args.tab || '').toLowerCase().trim().replace(/[_]+/g, ' ');
      const tabMap: Record<string, string> = {
        'profile': 'profile',
        'account': 'profile',
        'settings': 'profile',
        'api keys': 'profile',
        'keys': 'profile',
        'api': 'developer',
        'autopilot': 'autopilot',
        'auto pilot': 'autopilot',
        'video autopilot': 'autopilot',
        'videos': 'videos',
        'video': 'videos',
        'video creator': 'videos',
        'creator': 'videos',
        'manual': 'videos',
        'studio': 'studio',
        'home': 'studio',
        'dashboard': 'studio',
        'live': 'studio',
        'call': 'studio',
        'voice call': 'studio',
        'scripts': 'scripts',
        'script': 'scripts',
        'script writer': 'scripts',
        'genius': 'scripts',
        'voiceover': 'voiceover',
        'voice over': 'voiceover',
        'voice overs': 'voiceover',
        'voice studio': 'voiceover',
        'voice': 'voiceover',
        'tts': 'voiceover',
        'music': 'bgmusic',
        'bgmusic': 'bgmusic',
        'background music': 'bgmusic',
        'soundtracks': 'bgmusic',
        'coach': 'scripts',
        'sister': 'scripts',
        'chat': 'chat',
        'ai chat': 'chat',
        'assistant': 'chat',
        'mini-apps': 'mini-apps',
        'mini apps': 'mini-apps',
        'miniapp': 'mini-apps',
        'miniapps': 'mini-apps',
        'apps': 'mini-apps',
        'my apps': 'cloud-run',
        'app registry': 'cloud-run',
        'ngozi-lab': 'ngozi-lab',
        'teacher ngozi': 'ngozi-lab',
        'teacher ngozi video lab': 'ngozi-lab',
        'ngozi': 'ngozi-lab',
        'phonics': 'ngozi-lab',
        'little learners': 'ngozi-lab',
        'growth': 'more',
        'more': 'more',
        'seo': 'more',
        'analytics': 'more',
        'tools': 'tools',
        'features': 'tools',
        'developer': 'developer',
        'dev': 'developer',
        'docs': 'developer',
        'gateway': 'developer',
        'contact': 'contact',
        'support': 'contact',
        'ai-models': 'ai-models',
        'ai models': 'ai-models',
        'models': 'ai-models',
        'custom models': 'ai-models',
        'model builder': 'ai-models',
        'memory': 'memory',
        'memories': 'memory',
        'ai memory': 'memory',
        'structured memory': 'memory',
        'brain': 'memory',
        'mcp': 'mcp',
        'mcp-servers': 'mcp',
        'mcp servers': 'mcp',
        'mcp server': 'mcp',
        'mcp url': 'mcp',
        'cloud-run': 'cloud-run',
        'cloud run': 'cloud-run',
        'cloudrun': 'cloud-run',
        'browser': 'browser',
        'browser agent': 'browser',
        'chrome': 'browser',
        'chrome agent': 'browser',
        'chrome extension': 'browser',
        'browser control': 'browser',
        'goodgift-agency': 'goodgift-agency',
        'goodgift': 'goodgift-agency',
        'goodgift digital': 'goodgift-agency',
        'agency': 'goodgift-agency',
        'flyer': 'flyer-ad',
        'flyer ad': 'flyer-ad',
        'flyer-ad': 'flyer-ad',
        'ad studio': 'flyer-ad',
        'ads': 'flyer-ad',
        'poster': 'flyer-ad'
      };
      const normalizedHyphen = raw.replace(/\s+/g, '-');
      const mapped = tabMap[raw] || tabMap[normalizedHyphen] || 'studio';
      ctx.setActiveTab(mapped);

      return {
        success: true,
        executedActionName: 'navigateToTab',
        message: `Navigated to the ${mapped.toUpperCase()} page — the user is now viewing it live on screen while staying connected to the call.`
      };
    }
  },
  {
    name: 'changeVoiceoverSettings',
    description: 'Changes the AI narrator voice model actor used for voiceovers in Vixora AI Studio.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        voiceName: { 
          type: Type.STRING, 
          description: 'The narrator voice name e.g. "Kore" (Vixora Signature Nigerian Voice), "Kore_Ngozi" / "Ngozi" (Lagos Vibrant Nigerian Female), "Kore_Chidinma" / "Chidinma" (Pro Nigerian English), "Aoede" (Warm Global Female), "Puck" (Viral High Energy Male), "Charon" (Deep Cinematic Male), "Fenrir" (Bold Tech Male), "Zephyr" (Smooth Studio Female).' 
        }
      },
      required: ['voiceName']
    },
    execute: async (args, ctx) => {
      ctx.setSelectedVoice(args.voiceName);
      return {
        success: true,
        executedActionName: 'changeVoiceoverSettings',
        message: `Switched AI voice narrator to "${args.voiceName}".`
      };
    }
  },
  {
    name: 'changeCaptionStyle',
    description: 'Changes the CapCut subtitle font style, color palette, or preset caption template for the video.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        templateId: { 
          type: Type.STRING, 
          enum: ['bold-yellow', 'toktok-neon', 'darkbox', 'cyber-future', 'karaoke-grad'],
          description: 'Caption template ID: "bold-yellow" (CapCut Classic), "toktok-neon" (TikTok Pop Green), "darkbox" (Minimal Dark), "cyber-future" (Cyberpunk Neon Pink), "karaoke-grad" (Karaoke Glow).' 
        }
      },
      required: ['templateId']
    },
    execute: async (args, ctx) => {
      if (ctx.setCaptionTemplate) {
        ctx.setCaptionTemplate(args.templateId);
      }
      return {
        success: true,
        executedActionName: 'changeCaptionStyle',
        message: `Updated video subtitle caption template to "${args.templateId}".`
      };
    }
  },
  {
    name: 'editVideoScript',
    description: 'Updates, rewrites, or sets the current video script or topic in the studio workspace.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        newScript: { type: Type.STRING, description: 'The updated full script text.' },
        topic: { type: Type.STRING, description: 'The video topic or headline.' }
      }
    },
    execute: async (args, ctx) => {
      if (args.newScript) {
        ctx.setGeneratedScript(args.newScript);
        ctx.setVideoScriptInput(args.newScript);
      }
      if (args.topic) {
        ctx.setScriptTopic(args.topic);
      }
      return {
        success: true,
        executedActionName: 'editVideoScript',
        message: 'Updated script and topic in video workspace.'
      };
    }
  },
  {
    name: 'generateFlyerImage',
    description: 'Generates a branded promotional flyer graphic image for a channel, video announcement, or topic, and adds it to project assets.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        headline: { type: Type.STRING, description: 'Main prominent headline text on the flyer.' },
        subheadline: { type: Type.STRING, description: 'Secondary descriptive text or call to action.' },
        themeColor: { type: Type.STRING, enum: ['orange', 'gold', 'green', 'purple'], description: 'Color palette accent for the flyer design.' },
        niche: { type: Type.STRING, description: 'Content category e.g. "Finance", "Motivation", "Tech".' }
      },
      required: ['headline']
    },
    execute: async (args, ctx) => {
      const dataUrl = createPromotionalFlyerCanvas(args.headline, args.subheadline, args.themeColor, args.niche);
      
      if (ctx.addCreatedAsset) {
        ctx.addCreatedAsset({
          id: `flyer_${Date.now()}`,
          title: args.headline,
          imageUrl: dataUrl,
          date: new Date().toLocaleDateString(),
          type: 'flyer'
        });
      }

      return {
        success: true,
        executedActionName: 'generateFlyerImage',
        data: { imageUrl: dataUrl, headline: args.headline },
        message: `Successfully generated promotional flyer graphic for "${args.headline}". Added to project assets gallery!`
      };
    }
  },
  {
    name: 'learnUserCustomSkill',
    description: 'Saves a new custom workflow rule, brand requirement, or formatting preference learned from the user into Vixora AI skill memory.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        skillName: { type: Type.STRING, description: 'Name of the rule or skill learned e.g. "Finance Shorts 15s"' },
        skillDescription: { type: Type.STRING, description: 'Detailed explanation of what the user wants.' },
        category: { type: Type.STRING, enum: ['format', 'voice', 'style', 'custom'], description: 'Category of the skill.' }
      },
      required: ['skillName', 'skillDescription']
    },
    execute: async (args, ctx) => {
      ctx.saveCustomLearnedSkill(args.skillName, args.skillDescription, undefined, args.category || 'custom');
      return {
        success: true,
        executedActionName: 'learnUserCustomSkill',
        message: `Saved custom rule "${args.skillName}" into Vixora AI skill memory.`
      };
    }
  },
  {
    name: 'setVideoPreferences',
    description: 'Updates global video creation settings like aspect ratio frame shape and target duration.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        aspectRatio: { type: Type.STRING, enum: ['vertical', 'horizontal', 'square'], description: 'Aspect ratio' },
        duration: { type: Type.STRING, description: 'Video duration e.g. "15s", "30s", "60s"' }
      }
    },
    execute: async (args, ctx) => {
      if (args.aspectRatio) ctx.setVideoRatio(args.aspectRatio);
      if (args.duration) ctx.setTargetVideoDuration(args.duration);
      return {
        success: true,
        executedActionName: 'setVideoPreferences',
        message: `Updated video layout preferences (Ratio: ${args.aspectRatio || 'unchanged'}, Duration: ${args.duration || 'unchanged'}).`
      };
    }
  },
  {
    name: 'changeMusicSettings',
    description: 'Adjusts background music track volume or extracted mood genre.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        volume: { type: Type.NUMBER, description: 'Volume level from 0.0 to 1.0 e.g. 0.15' },
        mood: { type: Type.STRING, description: 'Extracted mood e.g. "motivational", "chill", "epic", "cinematic"' }
      }
    },
    execute: async (args, ctx) => {
      if (args.volume !== undefined && ctx.setGlobalMusicVolume) {
        ctx.setGlobalMusicVolume(args.volume);
      }
      if (args.mood && ctx.setGlobalExtractedMood) {
        ctx.setGlobalExtractedMood(args.mood);
      }
      return {
        success: true,
        executedActionName: 'changeMusicSettings',
        message: 'Updated background music settings.'
      };
    }
  },
  {
    name: 'directVideoMotionGraphics',
    description: 'Runs or reconfigures Phase 4 AI Director to apply cinematic camera motion, 2D motion graphics, animated badges, lower-thirds, color grading, and dynamic transitions to the video.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        directorStyle: {
          type: Type.STRING,
          enum: ['viral_social', 'cinematic_motivational', 'commercial_brand', 'educational_explainer', 'narrative_story'],
          description: 'The directorial editing style: "viral_social", "cinematic_motivational", "commercial_brand", "educational_explainer", or "narrative_story".'
        }
      }
    },
    execute: async (args, ctx) => {
      if (ctx.handleDirectVideo) {
        await ctx.handleDirectVideo(args.directorStyle);
        return {
          success: true,
          executedActionName: 'directVideoMotionGraphics',
          message: `AI Director successfully applied "${args.directorStyle || 'viral_social'}" motion graphics, camera moves, and color grading to your footage!`
        };
      }
      return {
        success: false,
        executedActionName: 'directVideoMotionGraphics',
        message: 'AI Director is ready once video clips are sourced.'
      };
    }
  },
  {
    name: 'manageGitHubRepositories',
    description: 'Connects to the user\'s GitHub account to check connection status, list all repositories (including Vixora repos), inspect a repository\'s file tree, read a file, or create a new repository.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          enum: ['status', 'list', 'tree', 'read_file', 'create'],
          description: 'Action to perform: "status", "list" (all repos), "tree" (inspect files in owner/repo), "read_file", or "create" (new repo).'
        },
        fullName: { type: Type.STRING, description: 'Repository full name like "owner/repo" (required for tree and read_file).' },
        filePath: { type: Type.STRING, description: 'File path inside repo for read_file e.g. "src/App.tsx".' },
        repoName: { type: Type.STRING, description: 'New repository name for "create" action.' },
        description: { type: Type.STRING, description: 'Repository description for "create".' },
        isPrivate: { type: Type.BOOLEAN, description: 'Whether the newly created repo should be private.' }
      },
      required: ['action']
    },
    execute: async (args, ctx) => {
      const action = args.action || 'list';
      ctx.onCodingProgress?.({
        step: 1,
        totalSteps: 3,
        stepName: 'Connecting to GitHub API',
        detail: `Executing GitHub repository action "${action}"...`,
        percent: 35,
        isComplete: false,
        mode: 'repo'
      });

      if (action === 'status') {
        const res = await fetch('/api/github/status');
        const data = await res.json();
        if (!data.connected) {
          return {
            success: false,
            executedActionName: 'manageGitHubRepositories',
            message: 'GitHub is not connected yet. Click the GitHub badge in the chat header to connect your Personal Access Token.'
          };
        }
        return {
          success: true,
          executedActionName: 'manageGitHubRepositories',
          message: `Connected to GitHub as @${data.user.login} (${data.user.public_repos} public, ${data.user.total_private_repos} private repos).`
        };
      }

      if (action === 'list') {
        const res = await fetch('/api/github/repos');
        const data = await res.json();
        if (!res.ok || !data.ok) {
          return {
            success: false,
            executedActionName: 'manageGitHubRepositories',
            message: data.error || 'Could not list GitHub repositories. Make sure GitHub is connected.'
          };
        }
        ctx.onCodingProgress?.({
          step: 3,
          totalSteps: 3,
          stepName: 'Repositories Loaded',
          detail: `Retrieved ${data.count} GitHub repositories.`,
          percent: 100,
          isComplete: true,
          mode: 'repo'
        });
        const codingResult: CodingResultData = {
          kind: 'repos',
          title: `GitHub Repositories (${data.count})`,
          summary: `Found ${data.count} repositories in your GitHub account.`,
          repos: data.repos
        };
        return {
          success: true,
          executedActionName: 'manageGitHubRepositories',
          message: `Listed ${data.count} GitHub repositories: ${(data.repos || []).slice(0, 6).map((r: any) => r.full_name).join(', ')}`,
          data: { codingResult }
        };
      }

      if (action === 'create') {
        const res = await fetch('/api/github/repos/create', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: args.repoName || `vixora-project-${Date.now().toString().slice(-4)}`,
            description: args.description,
            isPrivate: args.isPrivate
          })
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          return { success: false, executedActionName: 'manageGitHubRepositories', message: data.error || 'Failed to create repository.' };
        }
        const codingResult: CodingResultData = {
          kind: 'repos',
          title: `Created ${data.repo.full_name}`,
          summary: `Repository ${data.repo.full_name} is ready on GitHub.`,
          fullName: data.repo.full_name,
          repoUrl: data.repo.html_url,
          branch: data.repo.default_branch,
          repos: [{ ...data.repo, language: 'New' }]
        };
        return {
          success: true,
          executedActionName: 'manageGitHubRepositories',
          message: `Created GitHub repository ${data.repo.full_name} (${data.repo.html_url}).`,
          data: { codingResult }
        };
      }

      if (action === 'tree' && args.fullName) {
        const res = await fetch(`/api/github/repos/tree?full_name=${encodeURIComponent(args.fullName)}`);
        const data = await res.json();
        if (!res.ok || !data.ok) {
          return { success: false, executedActionName: 'manageGitHubRepositories', message: data.error || 'Failed to read repository tree.' };
        }
        const fileList = (data.files || []).slice(0, 50).map((f: any) => f.path).join('\n');
        return {
          success: true,
          executedActionName: 'manageGitHubRepositories',
          message: `Files in ${args.fullName} (${data.default_branch}):\n${fileList}`
        };
      }

      if (action === 'read_file' && args.fullName && args.filePath) {
        const res = await fetch(`/api/github/repos/file?full_name=${encodeURIComponent(args.fullName)}&path=${encodeURIComponent(args.filePath)}`);
        const data = await res.json();
        if (!res.ok || !data.ok) {
          return { success: false, executedActionName: 'manageGitHubRepositories', message: data.error || 'Failed to read file.' };
        }
        const codingResult: CodingResultData = {
          kind: 'modify',
          title: `${args.fullName} — ${args.filePath}`,
          summary: `Inspected ${args.filePath} (${data.size} bytes).`,
          fullName: args.fullName,
          repoUrl: `https://github.com/${args.fullName}`,
          files: [{ path: data.path, content: data.content }]
        };
        return {
          success: true,
          executedActionName: 'manageGitHubRepositories',
          message: `Read ${args.filePath} from ${args.fullName}.`,
          data: { codingResult }
        };
      }

      return { success: false, executedActionName: 'manageGitHubRepositories', message: 'Missing required parameters for GitHub repository action.' };
    }
  },
  {
    name: 'buildWebsiteOrAppOnGitHub',
    description: 'ONLY use when the user explicitly wants to create or push a project to a GitHub repository. For creating mini apps, tools, or custom features inside Vixora Studio without GitHub, always use createInAppMiniApp instead.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        prompt: { type: Type.STRING, description: 'Detailed description of the website or web app to create.' },
        repoName: { type: Type.STRING, description: 'Desired new GitHub repository name (slug e.g. "acme-agency-site").' },
        existingRepoFullName: { type: Type.STRING, description: 'Optional existing "owner/repo" to push the built app into.' },
        appType: {
          type: Type.STRING,
          enum: ['website', 'webapp', 'landing', 'dashboard', 'portfolio', 'ecommerce'],
          description: 'Category of app or website to architect.'
        },
        isPrivate: { type: Type.BOOLEAN, description: 'Create as private repository if true (default false).' },
        deployPages: { type: Type.BOOLEAN, description: 'Enable GitHub Pages automatically if public (default true).' }
      },
      required: ['prompt']
    },
    execute: async (args, ctx) => {
      ctx.onCodingProgress?.({
        step: 1,
        totalSteps: 5,
        stepName: 'Analyzing Requirements & Repo Setup',
        detail: `Preparing GitHub repository and architecture plan for "${args.repoName || 'your app'}"...`,
        percent: 20,
        isComplete: false,
        mode: 'build'
      });

      const timer = setTimeout(() => {
        ctx.onCodingProgress?.({
          step: 3,
          totalSteps: 5,
          stepName: 'Writing Production Code & UI Components',
          detail: 'Synthesizing responsive HTML, modern CSS, interactive JS logic, and documentation...',
          percent: 62,
          isComplete: false,
          mode: 'build'
        });
      }, 2200);

      try {
        const res = await fetch('/api/github/build-app', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: args.prompt,
            repoName: args.repoName,
            existingRepoFullName: args.existingRepoFullName,
            appType: args.appType || 'webapp',
            isPrivate: args.isPrivate ?? false,
            deployPages: args.deployPages ?? true
          })
        });
        clearTimeout(timer);
        const data = await res.json();
        if (!res.ok || !data.ok) {
          return {
            success: false,
            executedActionName: 'buildWebsiteOrAppOnGitHub',
            message: data.error || 'Failed to build website/app on GitHub.'
          };
        }

        ctx.onCodingProgress?.({
          step: 5,
          totalSteps: 5,
          stepName: 'Committed to GitHub & Preview Ready',
          detail: `Pushed ${data.result.files?.length || 0} files to ${data.result.fullName} (${data.result.branch}).`,
          percent: 100,
          isComplete: true,
          mode: 'build'
        });

        const r = data.result;
        const codingResult: CodingResultData = {
          kind: 'build',
          title: r.appTitle || r.fullName,
          summary: r.summary,
          fullName: r.fullName,
          repoUrl: r.repoUrl,
          branch: r.branch,
          commitSha: r.commitSha,
          commitUrl: r.commitUrl,
          pagesUrl: r.pagesUrl,
          files: r.files,
          previewHtml: r.previewHtml
        };

        return {
          success: true,
          executedActionName: 'buildWebsiteOrAppOnGitHub',
          message: `Built "${r.appTitle}" and committed ${r.files?.length || 0} files to GitHub repo ${r.fullName} (${r.repoUrl}).`,
          data: { codingResult }
        };
      } catch (err: any) {
        clearTimeout(timer);
        return {
          success: false,
          executedActionName: 'buildWebsiteOrAppOnGitHub',
          message: err?.message || 'Unexpected error while building app on GitHub.'
        };
      }
    }
  },
  {
    name: 'modifyGitHubRepository',
    description: 'Reads an existing GitHub repository (defaults to Vixora Studio own repo "Bethelincovibetv/Visora1.2" if the user asks to update Vixora/this app), applies AI code modifications/bug fixes/new features, and commits the updated files directly to GitHub.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        fullName: { type: Type.STRING, description: 'Target GitHub repository in "owner/repo" format (defaults to "Bethelincovibetv/Visora1.2" for Vixora/this app).' },
        instruction: { type: Type.STRING, description: 'Exact changes, features, or fixes to implement in the repository.' },
        branch: { type: Type.STRING, description: 'Optional branch name (defaults to repo default branch).' },
        targetFilePaths: { type: Type.STRING, description: 'Optional comma-separated relative file paths to focus on.' }
      },
      required: ['instruction']
    },
    execute: async (args, ctx) => {
      const rawRepo = String(args.fullName || '').trim();
      const targetRepo =
        !rawRepo || ['self', 'vixora', 'visora', 'app', 'this app', 'default'].includes(rawRepo.toLowerCase())
          ? 'Bethelincovibetv/Visora1.2'
          : rawRepo;

      ctx.onCodingProgress?.({
        step: 1,
        totalSteps: 4,
        stepName: 'Fetching Repository Codebase',
        detail: `Reading file tree and source files from ${targetRepo}...`,
        percent: 28,
        isComplete: false,
        mode: 'modify'
      });

      const timer = setTimeout(() => {
        ctx.onCodingProgress?.({
          step: 3,
          totalSteps: 4,
          stepName: 'Generating Code Modifications & Commit',
          detail: `Applying requested updates to ${targetRepo}...`,
          percent: 72,
          isComplete: false,
          mode: 'modify'
        });
      }, 2000);

      try {
        const targetFilePaths = typeof args.targetFilePaths === 'string' && args.targetFilePaths.trim()
          ? args.targetFilePaths.split(',').map((s: string) => s.trim()).filter(Boolean)
          : undefined;

        const res = await fetch('/api/github/modify-repo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fullName: targetRepo,
            instruction: args.instruction,
            branch: args.branch,
            targetFilePaths
          })
        });
        clearTimeout(timer);
        const data = await res.json();
        if (!res.ok || !data.ok) {
          return {
            success: false,
            executedActionName: 'modifyGitHubRepository',
            message: data.error || `Failed to modify ${args.fullName}.`
          };
        }

        ctx.onCodingProgress?.({
          step: 4,
          totalSteps: 4,
          stepName: 'Committed Updates to GitHub',
          detail: `Updated ${data.result.files?.length || 0} files on ${data.result.fullName}.`,
          percent: 100,
          isComplete: true,
          mode: 'modify'
        });

        const r = data.result;
        const codingResult: CodingResultData = {
          kind: 'modify',
          title: `Updated ${r.fullName}`,
          summary: r.summary,
          fullName: r.fullName,
          repoUrl: r.repoUrl,
          branch: r.branch,
          commitSha: r.commitSha,
          commitUrl: r.commitUrl,
          files: r.files,
          previewHtml: r.previewHtml
        };

        return {
          success: true,
          executedActionName: 'modifyGitHubRepository',
          message: `Successfully modified ${r.fullName} (${r.files?.length || 0} files updated, commit ${String(r.commitSha || '').slice(0, 7)}).`,
          data: { codingResult }
        };
      } catch (err: any) {
        clearTimeout(timer);
        return {
          success: false,
          executedActionName: 'modifyGitHubRepository',
          message: err?.message || 'Unexpected error modifying GitHub repository.'
        };
      }
    }
  },
  {
    name: 'selfDiagnoseAndUpdateVixora',
    description: 'Runs self-diagnostics (TypeScript compiler check & workspace scan) on Vixora itself, automatically repairs bugs or applies requested self-updates to Vixora source files with automatic rollback protection, and optionally pushes the verified Vixora codebase to GitHub.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        issueDescription: { type: Type.STRING, description: 'Description of the bug/problem to fix or self-update improvement to apply to Vixora.' },
        targetFiles: { type: Type.STRING, description: 'Optional comma-separated file paths inside Vixora workspace to inspect.' },
        autoApply: { type: Type.BOOLEAN, description: 'Whether to apply and verify the fix automatically (default true).' },
        pushToGitHubRepo: { type: Type.STRING, description: 'Optional "owner/repo" (e.g. a Vixora GitHub repo) to push verified updates to.' },
        syncFullWorkspace: { type: Type.BOOLEAN, description: 'If true, pushes the complete Vixora codebase cleanly to pushToGitHubRepo or a new vixora-studio repo.' }
      }
    },
    execute: async (args, ctx) => {
      if (args.syncFullWorkspace) {
        ctx.onCodingProgress?.({
          step: 2,
          totalSteps: 4,
          stepName: 'Packaging Vixora Workspace Source',
          detail: 'Collecting clean Vixora files (excluding secrets & build artifacts) and syncing to GitHub...',
          percent: 55,
          isComplete: false,
          mode: 'self-heal'
        });
        const targetRepo =
          String(args.pushToGitHubRepo || '').trim() || 'Bethelincovibetv/Visora1.2';
        const syncRes = await fetch('/api/github/sync-vixora', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fullName: targetRepo,
            commitMessage: args.issueDescription || 'chore: sync Vixora AI Studio codebase'
          })
        });
        const syncData = await syncRes.json();
        if (!syncRes.ok || !syncData.ok) {
          return {
            success: false,
            executedActionName: 'selfDiagnoseAndUpdateVixora',
            message: syncData.error || 'Failed to sync Vixora codebase to GitHub.'
          };
        }
        const r = syncData.result;
        const codingResult: CodingResultData = {
          kind: 'sync',
          title: `Synced Vixora → ${r.fullName}`,
          summary: r.summary,
          fullName: r.fullName,
          repoUrl: r.repoUrl,
          branch: r.branch,
          commitSha: r.commitSha,
          commitUrl: r.commitUrl,
          files: r.files
        };
        return {
          success: true,
          executedActionName: 'selfDiagnoseAndUpdateVixora',
          message: `Synced Vixora codebase to GitHub repository ${r.fullName} (${r.repoUrl}).`,
          data: { codingResult }
        };
      }

      ctx.onCodingProgress?.({
        step: 1,
        totalSteps: 4,
        stepName: 'Running Vixora Self-Diagnostics',
        detail: 'Scanning workspace files and running TypeScript compiler verification...',
        percent: 25,
        isComplete: false,
        mode: 'self-heal'
      });

      const timer = setTimeout(() => {
        ctx.onCodingProgress?.({
          step: 3,
          totalSteps: 4,
          stepName: 'Synthesizing & Verifying Self-Update',
          detail: 'Generating safe patches, verifying compilation, and checking rollback guardrails...',
          percent: 70,
          isComplete: false,
          mode: 'self-heal'
        });
      }, 2200);

      try {
        const targetFiles = typeof args.targetFiles === 'string' && args.targetFiles.trim()
          ? args.targetFiles.split(',').map((s: string) => s.trim()).filter(Boolean)
          : undefined;

        const res = await fetch('/api/coder/self-heal', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            issueDescription: args.issueDescription,
            targetFiles,
            autoApply: args.autoApply !== undefined ? args.autoApply : true,
            pushToGitHubRepo: args.pushToGitHubRepo
          })
        });
        clearTimeout(timer);
        const data = await res.json();
        if (!res.ok || !data.ok) {
          return {
            success: false,
            executedActionName: 'selfDiagnoseAndUpdateVixora',
            message: data.error || 'Self-diagnosis failed.'
          };
        }

        const r = data.result;
        ctx.onCodingProgress?.({
          step: 4,
          totalSteps: 4,
          stepName: r.applied ? 'Self-Update Verified & Applied' : 'Self-Diagnostic Complete',
          detail: r.summary,
          percent: 100,
          isComplete: true,
          mode: 'self-heal'
        });

        const codingResult: CodingResultData = {
          kind: 'self-heal',
          title: r.applied ? 'Vixora Self-Update Applied' : r.rolledBack ? 'Patch Rolled Back Safely' : 'Vixora Diagnostics Report',
          summary: r.summary,
          diagnosis: r.diagnosis,
          diagnostics: r.diagnosticsAfter || r.diagnosticsBefore,
          applied: r.applied,
          rolledBack: r.rolledBack,
          files: r.files,
          fullName: r.repoSync?.full_name,
          repoUrl: r.repoSync?.repoUrl,
          commitSha: r.repoSync?.commitSha,
          commitUrl: r.repoSync?.commitUrl
        };

        return {
          success: true,
          executedActionName: 'selfDiagnoseAndUpdateVixora',
          message: r.summary,
          data: { codingResult }
        };
      } catch (err: any) {
        clearTimeout(timer);
        return {
          success: false,
          executedActionName: 'selfDiagnoseAndUpdateVixora',
          message: err?.message || 'Unexpected error during Vixora self-diagnosis.'
        };
      }
    }
  },
  {
    name: 'deployToVercel',
    description: 'Deploys websites and web applications live to Vercel using the server-side VERCEL_TOKEN secret. Can: (1) check Vercel connection status, (2) list Vercel projects, (3) build a brand-new website/app from a prompt and deploy it straight to Vercel (with optional GitHub repo push), (4) deploy an existing GitHub repository to Vercel, (5) deploy Vixora Studio workspace to Vercel, or (6) check deployment status.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          enum: ['status', 'list_projects', 'build_and_deploy', 'deploy_github_repo', 'deploy_vixora', 'check_deployment'],
          description: 'Vercel action: "status", "list_projects", "build_and_deploy" (build app from prompt & deploy), "deploy_github_repo", "deploy_vixora", or "check_deployment".'
        },
        prompt: { type: Type.STRING, description: 'Website/app prompt when action is "build_and_deploy".' },
        projectName: { type: Type.STRING, description: 'Vercel project slug name (lowercase letters, digits, hyphens).' },
        appType: {
          type: Type.STRING,
          enum: ['website', 'webapp', 'landing', 'dashboard', 'portfolio', 'ecommerce'],
          description: 'Category of website/app for "build_and_deploy".'
        },
        fullName: { type: Type.STRING, description: 'GitHub repository "owner/repo" when action is "deploy_github_repo".' },
        branch: { type: Type.STRING, description: 'Optional GitHub branch when deploying a GitHub repo.' },
        deploymentId: { type: Type.STRING, description: 'Vercel deployment ID (dpl_...) for "check_deployment".' },
        alsoPushToGitHub: { type: Type.BOOLEAN, description: 'If true during build_and_deploy, also creates/commits a GitHub repository.' },
        target: { type: Type.STRING, enum: ['production', 'preview'], description: 'Deployment target environment (default production).' }
      },
      required: ['action']
    },
    execute: async (args, ctx) => {
      const action = args.action || 'build_and_deploy';

      if (action === 'status') {
        const res = await fetch('/api/vercel/status');
        const data = await res.json();
        if (!data.connected) {
          return {
            success: false,
            executedActionName: 'deployToVercel',
            message: data.error || 'Vercel secret token (VERCEL_TOKEN) is not configured in server secrets yet.'
          };
        }
        return {
          success: true,
          executedActionName: 'deployToVercel',
          message: `Vercel is connected as ${data.user?.name || data.user?.username} (@${data.user?.username}) via server secret.`
        };
      }

      if (action === 'list_projects') {
        ctx.onCodingProgress?.({
          step: 1,
          totalSteps: 2,
          stepName: 'Fetching Vercel Projects',
          detail: 'Reading deployed Vercel projects from your account...',
          percent: 45,
          isComplete: false,
          mode: 'vercel'
        });
        const res = await fetch('/api/vercel/projects');
        const data = await res.json();
        if (!res.ok || !data.ok) {
          return {
            success: false,
            executedActionName: 'deployToVercel',
            message: data.error || 'Failed to fetch Vercel projects.'
          };
        }
        ctx.onCodingProgress?.({
          step: 2,
          totalSteps: 2,
          stepName: 'Vercel Projects Loaded',
          detail: `Found ${data.count} Vercel projects.`,
          percent: 100,
          isComplete: true,
          mode: 'vercel'
        });
        const codingResult: CodingResultData = {
          kind: 'vercel',
          title: `Vercel Projects (${data.count})`,
          summary: `Retrieved ${data.count} projects from your Vercel account.`,
          vercelProjects: data.projects
        };
        return {
          success: true,
          executedActionName: 'deployToVercel',
          message: `Listed ${data.count} Vercel projects: ${(data.projects || []).slice(0, 6).map((p: any) => p.name).join(', ')}`,
          data: { codingResult }
        };
      }

      if (action === 'check_deployment' && args.deploymentId) {
        const res = await fetch(`/api/vercel/deployment/${encodeURIComponent(args.deploymentId)}`);
        const data = await res.json();
        if (!res.ok || !data.ok) {
          return {
            success: false,
            executedActionName: 'deployToVercel',
            message: data.error || 'Failed to check Vercel deployment.'
          };
        }
        const d = data.deployment;
        const codingResult: CodingResultData = {
          kind: 'vercel',
          title: `Vercel: ${d.projectName}`,
          summary: `Deployment ${d.deploymentId} state is ${d.readyState}.`,
          liveUrl: d.liveUrl,
          deploymentUrl: d.deploymentUrl,
          inspectorUrl: d.inspectorUrl,
          deploymentId: d.deploymentId,
          readyState: d.readyState
        };
        return {
          success: true,
          executedActionName: 'deployToVercel',
          message: `Vercel deployment ${d.projectName} is ${d.readyState}${d.liveUrl ? ` at ${d.liveUrl}` : ''}.`,
          data: { codingResult }
        };
      }

      if (action === 'deploy_github_repo') {
        if (!args.fullName) {
          return {
            success: false,
            executedActionName: 'deployToVercel',
            message: 'Please provide the GitHub repository in "owner/repo" format to deploy to Vercel.'
          };
        }
        ctx.onCodingProgress?.({
          step: 1,
          totalSteps: 4,
          stepName: 'Pulling GitHub Repository Files',
          detail: `Reading source tree from ${args.fullName} for Vercel deployment...`,
          percent: 25,
          isComplete: false,
          mode: 'vercel'
        });
        const timer = setTimeout(() => {
          ctx.onCodingProgress?.({
            step: 3,
            totalSteps: 4,
            stepName: 'Uploading & Building on Vercel',
            detail: `Deploying ${args.fullName} to Vercel production edge network...`,
            percent: 72,
            isComplete: false,
            mode: 'vercel'
          });
        }, 2000);
        try {
          const res = await fetch('/api/vercel/deploy-repo', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              fullName: args.fullName,
              projectName: args.projectName,
              branch: args.branch,
              target: args.target || 'production'
            })
          });
          clearTimeout(timer);
          const data = await res.json();
          if (!res.ok || !data.ok) {
            return {
              success: false,
              executedActionName: 'deployToVercel',
              message: data.error || `Failed to deploy ${args.fullName} to Vercel.`
            };
          }
          const r = data.result;
          if (data.registeredApp) {
            syncFirebaseSaveRegisteredApp(data.registeredApp).catch(() => {});
            ctx.onRegistryUpdated?.();
          }
          ctx.onCodingProgress?.({
            step: 4,
            totalSteps: 4,
            stepName: `Vercel ${r.readyState}`,
            detail: r.liveUrl ? `Live URL: ${r.liveUrl}` : `Deployment ID: ${r.deploymentId}`,
            percent: 100,
            isComplete: true,
            mode: 'vercel'
          });
          const codingResult: CodingResultData = {
            kind: 'vercel',
            title: r.appTitle || `${args.fullName} on Vercel`,
            summary: r.summary,
            fullName: r.fullName,
            repoUrl: r.repoUrl,
            branch: r.branch,
            liveUrl: r.liveUrl,
            deploymentUrl: r.deploymentUrl,
            inspectorUrl: r.inspectorUrl,
            deploymentId: r.deploymentId,
            readyState: r.readyState
          };
          return {
            success: true,
            executedActionName: 'deployToVercel',
            message: `Deployed ${args.fullName} to Vercel (${r.readyState})${r.liveUrl ? ` — Live URL: ${r.liveUrl}` : ''} and registered in App Registry.`,
            data: { codingResult }
          };
        } catch (err: any) {
          clearTimeout(timer);
          return {
            success: false,
            executedActionName: 'deployToVercel',
            message: err?.message || 'Unexpected error deploying GitHub repo to Vercel.'
          };
        }
      }

      if (action === 'deploy_vixora') {
        ctx.onCodingProgress?.({
          step: 1,
          totalSteps: 3,
          stepName: 'Packaging Vixora Studio for Vercel',
          detail: 'Collecting clean Vixora workspace source files (excluding secrets)...',
          percent: 35,
          isComplete: false,
          mode: 'vercel'
        });
        try {
          const res = await fetch('/api/vercel/deploy-vixora', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              projectName: args.projectName || 'vixora-studio',
              target: args.target || 'production'
            })
          });
          const data = await res.json();
          if (!res.ok || !data.ok) {
            return {
              success: false,
              executedActionName: 'deployToVercel',
              message: data.error || 'Failed to deploy Vixora Studio to Vercel.'
            };
          }
          const r = data.result;
          if (data.registeredApp) {
            syncFirebaseSaveRegisteredApp(data.registeredApp).catch(() => {});
            ctx.onRegistryUpdated?.();
          }
          ctx.onCodingProgress?.({
            step: 3,
            totalSteps: 3,
            stepName: `Vercel ${r.readyState}`,
            detail: r.liveUrl ? `Live URL: ${r.liveUrl}` : `Deployment ID: ${r.deploymentId}`,
            percent: 100,
            isComplete: true,
            mode: 'vercel'
          });
          const codingResult: CodingResultData = {
            kind: 'vercel',
            title: r.appTitle || 'Vixora Studio on Vercel',
            summary: r.summary,
            liveUrl: r.liveUrl,
            deploymentUrl: r.deploymentUrl,
            inspectorUrl: r.inspectorUrl,
            deploymentId: r.deploymentId,
            readyState: r.readyState
          };
          return {
            success: true,
            executedActionName: 'deployToVercel',
            message: `Deployed Vixora Studio to Vercel (${r.readyState})${r.liveUrl ? ` — Live URL: ${r.liveUrl}` : ''} and registered in App Registry.`,
            data: { codingResult }
          };
        } catch (err: any) {
          return {
            success: false,
            executedActionName: 'deployToVercel',
            message: err?.message || 'Unexpected error deploying Vixora Studio to Vercel.'
          };
        }
      }

      // Default: build_and_deploy
      if (!args.prompt) {
        return {
          success: false,
          executedActionName: 'deployToVercel',
          message: 'Please describe the website or web app you want me to build and deploy on Vercel.'
        };
      }

      ctx.onCodingProgress?.({
        step: 1,
        totalSteps: 4,
        stepName: 'Architecting Website & Vercel Bundle',
        detail: `Designing responsive UI and production files for "${args.projectName || 'your site'}"...`,
        percent: 25,
        isComplete: false,
        mode: 'vercel'
      });

      const timer = setTimeout(() => {
        ctx.onCodingProgress?.({
          step: 3,
          totalSteps: 4,
          stepName: 'Deploying to Vercel Edge Network',
          detail: 'Uploading production bundle to Vercel and waiting for live URL...',
          percent: 75,
          isComplete: false,
          mode: 'vercel'
        });
      }, 2400);

      try {
        const res = await fetch('/api/vercel/deploy-app', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: args.prompt,
            projectName: args.projectName,
            appType: args.appType || 'website',
            target: args.target || 'production',
            alsoPushToGitHub: args.alsoPushToGitHub ?? false
          })
        });
        clearTimeout(timer);
        const data = await res.json();
        if (!res.ok || !data.ok) {
          return {
            success: false,
            executedActionName: 'deployToVercel',
            message: data.error || 'Failed to build and deploy website to Vercel.'
          };
        }

        const r = data.result;
        if (data.registeredApp) {
          syncFirebaseSaveRegisteredApp(data.registeredApp).catch(() => {});
          ctx.onRegistryUpdated?.();
        }
        ctx.onCodingProgress?.({
          step: 4,
          totalSteps: 4,
          stepName: `Deployed (${r.readyState})`,
          detail: r.liveUrl ? `Live on Vercel: ${r.liveUrl}` : `Deployment ID: ${r.deploymentId}`,
          percent: 100,
          isComplete: true,
          mode: 'vercel'
        });

        const codingResult: CodingResultData = {
          kind: 'vercel',
          title: r.appTitle || r.projectName,
          summary: r.summary,
          fullName: r.github?.fullName,
          repoUrl: r.github?.repoUrl,
          commitSha: r.github?.commitSha,
          commitUrl: r.github?.commitUrl,
          liveUrl: r.liveUrl,
          deploymentUrl: r.deploymentUrl,
          inspectorUrl: r.inspectorUrl,
          deploymentId: r.deploymentId,
          readyState: r.readyState,
          files: r.files,
          previewHtml: r.previewHtml
        };

        return {
          success: true,
          executedActionName: 'deployToVercel',
          message: `Built "${r.appTitle}" and deployed to Vercel (${r.readyState})${r.liveUrl ? ` — Live URL: ${r.liveUrl}` : ''} and synced to App Registry.`,
          data: { codingResult }
        };
      } catch (err: any) {
        clearTimeout(timer);
        return {
          success: false,
          executedActionName: 'deployToVercel',
          message: err?.message || 'Unexpected error during Vercel deployment.'
        };
      }
    }
  },
  {
    name: 'createInAppMiniApp',
    description: 'Designs, builds, and installs an interactive Mini App or custom feature-tool directly INSIDE Vixora Studio (NOT on GitHub or Vercel). Users can immediately run, use, edit, and revisit it in the Mini Apps Studio inside Vixora.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        prompt: {
          type: Type.STRING,
          description: 'Detailed description of the mini app, tool, tracker, calculator, game, or feature to build or update inside Vixora.'
        },
        name: {
          type: Type.STRING,
          description: 'Short clear name for the mini app (2-5 words).'
        },
        category: {
          type: Type.STRING,
          enum: ['productivity', 'creator', 'finance', 'utility', 'game', 'analytics'],
          description: 'Category for organizing the mini app inside Vixora.'
        },
        existingAppId: {
          type: Type.STRING,
          description: 'Optional ID or exact name of an existing in-app mini app to upgrade/modify instead of creating a duplicate.'
        }
      },
      required: ['prompt']
    },
    execute: async (args, ctx) => {
      const targetName = String(args.name || '').trim();
      let matchedExistingId = typeof args.existingAppId === 'string' ? args.existingAppId.trim() : '';
      let matchedExistingHtml: string | undefined;

      if (!matchedExistingId && ctx.miniApps && ctx.miniApps.length > 0 && targetName) {
        const foundByName = ctx.miniApps.find(
          (a) => a.name.toLowerCase() === targetName.toLowerCase() || a.id === targetName
        );
        if (foundByName) {
          matchedExistingId = foundByName.id;
          matchedExistingHtml = foundByName.html;
        }
      } else if (matchedExistingId && ctx.miniApps) {
        const foundById = ctx.miniApps.find(
          (a) => a.id === matchedExistingId || a.name.toLowerCase() === matchedExistingId.toLowerCase()
        );
        if (foundById) {
          matchedExistingId = foundById.id;
          matchedExistingHtml = foundById.html;
        }
      }

      ctx.onCodingProgress?.({
        step: 1,
        totalSteps: 4,
        stepName: matchedExistingId ? 'Loading Existing Mini App' : 'Designing In-App Mini App',
        detail: `Architecting "${targetName || 'your custom feature'}" inside Vixora Studio (no GitHub repo)...`,
        percent: 24,
        isComplete: false,
        mode: 'mini-app'
      });

      const timer = setTimeout(() => {
        if (ctx.abortSignal?.aborted) return;
        ctx.onCodingProgress?.({
          step: 3,
          totalSteps: 4,
          stepName: 'Building Interactive UI & Persistent State',
          detail: 'Writing complete interactive HTML, CSS, JavaScript & installing into your Mini Apps Studio...',
          percent: 72,
          isComplete: false,
          mode: 'mini-app'
        });
      }, 1500);

      try {
        const res = await fetch('/api/mini-apps/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: ctx.abortSignal,
          body: JSON.stringify({
            prompt: args.prompt,
            name: targetName || undefined,
            category: args.category,
            existingAppId: matchedExistingId || undefined,
            existingHtml: matchedExistingHtml
          })
        });
        clearTimeout(timer);
        const data = await res.json();
        if (!res.ok || !data.ok || !data.app) {
          return {
            success: false,
            executedActionName: 'createInAppMiniApp',
            message: data?.error || 'Failed to build in-app mini app.'
          };
        }

        const app: VixoraMiniAppItem = data.app;
        ctx.onSaveMiniApp?.(app);
        if (data.registeredApp) {
          syncFirebaseSaveRegisteredApp(data.registeredApp).catch(() => {});
          ctx.onRegistryUpdated?.();
        }

        ctx.onCodingProgress?.({
          step: 4,
          totalSteps: 4,
          stepName: 'Mini App Installed in Vixora',
          detail: `"${app.name}" is saved inside Mini Apps Studio and ready to launch!`,
          percent: 100,
          isComplete: true,
          mode: 'mini-app'
        });

        const codingResult: CodingResultData = {
          kind: 'mini-app',
          miniAppId: app.id,
          miniAppCategory: app.category,
          title: app.name,
          summary: `${app.description} — ${app.summary}`,
          previewHtml: app.html,
          files: [{ path: `${app.slug || 'mini-app'}.html`, content: app.html, reason: 'Self-contained Vixora Mini App' }]
        };

        return {
          success: true,
          executedActionName: 'createInAppMiniApp',
          message: `Built and installed Mini App "${app.name}" inside Vixora Studio (no GitHub used). Users can open and use it anytime from Mini Apps!`,
          data: { codingResult, miniApp: app }
        };
      } catch (err: any) {
        clearTimeout(timer);
        if (err?.name === 'AbortError' || ctx.abortSignal?.aborted) {
          return {
            success: false,
            executedActionName: 'createInAppMiniApp',
            message: 'Mini app generation stopped by user.'
          };
        }
        return {
          success: false,
          executedActionName: 'createInAppMiniApp',
          message: err?.message || 'Unexpected error creating mini app.'
        };
      }
    }
  },
  {
    name: 'manageInAppMiniApps',
    description: 'Lists, opens, or deletes custom Mini Apps installed inside Vixora Studio.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          enum: ['list', 'open', 'delete'],
          description: 'Whether to list all installed mini apps, open one in Mini Apps Studio, or delete one.'
        },
        appIdOrName: {
          type: Type.STRING,
          description: 'Mini app ID or name when action is "open" or "delete".'
        }
      },
      required: ['action']
    },
    execute: async (args, ctx) => {
      const action = String(args.action || 'list').toLowerCase();
      let apps = ctx.miniApps || [];
      try {
        const res = await fetch('/api/mini-apps');
        const data = await res.json();
        if (res.ok && data.ok && Array.isArray(data.apps) && data.apps.length > 0) {
          apps = data.apps;
        }
      } catch {}

      if (action === 'open') {
        const target = String(args.appIdOrName || '').trim().toLowerCase();
        const found = target
          ? apps.find(a => a.id.toLowerCase() === target || a.name.toLowerCase().includes(target) || a.slug.toLowerCase() === target)
          : apps[0];
        if (!found) {
          ctx.setActiveTab('mini-apps');
          return {
            success: true,
            executedActionName: 'manageInAppMiniApps',
            message: 'Opened Mini Apps Studio.'
          };
        }
        if (ctx.onOpenMiniApp) {
          ctx.onOpenMiniApp(found.id);
        } else {
          ctx.setActiveTab('mini-apps');
        }
        return {
          success: true,
          executedActionName: 'manageInAppMiniApps',
          message: `Opened Mini App "${found.name}" inside Vixora Studio.`
        };
      }

      if (action === 'delete') {
        const target = String(args.appIdOrName || '').trim().toLowerCase();
        const found = apps.find(a => a.id.toLowerCase() === target || a.name.toLowerCase().includes(target));
        if (!found) {
          return {
            success: false,
            executedActionName: 'manageInAppMiniApps',
            message: `Could not find a mini app matching "${args.appIdOrName}".`
          };
        }
        await fetch(`/api/mini-apps/${encodeURIComponent(found.id)}`, { method: 'DELETE' }).catch(() => {});
        ctx.onDeleteMiniApp?.(found.id);
        return {
          success: true,
          executedActionName: 'manageInAppMiniApps',
          message: `Deleted Mini App "${found.name}" from Vixora Studio.`
        };
      }

      return {
        success: true,
        executedActionName: 'manageInAppMiniApps',
        message: apps.length === 0
          ? 'No in-app mini apps installed yet. Ask me to build any mini app or custom tool inside Vixora!'
          : `You have ${apps.length} mini app(s) inside Vixora Studio: ${apps.map(a => a.name).join(', ')}.`,
        data: { miniApps: apps }
      };
    }
  },
  {
    name: 'createTeacherNgoziLessonVideo',
    description:
      "Creates an animated 3D children's educational/phonics lesson video for \"Teacher Ngozi's Little Learners\" (ages 4-7) inside Teacher Ngozi Video Lab. Can write a full lesson script autonomously from just a topic (or no script at all), picks a matching 3D topic animation world & per-scene motion presets, checks spelling & pure phonics sounds (/h/, no extra \"buh\" vowels), enforces 3-second silent pauses after questions, synthesizes per-line Gemini TTS audio clips to measure real durations, and opens Teacher Ngozi Video Lab ready for live preview & verified MP4/WebM export.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        topicOrScript: {
          type: Type.STRING,
          description: 'Full lesson script OR just a short topic (e.g. "2 minute lesson on cars, ships, and trains", "Counting 1 to 5", "Planets in space", or "Surprise kids lesson"). If no script is supplied, AI writes the full structured multi-section script and chooses topic animations.'
        },
        title: {
          type: Type.STRING,
          description: 'Short lesson title e.g. "Vehicles Adventure with Teacher Ngozi".'
        },
        targetMinutes: {
          type: Type.NUMBER,
          description: 'Target total lesson runtime in minutes: 1 (60s), 2 (120s), or 3 (180s). Defaults to 1 or inferred from prompt.'
        },
        voiceName: {
          type: Type.STRING,
          description: 'Warm female teacher voice name (default "Kore"; also supports "Aoede" or "Zephyr").'
        },
        synthesizeVoices: {
          type: Type.BOOLEAN,
          description: 'Whether to immediately synthesize Gemini TTS clips and measure real durations (default true).'
        }
      },
      required: ['topicOrScript']
    },
    execute: async (args, ctx) => {
      const rawInput = String(args.topicOrScript || '').trim();
      const rawMins = Number(args.targetMinutes);
      const targetMinutes: NgoziTargetMinutes =
        rawMins === 3 ? 3 : rawMins === 2 ? 2 : rawMins === 1 ? 1 : parseTargetMinutesFromText(rawInput);

      const voiceName = String(args.voiceName || 'Kore').trim() || 'Kore';
      const voicePreset =
        NGOZI_TEACHER_VOICES.find(v => v.voiceName.toLowerCase() === voiceName.toLowerCase()) ||
        NGOZI_TEACHER_VOICES[0];

      // Determine whether the user provided a multi-line script or just a topic / empty prompt
      const isFullScript = rawInput.includes('\n') && rawInput.split(/\n+/).filter(Boolean).length >= 3;
      let title = String(args.title || '').trim();
      let finalScript = rawInput;
      let animationTheme: NgoziAnimationTheme | undefined;
      let lines: NgoziLessonLine[];

      if (!isFullScript) {
        const generated = await generateLessonScriptWithGemini(rawInput || title, targetMinutes);
        title = title || generated.title;
        finalScript = generated.rawScript;
        animationTheme = generated.animationTheme;
        lines = generated.lines;
      } else {
        title = title || rawInput.split('\n')[0].slice(0, 60) || "Teacher Ngozi's Lesson";
        lines = await splitScriptWithGemini(rawInput, title, targetMinutes);
        animationTheme = lines[0]?.animationTheme;
      }

      if (ctx.abortSignal?.aborted) {
        return {
          success: false,
          executedActionName: 'createTeacherNgoziLessonVideo',
          message: 'Stopped Teacher Ngozi lesson build.'
        };
      }

      let voicedCount = 0;
      let ttsFailureMsg = '';
      if (args.synthesizeVoices !== false) {
        for (let i = 0; i < lines.length; i++) {
          if (ctx.abortSignal?.aborted) break;
          const res = await synthesizeNgoziLineVoice(lines[i], voiceName, voicePreset.speechStyle);
          if (res.ok === true) {
            lines[i] = {
              ...lines[i],
              realDurationSec: res.realDurationSec,
              audioBase64: res.audioBase64,
              audioMimeType: 'audio/wav',
              audioSource: 'gemini-tts',
              ttsVoiceUsed: res.voiceUsed,
              ttsError: undefined
            };
            voicedCount += 1;
          } else {
            const failRes = res as { ok: false; error: string; errorCode?: 'quota' | 'config' | 'network' };
            if (failRes.errorCode !== 'quota') {
              lines[i] = { ...lines[i], ttsError: failRes.error };
            }
            ttsFailureMsg = failRes.error;
            break;
          }
        }
      }

      const issues = validateLessonAccuracy(lines, false);
      const computed = computeRealTimeline(lines);
      const lessonPayload = {
        title,
        rawScript: finalScript,
        animationTheme,
        targetMinutes,
        lines,
        voiceName,
        createdAt: new Date().toISOString()
      };

      if (ctx.onOpenNgoziLesson) {
        ctx.onOpenNgoziLesson(lessonPayload);
      } else {
        ctx.setActiveTab('ngozi-lab');
      }

      const verifiedSummary =
        voicedCount === lines.length
          ? `Verified: Built ${lines.length} multi-section 3D animated scenes (${animationTheme || 'phonics_classroom'}, target ${targetMinutes}m), measured real Gemini TTS WAV durations for all ${voicedCount}/${lines.length} lines (${computed.totalDurationSec.toFixed(2)}s timeline), and opened Teacher Ngozi Video Lab ready for final canvas render & verification.`
          : `Built ${lines.length} multi-section 3D animated scenes (${animationTheme || 'phonics_classroom'}, target ${targetMinutes}m · ${computed.totalDurationSec.toFixed(1)}s est. runtime) and opened Teacher Ngozi Video Lab. Voiced ${voicedCount}/${lines.length} clips (${ttsFailureMsg || 'Gemini TTS unavailable — generate or upload audio clips in Teacher Ngozi Video Lab before rendering'}).`;

      return {
        success: true,
        executedActionName: 'createTeacherNgoziLessonVideo',
        message: `${NGOZI_BRAND_NAME} ("${title}"): ${verifiedSummary} Note: Upload Teacher Ngozi's real photo inside the Lab to feature her verbatim in Intro & Outro, then click "Render & Verify Video" to run the 2% duration & audio check before downloading. Open accuracy notes: ${issues.length}.`,
        data: { lesson: lessonPayload, targetTab: 'ngozi-lab' }
      };
    }
  },
  {
    name: 'manageStructuredMemory',
    description:
      'Stores, recalls, updates, or deletes durable structured memories across ALL domains (user profile, preferences, business/domain knowledge, project context, coding & Cloud Run patterns, learned corrections, and workflows). Always use this whenever the user teaches Vixora a rule/fact, corrects Vixora, or asks what Vixora remembers.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          enum: ['remember', 'recall', 'update', 'delete'],
          description: 'Memory operation: "remember" to save/reinforce, "recall" to search/retrieve, "update" to modify, "delete" to remove.'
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
        content: { type: Type.STRING, description: 'Clear canonical explanation, rule, or knowledge.' },
        facts: { type: Type.STRING, description: 'Optional semicolon-separated bullet facts.' },
        tags: { type: Type.STRING, description: 'Optional comma-separated tags.' },
        query: { type: Type.STRING, description: 'Search query when action is "recall".' },
        importance: { type: Type.STRING, enum: ['high', 'medium', 'low'], description: 'Priority level for this memory entry.' }
      },
      required: ['action']
    },
    execute: async (args, ctx) => {
      const action = String(args.action || 'recall').toLowerCase();
      if (action === 'recall') {
        const res = await fetch('/api/memory/recall', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            query: args.query || args.title || '',
            category: args.category,
            limit: 8
          })
        });
        const data = await res.json();
        const mems = Array.isArray(data.memories) ? data.memories : [];
        return {
          success: true,
          executedActionName: 'manageStructuredMemory',
          message:
            mems.length === 0
              ? 'No matching structured memories stored yet.'
              : `Recalled ${mems.length} structured memories:\n${data.promptBlock}`,
          data: { memories: mems }
        };
      }

      if (action === 'delete') {
        const target = String(args.query || args.title || '').toLowerCase();
        const listRes = await fetch('/api/memory').then((r) => r.json()).catch(() => ({ memories: [] }));
        const match = (listRes.memories || []).find(
          (m: any) => m.id === args.query || m.title.toLowerCase().includes(target)
        );
        if (!match) {
          return {
            success: false,
            executedActionName: 'manageStructuredMemory',
            message: 'Could not find a matching memory entry to delete.'
          };
        }
        await fetch(`/api/memory/${encodeURIComponent(match.id)}`, { method: 'DELETE' });
        ctx.onMemoryUpdated?.();
        return {
          success: true,
          executedActionName: 'manageStructuredMemory',
          message: `Deleted memory "${match.title}".`
        };
      }

      const facts = args.facts
        ? String(args.facts).split(/[;\n]+/).map((s) => s.trim()).filter(Boolean)
        : [];
      const tags = args.tags
        ? String(args.tags).split(',').map((s) => s.trim()).filter(Boolean)
        : [];

      const res = await fetch('/api/memory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category: args.category || 'domain_knowledge',
          title: args.title || 'Learned Knowledge',
          content: args.content || args.query || 'Saved preference.',
          facts,
          tags,
          source: 'explicit_teach',
          importance: args.importance || 'medium',
          pinned: args.importance === 'high'
        })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        return {
          success: false,
          executedActionName: 'manageStructuredMemory',
          message: data.error || 'Failed saving structured memory.'
        };
      }
      ctx.onMemoryUpdated?.();
      return {
        success: true,
        executedActionName: 'manageStructuredMemory',
        message: `Stored structured memory [${data.memory.category}] "${data.memory.title}": ${data.memory.content}`,
        data: { memory: data.memory }
      };
    }
  },
  {
    name: 'manageCustomModels',
    description:
      'Creates, trains (with examples, knowledge, or rules), publishes, lists, or runs custom user AI models inside Vixora AI Model Studio.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          enum: ['list', 'create', 'train', 'publish', 'invoke'],
          description: 'Custom model lifecycle action.'
        },
        slugOrId: { type: Type.STRING, description: 'Model ID, slug, or name.' },
        name: { type: Type.STRING, description: 'Name for a new custom model.' },
        domain: {
          type: Type.STRING,
          enum: ['general', 'software_engineering', 'marketing_pr', 'education', 'finance', 'customer_support', 'creative_media'],
          description: 'Primary domain specialization of the custom AI model.'
        },
        persona: { type: Type.STRING, description: 'Role or persona for the custom model.' },
        systemInstructions: { type: Type.STRING, description: 'Core system instructions for the model.' },
        exampleInput: { type: Type.STRING, description: 'Sample user prompt for training.' },
        exampleOutput: { type: Type.STRING, description: 'Ideal expected reply for training.' },
        knowledgeTitle: { type: Type.STRING, description: 'Title of knowledge document to train on.' },
        knowledgeContent: { type: Type.STRING, description: 'Content of knowledge document to train on.' },
        prompt: { type: Type.STRING, description: 'Input prompt when invoking/testing a custom model.' },
        isPublished: { type: Type.BOOLEAN, description: 'True to publish publicly, false for draft.' }
      },
      required: ['action']
    },
    execute: async (args, ctx) => {
      const action = String(args.action || 'list').toLowerCase();

      if (action === 'list') {
        const res = await fetch('/api/models');
        const data = await res.json();
        const models = Array.isArray(data.models) ? data.models : [];
        return {
          success: true,
          executedActionName: 'manageCustomModels',
          message:
            models.length === 0
              ? 'No custom AI models created yet.'
              : `Available Custom AI Models (${models.length}): ${models
                  .map((m: any) => `${m.name} (/${m.slug}, ${m.isPublished ? 'Published' : 'Draft'}, readiness ${m.readinessScore}%)`)
                  .join('; ')}`,
          data: { models }
        };
      }

      if (action === 'create') {
        const res = await fetch('/api/models', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: args.name || 'Custom Specialist AI',
            domain: args.domain || 'general',
            persona: args.persona || `${args.name || 'Custom'} Specialist`,
            systemInstructions: args.systemInstructions || 'Provide accurate, structured answers grounded in your domain training.',
            isPublished: Boolean(args.isPublished),
            trainingExamples:
              args.exampleInput && args.exampleOutput
                ? [{ input: args.exampleInput, expectedOutput: args.exampleOutput }]
                : [],
            knowledgeDocs:
              args.knowledgeTitle && args.knowledgeContent
                ? [{ title: args.knowledgeTitle, content: args.knowledgeContent }]
                : []
          })
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          return { success: false, executedActionName: 'manageCustomModels', message: data.error || 'Could not create model.' };
        }
        ctx.onModelsUpdated?.();
        return {
          success: true,
          executedActionName: 'manageCustomModels',
          message: `Created custom AI model "${data.model.name}" (/${data.model.slug}, readiness ${data.model.readinessScore}%). Open AI Models Studio (/ai-models) to train, test, or publish.`,
          data: { model: data.model }
        };
      }

      if (action === 'train') {
        const target = args.slugOrId || args.name;
        const listData = await fetch('/api/models').then((r) => r.json()).catch(() => ({ models: [] }));
        const found = (listData.models || []).find(
          (m: any) =>
            m.id === target ||
            m.slug?.toLowerCase() === String(target || '').toLowerCase() ||
            m.name?.toLowerCase().includes(String(target || '').toLowerCase())
        );
        if (!found) {
          return { success: false, executedActionName: 'manageCustomModels', message: `Could not find model "${target}".` };
        }
        const res = await fetch(`/api/models/${encodeURIComponent(found.id)}/train`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstructions: args.systemInstructions,
            examples:
              args.exampleInput && args.exampleOutput
                ? [{ input: args.exampleInput, expectedOutput: args.exampleOutput }]
                : [],
            knowledgeDocs:
              args.knowledgeTitle && args.knowledgeContent
                ? [{ title: args.knowledgeTitle, content: args.knowledgeContent }]
                : [],
            runAiDistillation: true
          })
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          return { success: false, executedActionName: 'manageCustomModels', message: data.error || 'Training failed.' };
        }
        ctx.onModelsUpdated?.();
        return {
          success: true,
          executedActionName: 'manageCustomModels',
          message: `Trained "${data.model.name}" (readiness ${data.model.readinessScore}%): ${data.trainingSummary}`,
          data: { model: data.model }
        };
      }

      if (action === 'publish') {
        const target = args.slugOrId || args.name;
        const listData = await fetch('/api/models').then((r) => r.json()).catch(() => ({ models: [] }));
        const found = (listData.models || []).find(
          (m: any) =>
            m.id === target ||
            m.slug?.toLowerCase() === String(target || '').toLowerCase() ||
            m.name?.toLowerCase().includes(String(target || '').toLowerCase())
        );
        if (!found) {
          return { success: false, executedActionName: 'manageCustomModels', message: `Could not find model "${target}".` };
        }
        const pubFlag = args.isPublished !== undefined ? Boolean(args.isPublished) : true;
        const res = await fetch(`/api/models/${encodeURIComponent(found.id)}/publish`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ isPublished: pubFlag })
        });
        const data = await res.json();
        ctx.onModelsUpdated?.();
        return {
          success: true,
          executedActionName: 'manageCustomModels',
          message: `Model "${found.name}" is now ${pubFlag ? `published live at /api/models/${found.slug}/invoke and /?model=${found.slug}` : 'set to draft'}.`,
          data: { model: data.model }
        };
      }

      if (action === 'invoke') {
        const target = args.slugOrId || args.name;
        const res = await fetch(`/api/models/${encodeURIComponent(target || '')}/invoke`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: args.prompt || 'Hello', sandbox: true })
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          return { success: false, executedActionName: 'manageCustomModels', message: data.error || 'Model call failed.' };
        }
        return {
          success: true,
          executedActionName: 'manageCustomModels',
          message: `[${data.name} (${data.latencyMs}ms)]: ${data.output}`,
          data
        };
      }

      return { success: false, executedActionName: 'manageCustomModels', message: 'Unsupported custom model action.' };
    }
  },
  {
    name: 'buildCloudRunApp',
    description:
      'Lovable-style full-stack AI app builder inside Vixora Cloud Run. Architects the schema & Express JSON routes, builds an interactive frontend wired to live server JSON DB persistence (/apps/<slug>/api/_data), deploys to Cloud Run (/apps/<slug>/), registers the app in the Unified App Registry & Firestore, and opens Live Preview.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        prompt: { type: Type.STRING, description: 'Detailed specification of the app, UI screens, database entities, or edits to apply.' },
        name: { type: Type.STRING, description: 'Optional short display name for the full-stack app.' },
        appIdOrSlug: { type: Type.STRING, description: 'Optional existing Cloud Run app ID or slug to iterate on and update.' },
        publish: { type: Type.BOOLEAN, description: 'Set to true to mark the built app as Published Live right away (default true).' }
      },
      required: ['prompt']
    },
    execute: async (args, ctx) => {
      ctx.onCodingProgress?.({
        step: 1,
        totalSteps: 4,
        stepName: 'Architecting Schema & Routes',
        detail: 'Designing data collections, API endpoints, and full-stack layout...',
        percent: 20,
        isComplete: false,
        mode: 'build'
      });

      const progressTimer1 = setTimeout(() => {
        if (ctx.abortSignal?.aborted) return;
        ctx.onCodingProgress?.({
          step: 2,
          totalSteps: 4,
          stepName: 'Building UI & Server DB (/api/_data)',
          detail: 'Writing responsive UI and connecting server-backed JSON CRUD persistence...',
          percent: 52,
          isComplete: false,
          mode: 'build'
        });
      }, 1400);

      const progressTimer2 = setTimeout(() => {
        if (ctx.abortSignal?.aborted) return;
        ctx.onCodingProgress?.({
          step: 3,
          totalSteps: 4,
          stepName: 'Deploying to Cloud Run & Registering',
          detail: 'Mounting live express routes and syncing Unified App Registry...',
          percent: 80,
          isComplete: false,
          mode: 'build'
        });
      }, 3200);

      try {
        const res = await fetch('/api/cloud-run/apps/build', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: ctx.abortSignal,
          body: JSON.stringify({
            prompt: args.prompt,
            name: args.name,
            appIdOrSlug: args.appIdOrSlug
          })
        });
        clearTimeout(progressTimer1);
        clearTimeout(progressTimer2);

        const data = await res.json();
        if (!res.ok || !data.ok) {
          return {
            success: false,
            executedActionName: 'buildCloudRunApp',
            message: data.error || 'Full-stack Cloud Run app build failed.'
          };
        }

        let crApp = data.app;
        let registeredApp: RegisteredAppItem | undefined = data.registeredApp;

        // Publish immediately if requested (defaults to true for Lovable-style instant live publish)
        const shouldPublish = args.publish !== false;
        if (shouldPublish && !crApp.isPublished) {
          try {
            const pubRes = await fetch(`/api/cloud-run/apps/${encodeURIComponent(crApp.id)}/publish`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ isPublished: true })
            });
            const pubData = await pubRes.json();
            if (pubRes.ok && pubData.ok && pubData.app) {
              crApp = pubData.app;
              if (pubData.registeredApp) registeredApp = pubData.registeredApp;
            }
          } catch {}
        }

        syncFirebaseSaveCloudRunApp(crApp).catch(() => {});
        if (registeredApp) {
          syncFirebaseSaveRegisteredApp(registeredApp).catch(() => {});
        }
        ctx.onCloudRunAppCreated?.(crApp);
        ctx.onRegistryUpdated?.();

        ctx.onCodingProgress?.({
          step: 4,
          totalSteps: 4,
          stepName: crApp.isPublished ? 'Published & Live' : 'Ready on Cloud Run',
          detail: `Mounted "${crApp.name}" at ${crApp.livePath} with persistent server DB.`,
          percent: 100,
          isComplete: true,
          mode: 'build'
        });

        const origin = typeof window !== 'undefined' ? window.location.origin : '';
        const codingResult: CodingResultData = {
          kind: 'build',
          title: crApp.name,
          summary: data.summary,
          liveUrl: `${origin}${crApp.livePath}`,
          previewHtml: crApp.html,
          files: [
            { path: 'public/index.html', content: crApp.html, reason: 'Interactive frontend hosted on Cloud Run with /api/_data DB' },
            { path: 'server.js', content: crApp.serverJs, reason: 'Express backend endpoints' },
            { path: 'Dockerfile', content: crApp.dockerfile, reason: 'Cloud Run container image definition' },
            { path: 'package.json', content: crApp.packageJson, reason: 'Node.js runtime manifest' }
          ]
        };

        return {
          success: true,
          executedActionName: 'buildCloudRunApp',
          message: `Built and published full-stack app "${crApp.name}" live at ${crApp.livePath} (slug: ${crApp.slug}) with server JSON DB persistence (/apps/${crApp.slug}/api/_data/items), ${crApp.apiEndpoints?.length || 0} API route(s), and synced it to the Unified App Registry. ${data.summary}`,
          data: { cloudRunApp: crApp, registeredApp, codingResult }
        };
      } catch (err: any) {
        clearTimeout(progressTimer1);
        clearTimeout(progressTimer2);
        if (err?.name === 'AbortError' || ctx.abortSignal?.aborted) {
          return {
            success: false,
            executedActionName: 'buildCloudRunApp',
            message: 'App build stopped by user.'
          };
        }
        return {
          success: false,
          executedActionName: 'buildCloudRunApp',
          message: err?.message || 'Unexpected error building Cloud Run app.'
        };
      }
    }
  },
  {
    name: 'manageAppRegistry',
    description:
      'Manages Vixora Unified App Registry across ALL hosted & created apps (Cloud Run full-stack apps, Vercel-hosted deployments, In-App Mini Apps, and custom external URLs). Supports listing, registering a Vercel/hosted live URL, publishing/unpublishing, opening, or deleting apps.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          enum: ['list', 'register', 'publish', 'unpublish', 'open', 'delete'],
          description: 'Registry operation to execute.'
        },
        name: { type: Type.STRING, description: 'App display name when registering or searching.' },
        liveUrl: { type: Type.STRING, description: 'Live URL (e.g. https://my-app.vercel.app or /apps/my-app/) when registering.' },
        provider: {
          type: Type.STRING,
          enum: ['cloud-run', 'vercel', 'mini-app', 'external'],
          description: 'Hosting provider of the app (e.g. "vercel", "cloud-run", "mini-app", "external").'
        },
        description: { type: Type.STRING, description: 'Short summary of what the app does.' },
        idOrSlug: { type: Type.STRING, description: 'Registered app ID, slug, or name to publish, open, or delete.' }
      },
      required: ['action']
    },
    execute: async (args, ctx) => {
      const action = String(args.action || 'list').toLowerCase();

      if (action === 'list') {
        const res = await fetch('/api/apps/registry');
        const data = await res.json();
        const apps: RegisteredAppItem[] = Array.isArray(data.apps) ? data.apps : (ctx.registeredApps || []);
        return {
          success: true,
          executedActionName: 'manageAppRegistry',
          message:
            apps.length === 0
              ? 'Unified App Registry has no apps registered yet. Build an app or register a Vercel/external live URL anytime.'
              : `Registered Apps (${apps.length}): ${apps
                  .map((a) => `${a.name} [${a.provider}, ${a.status}] -> ${a.liveUrl}`)
                  .join(' | ')}`,
          data: { apps }
        };
      }

      if (action === 'register') {
        if (!args.name && !args.liveUrl) {
          return {
            success: false,
            executedActionName: 'manageAppRegistry',
            message: 'Please provide the app name and live URL to register it in the App Registry.'
          };
        }
        const inferredProvider =
          args.provider ||
          (String(args.liveUrl || '').includes('vercel') ? 'vercel' : String(args.liveUrl || '').startsWith('/apps/') ? 'cloud-run' : 'external');
        const res = await fetch('/api/apps/registry', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: args.name || 'Hosted App',
            provider: inferredProvider,
            liveUrl: args.liveUrl || '/',
            description: args.description || `Registered ${inferredProvider} application`,
            status: 'live'
          })
        });
        const data = await res.json();
        if (!res.ok || !data.ok || !data.app) {
          return {
            success: false,
            executedActionName: 'manageAppRegistry',
            message: data?.error || 'Failed registering app.'
          };
        }
        syncFirebaseSaveRegisteredApp(data.app).catch(() => {});
        ctx.onRegistryUpdated?.();
        return {
          success: true,
          executedActionName: 'manageAppRegistry',
          message: `Registered "${data.app.name}" (${data.app.provider}) at ${data.app.liveUrl} in the Unified App Registry & Firestore.`,
          data: { app: data.app }
        };
      }

      const listRes = await fetch('/api/apps/registry').then((r) => r.json()).catch(() => ({ apps: [] }));
      const apps: RegisteredAppItem[] = Array.isArray(listRes.apps) ? listRes.apps : [];
      const target = String(args.idOrSlug || args.name || '').toLowerCase().trim();
      const found = apps.find(
        (a) =>
          a.id.toLowerCase() === target ||
          a.slug.toLowerCase() === target ||
          a.name.toLowerCase().includes(target)
      );

      if (!found) {
        return {
          success: false,
          executedActionName: 'manageAppRegistry',
          message: `Could not find a registered app matching "${args.idOrSlug || args.name}".`
        };
      }

      if (action === 'open') {
        if (found.provider === 'mini-app' && ctx.onOpenMiniApp) {
          ctx.onOpenMiniApp(found.id);
        } else {
          ctx.setActiveTab('cloud-run');
        }
        return {
          success: true,
          executedActionName: 'manageAppRegistry',
          message: `Opened "${found.name}" (${found.liveUrl}).`
        };
      }

      if (action === 'publish' || action === 'unpublish') {
        const isPub = action === 'publish';
        if (found.provider === 'cloud-run') {
          await fetch(`/api/cloud-run/apps/${encodeURIComponent(found.slug || found.id)}/publish`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ isPublished: isPub })
          }).catch(() => {});
        }
        const res = await fetch('/api/apps/registry', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...found,
            status: isPub ? 'live' : 'draft',
            updatedAt: new Date().toISOString()
          })
        });
        const data = await res.json();
        if (data.ok && data.app) {
          syncFirebaseSaveRegisteredApp(data.app).catch(() => {});
        }
        ctx.onRegistryUpdated?.();
        return {
          success: true,
          executedActionName: 'manageAppRegistry',
          message: `Updated "${found.name}" status to ${isPub ? 'Live / Published' : 'Draft'}.`,
          data: { app: data.app || found }
        };
      }

      if (action === 'delete') {
        await fetch(`/api/apps/registry/${encodeURIComponent(found.id)}`, { method: 'DELETE' }).catch(() => {});
        syncFirebaseDeleteRegisteredApp(found.id).catch(() => {});
        ctx.onRegistryUpdated?.();
        return {
          success: true,
          executedActionName: 'manageAppRegistry',
          message: `Removed "${found.name}" from the Unified App Registry.`
        };
      }

      return {
        success: false,
        executedActionName: 'manageAppRegistry',
        message: 'Unsupported registry action.'
      };
    }
  },
  {
    name: 'generateVoiceoverAudio',
    description: 'Synthesizes clean AI voiceover audio from text using the chosen voice actor (Kore, Kore_Ngozi, Aoede, Puck, Charon, Fenrir, Zephyr) and opens Voiceover Studio.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        text: { type: Type.STRING, description: 'The narration script or text to turn into spoken voiceover audio.' },
        voiceName: { type: Type.STRING, description: 'Optional narrator voice (e.g. Kore, Kore_Ngozi, Aoede, Puck, Charon).' }
      },
      required: ['text']
    },
    execute: async (args, ctx) => {
      const text = String(args.text || ctx.currentScriptText || '').trim();
      if (!text) {
        ctx.setActiveTab('voiceover');
        return {
          success: false,
          executedActionName: 'generateVoiceoverAudio',
          message: 'Please provide the script or text you want converted into a voiceover.'
        };
      }
      if (args.voiceName) {
        ctx.setSelectedVoice(args.voiceName);
      }
      ctx.setActiveTab('voiceover');

      if (ctx.onGenerateVoiceoverAudio) {
        const res = await ctx.onGenerateVoiceoverAudio(text, args.voiceName);
        return {
          success: res.ok,
          executedActionName: 'generateVoiceoverAudio',
          message: res.ok
            ? `Generated voiceover audio using ${args.voiceName || 'selected voice'} and saved to Voiceover Studio.`
            : res.error || 'Voiceover generation encountered a problem.'
        };
      }

      const res = await fetch('/api/audio/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, voiceName: args.voiceName || 'Kore' })
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        return {
          success: false,
          executedActionName: 'generateVoiceoverAudio',
          message: data?.error || 'Could not synthesize voiceover right now.'
        };
      }
      return {
        success: true,
        executedActionName: 'generateVoiceoverAudio',
        message: `Synthesized voiceover audio (${args.voiceName || 'Kore'}) in Voiceover Studio.`,
        data: { audioBase64: data.audioBase64, mimeType: data.mimeType || 'audio/wav' }
      };
    }
  },
  {
    name: 'manageGoodgiftAgency',
    description:
      'Opens the Goodgift Digital Advertising & PR Agency Hub OR generates tailored social media advertising & PR campaign briefs grounded in Goodgift Digital agency frameworks.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          enum: ['open_hub', 'create_campaign_brief', 'social_audit'],
          description: 'Whether to open the Goodgift Digital Hub or generate a campaign brief / social audit.'
        },
        clientOrBrand: { type: Type.STRING, description: 'Brand, organization, or product for the campaign.' },
        platform: { type: Type.STRING, description: 'Primary social platform (TikTok, Instagram, LinkedIn, YouTube, X).' },
        goal: { type: Type.STRING, description: 'Campaign goal (awareness, lead generation, product launch, PR reputation).' }
      },
      required: ['action']
    },
    execute: async (args, ctx) => {
      if (args.action === 'open_hub') {
        ctx.setActiveTab('goodgift-agency');
        return {
          success: true,
          executedActionName: 'manageGoodgiftAgency',
          message: 'Opened Goodgift Digital Advertising & PR Agency Hub.'
        };
      }

      if (ctx.onManageGoodgiftAgency) {
        const resultText = await ctx.onManageGoodgiftAgency(args);
        ctx.setActiveTab('goodgift-agency');
        return {
          success: true,
          executedActionName: 'manageGoodgiftAgency',
          message: resultText
        };
      }

      const prompt = `As Goodgift Digital (an Advertising and Public Relations Agency), create a concise, actionable ${args.action === 'social_audit' ? 'social media advertising audit' : 'campaign & PR strategy brief'} for "${args.clientOrBrand || 'our brand'}" targeting ${args.platform || 'Instagram, TikTok & LinkedIn'} with goal: ${args.goal || 'brand awareness & conversions'}. Plain text without asterisks.`;
      const res = await fetch('/api/gemini/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'gemini-3.1-flash-lite', contents: prompt })
      });
      const data = await res.json();
      ctx.setActiveTab('goodgift-agency');
      return {
        success: res.ok && !!data.ok,
        executedActionName: 'manageGoodgiftAgency',
        message: data.text || 'Opened Goodgift Digital Agency Hub.'
      };
    }
  },
  {
    name: 'manageContentGrowth',
    description:
      'Opens Content Growth / Tools Library OR generates viral hooks, SEO titles, hashtag sets, and thumbnail concepts for YouTube, TikTok, or Instagram.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          enum: ['open_tools', 'generate_seo_pack', 'generate_hooks'],
          description: 'Action to open Tools/Growth view or generate SEO tags/titles/hooks.'
        },
        topic: { type: Type.STRING, description: 'Video or content topic for SEO titles, tags, or hooks.' },
        platform: { type: Type.STRING, description: 'Platform focus: YouTube, TikTok, or Instagram.' }
      },
      required: ['action']
    },
    execute: async (args, ctx) => {
      if (args.action === 'open_tools') {
        ctx.setActiveTab('tools');
        return {
          success: true,
          executedActionName: 'manageContentGrowth',
          message: 'Opened Content Growth & Creator Tools Library.'
        };
      }

      if (ctx.onManageContentGrowth) {
        const resultText = await ctx.onManageContentGrowth(args);
        return {
          success: true,
          executedActionName: 'manageContentGrowth',
          message: resultText
        };
      }

      const topic = args.topic || ctx.currentTopic || 'Creator Growth';
      const prompt = `Generate 5 high-CTR titles, 3 curiosity-gap opening hooks, 1 thumbnail overlay text (max 4 words), and 12 SEO tags for "${topic}" on ${args.platform || 'YouTube & TikTok'}. Plain text without asterisks.`;
      const res = await fetch('/api/gemini/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: 'gemini-3.1-flash-lite', contents: prompt })
      });
      const data = await res.json();
      return {
        success: res.ok && !!data.ok,
        executedActionName: 'manageContentGrowth',
        message: data.text || `Opened Content Growth tools for ${topic}.`
      };
    }
  },
  {
    name: 'recallLastConversation',
    description:
      'Recalls the exact last conversation (text chat or Live Voice call) and searches across ALL previous conversation turns so Vixora never forgets past discussions, decisions, or tasks.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: 'Optional topic or phrase to search across all previous chat and voice conversations.'
        },
        channel: {
          type: Type.STRING,
          enum: ['all', 'chat', 'voice'],
          description: 'Filter by channel (default "all" checks both chat and live voice calls).'
        },
        limit: {
          type: Type.NUMBER,
          description: 'Maximum number of turns to return (default 14).'
        }
      }
    },
    execute: async (args) => {
      try {
        const params = new URLSearchParams();
        if (args?.query) params.set('query', String(args.query));
        if (args?.channel) params.set('channel', String(args.channel));
        if (args?.limit) params.set('limit', String(args.limit));
        const res = await fetch(`/api/memory/conversations?${params.toString()}`);
        const data = await res.json();
        if (!res.ok || !data.ok) {
          return {
            success: false,
            executedActionName: 'recallLastConversation',
            message: data?.error || 'Could not retrieve past conversation history.'
          };
        }
        const turns: any[] = Array.isArray(data.turns) ? data.turns : [];
        const summary = data.snapshot?.summaryText || 'No previous conversation turns recorded yet.';
        const formatted = args?.query && turns.length > 0
          ? `Matching past conversation turns for "${args.query}":\n` +
            turns
              .map(
                (t: any) =>
                  `- [${t.channel}] ${t.role === 'user' ? 'User' : 'Vixora'}: ${String(t.text || '').slice(0, 260)}`
              )
              .join('\n')
          : summary;
        return {
          success: true,
          executedActionName: 'recallLastConversation',
          message: formatted,
          data: { snapshot: data.snapshot, turns }
        };
      } catch (err: any) {
        return {
          success: false,
          executedActionName: 'recallLastConversation',
          message: err?.message || 'Failed recalling last conversation.'
        };
      }
    }
  },
  {
    name: 'manageMcpServers',
    description:
      'Connects custom MCP (Model Context Protocol) servers via URL, discovers their tools, calls any remote MCP tool, lists connected MCP servers, or removes an MCP server.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          enum: ['list', 'connect', 'discover', 'call_tool', 'delete'],
          description: 'MCP server operation to execute.'
        },
        name: { type: Type.STRING, description: 'Friendly name for the MCP server.' },
        url: { type: Type.STRING, description: 'Custom MCP server endpoint URL (https://... or http://...).' },
        description: { type: Type.STRING, description: 'Optional description of what the MCP server provides.' },
        serverIdOrName: { type: Type.STRING, description: 'Server ID, name, or URL when calling/discovering/deleting.' },
        toolName: { type: Type.STRING, description: 'Exact MCP tool name when action is call_tool.' },
        toolArgumentsJson: { type: Type.STRING, description: 'JSON object string of arguments for call_tool.' },
        bearerToken: { type: Type.STRING, description: 'Optional Bearer auth token (stored server-side only).' }
      },
      required: ['action']
    },
    execute: async (args) => {
      const action = String(args?.action || 'list').toLowerCase();
      try {
        if (action === 'list') {
          const res = await fetch('/api/mcp/servers');
          const data = await res.json();
          if (!res.ok || !data.ok) throw new Error(data?.error || 'Failed listing MCP servers.');
          const servers: any[] = Array.isArray(data.servers) ? data.servers : [];
          if (servers.length === 0) {
            return {
              success: true,
              executedActionName: 'manageMcpServers',
              message: 'No custom MCP servers are connected yet. You can add any MCP server URL in AI Models -> MCP Servers or tell me the URL.'
            };
          }
          const summary = servers
            .map(
              (s) =>
                `- ${s.name} (${s.lastStatus}, ${s.discoveredTools?.length || 0} tools) -> ${s.url}`
            )
            .join('\n');
          return {
            success: true,
            executedActionName: 'manageMcpServers',
            message: `Connected MCP Servers (${servers.length}):\n${summary}`,
            data: { servers }
          };
        }

        if (action === 'connect') {
          const headers: Record<string, string> = {};
          if (args.bearerToken) headers.Authorization = `Bearer ${String(args.bearerToken).trim()}`;
          const res = await fetch('/api/mcp/servers', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              name: args.name || 'Custom MCP Server',
              url: args.url,
              description: args.description || 'Connected custom MCP server',
              headers,
              autoDiscover: true
            })
          });
          const data = await res.json();
          if (!res.ok || !data.ok) throw new Error(data?.error || 'Failed connecting MCP server.');
          const s = data.server;
          return {
            success: true,
            executedActionName: 'manageMcpServers',
            message: `Connected MCP server "${s.name}" (${s.url}) — status: ${s.lastStatus}, discovered ${s.discoveredTools?.length || 0} tool(s).`,
            data: { server: s }
          };
        }

        if (action === 'discover') {
          const listRes = await fetch('/api/mcp/servers').then((r) => r.json());
          const target = String(args.serverIdOrName || args.name || args.url || '').toLowerCase();
          const match = (listRes?.servers || []).find(
            (s: any) =>
              s.id.toLowerCase() === target ||
              s.name.toLowerCase().includes(target) ||
              s.url.toLowerCase() === target
          );
          if (!match) throw new Error(`MCP server "${args.serverIdOrName || args.name}" not found.`);
          const res = await fetch(`/api/mcp/servers/${encodeURIComponent(match.id)}/discover`, {
            method: 'POST'
          });
          const data = await res.json();
          if (!res.ok || !data.ok) throw new Error(data?.error || 'MCP discovery failed.');
          const s = data.server;
          const toolNames = (s.discoveredTools || []).map((t: any) => t.name).join(', ');
          return {
            success: true,
            executedActionName: 'manageMcpServers',
            message: `Discovered ${s.discoveredTools?.length || 0} tool(s) on "${s.name}"${toolNames ? `: ${toolNames}` : ''}.`,
            data: { server: s }
          };
        }

        if (action === 'call_tool') {
          let parsedArgs: Record<string, any> = {};
          if (args.toolArgumentsJson) {
            try {
              parsedArgs = JSON.parse(String(args.toolArgumentsJson));
            } catch {
              parsedArgs = {};
            }
          }
          const res = await fetch('/api/mcp/servers/call', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              serverIdOrName: args.serverIdOrName || args.name || args.url,
              toolName: args.toolName,
              arguments: parsedArgs
            })
          });
          const data = await res.json();
          if (!res.ok || !data.ok) throw new Error(data?.error || 'MCP tool call failed.');
          return {
            success: true,
            executedActionName: 'manageMcpServers',
            message: `MCP tool "${args.toolName}" on "${data.serverName}" returned:\n${JSON.stringify(data.output, null, 2).slice(0, 2000)}`,
            data
          };
        }

        if (action === 'delete') {
          const listRes = await fetch('/api/mcp/servers').then((r) => r.json());
          const target = String(args.serverIdOrName || args.name || args.url || '').toLowerCase();
          const match = (listRes?.servers || []).find(
            (s: any) =>
              s.id.toLowerCase() === target ||
              s.name.toLowerCase().includes(target) ||
              s.url.toLowerCase() === target
          );
          if (!match) throw new Error(`MCP server "${args.serverIdOrName || args.name}" not found.`);
          const res = await fetch(`/api/mcp/servers/${encodeURIComponent(match.id)}`, {
            method: 'DELETE'
          });
          const data = await res.json();
          if (!res.ok || !data.ok) throw new Error(data?.error || 'Failed deleting MCP server.');
          return {
            success: true,
            executedActionName: 'manageMcpServers',
            message: `Removed MCP server "${match.name}".`
          };
        }

        return {
          success: false,
          executedActionName: 'manageMcpServers',
          message: `Unknown MCP action "${action}".`
        };
      } catch (err: any) {
        return {
          success: false,
          executedActionName: 'manageMcpServers',
          message: err?.message || 'MCP operation failed.'
        };
      }
    }
  },
  {
    name: 'controlUserBrowser',
    description:
      'Controls Vixora’s browser system. Lets the user switch between the built-in visual Playwright Chromium browser ("playwright" — turns off the Chrome extension) and the paired Chrome Companion Extension ("extension"). Can check status, switch engine, open/navigate URLs, list/switch/close tabs, read page text, or run autonomous browser tasks live on screen.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          enum: ['status', 'switch_engine', 'list_tabs', 'open_tab', 'navigate', 'switch_tab', 'close_tab', 'read_page', 'run_task', 'stop_task'],
          description: 'Browser action to perform.'
        },
        engine: {
          type: Type.STRING,
          enum: ['playwright', 'extension'],
          description: 'Target browser engine when action="switch_engine". Use "playwright" to turn off the extension browser and use the built-in browser.'
        },
        viewport: {
          type: Type.STRING,
          enum: ['desktop', 'mobile'],
          description: 'Viewport profile for built-in Playwright browser tasks.'
        },
        url: { type: Type.STRING, description: 'Full http:// or https:// URL for open_tab or navigate.' },
        tabId: { type: Type.NUMBER, description: 'Tab ID for switch_tab, close_tab, or read_page.' },
        goal: { type: Type.STRING, description: 'Natural-language goal for run_task.' }
      },
      required: ['action']
    },
    execute: async (args, ctx) => {
      const action = String(args.action || 'status').toLowerCase();
      try {
        if (action === 'switch_engine') {
          const target = args.engine === 'extension' ? 'extension' : 'playwright';
          ctx.setActiveTab('browser');
          const res = await fetch('/api/browser-agent/engine', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ engine: target })
          });
          const data = await res.json();
          if (!res.ok || !data.ok) throw new Error(data?.error || 'Could not switch browser engine.');
          return {
            success: true,
            executedActionName: 'controlUserBrowser',
            message:
              target === 'playwright'
                ? 'Switched to Vixora Built-In Browser (Playwright Chromium) and turned off the Chrome extension browser. I opened /browser so you can watch live.'
                : 'Switched to Chrome Companion Extension mode. I opened /browser so you can manage or pair your signed-in Chrome.',
            data
          };
        }

        if (action === 'status' || action === 'list_tabs') {
          const res = await fetch('/api/browser-agent/status');
          const data = await res.json();
          if (!res.ok || !data.ok) throw new Error(data?.error || 'Could not check browser status.');
          if (data.activeEngine === 'playwright') {
            ctx.setActiveTab('browser');
            return {
              success: true,
              executedActionName: 'controlUserBrowser',
              message: data.playwright?.running
                ? `Active browser: Built-In Playwright Chromium (${data.playwright.viewport}) open at ${data.playwright.currentUrl || 'ready'}. Chrome extension is turned off.`
                : 'Active browser: Built-In Playwright Chromium (ready to launch). Chrome extension is turned off.',
              data
            };
          }
          if (!data.connected) {
            ctx.setActiveTab('browser');
            return {
              success: false,
              executedActionName: 'controlUserBrowser',
              message:
                'Chrome Extension mode is active, but your Chrome browser is not paired yet. I opened /browser so you can pair it OR switch to the Built-In Browser (Playwright).'
            };
          }
          const tabLines = (data.tabs || [])
            .slice(0, 15)
            .map((t: any) => `- [${t.id}]${t.active ? ' (ACTIVE)' : ''} ${t.title} (${t.url})`)
            .join('\n');
          return {
            success: true,
            executedActionName: 'controlUserBrowser',
            message: `Your Chrome is connected with ${(data.tabs || []).length} open tab(s):\n${tabLines || '(no tabs)'}`,
            data
          };
        }

        if (action === 'stop_task') {
          await fetch('/api/browser-agent/stop', { method: 'POST' });
          return {
            success: true,
            executedActionName: 'controlUserBrowser',
            message: 'Stopped the active browser task.'
          };
        }

        if (action === 'run_task') {
          const goal = String(args.goal || '').trim();
          if (!goal) throw new Error('Please describe what you want me to do in the browser.');
          ctx.setActiveTab('browser');
          const statusRes = await fetch('/api/browser-agent/status').then((r) => r.json()).catch(() => ({}));
          if (statusRes?.activeEngine === 'playwright' || !statusRes?.extensionEnabled) {
            const pwRes = await fetch('/api/playwright/run-task', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                goal,
                viewport: args.viewport === 'mobile' ? 'mobile' : 'desktop',
                maxSteps: 8,
                source: 'voice'
              })
            });
            const pwData = await pwRes.json();
            if (!pwRes.ok || !pwData.ok) throw new Error(pwData?.error || 'Playwright task failed.');
            return {
              success: true,
              executedActionName: 'controlUserBrowser',
              message: pwData.finalAnswer || 'Playwright browser task finished.',
              data: pwData
            };
          }

          const res = await fetch('/api/browser-agent/run-task', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ goal, maxSteps: 8, source: 'voice' })
          });
          const data = await res.json();
          if (!res.ok || !data.ok) throw new Error(data?.error || 'Browser task failed.');
          return {
            success: true,
            executedActionName: 'controlUserBrowser',
            message: data.task?.finalMessage || `Browser task ${data.task?.status || 'completed'}.`,
            data: data.task
          };
        }

        if (action === 'open_tab' || action === 'navigate') {
          const statusRes = await fetch('/api/browser-agent/status').then((r) => r.json()).catch(() => ({}));
          if (statusRes?.activeEngine === 'playwright' || !statusRes?.extensionEnabled) {
            ctx.setActiveTab('browser');
            const openRes = await fetch('/api/playwright/open', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                url: args.url,
                viewport: args.viewport === 'mobile' ? 'mobile' : 'desktop'
              })
            });
            const openData = await openRes.json();
            if (!openRes.ok || !openData.ok) throw new Error(openData?.error || 'Could not open URL in built-in browser.');
            return {
              success: true,
              executedActionName: 'controlUserBrowser',
              message: `Opened ${args.url || 'the built-in browser'} live on screen in Vixora's Playwright browser.`,
              data: openData
            };
          }
        }

        const cmdMap: Record<string, string> = {
          open_tab: 'open_tab',
          navigate: 'navigate',
          switch_tab: 'switch_tab',
          close_tab: 'close_tab',
          read_page: 'extract_text'
        };
        const command = cmdMap[action];
        if (!command) throw new Error(`Unsupported browser action "${action}".`);

        const res = await fetch('/api/browser-agent/command', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            command,
            source: 'voice',
            params: {
              url: args.url,
              tabId: args.tabId,
              maxLen: 4000
            }
          })
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data?.error || 'Browser command failed.');
        if (command === 'extract_text') {
          return {
            success: true,
            executedActionName: 'controlUserBrowser',
            message: `Page "${data.result?.title || 'Active Tab'}" (${data.result?.url || ''}):\n${String(data.result?.text || '').slice(0, 2200)}`,
            data: data.result
          };
        }
        return {
          success: true,
          executedActionName: 'controlUserBrowser',
          message: `Completed "${action}" in your Chrome browser${args.url ? ` (${args.url})` : ''}.`,
          data: data.result
        };
      } catch (err: any) {
        return {
          success: false,
          executedActionName: 'controlUserBrowser',
          message: err?.message || 'Chrome browser action failed.'
        };
      }
    }
  },
  {
    name: 'runPlaywrightBrowser',
    description:
      'Runs an autonomous headless Chromium web task via the integrated Playwright module (browserTool.js). Supports both "desktop" and "mobile" viewports for navigating public URLs, clicking elements, typing into forms, scrolling, extracting text, and taking screenshots.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        goal: { type: Type.STRING, description: 'Natural-language web task to perform in Playwright Chromium.' },
        viewport: { type: Type.STRING, enum: ['desktop', 'mobile'], description: 'Viewport profile (default "desktop").' },
        maxSteps: { type: Type.NUMBER, description: 'Maximum autonomous steps (1-12, default 8).' }
      },
      required: ['goal']
    },
    execute: async (args, ctx) => {
      try {
        ctx?.setActiveTab?.('browser');
        const res = await fetch('/api/playwright/run-task', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            goal: String(args.goal || ''),
            viewport: args.viewport === 'mobile' ? 'mobile' : 'desktop',
            maxSteps: Number(args.maxSteps) || 8
          })
        });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data?.error || 'Playwright task failed.');
        return {
          success: true,
          executedActionName: 'runPlaywrightBrowser',
          message: data.finalAnswer || 'Playwright task completed.',
          data
        };
      } catch (err: any) {
        return {
          success: false,
          executedActionName: 'runPlaywrightBrowser',
          message: err?.message || 'Playwright task failed.'
        };
      }
    }
  },
  {
    name: 'controlAndroidDevice',
    description:
      'Controls the user’s paired native Android phone (GGD Mobile Bridge connected to https://agentvixora.ai.studio) with Vixora Vision, numbered screen element tags, an animated orange visual cursor, non-sensitive field editing, and an autonomous device task manager. Lets Vixora Voice and Chat see what is on screen, tag & edit elements by #tag, move the cursor, tap/scroll/swipe, open apps/URLs, control mobile Chrome, create/list/pause/resume/stop/delete phone tasks, trigger Emergency STOP, or open QR/auto-connect pairing.',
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
          ],
          description: 'Android Mobile Bridge action to execute.'
        },
        text: { type: Type.STRING, description: 'Text to tap, find, type, or replace/append in a non-sensitive field.' },
        editMode: {
          type: Type.STRING,
          enum: ['replace', 'append', 'clear'],
          description: 'How edit_field modifies the target field.'
        },
        tag: { type: Type.NUMBER, description: 'Numbered overlay #tag index from tag_screen or vision_analyze.' },
        label: { type: Type.STRING, description: 'Short label shown next to the visual cursor arrow.' },
        prompt: { type: Type.STRING, description: 'Question or inspection prompt for vision_analyze.' },
        showTags: { type: Type.BOOLEAN, description: 'Draw numbered orange/green tag boxes on screen.' },
        taskGoal: { type: Type.STRING, description: 'Natural-language goal for create_task.' },
        taskId: { type: Type.STRING, description: 'Task ID for pause_task, resume_task, stop_task, or delete_task.' },
        query: { type: Type.STRING, description: 'Search query for find_elements.' },
        contentDescription: { type: Type.STRING, description: 'Accessibility contentDescription to target.' },
        resourceId: { type: Type.STRING, description: 'Android view resourceId to target.' },
        index: { type: Type.NUMBER, description: 'Element index returned by inspect_screen/tag_screen.' },
        hint: { type: Type.STRING, description: 'Input field hint text when targeting a text field.' },
        submit: { type: Type.BOOLEAN, description: 'Submit/enter after typing text when supported.' },
        direction: {
          type: Type.STRING,
          enum: ['up', 'down', 'left', 'right'],
          description: 'Direction for scroll, swipe, or chrome_scroll.'
        },
        x: { type: Type.NUMBER, description: 'X screen coordinate for tap_coordinates or cursor_move.' },
        y: { type: Type.NUMBER, description: 'Y screen coordinate for tap_coordinates or cursor_move.' },
        startX: { type: Type.NUMBER, description: 'Start X coordinate for swipe.' },
        startY: { type: Type.NUMBER, description: 'Start Y coordinate for swipe.' },
        endX: { type: Type.NUMBER, description: 'End X coordinate for swipe.' },
        endY: { type: Type.NUMBER, description: 'End Y coordinate for swipe.' },
        packageName: {
          type: Type.STRING,
          description: 'Android app package name (e.g. com.android.chrome, com.google.android.youtube) OR common app name like "youtube", "chrome", "whatsapp", "instagram", "tiktok", "gmail", "maps", "settings", "camera".'
        },
        url: { type: Type.STRING, description: 'Full http:// or https:// URL for open_url or chrome_navigate.' },
        maxDepth: { type: Type.NUMBER, description: 'Optional max UI tree depth for inspect_screen.' }
      },
      required: ['action']
    },
    execute: async (args, ctx) => {
      const action = String(args?.action || 'status').toLowerCase().trim();
      const source = ctx.interactionSource || 'chat';
      const APP_ALIASES: Record<string, string> = {
        chrome: 'com.android.chrome',
        browser: 'com.android.chrome',
        youtube: 'com.google.android.youtube',
        whatsapp: 'com.whatsapp',
        instagram: 'com.instagram.android',
        facebook: 'com.facebook.katana',
        tiktok: 'com.zhiliaoapp.musically',
        x: 'com.twitter.android',
        twitter: 'com.twitter.android',
        gmail: 'com.google.android.gm',
        maps: 'com.google.android.apps.maps',
        'google maps': 'com.google.android.apps.maps',
        playstore: 'com.android.vending',
        'play store': 'com.android.vending',
        settings: 'com.android.settings',
        camera: 'com.sec.android.app.camera',
        gallery: 'com.sec.android.gallery3d',
        messages: 'com.google.android.apps.messaging',
        contacts: 'com.google.android.contacts',
        calendar: 'com.google.android.calendar',
        clock: 'com.sec.android.app.clockpackage',
        calculator: 'com.sec.android.app.popupcalculator',
        spotify: 'com.spotify.music',
        telegram: 'org.telegram.messenger',
        linkedin: 'com.linkedin.android'
      };

      try {
        if (action === 'open_setup') {
          ctx.setActiveTab('browser');
          return {
            success: true,
            executedActionName: 'controlAndroidDevice',
            message:
              'Opened the Browser Agent tab. Click "Pair Android" to generate a scannable QR code and one-tap vixora://pair auto-connect link that automatically fills and pairs your Android phone.'
          };
        }

        if (action === 'status') {
          const res = await fetch('/api/browser-agent/android/status');
          const data = await res.json();
          if (!res.ok || !data.ok) {
            throw new Error(data?.error || 'Could not check Android phone status.');
          }
          const a = data.android || {};
          if (!a.connected) {
            return {
              success: true,
              executedActionName: 'controlAndroidDevice',
              message:
                'No Android phone is currently connected to Vixora. Open Browser Agent → Pair Android to generate a QR code and one-tap auto-connect link.',
              data: { android: a }
            };
          }
          const screenDesc = a.lastScreen?.windowTitle || a.lastScreen?.packageName || 'Unknown screen';
          const parts = [
            `Connected to ${a.label || a.model || 'Android phone'}${a.osVersion ? ` (Android ${a.osVersion})` : ''}.`,
            `Accessibility: ${a.accessibilityEnabled ? 'Enabled' : 'OFF (enable it in Android Settings)'}.`,
            `Emergency Stop: ${a.emergencyStop ? 'ACTIVE' : 'Off'}.`,
            `Screen capture: ${a.screenCaptureActive ? 'Active (consented)' : 'Off'}.`,
            `Foreground: ${screenDesc}.`,
            typeof a.batteryLevel === 'number' ? `Battery: ${a.batteryLevel}%.` : '',
            a.networkType ? `Network: ${a.networkType}.` : ''
          ].filter(Boolean);
          return {
            success: true,
            executedActionName: 'controlAndroidDevice',
            message: parts.join(' '),
            data: { android: a }
          };
        }

        if (action === 'vision_analyze') {
          const res = await fetch('/api/browser-agent/android/vision', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              prompt: args.prompt || args.text || undefined,
              showTags: args.showTags !== false
            })
          });
          const data = await res.json();
          if (!res.ok || !data.ok) throw new Error(data?.error || 'Android Vision analysis failed.');
          return {
            success: true,
            executedActionName: 'controlAndroidDevice',
            message: data.summary,
            data
          };
        }

        if (action === 'create_task') {
          const goalText = String(args.taskGoal || args.text || '').trim();
          if (!goalText) throw new Error('Please provide taskGoal for the Android task.');
          const res = await fetch('/api/browser-agent/android/tasks', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ goal: goalText, createdBy: source === 'voice' ? 'voice' : 'chat', startImmediately: true })
          });
          const data = await res.json();
          if (!res.ok || !data.ok) throw new Error(data?.error || 'Could not create Android task.');
          return {
            success: true,
            executedActionName: 'controlAndroidDevice',
            message: `Created and started Android task "${data.task?.goal}" (ID: ${data.task?.id}). You can track it inside the Android Agent tab or in Browser Agent.`,
            data
          };
        }

        if (action === 'list_tasks') {
          const res = await fetch('/api/browser-agent/android/tasks');
          const data = await res.json();
          if (!res.ok || !data.ok) throw new Error(data?.error || 'Could not list Android tasks.');
          const tasks: any[] = Array.isArray(data.tasks) ? data.tasks : [];
          if (tasks.length === 0) {
            return { success: true, executedActionName: 'controlAndroidDevice', message: 'No Android device tasks created yet.', data: { tasks: [] } };
          }
          const summary = tasks.slice(0, 8).map((t) => `[${t.id}] (${t.status}) ${t.goal}`).join('\n');
          return { success: true, executedActionName: 'controlAndroidDevice', message: summary, data: { tasks } };
        }

        if (['pause_task', 'resume_task', 'stop_task', 'delete_task'].includes(action)) {
          const taskId = String(args.taskId || '').trim();
          if (!taskId) throw new Error('Please specify taskId.');
          const op = action.replace('_task', '');
          const res = await fetch(`/api/browser-agent/android/tasks/${encodeURIComponent(taskId)}/control`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: op })
          });
          const data = await res.json();
          if (!res.ok || !data.ok) throw new Error(data?.error || `Could not ${op} task.`);
          return {
            success: true,
            executedActionName: 'controlAndroidDevice',
            message: `Android task ${taskId}: ${op} done.`,
            data
          };
        }

        if (action === 'emergency_stop' || action === 'resume') {
          const active = action === 'emergency_stop';
          const res = await fetch('/api/browser-agent/android/stop', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ active })
          });
          const data = await res.json();
          if (!res.ok || !data.ok) {
            throw new Error(data?.error || 'Failed toggling Android emergency stop.');
          }
          return {
            success: true,
            executedActionName: 'controlAndroidDevice',
            message: active
              ? 'Emergency STOP activated on your Android phone. Incoming actions are blocked, overlays cleared, and screen capture stopped.'
              : 'Emergency STOP cleared. Android phone is ready for authorized commands again.',
            data
          };
        }

        const params: Record<string, any> = {};
        if (typeof args.text === 'string') params.text = args.text;
        if (typeof args.editMode === 'string') params.mode = args.editMode;
        if (typeof args.tag === 'number') params.tag = args.tag;
        if (typeof args.label === 'string') params.label = args.label;
        if (typeof args.showTags === 'boolean') params.showOverlay = args.showTags;
        if (typeof args.query === 'string') params.query = args.query;
        if (typeof args.contentDescription === 'string') params.contentDescription = args.contentDescription;
        if (typeof args.resourceId === 'string') params.resourceId = args.resourceId;
        if (typeof args.index === 'number') params.index = args.index;
        if (typeof args.hint === 'string') params.hint = args.hint;
        if (typeof args.submit === 'boolean') params.submit = args.submit;
        if (typeof args.direction === 'string') params.direction = args.direction;
        if (typeof args.x === 'number') params.x = args.x;
        if (typeof args.y === 'number') params.y = args.y;
        if (typeof args.startX === 'number') params.startX = args.startX;
        if (typeof args.startY === 'number') params.startY = args.startY;
        if (typeof args.endX === 'number') params.endX = args.endX;
        if (typeof args.endY === 'number') params.endY = args.endY;
        if (typeof args.url === 'string') params.url = args.url;
        if (typeof args.maxDepth === 'number') params.maxDepth = args.maxDepth;

        if (action === 'open_app') {
          const rawPkg = String(args.packageName || args.text || '').trim();
          const lowered = rawPkg.toLowerCase();
          params.packageName = APP_ALIASES[lowered] || rawPkg;
          if (!params.packageName) {
            throw new Error('Please specify which Android app or package name to open.');
          }
        }

        if (action === 'find_elements' && !params.query && params.text) {
          params.query = params.text;
        }

        const res = await fetch('/api/browser-agent/android/command', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            command: action,
            params,
            source,
            timeoutMs: action === 'request_screen_frame' ? 20000 : 15000
          })
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          throw new Error(data?.error || `Android action "${action}" failed.`);
        }

        if (action === 'request_screen_frame') {
          return {
            success: true,
            executedActionName: 'controlAndroidDevice',
            message: 'Captured a consented single frame from your Android screen. Open the Browser Agent tab to view it under Android Mobile Bridge.',
            data: { captured: true }
          };
        }

        const resultObj = data.result ?? {};
        const compactSummary =
          action === 'get_screen_text' || action === 'chrome_get_page'
            ? String(resultObj.text || resultObj.visibleText || JSON.stringify(resultObj)).slice(0, 2400)
            : JSON.stringify(resultObj).slice(0, 1800);

        return {
          success: true,
          executedActionName: 'controlAndroidDevice',
          message: `Android "${action}" succeeded: ${compactSummary}`,
          data: { result: resultObj }
        };
      } catch (err: any) {
        return {
          success: false,
          executedActionName: 'controlAndroidDevice',
          message: err?.message || `Android action "${action}" failed.`
        };
      }
    }
  }
];

