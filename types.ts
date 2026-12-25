
export interface UserProfile {
  fullName: string;
  email: string;
  phone: string;
  uid?: string;
  displayName?: string;
  apiKey?: string;
  fishAudioApiKey?: string;
  plan?: string;
  isPro?: boolean;
  credits?: number;
  photoURL?: string;
  niche?: string;
}

export interface Module {
  title: string;
  content: string; // Markdown supported
}

export interface QuizQuestion {
  question: string;
  options: string[];
  correctAnswer: number; // Index of the correct option
}

export interface Course {
  id: string;
  topic: string;
  title: string;
  description: string;
  difficulty: string;
  objectives: string[];
  modules: Module[];
  quiz: QuizQuestion[];
  generatedAt: string;
}

export interface Certificate {
  id: string;
  courseTitle: string;
  userName: string;
  date: string;
  score: number;
}

// Added Bank interface to fix import error in paystackService.ts
export interface Bank {
  name: string;
  code: string;
  id: number;
  slug?: string;
}

export interface LearnedSkill {
  id: string;
  name: string;
  description: string;
  preferenceData?: string;
  category?: 'format' | 'voice' | 'style' | 'custom';
  createdAt: string;
}

export interface VideoTemplate {
  id: string;
  title: string;
  topic?: string;
  description: string;
  niche: string;
  aspectRatio: 'vertical' | 'horizontal' | 'square';
  targetDuration: string;
  captionTemplate: string;
  sfxEnabled: boolean;
  bgMusicUrl?: string;
  scriptStyle?: string;
  createdBy?: string;
  createdAt: string;
}

export interface RoadmapItem {
  day?: number;
  week?: number;
  topic?: string;
  hook?: string;
  monetizationAngle?: string;
  postTitle?: string;
  platform?: 'Facebook' | 'WhatsApp' | 'TikTok' | 'Instagram' | 'YouTube' | string;
  contentHook?: string;
  mainMessage?: string;
  callToAction?: string;
  monetizationTip?: string;
  scriptPrompt?: string;
}

export interface ContentRoadmap {
  id: string;
  title: string;
  niche: string;
  platform: string;
  goal: string;
  roadmapItems: RoadmapItem[];
  faithAlignment: string;
  userId?: string;
  createdAt: string;
}

export interface SFXPlacement {
  id: string;
  sfxId: string;
  name: string;
  synthType: string;
  timestamp: number; // in seconds
}

export interface CreatedVideo {
  id: string;
  topic: string;
  scriptText: string;
  videoUrl: string;
  date: string;
  aspectRatio: 'vertical' | 'horizontal' | 'square';
  duration?: string;
  resolution?: string;
  format?: string;
  userId?: string;
  createdAt?: string;
}

export interface Project {
  id: string;
  title: string;
  topic: string;
  status: 'draft' | 'scripted' | 'rendered' | 'published';
  aspectRatio: 'vertical' | 'horizontal' | 'square';
  targetDuration: string;
  createdAt: string;
  updatedAt: string;
  thumbnailUrl?: string;
  scriptText?: string;
  voiceoverUrl?: string;
  videoUrl?: string;
  chatHistory?: any[];
  sourcedVideos?: any[];
  directorPlan?: any;
}

export type MemoryCategory =
  | 'user_profile'
  | 'preferences'
  | 'domain_knowledge'
  | 'project_context'
  | 'coding_patterns'
  | 'learned_lessons'
  | 'workflows';

export type MemorySource =
  | 'explicit_teach'
  | 'auto_learned'
  | 'correction'
  | 'voice'
  | 'coding'
  | 'model_training';

export interface VixoraMemoryEntry {
  id: string;
  ownerId?: string;
  category: MemoryCategory;
  title: string;
  content: string;
  facts: string[];
  tags: string[];
  source: MemorySource;
  importance: 'high' | 'medium' | 'low';
  reinforcementCount: number;
  pinned?: boolean;
  lastUsedAt: string;
  createdAt: string;
  updatedAt: string;
}

export type CustomModelDomain =
  | 'general'
  | 'software_engineering'
  | 'marketing_pr'
  | 'education'
  | 'finance'
  | 'customer_support'
  | 'creative_media';

export interface ModelTrainingExample {
  id: string;
  input: string;
  expectedOutput: string;
  notes?: string;
  source?: 'manual' | 'correction' | 'imported';
  createdAt: string;
}

export interface CustomAiModel {
  id: string;
  slug: string;
  ownerId?: string;
  name: string;
  tagline: string;
  domain: CustomModelDomain;
  persona: string;
  systemInstructions: string;
  distilledRules: string[];
  knowledgeDocs: Array<{
    id: string;
    title: string;
    content: string;
    updatedAt: string;
  }>;
  trainingExamples: ModelTrainingExample[];
  baseModel: string;
  temperature: number;
  voicePersona: string;
  useGlobalMemory: boolean;
  isPublished: boolean;
  trainingIterations: number;
  readinessScore: number;
  invokeCount: number;
  trainedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CloudRunApiEndpointSpec {
  path: string;
  method: 'GET' | 'POST';
  description: string;
  responseType: 'json' | 'ai_json' | 'echo';
  samplePayload?: Record<string, any>;
  systemPrompt?: string;
}

export interface CloudRunAppItem {
  id: string;
  slug: string;
  name: string;
  description: string;
  stack: string;
  html: string;
  apiEndpoints: CloudRunApiEndpointSpec[];
  serverJs: string;
  dockerfile: string;
  packageJson: string;
  livePath: string;
  port: number;
  status: 'running' | 'draft';
  isPublished?: boolean;
  publishedUrl?: string;
  requestCount: number;
  prompt: string;
  createdAt: string;
  updatedAt: string;
}

export type RegisteredAppProvider = 'cloud-run' | 'vercel' | 'mini-app' | 'external';

export interface RegisteredAppItem {
  id: string;
  slug: string;
  name: string;
  description: string;
  provider: RegisteredAppProvider;
  category?: string;
  stack: string;
  livePath?: string;
  liveUrl: string;
  deploymentId?: string;
  inspectorUrl?: string;
  repoUrl?: string;
  status: 'live' | 'published' | 'building' | 'draft';
  isPublished: boolean;
  apiEndpoints?: CloudRunApiEndpointSpec[];
  createdAt: string;
  updatedAt: string;
}

export interface ChatSessionRecord {
  id: string;
  title: string;
  agentId: string;
  messages: any[];
  createdAt: string;
  updatedAt: string;
}

export interface ConversationTurnRecord {
  id: string;
  channel: 'chat' | 'voice';
  role: 'user' | 'model';
  text: string;
  sessionId?: string;
  sessionTitle?: string;
  agentId?: string;
  createdAt: string;
}

export interface ConversationSnapshot {
  lastChannel: 'chat' | 'voice' | null;
  lastTimestamp: string | null;
  lastSessionTitle: string;
  lastTurns: ConversationTurnRecord[];
  lastVoiceTurns: ConversationTurnRecord[];
  lastChatTurns: ConversationTurnRecord[];
  summaryText: string;
}

export interface McpToolSpec {
  name: string;
  description: string;
  inputSchema?: Record<string, any>;
}

export interface McpServerConfig {
  id: string;
  name: string;
  url: string;
  description: string;
  headersJson?: string;
  enabled: boolean;
  lastStatus: 'connected' | 'error' | 'untested';
  lastError?: string;
  lastLatencyMs?: number;
  discoveredTools: McpToolSpec[];
  lastCheckedAt?: string;
  createdAt: string;
  updatedAt: string;
}

