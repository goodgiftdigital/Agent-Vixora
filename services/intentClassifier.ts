export type VixoraIntentCategory =
  | 'conversational_chat'
  | 'lovable_fullstack_app'
  | 'in_app_mini_app'
  | 'workspace_self_edit'
  | 'teacher_ngozi_video'
  | 'video_creation'
  | 'vercel_github_ops'
  | 'memory_model_ops'
  | 'studio_feature_action';

export interface IntentClassificationResult {
  intent: VixoraIntentCategory;
  confidence: 'high' | 'medium';
  reason: string;
  isConversationalOnly: boolean;
}

const CONVERSATIONAL_QUESTION_STARTERS =
  /^(hi|hello|hey|how far|yo|good morning|good afternoon|good evening|thanks|thank you|ok|okay|nice|cool|awesome|great|lol|haha|what is|what are|what does|how does|how do|why does|why is|why do|when should|where is|who is|can you explain|could you explain|explain|tell me about|tell me more|help me understand|what do you think|brainstorm|suggest ideas|advise me|should i|which is better|compare|difference between)\b/i;

const EXPLICIT_ACTION_VERBS =
  /\b(build|create|make|generate|cook|launch|publish|deploy|register|write|edit|modify|update|fix|debug|refactor|add|implement|open|switch to|navigate to|go to|synthesize|save|remember|forget|train|invoke)\b/i;

export function isConversationalPrompt(
  text: string,
  hasActiveAppPreview = false
): boolean {
  const t = String(text || '').trim();
  if (!t) return true;
  const lower = t.toLowerCase();

  // Short greetings or acknowledgments are always pure chat
  if (
    /^(hi|hello|hey|how far|sup|good morning|good afternoon|good evening|thanks|thank you|yes|no|sure|okay|ok|alright|got it|cool|nice)[!.\s]*$/i.test(
      lower
    )
  ) {
    return true;
  }

  // Explicit file paths or Vixora repo coding commands are never pure chat
  if (/\.(tsx?|jsx?|css|html|json|ts|js)\b/i.test(lower)) {
    return false;
  }

  // Question / explanation starters without an explicit build/action target
  if (CONVERSATIONAL_QUESTION_STARTERS.test(lower)) {
    const asksToPerformAction =
      /^(can you|could you|please)?\s*(build|create|make|cook|deploy|publish|launch|fix|edit|update|open|switch|navigate|generate|save|remember|train)\b/i.test(
        lower
      ) && !/^can you explain\b/i.test(lower);
    if (!asksToPerformAction) {
      return true;
    }
  }

  // Ending with a question mark without imperative build verb -> conversation / advice
  if (t.endsWith('?') && !EXPLICIT_ACTION_VERBS.test(lower)) {
    return true;
  }

  // Explicit request phrases like "explain how api works in the app" -> conversation, NOT coding loop!
  if (
    /^(explain|describe|summarize|clarify|talk about|discuss|what happens when)\b/i.test(lower) &&
    !hasActiveAppPreview
  ) {
    return true;
  }

  return false;
}

export function classifyVixoraIntent(
  text: string,
  options?: {
    hasActiveAppPreview?: boolean;
    activePreviewTitle?: string;
    activeAgentId?: string;
  }
): IntentClassificationResult {
  const t = String(text || '').trim();
  const lower = t.toLowerCase();
  const hasActivePreview = Boolean(options?.hasActiveAppPreview);

  // 1. Conversational check first (critical so chat questions don't trigger builds/coding loops)
  if (isConversationalPrompt(t, hasActivePreview)) {
    return {
      intent: 'conversational_chat',
      confidence: 'high',
      reason: 'Conversational greeting, explanation, or discussion prompt.',
      isConversationalOnly: true,
    };
  }

  // 2. Teacher Ngozi educational video
  if (
    lower.includes('teacher ngozi') ||
    lower.includes('little learners') ||
    lower.includes('ngozi lab') ||
    lower.includes('ngozi video') ||
    /\bphonics\b/.test(lower) ||
    (lower.includes('read') && lower.includes('speak') && lower.includes('learn') && lower.includes('grow'))
  ) {
    return {
      intent: 'teacher_ngozi_video',
      confidence: 'high',
      reason: 'Teacher Ngozi phonics/kids video request.',
      isConversationalOnly: false,
    };
  }

  // 3. Video creation / autopilot
  if (
    (lower.includes('cook') && (lower.includes('video') || lower.includes('tiktok') || lower.includes('short') || lower.includes('reel'))) ||
    ((lower.includes('create') || lower.includes('make') || lower.includes('generate')) &&
      (lower.includes('video') || lower.includes('short') || lower.includes('reel'))) ||
    lower.includes('autopilot video') ||
    lower.includes('video on autopilot')
  ) {
    return {
      intent: 'video_creation',
      confidence: 'high',
      reason: 'Video creation / autopilot production request.',
      isConversationalOnly: false,
    };
  }

  // 4. Explicit workspace source file edits targeting Vixora Studio itself
  const targetsWorkspaceSource =
    /\.(tsx?|jsx?|css|py|ts|js)\b/i.test(lower) ||
    lower.includes('server.ts') ||
    lower.includes('app.tsx') ||
    /\b(fix|debug|update|upgrade|modify|inspect|audit|refactor)\s+(this\s+app|vixora|visora|the\s+workspace|the\s+codebase)\b/i.test(
      lower
    );

  if (targetsWorkspaceSource && !lower.includes('vercel') && !lower.includes('cloud run')) {
    return {
      intent: 'workspace_self_edit',
      confidence: 'high',
      reason: 'Targets Vixora workspace source files directly.',
      isConversationalOnly: false,
    };
  }

  // 5. Memory & Custom Model ops
  if (
    /\b(remember|forget|recall|what do you remember|save to memory|train.*model|custom.*model|create.*model|publish.*model|invoke.*model)\b/i.test(
      lower
    )
  ) {
    return {
      intent: 'memory_model_ops',
      confidence: 'high',
      reason: 'Structured memory or custom AI model operation.',
      isConversationalOnly: false,
    };
  }

  // 6. Explicit GitHub / Vercel repository & deployment ops (handled via agent tools)
  const explicitVercelOrGithub =
    /\b(github|new repo|create repo|list repo|commit|push to|deploy.*vercel|vercel.*project|vercel.*status|deploy vixora)\b/i.test(
      lower
    );
  if (explicitVercelOrGithub) {
    return {
      intent: 'vercel_github_ops',
      confidence: 'high',
      reason: 'Explicit GitHub or Vercel deployment operation.',
      isConversationalOnly: false,
    };
  }

  // 7. In-App Mini Apps explicitly inside Mini Apps Studio
  const mentionsMiniApp = /\bmini[\s-]?app\b|\bminiapp\b|\bmicro[\s-]?app\b/i.test(lower);
  const mentionsInAppWidget =
    /\b(inside the app|inside this app|inside vixora|in-app|in app|within the app)\b/i.test(lower) &&
    /\b(create|build|make|add|generate|widget|tool|calculator|tracker|planner|game|converter)\b/i.test(lower) &&
    !/\b(full[\s-]?stack|backend|database|api|server|cloud run|publish)\b/i.test(lower);

  if (mentionsMiniApp || mentionsInAppWidget) {
    return {
      intent: 'in_app_mini_app',
      confidence: 'high',
      reason: 'In-app Mini App request.',
      isConversationalOnly: false,
    };
  }

  // 8. Lovable-like Full-Stack App Builder & Publisher (Cloud Run + live backend + Registry)
  const wantsFullStackBuild =
    /\b(full[\s-]?stack|lovable|cloud run|cloudrun)\b/i.test(lower) ||
    (/\b(build|create|make|design|launch|publish)\b/i.test(lower) &&
      /\b(web\s*app|webapp|website|saas|crm|portal|storefront|e-commerce|ecommerce|booking\s*app|inventory\s*app|dashboard|platform|landing\s*page|api\s*app|backend)\b/i.test(
        lower
      )) ||
    (hasActivePreview &&
      /\b(update|add|change|redesign|publish|dark mode|database|table|chart|endpoint|route|preview)\b/i.test(
        lower
      ));

  if (wantsFullStackBuild) {
    return {
      intent: 'lovable_fullstack_app',
      confidence: 'high',
      reason: 'Lovable-style full-stack web app build, iteration, or publish request.',
      isConversationalOnly: false,
    };
  }

  // 9. Studio Feature actions (voiceover, flyer, goodgift agency, music, roadmap, navigation)
  if (
    /\b(voiceover|voice over|tts|speak|narrat|flyer|poster|goodgift|agency|campaign|public relations|roadmap|seo tags|hooks|thumbnail|background music|bgmusic|open\s+|go to\s+|navigate)\b/i.test(
      lower
    )
  ) {
    return {
      intent: 'studio_feature_action',
      confidence: 'medium',
      reason: 'Studio feature tool or navigation request.',
      isConversationalOnly: false,
    };
  }

  return {
    intent: 'conversational_chat',
    confidence: 'medium',
    reason: 'Default conversational assistant turn with full tool availability.',
    isConversationalOnly: false,
  };
}

export type VixoraSkillId =
  | 'retentive_memory'
  | 'web_app_design_animation'
  | 'antigravity_engineering'
  | 'api_integration'
  | 'mcp_integration'
  | 'app_registry'
  | 'video_production'
  | 'teacher_ngozi_education'
  | 'voice_audio_tts'
  | 'goodgift_agency_pr'
  | 'content_growth_seo'
  | 'custom_model_training'
  | 'flyer_visual_design'
  | 'vercel_github_deploy'
  | 'conversational_mentor';

export interface SkillPlanResult {
  primarySkill: VixoraSkillId;
  skills: VixoraSkillId[];
  routedIntent: IntentClassificationResult;
  needsLastConversationRecall: boolean;
  shouldAutoLearn: boolean;
  guidanceBlock: string;
}

const SKILL_GUIDANCE_MAP: Record<VixoraSkillId, string> = {
  retentive_memory:
    'Retentive Memory Skill: Always recall and reference the exact previous chat/voice conversation ("last time we talked about...") via recallLastConversation & manageStructuredMemory before guessing. Save new facts, preferences, and corrections automatically.',
  web_app_design_animation:
    'Web & App Design/Animation Mastery: Build complete, responsive, production-ready websites and web apps with refined typography (Google Fonts pairing), 60-30-10 color harmony, crisp SVG visuals, zero broken images, WCAG contrast, smooth 60fps CSS/compositor animations (hero fade-slide entrance, staggered scroll reveals via IntersectionObserver, micro-interactions, prefers-reduced-motion), and zero alert()/confirm().',
  antigravity_engineering:
    'Antigravity Autonomous Engineering Skill: Plan clearly -> inspect existing files/state -> build modular runnable code with loading/empty/error states -> verify types/logic -> summarize clearly what changed. Never leave placeholders or TODOs.',
  api_integration:
    'API Integration Skill: Wire real server-side proxy endpoints (/api/* or /apps/<slug>/api/*), persistent server DB CRUD (/apps/<slug>/api/_data/:collection), clean fetch() wrappers, request validation, timeout/retry error handling, and zero hardcoded frontend secrets.',
  mcp_integration:
    'Custom MCP Server Skill: Use manageMcpServers to connect custom MCP server URLs, discover available remote tools, and invoke tools/call against connected MCP servers to extend Vixora dynamically.',
  app_registry:
    'Unified App Registry Skill: Register and track every built or hosted app (Cloud Run, Vercel, Mini App, External URL) via manageAppRegistry so all deployments live in one synced registry.',
  video_production:
    'Video Production Skill: Use configureAndCreateAutopilotVideo, editVideoScript, directVideoMotionGraphics, and changeCaptionStyle (NO web search research in video pipeline).',
  teacher_ngozi_education:
    "Teacher Ngozi Lab Skill: Keep narration, subtitles, badges, props, and visuals strictly aligned with the exact lesson topic using createTeacherNgoziLessonVideo.",
  voice_audio_tts:
    'Voiceover & Audio Skill: Use generateVoiceoverAudio, changeVoiceoverSettings, and changeMusicSettings to synthesize clean voiceovers and mix audio.',
  goodgift_agency_pr:
    'Goodgift Digital Agency Skill: Use manageGoodgiftAgency to craft structured advertising, social media, and PR campaign briefs aligned with agency frameworks.',
  content_growth_seo:
    'Content Growth & SEO Skill: Use manageContentGrowth for high-CTR titles, curiosity hooks, hashtags, and thumbnail concepts.',
  custom_model_training:
    'Custom AI Model Studio Skill: Use manageCustomModels to create, train with examples/docs, publish, and invoke custom domain AI models.',
  flyer_visual_design:
    'Flyer & Visual Canvas Skill: Use generateFlyerImage to produce branded promotional graphics.',
  vercel_github_deploy:
    'Vercel & GitHub Deploy Skill: Use deployToVercel, manageGitHubRepositories, or buildWebsiteOrAppOnGitHub when explicitly requested, auto-registering live URLs.',
  conversational_mentor:
    'Conversational Partner Skill: Respond warmly, concisely, and naturally without triggering unwanted builds or coding loops during greetings, questions, or brainstorming.',
};

export function isConversationRecallPrompt(text: string): boolean {
  const lower = String(text || '').toLowerCase();
  return /\b(last conversation|last call|last time|remember what|what did we (talk|discuss|say|build|decide)|earlier we|previous (chat|conversation|call|session)|from our (chat|call|conversation)|do you remember|continue where we left|pick up where|our last chat|forgot)\b/i.test(
    lower
  );
}

export function resolveSkillPlan(
  text: string,
  options?: {
    hasActiveAppPreview?: boolean;
    activePreviewTitle?: string;
    activeAgentId?: string;
  }
): SkillPlanResult {
  const lower = String(text || '').toLowerCase().trim();
  const routedIntent = classifyVixoraIntent(text, options);
  const skills = new Set<VixoraSkillId>();
  const needsLastConversationRecall = isConversationRecallPrompt(text);

  if (needsLastConversationRecall || /\b(remember|recall|memory|forget|save this|keep in mind|note that|always remember|learn this)\b/i.test(lower)) {
    skills.add('retentive_memory');
  }

  if (/\bmcp\b|model context protocol|connect.*server.*url|remote tool|tool server/i.test(lower)) {
    skills.add('mcp_integration');
  }

  if (/\b(website|web\s*app|webapp|landing\s*page|portfolio|storefront|ecommerce|e-commerce|saas|dashboard|portal|crm|animation|animate|animated|design|redesign|ui|ux|hero section|full[\s-]?stack|lovable|cloud\s*run|mini[\s-]?app)\b/i.test(lower)) {
    skills.add('web_app_design_animation');
  }

  if (/\b(antigravity|full[\s-]?stack|software|architect|refactor|debug|fix|edit.*feature|improve.*feature|upgrade|codebase|app\.tsx|server\.ts|build.*app|autonomous)\b/i.test(lower)) {
    skills.add('antigravity_engineering');
  }

  if (/\b(api|endpoint|rest|webhook|database|crud|backend|integrate|integration|json|fetch|auth|server route|supabase|firebase|firestore)\b/i.test(lower)) {
    skills.add('api_integration');
  }

  if (/\b(register|registry|published|live url|vercel.*url|my apps|list apps)\b/i.test(lower)) {
    skills.add('app_registry');
  }

  if (/\b(video|tiktok|reel|short|autopilot|caption|subtitle|b-roll|script|clip)\b/i.test(lower) && !/\bngozi\b|\bphonics\b/.test(lower)) {
    skills.add('video_production');
  }

  if (/\b(ngozi|little learners|phonics|kids lesson)\b/i.test(lower)) {
    skills.add('teacher_ngozi_education');
  }

  if (/\b(voice|voiceover|tts|audio|narrat|music|bgmusic|speak|soundtrack)\b/i.test(lower)) {
    skills.add('voice_audio_tts');
  }

  if (/\b(goodgift|agency|public relations|\bpr\b|campaign|advert)\b/i.test(lower)) {
    skills.add('goodgift_agency_pr');
  }

  if (/\b(seo|tags|hashtags|hooks|viral title|ctr|growth|roadmap)\b/i.test(lower)) {
    skills.add('content_growth_seo');
  }

  if (/\b(train.*model|custom.*model|ai model|publish.*model|invoke.*model)\b/i.test(lower)) {
    skills.add('custom_model_training');
  }

  if (/\b(flyer|poster|banner|thumbnail|graphic)\b/i.test(lower)) {
    skills.add('flyer_visual_design');
  }

  if (/\b(github|vercel|deploy|commit|push|repo)\b/i.test(lower)) {
    skills.add('vercel_github_deploy');
  }

  if (skills.size === 0 || routedIntent.isConversationalOnly) {
    if (!needsLastConversationRecall && skills.size === 0) {
      skills.add('conversational_mentor');
    } else if (routedIntent.isConversationalOnly) {
      skills.add('conversational_mentor');
    }
  }

  const skillList = Array.from(skills);
  const primarySkill = skillList[0] || 'conversational_mentor';
  const guidanceBlock = skillList
    .map((id, i) => `${i + 1}. ${SKILL_GUIDANCE_MAP[id]}`)
    .join('\n');

  const shouldAutoLearn =
    lower.length >= 10 &&
    !/^(hi|hello|hey|ok|okay|thanks|thank you|yes|no|cool|nice|sup|yo)[.!?\s]*$/i.test(lower);

  return {
    primarySkill,
    skills: skillList,
    routedIntent,
    needsLastConversationRecall,
    shouldAutoLearn,
    guidanceBlock,
  };
}

