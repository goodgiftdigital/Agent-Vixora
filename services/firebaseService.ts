import { initializeApp, getApps } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, User } from 'firebase/auth';
import { 
  getFirestore, 
  doc, 
  setDoc, 
  getDoc, 
  getDocs, 
  deleteDoc,
  collection, 
  query, 
  orderBy, 
  getDocFromServer 
} from 'firebase/firestore';
import { getMessaging, getToken, onMessage, isSupported } from 'firebase/messaging';
import firebaseConfig from '../firebase-applet-config.json';
import {
  CreatedVideo,
  UserProfile,
  VideoTemplate,
  ContentRoadmap,
  VixoraMemoryEntry,
  CustomAiModel,
  CloudRunAppItem,
  RegisteredAppItem,
  ChatSessionRecord,
  McpServerConfig,
  ConversationTurnRecord
} from '../types';

export interface FeatureAnnouncement {
  id: string;
  title: string;
  message: string;
  tag?: string;
  badgeText?: string;
  actionUrl?: string;
  imageUrl?: string;
  createdAt: string;
}

// Initialize Firebase App
const app = !getApps().length ? initializeApp(firebaseConfig) : getApps()[0];
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

// Initialize Firebase Messaging conditionally
let messagingInstance: any = null;
if (typeof window !== 'undefined') {
  isSupported().then((supported) => {
    if (supported) {
      messagingInstance = getMessaging(app);
    }
  }).catch(() => {
    console.log("Firebase Messaging not supported in this environment");
  });
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Test Connection on load as mandated by Firebase skill
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn("Firebase client is offline or initializing.");
    }
  }
}
testConnection();

// --- PWA & PUSH NOTIFICATIONS HELPERS ---
export async function requestNotificationPermission(): Promise<string | null> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    console.warn("Notifications not supported in this browser.");
    return null;
  }

  try {
    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      console.log("Notification permission granted.");
      // Trigger instant native phone push notification to confirm functionality
      sendLocalPushNotification(
        '🔔 Vixora Push Notifications Active!',
        'You will now receive instant phone push alerts whenever a new Vixora feature update is published.'
      );
      if (messagingInstance) {
        try {
          const token = await getToken(messagingInstance, {
            vapidKey: 'BD3aJ0e7-placeholder-vapid-key' // Optional standard Web Push key
          });
          if (token) {
            console.log("FCM Token obtained:", token);
            if (auth.currentUser) {
              await setDoc(doc(db, 'users', auth.currentUser.uid), { fcmToken: token }, { merge: true });
            }
            return token;
          }
        } catch (fcmErr) {
          console.warn("FCM getToken fallback:", fcmErr);
        }
      }
      return 'granted_web_push';
    } else {
      console.warn("Notification permission denied or dismissed.");
      return null;
    }
  } catch (err) {
    console.error("Error requesting notification permission:", err);
    return null;
  }
}

export function setupForegroundMessageListener(callback: (payload: any) => void) {
  if (!messagingInstance) return;
  try {
    onMessage(messagingInstance, (payload) => {
      console.log("Foreground message received:", payload);
      callback(payload);
    });
  } catch (err) {
    console.warn("Error attaching messaging listener:", err);
  }
}

export async function sendLocalPushNotification(title: string, body: string, data?: any) {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  
  if (Notification.permission === 'granted') {
    // 1. Trigger via ServiceWorker registration (Triggers native phone notification tray)
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.ready;
        if (reg && reg.showNotification) {
          await reg.showNotification(title, {
            body,
            icon: '/icon-192.jpg',
            badge: '/icon-192.jpg',
            vibrate: [200, 100, 200, 100, 200],
            tag: 'vixora-update-' + Date.now(),
            renotify: true,
            data
          } as any);
          return;
        }
      }
    } catch (swErr) {
      console.warn("SW showNotification error fallback:", swErr);
    }

    // 2. PostMessage to ServiceWorker controller
    if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({
        type: 'SHOW_NOTIFICATION',
        title,
        body,
        data
      });
    }

    // 3. Fallback direct window Notification API
    try {
      new Notification(title, {
        body,
        icon: '/icon-192.jpg',
        badge: '/icon-192.jpg',
        data
      });
    } catch (e) {
      console.log("Direct notification construct fallback:", e);
    }
  }
}

// --- FEATURE ANNOUNCEMENTS / ADVERTS SYNC ---
export async function syncFirebaseSaveAnnouncement(announcement: FeatureAnnouncement): Promise<void> {
  const path = `announcements/${announcement.id}`;
  try {
    await setDoc(doc(db, 'announcements', announcement.id), {
      id: announcement.id,
      title: announcement.title,
      message: announcement.message,
      tag: announcement.tag || 'NEW UPDATE',
      badgeText: announcement.badgeText || 'v3.0 Release',
      actionUrl: announcement.actionUrl || '',
      imageUrl: announcement.imageUrl || '',
      createdAt: announcement.createdAt || new Date().toISOString()
    });

    // Also trigger push notification locally/system wide
    sendLocalPushNotification(`🚀 ${announcement.title}`, announcement.message, announcement);
  } catch (error) {
    console.warn("Firestore save announcement error:", error);
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncFirebaseFetchAnnouncements(): Promise<FeatureAnnouncement[]> {
  const path = 'announcements';
  try {
    const q = query(collection(db, 'announcements'), orderBy('createdAt', 'desc'));
    const snapshot = await getDocs(q);
    const announcements: FeatureAnnouncement[] = [];
    snapshot.forEach(docSnap => {
      const data = docSnap.data();
      announcements.push({
        id: data.id || docSnap.id,
        title: data.title,
        message: data.message,
        tag: data.tag || 'NEW UPDATE',
        badgeText: data.badgeText || 'v3.0 Release',
        actionUrl: data.actionUrl || '',
        imageUrl: data.imageUrl || '',
        createdAt: data.createdAt
      });
    });
    return announcements;
  } catch (error) {
    console.warn("Firestore fetch announcements fallback:", error);
    return [];
  }
}

// --- AUTH HELPERS ---
export async function signInWithGoogle() {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (error) {
    console.error("Google login error:", error);
    throw error;
  }
}

export async function logoutUser() {
  try {
    await signOut(auth);
  } catch (error) {
    console.error("Logout error:", error);
  }
}

// --- CREATED VIDEOS SYNC TO FIRESTORE ---
export async function syncFirebaseSaveVideo(video: CreatedVideo): Promise<void> {
  const path = `videos/${video.id}`;
  try {
    await setDoc(doc(db, 'videos', video.id), {
      id: video.id,
      topic: video.topic,
      scriptText: video.scriptText,
      videoUrl: video.videoUrl || '',
      date: video.date || new Date().toISOString(),
      aspectRatio: video.aspectRatio || 'vertical',
      userId: auth.currentUser?.uid || 'anonymous',
      createdAt: new Date().toISOString()
    });
  } catch (error) {
    console.warn("Firestore save video error:", error);
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncFirebaseFetchVideos(): Promise<CreatedVideo[]> {
  const path = 'videos';
  try {
    const q = query(collection(db, 'videos'), orderBy('createdAt', 'desc'));
    const snapshot = await getDocs(q);
    const videos: CreatedVideo[] = [];
    snapshot.forEach(docSnap => {
      const data = docSnap.data();
      videos.push({
        id: data.id || docSnap.id,
        topic: data.topic,
        scriptText: data.scriptText,
        videoUrl: data.videoUrl,
        date: data.date,
        aspectRatio: data.aspectRatio || 'vertical'
      });
    });
    return videos;
  } catch (error) {
    console.warn("Firestore fetch videos fallback:", error);
    return [];
  }
}

// --- VOICEOVER HISTORY SYNC TO FIRESTORE ---
export async function syncFirebaseSaveVoiceover(voiceoverItem: { id: string; text: string; audioBase64: string; date: string }): Promise<void> {
  const path = `voiceovers/${voiceoverItem.id}`;
  try {
    // Firestore has a strict 1MB (1,048,576 bytes) document size limit.
    // Base64 audio strings over ~500KB must not be sent directly to Firestore to prevent payload overflow.
    const safeAudioBase64 = (voiceoverItem.audioBase64 && voiceoverItem.audioBase64.length < 500000)
      ? voiceoverItem.audioBase64
      : '';

    await setDoc(doc(db, 'voiceovers', voiceoverItem.id), {
      id: voiceoverItem.id,
      text: (voiceoverItem.text || '').slice(0, 10000),
      audioBase64: safeAudioBase64,
      date: voiceoverItem.date || new Date().toISOString(),
      userId: auth.currentUser?.uid || 'anonymous',
      createdAt: new Date().toISOString()
    });
  } catch (error) {
    console.warn("Firestore save voiceover error (handled):", error);
  }
}

export async function syncFirebaseFetchVoiceovers(): Promise<Array<{ id: string; text: string; audioBase64: string; date: string }>> {
  const path = 'voiceovers';
  try {
    const q = query(collection(db, 'voiceovers'), orderBy('createdAt', 'desc'));
    const snapshot = await getDocs(q);
    const voiceovers: Array<{ id: string; text: string; audioBase64: string; date: string }> = [];
    snapshot.forEach(docSnap => {
      const data = docSnap.data();
      voiceovers.push({
        id: data.id || docSnap.id,
        text: data.text,
        audioBase64: data.audioBase64,
        date: data.date
      });
    });
    return voiceovers;
  } catch (error) {
    console.warn("Firestore fetch voiceovers fallback:", error);
    return [];
  }
}

// --- USER PROFILE SYNC TO FIRESTORE ---
export async function syncFirebaseUserProfile(profile: UserProfile): Promise<void> {
  if (!profile.uid) return;
  const path = `users/${profile.uid}`;
  try {
    await setDoc(doc(db, 'users', profile.uid), {
      uid: profile.uid,
      email: profile.email || '',
      displayName: profile.displayName || '',
      apiKey: profile.apiKey || '',
      plan: profile.plan || 'Free Plan',
      updatedAt: new Date().toISOString()
    }, { merge: true });
  } catch (error) {
    console.warn("Firestore user profile sync error:", error);
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// --- VIDEO TEMPLATES SYNC TO FIRESTORE ---
export async function syncFirebaseSaveTemplate(template: VideoTemplate): Promise<void> {
  const path = `templates/${template.id}`;
  try {
    await setDoc(doc(db, 'templates', template.id), {
      id: template.id,
      title: template.title,
      description: template.description || '',
      niche: template.niche || 'General',
      aspectRatio: template.aspectRatio || 'vertical',
      targetDuration: template.targetDuration || '30s',
      captionTemplate: template.captionTemplate || 'bold-yellow',
      sfxEnabled: template.sfxEnabled ? 'true' : 'false',
      bgMusicUrl: template.bgMusicUrl || '',
      scriptStyle: template.scriptStyle || '',
      createdBy: auth.currentUser?.uid || 'system',
      createdAt: template.createdAt || new Date().toISOString()
    });
  } catch (error) {
    console.warn("Firestore save template error:", error);
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncFirebaseFetchTemplates(): Promise<VideoTemplate[]> {
  const path = 'templates';
  try {
    const q = query(collection(db, 'templates'), orderBy('createdAt', 'desc'));
    const snapshot = await getDocs(q);
    const templates: VideoTemplate[] = [];
    snapshot.forEach(docSnap => {
      const data = docSnap.data();
      templates.push({
        id: data.id || docSnap.id,
        title: data.title,
        description: data.description || '',
        niche: data.niche || 'General',
        aspectRatio: data.aspectRatio || 'vertical',
        targetDuration: data.targetDuration || '30s',
        captionTemplate: data.captionTemplate || 'bold-yellow',
        sfxEnabled: data.sfxEnabled === 'true' || data.sfxEnabled === true,
        bgMusicUrl: data.bgMusicUrl || '',
        scriptStyle: data.scriptStyle || '',
        createdBy: data.createdBy,
        createdAt: data.createdAt
      });
    });
    return templates;
  } catch (error) {
    console.warn("Firestore fetch templates fallback:", error);
    return [];
  }
}

// --- CONTENT ROADMAPS SYNC TO FIRESTORE ---
export async function syncFirebaseSaveRoadmap(roadmap: ContentRoadmap): Promise<void> {
  const path = `roadmaps/${roadmap.id}`;
  try {
    await setDoc(doc(db, 'roadmaps', roadmap.id), {
      id: roadmap.id,
      title: roadmap.title,
      niche: roadmap.niche || 'General',
      platform: roadmap.platform || 'Multi-Platform',
      goal: roadmap.goal || '',
      roadmapItemsJson: JSON.stringify(roadmap.roadmapItems || []),
      faithAlignment: roadmap.faithAlignment || '',
      userId: auth.currentUser?.uid || 'anonymous',
      createdAt: roadmap.createdAt || new Date().toISOString()
    });
  } catch (error) {
    console.warn("Firestore save roadmap error:", error);
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function syncFirebaseFetchRoadmaps(): Promise<ContentRoadmap[]> {
  const path = 'roadmaps';
  try {
    const q = query(collection(db, 'roadmaps'), orderBy('createdAt', 'desc'));
    const snapshot = await getDocs(q);
    const roadmaps: ContentRoadmap[] = [];
    snapshot.forEach(docSnap => {
      const data = docSnap.data();
      let parsedItems = [];
      try {
        parsedItems = JSON.parse(data.roadmapItemsJson || '[]');
      } catch (e) {
        parsedItems = [];
      }
      roadmaps.push({
        id: data.id || docSnap.id,
        title: data.title,
        niche: data.niche || 'General',
        platform: data.platform || 'Multi-Platform',
        goal: data.goal || '',
        roadmapItems: parsedItems,
        faithAlignment: data.faithAlignment || '',
        userId: data.userId,
        createdAt: data.createdAt
      });
    });
    return roadmaps;
  } catch (error) {
    console.warn("Firestore fetch roadmaps fallback:", error);
    return [];
  }
}

// --- STRUCTURED AI MEMORIES SYNC TO FIRESTORE ---
export async function syncFirebaseSaveMemory(memory: VixoraMemoryEntry): Promise<void> {
  try {
    await setDoc(doc(db, 'memories', memory.id), {
      id: memory.id,
      ownerId: auth.currentUser?.uid || memory.ownerId || 'creator',
      category: memory.category,
      title: memory.title,
      content: memory.content,
      factsJson: JSON.stringify(memory.facts || []),
      tagsJson: JSON.stringify(memory.tags || []),
      source: memory.source,
      importance: memory.importance,
      reinforcementCount: memory.reinforcementCount || 1,
      pinned: Boolean(memory.pinned),
      lastUsedAt: memory.lastUsedAt || new Date().toISOString(),
      createdAt: memory.createdAt || new Date().toISOString(),
      updatedAt: memory.updatedAt || new Date().toISOString()
    });
  } catch (error) {
    console.warn("Firestore save memory fallback:", error);
  }
}

export async function syncFirebaseFetchMemories(): Promise<VixoraMemoryEntry[]> {
  try {
    const q = query(collection(db, 'memories'), orderBy('updatedAt', 'desc'));
    const snapshot = await getDocs(q);
    const results: VixoraMemoryEntry[] = [];
    snapshot.forEach(docSnap => {
      const data = docSnap.data();
      let facts: string[] = [];
      let tags: string[] = [];
      try { facts = JSON.parse(data.factsJson || '[]'); } catch {}
      try { tags = JSON.parse(data.tagsJson || '[]'); } catch {}
      results.push({
        id: data.id || docSnap.id,
        ownerId: data.ownerId || 'creator',
        category: data.category || 'domain_knowledge',
        title: data.title || 'Untitled Memory',
        content: data.content || '',
        facts: Array.isArray(facts) ? facts : [],
        tags: Array.isArray(tags) ? tags : [],
        source: data.source || 'explicit_teach',
        importance: data.importance || 'medium',
        reinforcementCount: Number(data.reinforcementCount) || 1,
        pinned: Boolean(data.pinned),
        lastUsedAt: data.lastUsedAt || data.updatedAt || new Date().toISOString(),
        createdAt: data.createdAt || new Date().toISOString(),
        updatedAt: data.updatedAt || new Date().toISOString()
      });
    });
    return results;
  } catch (error) {
    console.warn("Firestore fetch memories fallback:", error);
    return [];
  }
}

export async function syncFirebaseDeleteMemory(memoryId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'memories', memoryId));
  } catch (error) {
    console.warn("Firestore delete memory fallback:", error);
  }
}

// --- CUSTOM AI MODELS SYNC TO FIRESTORE ---
export async function syncFirebaseSaveCustomModel(model: CustomAiModel): Promise<void> {
  try {
    await setDoc(doc(db, 'customModels', model.id), {
      id: model.id,
      slug: model.slug,
      ownerId: auth.currentUser?.uid || model.ownerId || 'creator',
      name: model.name,
      tagline: model.tagline || '',
      domain: model.domain || 'general',
      persona: model.persona || '',
      systemInstructions: model.systemInstructions || '',
      distilledRulesJson: JSON.stringify(model.distilledRules || []),
      knowledgeDocsJson: JSON.stringify(model.knowledgeDocs || []),
      trainingExamplesJson: JSON.stringify(model.trainingExamples || []),
      baseModel: model.baseModel || 'gemini-4-hydrogen',
      temperature: typeof model.temperature === 'number' ? model.temperature : 0.4,
      voicePersona: model.voicePersona || 'Kore',
      useGlobalMemory: Boolean(model.useGlobalMemory),
      isPublished: Boolean(model.isPublished),
      trainingIterations: Number(model.trainingIterations) || 0,
      readinessScore: Number(model.readinessScore) || 50,
      invokeCount: Number(model.invokeCount) || 0,
      trainedAt: model.trainedAt || '',
      createdAt: model.createdAt || new Date().toISOString(),
      updatedAt: model.updatedAt || new Date().toISOString()
    });
  } catch (error) {
    console.warn("Firestore save custom model fallback:", error);
  }
}

export async function syncFirebaseFetchCustomModels(): Promise<CustomAiModel[]> {
  try {
    const q = query(collection(db, 'customModels'), orderBy('updatedAt', 'desc'));
    const snapshot = await getDocs(q);
    const models: CustomAiModel[] = [];
    snapshot.forEach(docSnap => {
      const data = docSnap.data();
      let distilledRules: string[] = [];
      let knowledgeDocs: any[] = [];
      let trainingExamples: any[] = [];
      try { distilledRules = JSON.parse(data.distilledRulesJson || '[]'); } catch {}
      try { knowledgeDocs = JSON.parse(data.knowledgeDocsJson || '[]'); } catch {}
      try { trainingExamples = JSON.parse(data.trainingExamplesJson || '[]'); } catch {}
      models.push({
        id: data.id || docSnap.id,
        slug: data.slug || docSnap.id,
        ownerId: data.ownerId || 'creator',
        name: data.name || 'Custom Model',
        tagline: data.tagline || '',
        domain: data.domain || 'general',
        persona: data.persona || '',
        systemInstructions: data.systemInstructions || '',
        distilledRules: Array.isArray(distilledRules) ? distilledRules : [],
        knowledgeDocs: Array.isArray(knowledgeDocs) ? knowledgeDocs : [],
        trainingExamples: Array.isArray(trainingExamples) ? trainingExamples : [],
        baseModel: data.baseModel || 'gemini-4-hydrogen',
        temperature: typeof data.temperature === 'number' ? data.temperature : 0.4,
        voicePersona: data.voicePersona || 'Kore',
        useGlobalMemory: data.useGlobalMemory !== false,
        isPublished: Boolean(data.isPublished),
        trainingIterations: Number(data.trainingIterations) || 0,
        readinessScore: Number(data.readinessScore) || 50,
        invokeCount: Number(data.invokeCount) || 0,
        trainedAt: data.trainedAt || undefined,
        createdAt: data.createdAt || new Date().toISOString(),
        updatedAt: data.updatedAt || new Date().toISOString()
      });
    });
    return models;
  } catch (error) {
    console.warn("Firestore fetch custom models fallback:", error);
    return [];
  }
}

export async function syncFirebaseDeleteCustomModel(modelId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'customModels', modelId));
  } catch (error) {
    console.warn("Firestore delete custom model fallback:", error);
  }
}

// --- CLOUD RUN APPS SYNC TO FIRESTORE ---
export async function syncFirebaseSaveCloudRunApp(crApp: CloudRunAppItem): Promise<void> {
  try {
    await setDoc(doc(db, 'cloudRunApps', crApp.id), {
      id: crApp.id,
      slug: crApp.slug,
      name: crApp.name,
      description: crApp.description || '',
      stack: crApp.stack || 'Cloud Run + Express + HTML5',
      livePath: crApp.livePath,
      port: crApp.port || 3000,
      status: crApp.status || 'running',
      requestCount: Number(crApp.requestCount) || 0,
      prompt: (crApp.prompt || '').slice(0, 2000),
      endpointsJson: JSON.stringify(crApp.apiEndpoints || []),
      userId: auth.currentUser?.uid || 'creator',
      createdAt: crApp.createdAt || new Date().toISOString(),
      updatedAt: crApp.updatedAt || new Date().toISOString()
    });
  } catch (error) {
    console.warn("Firestore save Cloud Run app fallback:", error);
  }
}

export async function syncFirebaseFetchCloudRunApps(): Promise<Partial<CloudRunAppItem>[]> {
  try {
    const q = query(collection(db, 'cloudRunApps'), orderBy('updatedAt', 'desc'));
    const snapshot = await getDocs(q);
    const items: Partial<CloudRunAppItem>[] = [];
    snapshot.forEach(docSnap => {
      const data = docSnap.data();
      let apiEndpoints = [];
      try { apiEndpoints = JSON.parse(data.endpointsJson || '[]'); } catch {}
      items.push({
        id: data.id || docSnap.id,
        slug: data.slug,
        name: data.name,
        description: data.description,
        stack: data.stack,
        livePath: data.livePath,
        port: Number(data.port) || 3000,
        status: data.status || 'running',
        requestCount: Number(data.requestCount) || 0,
        prompt: data.prompt,
        apiEndpoints: Array.isArray(apiEndpoints) ? apiEndpoints : [],
        createdAt: data.createdAt,
        updatedAt: data.updatedAt
      });
    });
    return items;
  } catch (error) {
    console.warn("Firestore fetch Cloud Run apps fallback:", error);
    return [];
  }
}

// --- IN-APP MINI APPS SYNC TO FIRESTORE ---
export async function syncFirebaseSaveMiniApp(miniApp: {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: string;
  icon: string;
  html: string;
  summary: string;
  prompt: string;
  createdAt: string;
  updatedAt: string;
}): Promise<void> {
  try {
    await setDoc(doc(db, 'miniApps', miniApp.id), {
      id: miniApp.id,
      slug: miniApp.slug || miniApp.id,
      name: (miniApp.name || 'Mini App').slice(0, 160),
      description: (miniApp.description || '').slice(0, 600),
      category: miniApp.category || 'utility',
      icon: miniApp.icon || 'fa-cubes',
      html: (miniApp.html || '').slice(0, 350000),
      summary: (miniApp.summary || '').slice(0, 1000),
      prompt: (miniApp.prompt || '').slice(0, 4000),
      userId: auth.currentUser?.uid || 'creator',
      createdAt: miniApp.createdAt || new Date().toISOString(),
      updatedAt: miniApp.updatedAt || new Date().toISOString()
    });
  } catch (error) {
    console.warn('Firestore save miniApp fallback:', error);
  }
}

export async function syncFirebaseFetchMiniApps(): Promise<any[]> {
  try {
    const q = query(collection(db, 'miniApps'), orderBy('updatedAt', 'desc'));
    const snapshot = await getDocs(q);
    const items: any[] = [];
    snapshot.forEach(docSnap => {
      const data = docSnap.data();
      items.push({
        id: data.id || docSnap.id,
        slug: data.slug || docSnap.id,
        name: data.name || 'Mini App',
        description: data.description || '',
        category: data.category || 'utility',
        icon: data.icon || 'fa-cubes',
        html: data.html || '',
        summary: data.summary || '',
        prompt: data.prompt || '',
        createdAt: data.createdAt || new Date().toISOString(),
        updatedAt: data.updatedAt || new Date().toISOString()
      });
    });
    return items;
  } catch (error) {
    console.warn('Firestore fetch miniApps fallback:', error);
    return [];
  }
}

export async function syncFirebaseDeleteMiniApp(appId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'miniApps', appId));
  } catch (error) {
    console.warn('Firestore delete miniApp fallback:', error);
  }
}

// --- UNIFIED REGISTERED APPS REGISTRY SYNC TO FIRESTORE (Cloud Run + Vercel + Mini Apps) ---
export async function syncFirebaseSaveRegisteredApp(item: RegisteredAppItem): Promise<void> {
  try {
    await setDoc(doc(db, 'appRegistry', item.id), {
      id: item.id,
      slug: item.slug,
      name: (item.name || 'Registered App').slice(0, 160),
      description: (item.description || '').slice(0, 1000),
      provider: item.provider || 'cloud-run',
      category: item.category || '',
      stack: (item.stack || '').slice(0, 200),
      livePath: item.livePath || '',
      liveUrl: item.liveUrl || item.livePath || '',
      deploymentId: item.deploymentId || '',
      inspectorUrl: item.inspectorUrl || '',
      repoUrl: item.repoUrl || '',
      status: item.status || 'published',
      isPublished: item.isPublished !== false,
      endpointsJson: JSON.stringify(item.apiEndpoints || []),
      userId: auth.currentUser?.uid || 'creator',
      createdAt: item.createdAt || new Date().toISOString(),
      updatedAt: item.updatedAt || new Date().toISOString()
    });
  } catch (error) {
    console.warn('Firestore save appRegistry fallback:', error);
  }
}

export async function syncFirebaseFetchRegisteredApps(): Promise<RegisteredAppItem[]> {
  try {
    const q = query(collection(db, 'appRegistry'), orderBy('updatedAt', 'desc'));
    const snapshot = await getDocs(q);
    const items: RegisteredAppItem[] = [];
    snapshot.forEach(docSnap => {
      const data = docSnap.data();
      let apiEndpoints = [];
      try { apiEndpoints = JSON.parse(data.endpointsJson || '[]'); } catch {}
      items.push({
        id: data.id || docSnap.id,
        slug: data.slug || docSnap.id,
        name: data.name || 'Registered App',
        description: data.description || '',
        provider: data.provider || 'cloud-run',
        category: data.category || undefined,
        stack: data.stack || '',
        livePath: data.livePath || undefined,
        liveUrl: data.liveUrl || data.livePath || '',
        deploymentId: data.deploymentId || undefined,
        inspectorUrl: data.inspectorUrl || undefined,
        repoUrl: data.repoUrl || undefined,
        status: data.status || 'published',
        isPublished: data.isPublished !== false,
        apiEndpoints: Array.isArray(apiEndpoints) ? apiEndpoints : undefined,
        createdAt: data.createdAt || new Date().toISOString(),
        updatedAt: data.updatedAt || new Date().toISOString()
      });
    });
    return items;
  } catch (error) {
    console.warn('Firestore fetch appRegistry fallback:', error);
    return [];
  }
}

export async function syncFirebaseDeleteRegisteredApp(appId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'appRegistry', appId));
  } catch (error) {
    console.warn('Firestore delete appRegistry fallback:', error);
  }
}

// --- CHAT SESSIONS SYNC TO FIRESTORE ---
export async function syncFirebaseSaveChatSession(session: ChatSessionRecord): Promise<void> {
  try {
    const compactMessages = (Array.isArray(session.messages) ? session.messages : [])
      .slice(-40)
      .map((m: any) => ({
        id: m.id,
        sender: m.sender,
        text: String(m.text || '').slice(0, 6000),
        timestamp: m.timestamp,
        actionBadge: m.actionBadge,
        navigatedTab: m.navigatedTab,
        agentId: m.agentId,
        codingResult: m.codingResult
          ? {
              kind: m.codingResult.kind,
              title: m.codingResult.title,
              summary: m.codingResult.summary,
              liveUrl: m.codingResult.liveUrl,
              repoUrl: m.codingResult.repoUrl,
              miniAppId: m.codingResult.miniAppId
            }
          : undefined
      }));
    const serialized = JSON.stringify(compactMessages).slice(0, 350000);
    await setDoc(doc(db, 'chatSessions', session.id), {
      id: session.id,
      title: (session.title || 'Conversation').slice(0, 200),
      agentId: session.agentId || 'vixora_coach',
      messagesJson: serialized,
      userId: auth.currentUser?.uid || 'creator',
      createdAt: session.createdAt || new Date().toISOString(),
      updatedAt: session.updatedAt || new Date().toISOString()
    });
  } catch (error) {
    console.warn('Firestore save chatSession fallback:', error);
  }
}

export async function syncFirebaseFetchChatSessions(): Promise<ChatSessionRecord[]> {
  try {
    const q = query(collection(db, 'chatSessions'), orderBy('updatedAt', 'desc'));
    const snapshot = await getDocs(q);
    const sessions: ChatSessionRecord[] = [];
    snapshot.forEach(docSnap => {
      const data = docSnap.data();
      let messages: any[] = [];
      try { messages = JSON.parse(data.messagesJson || '[]'); } catch {}
      sessions.push({
        id: data.id || docSnap.id,
        title: data.title || 'Conversation',
        agentId: data.agentId || 'vixora_coach',
        messages: Array.isArray(messages) ? messages : [],
        createdAt: data.createdAt || new Date().toISOString(),
        updatedAt: data.updatedAt || new Date().toISOString()
      });
    });
    return sessions;
  } catch (error) {
    console.warn('Firestore fetch chatSessions fallback:', error);
    return [];
  }
}

export async function syncFirebaseDeleteChatSession(sessionId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'chatSessions', sessionId));
  } catch (error) {
    console.warn('Firestore delete chatSession fallback:', error);
  }
}

// --- CUSTOM MCP SERVERS SYNC TO FIRESTORE (SANITIZED METADATA ONLY — NO SECRET HEADERS) ---
export async function syncFirebaseSaveMcpServer(server: McpServerConfig): Promise<void> {
  try {
    const safeId = String(server.id || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
    if (!safeId) return;
    await setDoc(doc(db, 'mcpServers', safeId), {
      id: safeId,
      name: String(server.name || 'MCP Server').slice(0, 160),
      url: String(server.url || '').slice(0, 1000),
      description: String(server.description || '').slice(0, 600),
      enabled: server.enabled !== false,
      lastStatus: String(server.lastStatus || 'untested').slice(0, 32),
      lastError: String(server.lastError || '').slice(0, 500),
      lastLatencyMs: typeof server.lastLatencyMs === 'number' ? server.lastLatencyMs : 0,
      discoveredToolsJson: JSON.stringify(
        Array.isArray(server.discoveredTools) ? server.discoveredTools.slice(0, 50) : []
      ).slice(0, 100000),
      lastCheckedAt: String(server.lastCheckedAt || '').slice(0, 100),
      userId: auth.currentUser?.uid || 'creator',
      createdAt: server.createdAt || new Date().toISOString(),
      updatedAt: server.updatedAt || new Date().toISOString()
    });
  } catch (error) {
    console.warn('Firestore save mcpServer fallback:', error);
  }
}

export async function syncFirebaseFetchMcpServers(): Promise<McpServerConfig[]> {
  try {
    const q = query(collection(db, 'mcpServers'), orderBy('updatedAt', 'desc'));
    const snapshot = await getDocs(q);
    const items: McpServerConfig[] = [];
    snapshot.forEach(docSnap => {
      const data = docSnap.data();
      let discoveredTools: any[] = [];
      try { discoveredTools = JSON.parse(data.discoveredToolsJson || '[]'); } catch {}
      items.push({
        id: data.id || docSnap.id,
        name: data.name || 'MCP Server',
        url: data.url || '',
        description: data.description || '',
        headersJson: '',
        enabled: data.enabled !== false,
        lastStatus: (data.lastStatus === 'connected' || data.lastStatus === 'error') ? data.lastStatus : 'untested',
        lastError: data.lastError || undefined,
        lastLatencyMs: typeof data.lastLatencyMs === 'number' ? data.lastLatencyMs : undefined,
        discoveredTools: Array.isArray(discoveredTools) ? discoveredTools : [],
        lastCheckedAt: data.lastCheckedAt || undefined,
        createdAt: data.createdAt || new Date().toISOString(),
        updatedAt: data.updatedAt || new Date().toISOString()
      });
    });
    return items;
  } catch (error) {
    console.warn('Firestore fetch mcpServers fallback:', error);
    return [];
  }
}

export async function syncFirebaseDeleteMcpServer(serverId: string): Promise<void> {
  try {
    const safeId = String(serverId || '').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
    if (!safeId) return;
    await deleteDoc(doc(db, 'mcpServers', safeId));
  } catch (error) {
    console.warn('Firestore delete mcpServer fallback:', error);
  }
}

// --- RETENTIVE CONVERSATION MEMORY SNAPSHOT (SHARED ACROSS CHAT & LIVE VOICE) ---
export async function syncFirebaseSaveConversationSnapshot(turns: ConversationTurnRecord[]): Promise<void> {
  try {
    const safeTurns = (Array.isArray(turns) ? turns : [])
      .slice(-80)
      .map(t => ({
        id: String(t.id || '').slice(0, 128),
        channel: t.channel === 'voice' ? 'voice' : 'chat',
        role: t.role === 'model' ? 'model' : 'user',
        text: String(t.text || '').slice(0, 2000),
        sessionId: t.sessionId ? String(t.sessionId).slice(0, 128) : undefined,
        sessionTitle: t.sessionTitle ? String(t.sessionTitle).slice(0, 140) : undefined,
        agentId: t.agentId ? String(t.agentId).slice(0, 128) : undefined,
        createdAt: t.createdAt || new Date().toISOString()
      }));
    const serialized = JSON.stringify(safeTurns).slice(0, 350000);
    const newest = safeTurns[safeTurns.length - 1];
    await setDoc(doc(db, 'conversationMemory', 'latest_turns'), {
      id: 'latest_turns',
      turnsJson: serialized,
      lastChannel: newest ? newest.channel : 'none',
      lastSessionTitle: newest?.sessionTitle || (newest?.channel === 'voice' ? 'Live Voice Call' : 'Text Chat'),
      turnCount: safeTurns.length,
      userId: auth.currentUser?.uid || 'creator',
      updatedAt: new Date().toISOString()
    });
  } catch (error) {
    console.warn('Firestore save conversationMemory fallback:', error);
  }
}

export async function syncFirebaseFetchConversationSnapshot(): Promise<ConversationTurnRecord[]> {
  try {
    const snap = await getDoc(doc(db, 'conversationMemory', 'latest_turns'));
    if (!snap.exists()) return [];
    const data = snap.data();
    let parsed: any[] = [];
    try { parsed = JSON.parse(data?.turnsJson || '[]'); } catch {}
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    console.warn('Firestore fetch conversationMemory fallback:', error);
    return [];
  }
}



