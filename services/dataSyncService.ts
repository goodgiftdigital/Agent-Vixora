import { CreatedVideo, Project } from '../types';
import {
  syncFirebaseSaveVideo,
  syncFirebaseFetchVideos,
  syncFirebaseSaveVoiceover,
  syncFirebaseFetchVoiceovers,
} from './firebaseService';
import {
  apiCreateProject,
  apiListProjects,
  apiCreateAsset,
  apiGetAssetSignedUrl,
  LovableProjectPayload,
  LovableAssetPayload,
} from './supabaseService';

// ============================================================================
// PROJECTS SYNC (Server API + Supabase + Firestore — No localStorage dependency)
// ============================================================================

export async function syncSaveProject(project: Project): Promise<void> {
  try {
    await fetch('/api/workspace/projects', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ project }),
    });
  } catch (err) {
    console.warn('Server project sync note:', err);
  }

  try {
    const payload: LovableProjectPayload = {
      id: project.id,
      title: project.title,
      topic: project.topic,
      status: project.status,
      aspectRatio: project.aspectRatio,
      targetDuration: project.targetDuration,
      scriptText: project.scriptText,
      voiceoverUrl: project.voiceoverUrl,
      videoUrl: project.videoUrl,
      thumbnailUrl: project.thumbnailUrl,
      metadata: {
        chatHistory: project.chatHistory,
        sourcedVideos: project.sourcedVideos,
      },
    };
    await apiCreateProject(payload);
  } catch (err) {
    console.warn('Lovable/Supabase project sync note:', err);
  }
}

export async function syncFetchProjects(): Promise<Project[]> {
  let serverProjects: Project[] = [];
  try {
    const res = await fetch('/api/workspace/projects');
    const data = await res.json();
    if (res.ok && data.ok && Array.isArray(data.projects)) {
      serverProjects = data.projects;
    }
  } catch (err) {
    console.warn('Server fetch projects note:', err);
  }

  let remoteProjects: Project[] = [];
  try {
    const { projects, error } = await apiListProjects();
    if (!error && projects && projects.length > 0) {
      remoteProjects = projects;
    }
  } catch (err) {
    console.warn('Lovable/Supabase fetch projects note:', err);
  }

  const mergedMap = new Map<string, Project>();
  [...serverProjects, ...remoteProjects].forEach((p) => {
    if (p?.id && !p.id.startsWith('proj_demo_')) {
      mergedMap.set(p.id, p);
    }
  });
  return Array.from(mergedMap.values());
}

// ============================================================================
// CREATED VIDEOS & ASSETS SYNC (Server API + Supabase + Firestore)
// ============================================================================

export async function syncSaveCreatedVideo(video: CreatedVideo, projectId?: string): Promise<void> {
  try {
    await fetch('/api/workspace/videos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ video }),
    });
  } catch (err) {
    console.warn('Server video sync note:', err);
  }

  try {
    const assetPayload: LovableAssetPayload = {
      id: `asset_vid_${video.id}`,
      projectId: projectId || (video as any).projectId || null,
      name: video.topic || 'Rendered Video',
      type: 'video',
      url: video.videoUrl || '',
      format: video.format || 'mp4',
      duration: video.duration || '',
      resolution: video.resolution || '1080p',
      metadata: {
        aspectRatio: video.aspectRatio,
        scriptText: video.scriptText,
        date: video.date,
      },
    };
    await apiCreateAsset(assetPayload);
  } catch (sbErr) {
    console.warn('Supabase asset sync note:', sbErr);
  }

  try {
    await syncFirebaseSaveVideo(video);
  } catch (err) {
    console.warn('Firebase video sync note:', err);
  }
}

export async function syncFetchCreatedVideos(): Promise<CreatedVideo[]> {
  let serverVideos: CreatedVideo[] = [];
  try {
    const res = await fetch('/api/workspace/videos');
    const data = await res.json();
    if (res.ok && data.ok && Array.isArray(data.videos)) {
      serverVideos = data.videos;
    }
  } catch (err) {
    console.warn('Server fetch videos note:', err);
  }

  let firebaseVideos: CreatedVideo[] = [];
  try {
    firebaseVideos = await syncFirebaseFetchVideos();
  } catch (err) {
    console.warn('Firebase fetch videos note:', err);
  }

  const mergedMap = new Map<string, CreatedVideo>();
  [...serverVideos, ...firebaseVideos].forEach((v) => {
    if (
      v &&
      v.videoUrl &&
      typeof v.videoUrl === 'string' &&
      v.videoUrl.trim() !== '' &&
      !v.id.toString().startsWith('demo_')
    ) {
      mergedMap.set(v.id, v);
    }
  });
  return Array.from(mergedMap.values());
}

export async function syncDeleteCreatedVideo(id: string): Promise<void> {
  try {
    await fetch(`/api/workspace/videos/${encodeURIComponent(id)}`, { method: 'DELETE' });
  } catch {}
}

// ============================================================================
// ASSET SIGNED URL RETRIEVAL (/assets/signed-url)
// ============================================================================

export async function syncGetAssetSignedUrl(assetUrlOrPath: string): Promise<string> {
  if (!assetUrlOrPath) return '';
  try {
    const { signedUrl, error } = await apiGetAssetSignedUrl(assetUrlOrPath);
    if (!error && signedUrl) {
      return signedUrl;
    }
  } catch (err) {
    console.warn('Signed URL generation warning:', err);
  }
  return assetUrlOrPath;
}

// ============================================================================
// VOICEOVER HISTORY SYNC (Server API + IndexedDB cache + Firestore)
// ============================================================================

const VOICEOVER_IDB_NAME = 'vixora_media_store';
const VOICEOVER_IDB_STORE = 'voiceover_history';

export interface VoiceoverHistoryEntry {
  id: string;
  text: string;
  audioBase64: string;
  date: string;
}

function openVoiceoverDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      resolve(null);
      return;
    }
    try {
      const req = window.indexedDB.open(VOICEOVER_IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(VOICEOVER_IDB_STORE)) {
          db.createObjectStore(VOICEOVER_IDB_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGetAllVoiceovers(): Promise<VoiceoverHistoryEntry[]> {
  const db = await openVoiceoverDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(VOICEOVER_IDB_STORE, 'readonly');
      const store = tx.objectStore(VOICEOVER_IDB_STORE);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? req.result : [];
        rows.sort((a: any, b: any) => (b.orderTs || 0) - (a.orderTs || 0));
        resolve(rows.map(({ id, text, audioBase64, date }: any) => ({ id, text, audioBase64: audioBase64 || '', date })));
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

async function idbPutVoiceover(item: VoiceoverHistoryEntry): Promise<void> {
  const db = await openVoiceoverDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(VOICEOVER_IDB_STORE, 'readwrite');
      const store = tx.objectStore(VOICEOVER_IDB_STORE);
      store.put({ ...item, orderTs: Date.now() });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function idbPutManyVoiceovers(items: VoiceoverHistoryEntry[]): Promise<void> {
  const db = await openVoiceoverDb();
  if (!db || items.length === 0) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(VOICEOVER_IDB_STORE, 'readwrite');
      const store = tx.objectStore(VOICEOVER_IDB_STORE);
      const now = Date.now();
      items.forEach((item, idx) => {
        store.put({ ...item, orderTs: now - idx });
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function idbDeleteVoiceover(id: string): Promise<void> {
  const db = await openVoiceoverDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(VOICEOVER_IDB_STORE, 'readwrite');
      const store = tx.objectStore(VOICEOVER_IDB_STORE);
      store.delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function syncSaveVoiceover(voiceoverItem: VoiceoverHistoryEntry, projectId?: string): Promise<void> {
  await idbPutVoiceover(voiceoverItem);

  try {
    await fetch('/api/workspace/voiceovers', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ voiceover: voiceoverItem }),
    });
  } catch (err) {
    console.warn('Server voiceover sync note:', err);
  }

  try {
    await apiCreateAsset({
      id: `asset_vo_${voiceoverItem.id}`,
      projectId: projectId || null,
      name: `Voiceover: ${voiceoverItem.text.slice(0, 30)}...`,
      type: 'voiceover',
      url: voiceoverItem.audioBase64
        ? 'data:audio/mp3;base64,' + voiceoverItem.audioBase64.replace(/^data:audio\/\w+;base64,/, '')
        : '',
      format: 'mp3',
      metadata: {
        date: voiceoverItem.date,
        textSnippet: voiceoverItem.text.slice(0, 100),
      },
    });
  } catch (sbErr) {
    console.warn('Supabase voiceover asset save note:', sbErr);
  }

  try {
    await syncFirebaseSaveVoiceover(voiceoverItem);
  } catch (err) {
    console.warn('Firebase voiceover sync note:', err);
  }
}

export async function syncDeleteVoiceover(id: string): Promise<void> {
  await idbDeleteVoiceover(id);
  try {
    await fetch(`/api/workspace/voiceovers/${encodeURIComponent(id)}`, { method: 'DELETE' });
  } catch {}
}

export async function syncFetchVoiceovers(): Promise<VoiceoverHistoryEntry[]> {
  let serverItems: VoiceoverHistoryEntry[] = [];
  try {
    const res = await fetch('/api/workspace/voiceovers');
    const data = await res.json();
    if (res.ok && data.ok && Array.isArray(data.voiceovers)) {
      serverItems = data.voiceovers;
    }
  } catch {}

  let idbItems: VoiceoverHistoryEntry[] = [];
  try {
    idbItems = await idbGetAllVoiceovers();
  } catch {}

  let firebaseItems: VoiceoverHistoryEntry[] = [];
  try {
    firebaseItems = await syncFirebaseFetchVoiceovers();
  } catch (err) {
    console.warn('Firebase fetch voiceovers note:', err);
  }

  const map = new Map<string, VoiceoverHistoryEntry>();
  [...serverItems, ...firebaseItems, ...idbItems].forEach((item) => {
    if (!item || !item.id) return;
    const prev = map.get(item.id);
    if (!prev) {
      map.set(item.id, item);
    } else {
      map.set(item.id, {
        ...prev,
        ...item,
        audioBase64: item.audioBase64 || prev.audioBase64 || '',
      });
    }
  });

  const merged = Array.from(map.values());
  if (merged.length > 0) {
    await idbPutManyVoiceovers(merged);
  }
  return merged;
}
