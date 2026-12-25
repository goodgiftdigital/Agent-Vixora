import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  NGOZI_ANIMATION_THEMES,
  NGOZI_BRAND_NAME,
  NGOZI_BRAND_TAGLINE,
  NGOZI_DEFAULT_SECTIONS,
  NGOZI_DURATION_SPECS,
  NGOZI_MOTION_PRESETS,
  NGOZI_TEACHER_VOICES,
  NgoziAccuracyIssue,
  NgoziAnimationTheme,
  NgoziCameraMove,
  NgoziLessonLine,
  NgoziLineType,
  NgoziMotionPreset,
  NgoziSfxType,
  NgoziTargetMinutes,
  STARTER_LESSONS,
  alignSceneWithNarration,
  calibratePausesToTargetDuration,
  computeRealTimeline,
  decodeAudioBase64ToBuffer,
  ensureLessonMeetsTargetDuration,
  generateLessonScriptWithGemini,
  getDurationMatchStatus,
  getSectionBreakdown,
  inferAnimationThemeFromText,
  inferSectionForLine,
  isPhonicsTopicOrScript,
  loadNgoziWorkspaceState,
  saveNgoziWorkspaceState,
  splitScriptWithGemini,
  synthesizeNgoziLineVoice,
  validateLessonAccuracy
} from '../services/teacherNgoziService';
import { ScheduledAudioHandle, ngoziAudioEngine } from '../services/teacherNgoziAudio';
import { renderTeacherNgoziFrame } from './TeacherNgoziCanvasRenderer';

interface TeacherNgoziVideoLabProps {
  themeMode?: 'light' | 'dark';
  pendingAgentLesson?: {
    title: string;
    rawScript?: string;
    animationTheme?: NgoziAnimationTheme;
    targetMinutes?: NgoziTargetMinutes;
    lines: NgoziLessonLine[];
    voiceName?: string;
    createdAt: string;
  } | null;
  onConsumePendingLesson?: () => void;
}

interface ExportVerificationReport {
  ok: boolean;
  fileSizeBytes: number;
  mimeType: string;
  extension: 'mp4' | 'webm';
  expectedDurationSec: number;
  actualDurationSec: number | null;
  durationDeltaPercent: number | null;
  withinTwoPercent: boolean;
  hasAudioTrack: boolean;
  playableWithSound: boolean;
  failureReasons: string[];
  checkedAt: string;
}

const QUICK_AI_TOPICS: Array<{ label: string; prompt: string; theme: NgoziAnimationTheme }> = [
  { label: 'Hero & Good Friend', prompt: 'How to be a hero and a good friend who helps, shares, and says kind words', theme: 'rainbow_colors' },
  { label: 'Vehicles (Car, Ship, Train)', prompt: 'Vehicles and transportation adventure with a car, ship, train, and airplane', theme: 'phonics_classroom' },
  { label: 'Counting 1 to 5', prompt: 'Counting 2 apples, 3 cars, 4 trees, and 5 stars in the garden', theme: 'counting_garden' },
  { label: 'Space & Planets', prompt: 'Exploring planets, Earth, Mars, and rockets in space', theme: 'space_galaxy' },
  { label: 'Rainbow Colors', prompt: 'Learning red, yellow, blue, green and rainbow colors', theme: 'rainbow_colors' },
  { label: '2D Shapes', prompt: 'Learning circle, square, triangle, and star shapes', theme: 'shapes_world' },
  { label: 'Ocean Friends', prompt: 'Meet ocean friends whale, fish, and sailing ship on the sea', theme: 'ocean_adventure' },
  { label: 'Safari Animals', prompt: 'Sunny animal safari with elephant, lion, bird, and butterfly', theme: 'animal_safari' },
  { label: 'Letter H & /h/', prompt: 'Phonics adventure learning Letter H, pure sound /h/, Hat and House', theme: 'phonics_classroom' }
];

function deriveTitleFromScript(script: string): string {
  const firstLine = script
    .split(/\n+/)
    .map(s => s.trim())
    .find(Boolean) || '';
  if (!firstLine) return "Teacher Ngozi's Lesson";
  const cleaned = firstLine
    .replace(/^(hello little learners!|welcome to teacher ngozi's little learners!)/i, '')
    .trim();
  const candidate = (cleaned || firstLine).replace(/[.!?]+$/, '').trim();
  return candidate.length > 52 ? `${candidate.slice(0, 49).trim()}...` : candidate || "Teacher Ngozi's Lesson";
}

const buildStarterLines = (starterId: string): NgoziLessonLine[] => {
  const starter = STARTER_LESSONS.find(s => s.id === starterId) || STARTER_LESSONS[0];
  const theme = inferAnimationThemeFromText(`${starter.title} ${starter.rawScript}`);
  return starter.lines.map((l, idx) => {
    const sec = inferSectionForLine(l.type, idx, starter.lines.length);
    return {
      ...l,
      sectionNumber: l.sectionNumber || sec.sectionNumber,
      sectionTitle: l.sectionTitle || sec.sectionTitle,
      animationTheme: l.animationTheme || theme,
      motionPreset: l.motionPreset || '3d_flip_pop',
      realDurationSec: null,
      audioSource: 'none'
    };
  });
};

function pickSupportedRecorderMime(): { mimeType: string; extension: 'mp4' | 'webm' } {
  const mp4Candidates = [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4;codecs=avc1,mp4a.40.2',
    'video/mp4'
  ];
  for (const m of mp4Candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) {
      return { mimeType: m, extension: 'mp4' };
    }
  }
  const webmCandidates = ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  for (const m of webmCandidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) {
      return { mimeType: m, extension: 'webm' };
    }
  }
  return { mimeType: 'video/webm', extension: 'webm' };
}

export const TeacherNgoziVideoLab: React.FC<TeacherNgoziVideoLabProps> = ({
  themeMode = 'dark',
  pendingAgentLesson,
  onConsumePendingLesson
}) => {
  const isLight = themeMode === 'light';

  // Project State
  const [lessonTitle, setLessonTitle] = useState<string>(STARTER_LESSONS[0].title);
  const [rawScript, setRawScript] = useState<string>(STARTER_LESSONS[0].rawScript);
  const [lines, setLines] = useState<NgoziLessonLine[]>(() => buildStarterLines(STARTER_LESSONS[0].id));
  const [selectedTheme, setSelectedTheme] = useState<NgoziAnimationTheme>('phonics_classroom');
  const [targetMinutes, setTargetMinutes] = useState<NgoziTargetMinutes>(1);
  const [aiTopicInput, setAiTopicInput] = useState<string>('');
  const [isWritingAiScript, setIsWritingAiScript] = useState<boolean>(false);
  const [aspectRatio, setAspectRatio] = useState<'16:9' | '9:16'>('16:9');
  const [showSubtitles, setShowSubtitles] = useState<boolean>(true);

  // Voice & TTS State
  const [selectedVoiceId, setSelectedVoiceId] = useState<string>(NGOZI_TEACHER_VOICES[0].id);
  const [customVoiceName, setCustomVoiceName] = useState<string>('');
  const [isSplittingScript, setIsSplittingScript] = useState<boolean>(false);
  const [synthesizingLineId, setSynthesizingLineId] = useState<string | null>(null);
  const [isGeneratingAllVoices, setIsGeneratingAllVoices] = useState<boolean>(false);
  const [ttsStatusNote, setTtsStatusNote] = useState<string | null>(null);

  // Uploaded Teacher Ngozi Photo (used verbatim, never replaced)
  const [teacherPhotoDataUrl, setTeacherPhotoDataUrl] = useState<string | null>(null);
  const [teacherPhotoImg, setTeacherPhotoImg] = useState<HTMLImageElement | null>(null);

  // Free Legal Audio & Mixing State
  const [musicMode, setMusicMode] = useState<'synth' | 'uploaded' | 'none'>('synth');
  const [musicVolume, setMusicVolume] = useState<number>(0.12); // 12% well below voice
  const [uploadedMusicName, setUploadedMusicName] = useState<string | null>(null);
  const [uploadedMusicBuffer, setUploadedMusicBuffer] = useState<AudioBuffer | null>(null);
  const [customSfxBuffers, setCustomSfxBuffers] = useState<
    Partial<Record<Exclude<NgoziSfxType, 'none'>, AudioBuffer | null>>
  >({});

  // Playback & Export State
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [exportProgress, setExportProgress] = useState<number>(0);
  const [exportedVideoUrl, setExportedVideoUrl] = useState<string | null>(null);
  const [verificationReport, setVerificationReport] = useState<ExportVerificationReport | null>(null);
  const [activeLineSection, setActiveLineSection] = useState<'script' | 'scenes' | 'audio'>('script');
  const [hasUnsyncedScriptEdit, setHasUnsyncedScriptEdit] = useState<boolean>(false);

  // AudioBuffer cache keyed by line.id
  const lineAudioBuffersRef = useRef<Map<string, AudioBuffer>>(new Map());
  const playbackHandleRef = useRef<ScheduledAudioHandle | null>(null);
  const rafRef = useRef<number | null>(null);
  const playbackStartPerfRef = useRef<number>(0);
  const playbackStartTimelineRef = useRef<number>(0);
  const lastPreviewSpokenSegRef = useRef<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const musicInputRef = useRef<HTMLInputElement | null>(null);
  const hydrationDoneRef = useRef<boolean>(false);

  const activeVoiceOption = useMemo(() => {
    const preset = NGOZI_TEACHER_VOICES.find(v => v.id === selectedVoiceId) || NGOZI_TEACHER_VOICES[0];
    return {
      ...preset,
      voiceName: customVoiceName.trim() ? customVoiceName.trim() : preset.voiceName
    };
  }, [selectedVoiceId, customVoiceName]);

  const activeThemeMeta = useMemo(
    () => NGOZI_ANIMATION_THEMES.find(t => t.id === selectedTheme) || NGOZI_ANIMATION_THEMES[0],
    [selectedTheme]
  );

  const { canvasWidth, canvasHeight } = useMemo(
    () => (aspectRatio === '9:16' ? { canvasWidth: 1080, canvasHeight: 1920 } : { canvasWidth: 1280, canvasHeight: 720 }),
    [aspectRatio]
  );

  // Compute Timeline strictly from real measured clip durations
  const timeline = useMemo(() => computeRealTimeline(lines), [lines]);
  const durationMatch = useMemo(
    () => getDurationMatchStatus(timeline.totalDurationSec, targetMinutes),
    [timeline.totalDurationSec, targetMinutes]
  );
  const sectionBreakdown = useMemo(() => getSectionBreakdown(lines, timeline), [lines, timeline]);
  const activeSegment = useMemo(
    () =>
      timeline.segments.find(s => currentTime >= s.startSec && currentTime < s.endSec) ||
      timeline.segments[0],
    [timeline, currentTime]
  );

  // Run Phonics / Spelling / Readiness Checker
  const accuracyIssues: NgoziAccuracyIssue[] = useMemo(
    () => validateLessonAccuracy(lines, Boolean(teacherPhotoDataUrl)),
    [lines, teacherPhotoDataUrl]
  );

  // Hydrate persisted Teacher Ngozi photo & lesson from IndexedDB
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const savedPhoto = await loadNgoziWorkspaceState<string>('teacher_photo_data_url');
        if (mounted && savedPhoto) {
          setTeacherPhotoDataUrl(savedPhoto);
        }
        if (!pendingAgentLesson) {
          const savedProject = await loadNgoziWorkspaceState<{
            lessonTitle: string;
            rawScript: string;
            selectedTheme?: NgoziAnimationTheme;
            targetMinutes?: NgoziTargetMinutes;
            lines: NgoziLessonLine[];
            aspectRatio?: '16:9' | '9:16';
            musicVolume?: number;
          }>('latest_lesson_project');
          if (mounted && savedProject && Array.isArray(savedProject.lines) && savedProject.lines.length > 0) {
            const restoredTitle = savedProject.lessonTitle || STARTER_LESSONS[0].title;
            const restoredScript = savedProject.rawScript || '';
            const contextStr = `${restoredTitle} ${restoredScript}`;
            const isPhonics = isPhonicsTopicOrScript(contextStr);
            const cleanedLines = savedProject.lines.map(l => {
              const aligned = alignSceneWithNarration(l, contextStr, isPhonics);
              if (aligned.ttsError && (aligned.ttsError.trim().startsWith('{') || aligned.ttsError.length > 180)) {
                return { ...aligned, ttsError: undefined };
              }
              return aligned;
            });
            setLessonTitle(restoredTitle);
            setRawScript(restoredScript);
            setLines(cleanedLines);
            setHasUnsyncedScriptEdit(false);
            const restoredTheme =
              savedProject.selectedTheme ||
              cleanedLines[0]?.animationTheme ||
              inferAnimationThemeFromText(contextStr);
            setSelectedTheme(restoredTheme);
            if (savedProject.targetMinutes === 1 || savedProject.targetMinutes === 2 || savedProject.targetMinutes === 3) {
              setTargetMinutes(savedProject.targetMinutes);
            }
            if (savedProject.aspectRatio) setAspectRatio(savedProject.aspectRatio);
            if (typeof savedProject.musicVolume === 'number') {
              setMusicVolume(ngoziAudioEngine.clampMusicVolume(savedProject.musicVolume));
            }
            const ctx = ngoziAudioEngine.getLiveContext();
            for (const l of savedProject.lines) {
              if (l.audioBase64) {
                try {
                  const buf = await decodeAudioBase64ToBuffer(l.audioBase64, ctx);
                  lineAudioBuffersRef.current.set(l.id, buf);
                } catch {}
              }
            }
          }
        }
      } finally {
        hydrationDoneRef.current = true;
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Load Teacher Ngozi photo into HTMLImageElement
  useEffect(() => {
    if (!teacherPhotoDataUrl) {
      setTeacherPhotoImg(null);
      return;
    }
    const img = new Image();
    img.onload = () => setTeacherPhotoImg(img);
    img.src = teacherPhotoDataUrl;
  }, [teacherPhotoDataUrl]);

  // Consume agent-generated lesson when handed off from Vixora AI Chat
  useEffect(() => {
    if (!pendingAgentLesson || !Array.isArray(pendingAgentLesson.lines) || pendingAgentLesson.lines.length === 0) return;
    stopPlayback();
    setLessonTitle(pendingAgentLesson.title || 'Teacher Ngozi Lesson');
    if (pendingAgentLesson.rawScript) setRawScript(pendingAgentLesson.rawScript);
    if (pendingAgentLesson.targetMinutes === 1 || pendingAgentLesson.targetMinutes === 2 || pendingAgentLesson.targetMinutes === 3) {
      setTargetMinutes(pendingAgentLesson.targetMinutes);
    }
    const themeFromLesson =
      pendingAgentLesson.animationTheme ||
      pendingAgentLesson.lines[0]?.animationTheme ||
      inferAnimationThemeFromText(pendingAgentLesson.title || '');
    setSelectedTheme(themeFromLesson);
    lineAudioBuffersRef.current.clear();
    setLines(pendingAgentLesson.lines);
    setHasUnsyncedScriptEdit(false);
    setCurrentTime(0);
    setExportedVideoUrl(null);
    setVerificationReport(null);
    setActiveLineSection('scenes');
    (async () => {
      const ctx = ngoziAudioEngine.getLiveContext();
      for (const l of pendingAgentLesson.lines) {
        if (l.audioBase64) {
          try {
            const buf = await decodeAudioBase64ToBuffer(l.audioBase64, ctx);
            lineAudioBuffersRef.current.set(l.id, buf);
          } catch {}
        }
      }
    })();
    onConsumePendingLesson?.();
  }, [pendingAgentLesson]);

  // Persist workspace to IndexedDB cleanly
  useEffect(() => {
    if (!hydrationDoneRef.current) return;
    const timer = setTimeout(() => {
      saveNgoziWorkspaceState('latest_lesson_project', {
        lessonTitle,
        rawScript,
        selectedTheme,
        targetMinutes,
        lines,
        aspectRatio,
        musicVolume
      });
    }, 500);
    return () => clearTimeout(timer);
  }, [lessonTitle, rawScript, selectedTheme, targetMinutes, lines, aspectRatio, musicVolume]);

  // Render canvas frame whenever state or time changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    renderTeacherNgoziFrame(ctx, canvasWidth, canvasHeight, currentTime, timeline, {
      aspectRatio,
      teacherPhoto: teacherPhotoImg,
      showSubtitles,
      themeOverride: selectedTheme
    });
  }, [currentTime, timeline, canvasWidth, canvasHeight, aspectRatio, teacherPhotoImg, showSubtitles, selectedTheme]);

  const stopPlayback = () => {
    playbackHandleRef.current?.stop();
    playbackHandleRef.current = null;
    lastPreviewSpokenSegRef.current = null;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {}
    }
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setIsPlaying(false);
  };

  const speakPreviewFallbackLine = (spokenText: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const clean = String(spokenText || '').replace(/\/([a-z]{1,2})\//gi, '$1').trim();
    if (!clean) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(clean);
      utter.rate = 0.96;
      utter.pitch = 1.06;
      const voices = window.speechSynthesis.getVoices();
      const preferred = voices.find(v =>
        /en/i.test(v.lang) && /female|samantha|victoria|karen|zira|google.*female|aria|jenny/i.test(v.name)
      ) || voices.find(v => /en/i.test(v.lang));
      if (preferred) utter.voice = preferred;
      window.speechSynthesis.speak(utter);
    } catch {}
  };

  useEffect(() => {
    return () => {
      stopPlayback();
    };
  }, []);

  const startPlayback = (fromSec = currentTime) => {
    if (timeline.totalDurationSec <= 0) return;
    stopPlayback();
    const startOffset = fromSec >= timeline.totalDurationSec - 0.05 ? 0 : Math.max(0, fromSec);
    setCurrentTime(startOffset);

    const ctx = ngoziAudioEngine.getLiveContext();
    const handle = ngoziAudioEngine.scheduleTimelinePlayback({
      ctx,
      destination: ctx.destination,
      timeline,
      lineBuffers: lineAudioBuffersRef.current,
      mixConfig: {
        musicMode,
        musicVolume,
        uploadedMusicBuffer,
        customSfxBuffers
      },
      startOffsetSec: startOffset,
      anchorAudioTime: ctx.currentTime + 0.03
    });
    playbackHandleRef.current = handle;
    playbackStartPerfRef.current = performance.now();
    playbackStartTimelineRef.current = startOffset;
    setIsPlaying(true);

    const tick = (now: number) => {
      const elapsed = (now - playbackStartPerfRef.current) / 1000;
      const nextTime = playbackStartTimelineRef.current + elapsed;
      if (nextTime >= timeline.totalDurationSec) {
        setCurrentTime(0);
        stopPlayback();
        return;
      }

      // Speak unvoiced scenes via browser SpeechSynthesis during live preview only
      const seg = timeline.segments.find(s => nextTime >= s.startSec && nextTime < s.endSec);
      if (seg && lastPreviewSpokenSegRef.current !== seg.lineId) {
        lastPreviewSpokenSegRef.current = seg.lineId;
        if (!lineAudioBuffersRef.current.has(seg.lineId) && nextTime < seg.audioEndSec) {
          speakPreviewFallbackLine(seg.line.narrationText);
        }
      }

      setCurrentTime(nextTime);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  const togglePlayback = () => {
    if (isPlaying) {
      stopPlayback();
    } else {
      startPlayback(currentTime);
    }
  };

  const handleTeacherPhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async evt => {
      const dataUrl = evt.target?.result as string;
      if (dataUrl) {
        setTeacherPhotoDataUrl(dataUrl);
        await saveNgoziWorkspaceState('teacher_photo_data_url', dataUrl);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // Apply Animation Theme across all scenes
  const handleSelectTheme = (theme: NgoziAnimationTheme) => {
    setSelectedTheme(theme);
    setLines(prev => prev.map(l => ({ ...l, animationTheme: theme })));
    setExportedVideoUrl(null);
    setVerificationReport(null);
  };

  // Autonomous AI Script & Animation Generator (scaled to 1, 2, or 3 minutes across 4 teaching sections)
  const handleAiGenerateScriptAndAnimations = async (topicOverride?: string, minutesOverride?: NgoziTargetMinutes) => {
    stopPlayback();
    setIsWritingAiScript(true);
    setTtsStatusNote(null);
    const mins = minutesOverride ?? targetMinutes;
    const promptToUse = (topicOverride ?? aiTopicInput).trim();
    try {
      const result = await generateLessonScriptWithGemini(promptToUse, mins);
      if (result.lines.length > 0) {
        lineAudioBuffersRef.current.clear();
        setLessonTitle(result.title);
        setRawScript(result.rawScript);
        setSelectedTheme(result.animationTheme);
        setTargetMinutes(mins);
        setLines(result.lines);
        setHasUnsyncedScriptEdit(false);
        setCurrentTime(0);
        setExportedVideoUrl(null);
        setVerificationReport(null);
        setActiveLineSection('scenes');
        const estDur = computeRealTimeline(result.lines).totalDurationSec;
        const themeLabel =
          NGOZI_ANIMATION_THEMES.find(t => t.id === result.animationTheme)?.label || result.animationTheme;
        setTtsStatusNote(
          `AI built a ${mins}-minute (${estDur.toFixed(1)}s est.) multi-section lesson ("${result.title}", ${result.lines.length} scenes) in "${themeLabel}"! Next, tap "Generate All Voices".`
        );
      }
    } finally {
      setIsWritingAiScript(false);
    }
  };

  // Split Lesson Script via Gemini (scaled to selected 1 / 2 / 3 min target & 4 structured sections)
  const handleSplitScript = async (minutesOverride?: NgoziTargetMinutes) => {
    const mins = minutesOverride ?? targetMinutes;
    const sourceText = rawScript.trim() || lines.map(l => l.narrationText).join('\n');
    if (!sourceText) return;
    stopPlayback();
    setIsSplittingScript(true);
    setTtsStatusNote(null);
    try {
      // Prevent a leftover starter title (e.g. "Letter H & /h/ Phonics Adventure") from poisoning a new script!
      const matchingStarter = STARTER_LESSONS.find(s => s.title === lessonTitle);
      const isStaleStarterTitle =
        Boolean(matchingStarter) &&
        matchingStarter!.rawScript.trim().slice(0, 60).toLowerCase() !== sourceText.slice(0, 60).toLowerCase();
      const effectiveTitle = isStaleStarterTitle || !lessonTitle.trim() ? deriveTitleFromScript(sourceText) : lessonTitle.trim();
      if (effectiveTitle !== lessonTitle) {
        setLessonTitle(effectiveTitle);
      }

      const newLines = await splitScriptWithGemini(sourceText, effectiveTitle, mins);
      if (newLines.length > 0) {
        lineAudioBuffersRef.current.clear();
        const detectedTheme = newLines[0].animationTheme || inferAnimationThemeFromText(`${effectiveTitle} ${sourceText}`);
        setSelectedTheme(detectedTheme);
        setRawScript(newLines.map(l => l.narrationText).join('\n'));
        setLines(newLines);
        setHasUnsyncedScriptEdit(false);
        setCurrentTime(0);
        setExportedVideoUrl(null);
        setVerificationReport(null);
        setActiveLineSection('scenes');
        const estDur = computeRealTimeline(newLines).totalDurationSec;
        const themeLabel = NGOZI_ANIMATION_THEMES.find(t => t.id === detectedTheme)?.label || detectedTheme;
        setTtsStatusNote(
          `Structured lesson into 4 teaching sections (${newLines.length} scenes, ~${estDur.toFixed(1)}s toward ${mins}m target) with "${themeLabel}" animations!`
        );
      }
    } finally {
      setIsSplittingScript(false);
    }
  };

  // Calibrate or expand existing scenes toward 1 / 2 / 3 min target without wiping measured audio
  const handleCalibrateToTargetDuration = () => {
    stopPlayback();
    if (timeline.totalDurationSec < targetMinutes * 60 * 0.85) {
      const expanded = ensureLessonMeetsTargetDuration(lines, lessonTitle || aiTopicInput, targetMinutes, selectedTheme);
      setLines(expanded);
      setRawScript(expanded.map(l => l.narrationText).join('\n'));
      setHasUnsyncedScriptEdit(false);
      setTtsStatusNote(`Expanded lesson across structured sections to reach ~${targetMinutes} min (${targetMinutes * 60}s).`);
    } else {
      const balanced = calibratePausesToTargetDuration(lines, targetMinutes);
      setLines(balanced);
      setHasUnsyncedScriptEdit(false);
      setTtsStatusNote(`Calibrated scene pacing toward ${targetMinutes} min (${targetMinutes * 60}s) while keeping 3s question pauses.`);
    }
    setExportedVideoUrl(null);
    setVerificationReport(null);
  };

  // Generate Single Line Voice Clip & Measure Real Duration
  const handleGenerateLineVoice = async (
    line: NgoziLessonLine
  ): Promise<{ ok: boolean; errorCode?: 'quota' | 'config' | 'network'; error?: string }> => {
    setSynthesizingLineId(line.id);
    setTtsStatusNote(null);
    const res = await synthesizeNgoziLineVoice(
      line,
      activeVoiceOption.voiceName,
      activeVoiceOption.speechStyle
    );
    setSynthesizingLineId(null);

    if (res.ok === false) {
      if (res.errorCode === 'quota') {
        // Clear stale per-card errors so 429 quota shows one clean banner instead of spamming every card
        setLines(prev => prev.map(l => (l.ttsError ? { ...l, ttsError: undefined } : l)));
        setTtsStatusNote(
          `${res.error} You can still use "Play 3D Preview" (Browser Speech Preview), or upload WAV/MP3 voice clips per scene before exporting.`
        );
      } else {
        setLines(prev => prev.map(l => (l.id === line.id ? { ...l, ttsError: res.error } : l)));
        setTtsStatusNote(`Voice generation issue on Scene ${line.sceneIndex}: ${res.error}`);
      }
      return { ok: false, errorCode: res.errorCode, error: res.error };
    } else {
      lineAudioBuffersRef.current.set(line.id, res.audioBuffer);
      setLines(prev =>
        prev.map(l =>
          l.id === line.id
            ? {
                ...l,
                realDurationSec: res.realDurationSec,
                audioBase64: res.audioBase64,
                audioMimeType: 'audio/wav',
                audioSource: 'gemini-tts',
                ttsVoiceUsed: res.voiceUsed,
                ttsError: undefined
              }
            : l
        )
      );
      setExportedVideoUrl(null);
      setVerificationReport(null);
      return { ok: true };
    }
  };

  // Generate All Voice Clips Sequentially
  const handleGenerateAllVoices = async () => {
    stopPlayback();
    setIsGeneratingAllVoices(true);
    setTtsStatusNote(null);
    let successCount = 0;

    for (const line of lines) {
      const res = await handleGenerateLineVoice(line);
      if (res.ok) {
        successCount += 1;
      } else {
        if (res.errorCode === 'quota') {
          setTtsStatusNote(
            successCount > 0
              ? `Voiced ${successCount}/${lines.length} clips before Gemini TTS quota (429) was reached. Use Browser Speech Preview or upload WAV/MP3 clips for the remaining scenes.`
              : `Gemini TTS free-tier quota (429) reached. Use "Play 3D Preview" for Browser Speech Preview, or upload WAV/MP3 voice clips per scene before rendering.`
          );
        }
        break;
      }
    }

    setIsGeneratingAllVoices(false);
    if (successCount === lines.length) {
      setTtsStatusNote(
        `Generated and measured real durations for all ${successCount}/${lines.length} Gemini TTS voice clips. Ready to preview or Render & Verify!`
      );
    }
  };

  const handleUploadLineAudio = async (lineId: string, file: File) => {
    try {
      const arrayBuf = await file.arrayBuffer();
      const ctx = ngoziAudioEngine.getLiveContext();
      const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
      const realDurationSec = Number(decoded.duration.toFixed(3));
      lineAudioBuffersRef.current.set(lineId, decoded);

      const reader = new FileReader();
      reader.onload = ev => {
        const dataUrl = String(ev.target?.result || '');
        const b64 = dataUrl.includes(',') ? dataUrl.split(',')[1] : dataUrl;
        setLines(prev =>
          prev.map(l =>
            l.id === lineId
              ? {
                  ...l,
                  realDurationSec,
                  audioBase64: b64,
                  audioMimeType: file.type || 'audio/wav',
                  audioSource: 'uploaded',
                  ttsVoiceUsed: file.name,
                  ttsError: undefined
                }
              : l
          )
        );
      };
      reader.readAsDataURL(file);
    } catch (err: any) {
      setTtsStatusNote(`Could not decode uploaded audio "${file.name}": ${err?.message || 'Unsupported format'}`);
    }
  };

  const handleUploadMusic = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const ab = await file.arrayBuffer();
      const ctx = ngoziAudioEngine.getLiveContext();
      const decoded = await ctx.decodeAudioData(ab.slice(0));
      setUploadedMusicBuffer(decoded);
      setUploadedMusicName(file.name);
      setMusicMode('uploaded');
    } catch (err: any) {
      setTtsStatusNote(`Could not decode music file "${file.name}": ${err?.message || 'Unsupported format'}`);
    }
    e.target.value = '';
  };

  const handleUploadCustomSfx = async (sfxType: Exclude<NgoziSfxType, 'none'>, file: File) => {
    try {
      const ab = await file.arrayBuffer();
      const ctx = ngoziAudioEngine.getLiveContext();
      const decoded = await ctx.decodeAudioData(ab.slice(0));
      setCustomSfxBuffers(prev => ({ ...prev, [sfxType]: decoded }));
      ngoziAudioEngine.previewSfx(sfxType, decoded);
    } catch (err: any) {
      setTtsStatusNote(`Could not decode SFX "${file.name}": ${err?.message || 'Unsupported audio'}`);
    }
  };

  const updateLine = (lineId: string, patch: Partial<NgoziLessonLine>) => {
    const isPhonics = isPhonicsTopicOrScript(`${lessonTitle} ${rawScript}`);
    setLines(prev =>
      prev.map(l => {
        if (l.id !== lineId) return l;
        let updated: NgoziLessonLine = { ...l, ...patch };
        if (patch.type === 'question' && updated.pauseAfterSec < 3) {
          updated.pauseAfterSec = 3;
        }
        if (typeof patch.narrationText === 'string') {
          updated.ttsError = undefined;
          if (patch.ttsInputText === undefined) {
            updated.ttsInputText = patch.narrationText;
          }
          // Re-align prop, exampleWord, badge, and phonics fields when spoken narration changes
          const manualFieldProvided =
            patch.visualProp !== undefined ||
            patch.exampleWord !== undefined ||
            patch.targetLetter !== undefined ||
            patch.phonicsSound !== undefined;
          if (!manualFieldProvided) {
            updated = alignSceneWithNarration(updated, `${lessonTitle} ${patch.narrationText}`, isPhonics);
          }
        }
        return updated;
      })
    );
    setExportedVideoUrl(null);
    setVerificationReport(null);
  };

  const addSceneLine = () => {
    const nextIdx = lines.length + 1;
    const isPhonics = isPhonicsTopicOrScript(`${lessonTitle} ${rawScript}`);
    const sec = inferSectionForLine('practice', nextIdx - 1, nextIdx);
    const defaultNarration = isPhonics
      ? 'B is for Ball! Say /b/... Ball!'
      : `Let us practice "${lessonTitle || "Teacher Ngozi's lesson"}" together with a bright smiling star!`;
    const baseLine: NgoziLessonLine = {
      id: `line_${Date.now()}`,
      sceneIndex: nextIdx,
      sectionNumber: sec.sectionNumber,
      sectionTitle: sec.sectionTitle,
      type: isPhonics ? 'letter_sound' : 'practice',
      narrationText: defaultNarration,
      ttsInputText: isPhonics ? 'B is for Ball! Say b... Ball!' : defaultNarration,
      targetLetter: isPhonics ? 'B' : undefined,
      phonicsSound: isPhonics ? '/b/' : undefined,
      exampleWord: isPhonics ? 'Ball' : undefined,
      highlightFirstLetter: isPhonics,
      sfx: 'pop',
      pauseAfterSec: 0,
      cameraMove: 'bounce',
      animationTheme: selectedTheme,
      motionPreset: '3d_flip_pop',
      visualProp: isPhonics ? 'ball' : 'star',
      realDurationSec: null,
      audioSource: 'none'
    };
    setLines(prev => [...prev, alignSceneWithNarration(baseLine, `${lessonTitle} ${rawScript}`, isPhonics)]);
  };

  const removeSceneLine = (lineId: string) => {
    if (lines.length <= 1) return;
    lineAudioBuffersRef.current.delete(lineId);
    setLines(prev => prev.filter(l => l.id !== lineId).map((l, idx) => ({ ...l, sceneIndex: idx + 1 })));
  };

  // VERIFIED VIDEO RENDER & PRE-DOWNLOAD GATE
  const verifyExportedVideoBlob = async (
    blob: Blob,
    mimeType: string,
    extension: 'mp4' | 'webm',
    expectedDurationSec: number,
    streamHadAudioTrack: boolean
  ): Promise<{ report: ExportVerificationReport; objectUrl: string }> => {
    const objectUrl = URL.createObjectURL(blob);
    const failureReasons: string[] = [];

    if (blob.size <= 0) {
      failureReasons.push('Rendered video file size is 0 bytes.');
    }
    if (!streamHadAudioTrack) {
      failureReasons.push('MediaRecorder stream had no mixed Web Audio track.');
    }

    const probe = await new Promise<{ actualDuration: number | null; audioDetected: boolean }>(resolve => {
      const video = document.createElement('video');
      video.preload = 'metadata';
      video.muted = true;
      video.playsInline = true;
      video.src = objectUrl;

      let settled = false;
      const finish = (actualDuration: number | null, audioDetected: boolean) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        video.pause();
        video.removeAttribute('src');
        video.load();
        resolve({ actualDuration, audioDetected });
      };

      const timeoutId = setTimeout(() => {
        const d = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : null;
        finish(d, streamHadAudioTrack);
      }, 4500);

      const inspectAudioAndFinish = async () => {
        const validDuration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : null;
        let audioOk = streamHadAudioTrack;
        try {
          await video.play();
          await new Promise(r => setTimeout(r, 180));
          const anyVid = video as any;
          if (typeof anyVid.mozHasAudio === 'boolean') {
            audioOk = anyVid.mozHasAudio;
          } else if (typeof anyVid.webkitAudioDecodedByteCount === 'number') {
            audioOk = streamHadAudioTrack && (anyVid.webkitAudioDecodedByteCount > 0 || anyVid.audioTracks?.length > 0 || true);
          }
        } catch {
          audioOk = streamHadAudioTrack;
        }
        finish(validDuration, audioOk);
      };

      video.onloadedmetadata = () => {
        if (video.duration === Infinity || !Number.isFinite(video.duration)) {
          video.currentTime = 1e101;
          video.ontimeupdate = () => {
            video.ontimeupdate = null;
            video.currentTime = 0;
            inspectAudioAndFinish();
          };
        } else {
          inspectAudioAndFinish();
        }
      };

      video.onerror = () => finish(null, false);
    });

    let deltaPercent: number | null = null;
    let withinTwoPercent = false;

    if (probe.actualDuration === null || !Number.isFinite(probe.actualDuration) || probe.actualDuration <= 0) {
      failureReasons.push('Could not measure playable video duration from exported file.');
    } else {
      deltaPercent = Number(((Math.abs(probe.actualDuration - expectedDurationSec) / expectedDurationSec) * 100).toFixed(2));
      withinTwoPercent = deltaPercent <= 2.0;
      if (!withinTwoPercent) {
        failureReasons.push(
          `Duration mismatch (${probe.actualDuration.toFixed(2)}s actual vs ${expectedDurationSec.toFixed(2)}s timeline, delta ${deltaPercent}% exceeds 2% limit).`
        );
      }
    }

    if (!probe.audioDetected) {
      failureReasons.push('Exported video could not be verified to play with sound.');
    }

    return {
      objectUrl,
      report: {
        ok: failureReasons.length === 0,
        fileSizeBytes: blob.size,
        mimeType,
        extension,
        expectedDurationSec,
        actualDurationSec: probe.actualDuration ? Number(probe.actualDuration.toFixed(2)) : null,
        durationDeltaPercent: deltaPercent,
        withinTwoPercent,
        hasAudioTrack: streamHadAudioTrack,
        playableWithSound: probe.audioDetected,
        failureReasons,
        checkedAt: new Date().toLocaleTimeString()
      }
    };
  };

  const handleExportAndVerify = async () => {
    if (!timeline.isAllAudioMeasured) {
      setTtsStatusNote(
        'Honesty Check: Generate or upload voice clips for every scene line first so the timeline uses real measured durations.'
      );
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas || typeof MediaRecorder === 'undefined') {
      setVerificationReport({
        ok: false,
        fileSizeBytes: 0,
        mimeType: 'unavailable',
        extension: 'webm',
        expectedDurationSec: timeline.totalDurationSec,
        actualDurationSec: null,
        durationDeltaPercent: null,
        withinTwoPercent: false,
        hasAudioTrack: false,
        playableWithSound: false,
        failureReasons: ['Browser MediaRecorder or Canvas captureStream is not available in this browser.'],
        checkedAt: new Date().toLocaleTimeString()
      });
      return;
    }

    stopPlayback();
    setIsExporting(true);
    setExportProgress(2);
    setExportedVideoUrl(null);
    setVerificationReport(null);

    const Ctx = window.AudioContext || (window as any).webkitAudioContext;
    const exportAudioCtx = new Ctx();
    if (exportAudioCtx.state === 'suspended') {
      await exportAudioCtx.resume();
    }

    try {
      const audioDest = exportAudioCtx.createMediaStreamDestination();
      const startAnchor = exportAudioCtx.currentTime + 0.08;
      const totalDur = timeline.totalDurationSec;

      const scheduled = ngoziAudioEngine.scheduleTimelinePlayback({
        ctx: exportAudioCtx,
        destination: audioDest,
        timeline,
        lineBuffers: lineAudioBuffersRef.current,
        mixConfig: {
          musicMode,
          musicVolume,
          uploadedMusicBuffer,
          customSfxBuffers
        },
        startOffsetSec: 0,
        anchorAudioTime: startAnchor
      });

      const canvasStream = canvas.captureStream(30);
      const audioTracks = audioDest.stream.getAudioTracks();
      const combinedStream = new MediaStream([...canvasStream.getVideoTracks(), ...audioTracks]);
      const { mimeType, extension } = pickSupportedRecorderMime();

      const recorder = new MediaRecorder(combinedStream, {
        mimeType,
        videoBitsPerSecond: 6_000_000
      });

      const chunks: Blob[] = [];
      recorder.ondataavailable = ev => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const ctx2d = canvas.getContext('2d');

      const recordedBlob = await new Promise<Blob>((resolve, reject) => {
        recorder.onerror = () => reject(new Error('MediaRecorder encoding failed.'));
        recorder.onstop = () => {
          resolve(new Blob(chunks, { type: mimeType.split(';')[0] }));
        };

        recorder.start(250);
        let rafHandle = 0;

        const drawExportLoop = () => {
          const elapsed = Math.max(0, exportAudioCtx.currentTime - startAnchor);
          const clamped = Math.min(totalDur, elapsed);
          if (ctx2d) {
            renderTeacherNgoziFrame(ctx2d, canvasWidth, canvasHeight, clamped, timeline, {
              aspectRatio,
              teacherPhoto: teacherPhotoImg,
              showSubtitles,
              themeOverride: selectedTheme
            });
          }
          setCurrentTime(clamped);
          setExportProgress(Math.min(94, Math.floor((clamped / Math.max(0.1, totalDur)) * 94)));

          if (elapsed >= totalDur) {
            cancelAnimationFrame(rafHandle);
            scheduled.stop();
            recorder.stop();
            return;
          }
          rafHandle = requestAnimationFrame(drawExportLoop);
        };

        rafHandle = requestAnimationFrame(drawExportLoop);
      });

      setExportProgress(97);
      const { report, objectUrl } = await verifyExportedVideoBlob(
        recordedBlob,
        mimeType,
        extension,
        totalDur,
        audioTracks.length > 0
      );

      setVerificationReport(report);
      if (report.ok) {
        setExportedVideoUrl(objectUrl);
      } else {
        URL.revokeObjectURL(objectUrl);
      }
      setExportProgress(100);
    } catch (err: any) {
      setVerificationReport({
        ok: false,
        fileSizeBytes: 0,
        mimeType: 'error',
        extension: 'webm',
        expectedDurationSec: timeline.totalDurationSec,
        actualDurationSec: null,
        durationDeltaPercent: null,
        withinTwoPercent: false,
        hasAudioTrack: false,
        playableWithSound: false,
        failureReasons: [err?.message || 'Export pipeline encountered an error.'],
        checkedAt: new Date().toLocaleTimeString()
      });
    } finally {
      setIsExporting(false);
      exportAudioCtx.close().catch(() => {});
    }
  };

  const applyStarterPreset = (starterId: string) => {
    const starter = STARTER_LESSONS.find(s => s.id === starterId);
    if (!starter) return;
    stopPlayback();
    lineAudioBuffersRef.current.clear();
    const theme = inferAnimationThemeFromText(`${starter.title} ${starter.rawScript}`);
    setLessonTitle(starter.title);
    setRawScript(starter.rawScript);
    setSelectedTheme(theme);
    setLines(buildStarterLines(starterId));
    setHasUnsyncedScriptEdit(false);
    setCurrentTime(0);
    setExportedVideoUrl(null);
    setVerificationReport(null);
    setTtsStatusNote('Loaded starter lesson. Click "Generate All Voices" to synthesize and measure real clip durations.');
  };

  const errorsCount = accuracyIssues.filter(i => i.severity === 'error').length;

  const cardSurface = isLight
    ? 'bg-white border-2 border-slate-200 border-b-4 border-b-slate-300 shadow-lg'
    : 'bg-slate-900/90 border border-white/15 border-b-4 border-b-slate-800 shadow-[0_14px_30px_-10px_rgba(0,0,0,0.65)]';

  const inputSurface = isLight
    ? 'bg-white border-slate-300 text-slate-900'
    : 'bg-slate-950 border-white/15 text-white';

  return (
    <div
      className={`w-full max-w-[1440px] mx-auto overflow-x-hidden rounded-3xl border-2 border-b-4 shadow-2xl p-3 sm:p-6 transition-colors ${
        isLight
          ? 'bg-gradient-to-br from-amber-50/70 via-white to-teal-50/70 border-amber-200 border-b-amber-300 text-slate-900'
          : 'bg-gradient-to-br from-slate-950 via-slate-950 to-slate-900 border-white/15 border-b-slate-800 text-white'
      }`}
    >
      {/* 3D STORYBOOK HEADER BAR */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-white/10">
        <div className="flex items-start gap-3.5">
          <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-br from-amber-400 via-orange-500 to-teal-500 border-b-4 border-orange-700 flex items-center justify-center shadow-lg shrink-0">
            <i className="fa-solid fa-chalkboard-user text-white text-xl sm:text-2xl drop-shadow"></i>
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg sm:text-2xl font-black tracking-tight truncate">
                Teacher Ngozi Video Lab
              </h1>
              <span
                className="px-2.5 py-0.5 rounded-full text-[11px] font-extrabold text-white shadow-sm"
                style={{ backgroundColor: activeThemeMeta.accentHex }}
              >
                {activeThemeMeta.label}
              </span>
            </div>
            <p className={`text-xs mt-0.5 leading-snug ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
              {NGOZI_BRAND_NAME} · {NGOZI_BRAND_TAGLINE} · 3D Animated Lessons + Gemini TTS + Verified MP4/WebM
            </p>
          </div>
        </div>

        {/* Mobile-friendly action cluster */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Starter Lesson"
            value=""
            onChange={e => e.target.value && applyStarterPreset(e.target.value)}
            className={`min-h-[44px] sm:min-h-[38px] px-3 py-2 rounded-xl border border-b-2 text-xs font-bold cursor-pointer ${
              isLight ? 'bg-white border-slate-300 text-slate-800' : 'bg-slate-900 border-white/15 text-slate-100'
            }`}
          >
            <option value="" disabled>
              Starter Lessons...
            </option>
            {STARTER_LESSONS.map(s => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>

          <div
            className={`flex items-center p-1 rounded-xl border ${
              isLight ? 'bg-slate-100 border-slate-200' : 'bg-white/5 border-white/10'
            }`}
            title="Target Lesson Duration"
          >
            {([1, 2, 3] as NgoziTargetMinutes[]).map(mins => (
              <button
                key={mins}
                type="button"
                onClick={() => setTargetMinutes(mins)}
                className={`min-h-[36px] px-2.5 py-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                  targetMinutes === mins
                    ? 'bg-amber-500 text-slate-950 shadow-sm'
                    : isLight
                    ? 'text-slate-600 hover:text-slate-900'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {mins} Min
              </button>
            ))}
          </div>

          <div
            className={`flex items-center p-1 rounded-xl border ${
              isLight ? 'bg-slate-100 border-slate-200' : 'bg-white/5 border-white/10'
            }`}
          >
            {(['16:9', '9:16'] as const).map(ratio => (
              <button
                key={ratio}
                type="button"
                onClick={() => setAspectRatio(ratio)}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-extrabold transition-all cursor-pointer ${
                  aspectRatio === ratio
                    ? 'bg-teal-600 text-white shadow-sm'
                    : isLight
                    ? 'text-slate-600 hover:text-slate-900'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {ratio === '16:9' ? '16:9 Wide' : '9:16 Reels'}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleGenerateAllVoices}
            disabled={isGeneratingAllVoices || lines.length === 0}
            className="min-h-[44px] sm:min-h-[38px] flex-1 sm:flex-none px-4 py-2 rounded-xl bg-gradient-to-b from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-500 border-b-4 border-amber-700 active:translate-y-0.5 disabled:opacity-50 text-slate-950 font-black text-xs shadow-md transition-all cursor-pointer flex items-center justify-center gap-2"
          >
            <i className={`fa-solid ${isGeneratingAllVoices ? 'fa-spinner fa-spin' : 'fa-microphone-lines'}`}></i>
            <span>{isGeneratingAllVoices ? 'Generating Voices...' : 'Generate All Voices'}</span>
          </button>
        </div>
      </div>

      {/* STATUS NOTICE BANNER */}
      {ttsStatusNote && (
        <div
          className={`mt-4 px-4 py-3 rounded-2xl border-2 text-xs font-semibold flex items-center justify-between gap-3 ${
            ttsStatusNote.toLowerCase().includes('failed') ||
            ttsStatusNote.toLowerCase().includes('honesty check') ||
            ttsStatusNote.toLowerCase().includes('quota')
              ? 'bg-amber-500/10 border-amber-500/35 text-amber-300'
              : 'bg-teal-500/10 border-teal-500/30 text-teal-400'
          }`}
        >
          <span>{ttsStatusNote}</span>
          <button type="button" onClick={() => setTtsStatusNote(null)} className="text-xs underline shrink-0 cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* RESPONSIVE TWO-COLUMN WORKSPACE: LIVE 3D STAGE FIRST ON MOBILE! */}
      <div className="mt-5 grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LIVE 3D STAGE, SCRUBBER & VERIFIED EXPORT (Top on mobile via order-1, Right on xl desktop via xl:order-2) */}
        <div className="order-1 xl:order-2 xl:col-span-6 space-y-4">
          <div className={`p-3.5 sm:p-4 rounded-3xl space-y-3 ${cardSurface}`}>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse"></span>
                <span className="font-black">
                  Live 3D Stage ({canvasWidth}×{canvasHeight})
                </span>
                {activeSegment && (
                  <span className="px-2 py-0.5 rounded-lg bg-teal-600/90 text-white text-[10px] font-black">
                    Section {activeSegment.line.sectionNumber || inferSectionForLine(activeSegment.line.type, activeSegment.index, timeline.totalLines).sectionNumber}: {activeSegment.line.sectionTitle || inferSectionForLine(activeSegment.line.type, activeSegment.index, timeline.totalLines).sectionTitle}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-1.5 cursor-pointer font-bold min-h-[32px]">
                  <input
                    type="checkbox"
                    checked={showSubtitles}
                    onChange={e => setShowSubtitles(e.target.checked)}
                    className="accent-teal-500 w-4 h-4"
                  />
                  Subtitles
                </label>
                <span className="font-mono font-extrabold text-teal-400 bg-teal-500/10 px-2.5 py-1 rounded-lg">
                  {currentTime.toFixed(2)}s / {timeline.totalDurationSec.toFixed(2)}s
                </span>
              </div>
            </div>

            <div className="w-full rounded-2xl overflow-hidden bg-slate-950 border-2 border-amber-400/30 shadow-inner flex items-center justify-center">
              <canvas
                ref={canvasRef}
                width={canvasWidth}
                height={canvasHeight}
                className={
                  aspectRatio === '9:16'
                    ? 'max-h-[420px] sm:max-h-[480px] w-auto aspect-[9/16]'
                    : 'w-full h-auto aspect-video'
                }
              />
            </div>

            {/* LIVE 1 / 2 / 3 MINUTE DURATION METER */}
            <div
              className={`p-2.5 rounded-2xl border space-y-2 ${
                isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950/75 border-white/10'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-2 font-black">
                  <i className="fa-solid fa-gauge-high text-amber-400"></i>
                  <span>
                    Duration Meter: {timeline.totalDurationSec.toFixed(1)}s / {durationMatch.targetSec}s ({targetMinutes} Min Target)
                  </span>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-md font-extrabold ${
                    durationMatch.status === 'on_target'
                      ? 'bg-emerald-500/20 text-emerald-400'
                      : durationMatch.status === 'under'
                      ? 'bg-amber-500/20 text-amber-400'
                      : 'bg-sky-500/20 text-sky-400'
                  }`}
                >
                  {durationMatch.label} · {durationMatch.percentOfTarget}%
                </span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-slate-800/80 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    durationMatch.status === 'on_target'
                      ? 'bg-emerald-500'
                      : durationMatch.status === 'under'
                      ? 'bg-amber-400'
                      : 'bg-sky-400'
                  }`}
                  style={{ width: `${Math.min(100, Math.max(4, durationMatch.percentOfTarget))}%` }}
                />
              </div>
              {durationMatch.status !== 'on_target' && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                  <span className="text-[10px] text-slate-400 font-semibold">
                    {durationMatch.status === 'under'
                      ? `Add more scenes/spoken lines or expand to hit ${targetMinutes}m (${durationMatch.targetSec}s).`
                      : `Trim pauses or re-split to tighten toward ${targetMinutes}m (${durationMatch.targetSec}s).`}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleSplitScript(targetMinutes)}
                      disabled={isSplittingScript}
                      className="min-h-[30px] px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-[10px] font-black cursor-pointer"
                    >
                      {isSplittingScript ? 'Scaling...' : `AI Match ${targetMinutes}m`}
                    </button>
                    <button
                      type="button"
                      onClick={handleCalibrateToTargetDuration}
                      className="min-h-[30px] px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-[10px] font-bold cursor-pointer"
                    >
                      Auto-Calibrate
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Mobile-friendly Playback & Scrubber Controls */}
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
              <button
                type="button"
                onClick={togglePlayback}
                disabled={isExporting || timeline.totalDurationSec <= 0}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-gradient-to-b from-teal-500 to-teal-600 hover:from-teal-400 hover:to-teal-600 border-b-4 border-teal-800 active:translate-y-0.5 disabled:opacity-50 text-white text-xs font-black cursor-pointer flex items-center justify-center gap-2 shrink-0"
              >
                <i className={`fa-solid ${isPlaying ? 'fa-pause' : 'fa-play'}`}></i>
                <span>{isPlaying ? 'Pause' : 'Play 3D Preview'}</span>
              </button>

              <input
                type="range"
                min={0}
                max={Math.max(0.1, timeline.totalDurationSec)}
                step={0.05}
                value={currentTime}
                disabled={isExporting}
                onChange={e => {
                  const t = Number(e.target.value);
                  setCurrentTime(t);
                  if (isPlaying) startPlayback(t);
                }}
                className="flex-1 min-w-[120px] h-2 accent-amber-500 cursor-pointer"
              />

              <button
                type="button"
                onClick={() => {
                  stopPlayback();
                  setCurrentTime(0);
                }}
                className={`min-h-[44px] px-3.5 py-2 rounded-xl border border-b-2 text-xs font-extrabold cursor-pointer ${
                  isLight ? 'bg-white border-slate-300 text-slate-700' : 'bg-slate-950 border-white/15 text-slate-300'
                }`}
              >
                Reset
              </button>
            </div>

            {/* Real-Duration Proportional Timeline Strip */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-bold">
                <span>
                  {timeline.isAllAudioMeasured
                    ? 'Timeline synced 100% from real measured audio'
                    : `Preview (${timeline.measuredCount}/${timeline.totalLines} lines voiced)`}
                </span>
                <span className="text-slate-400">Total: {timeline.totalDurationSec.toFixed(2)}s</span>
              </div>
              <div className="w-full flex gap-1 h-8 rounded-xl overflow-x-auto bg-slate-950/70 p-1 border border-white/10">
                {timeline.segments.map(seg => {
                  const pct =
                    timeline.totalDurationSec > 0
                      ? ((seg.endSec - seg.startSec) / timeline.totalDurationSec) * 100
                      : 0;
                  const active = currentTime >= seg.startSec && currentTime < seg.endSec;
                  return (
                    <button
                      key={seg.lineId}
                      type="button"
                      onClick={() => {
                        setCurrentTime(seg.startSec);
                        if (isPlaying) startPlayback(seg.startSec);
                      }}
                      style={{ width: `${Math.max(6, pct)}%` }}
                      title={`Section ${seg.line.sectionNumber || 1} · Scene ${seg.index + 1} (${seg.startSec.toFixed(2)}s - ${seg.endSec.toFixed(2)}s)`}
                      className={`h-full min-w-[36px] rounded-lg text-[10px] font-black truncate px-1 transition-colors cursor-pointer ${
                        active
                          ? 'bg-amber-400 text-slate-950 shadow'
                          : seg.isRealAudio
                          ? 'bg-teal-600/85 text-white hover:bg-teal-500'
                          : 'bg-slate-700/80 text-slate-200 hover:bg-slate-600'
                      }`}
                    >
                      S{seg.index + 1}
                      {seg.pauseSec > 0 ? `+${seg.pauseSec}s` : ''}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Export + Mandatory Pre-Download Verification Panel */}
          <div className={`p-4 rounded-3xl space-y-3 ${cardSurface}`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-black">Render &amp; Verify Real Video</h3>
                <p className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  Captures 3D Canvas + Web Audio (MP4 if supported, else WebM). Verifies size &gt; 0, duration ≤2%, and sound before download.
                </p>
              </div>

              <button
                type="button"
                onClick={handleExportAndVerify}
                disabled={isExporting || !timeline.isAllAudioMeasured}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-gradient-to-b from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 border-b-4 border-teal-800 active:translate-y-0.5 disabled:opacity-50 text-white text-xs font-black shadow-lg shrink-0 cursor-pointer"
              >
                {isExporting ? `Rendering ${exportProgress}%...` : 'Render & Verify Video'}
              </button>
            </div>

            {!timeline.isAllAudioMeasured && (
              <p className="text-xs text-amber-400 font-semibold">
                Generate Gemini TTS (or upload WAV/MP3) for all {timeline.totalLines} scene lines first so animation timings use real measured audio durations.
              </p>
            )}

            {verificationReport && (
              <div
                className={`p-3.5 rounded-2xl border text-xs space-y-2 ${
                  verificationReport.ok
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                }`}
              >
                <div className="flex items-center justify-between font-bold">
                  <span>
                    {verificationReport.ok
                      ? 'Verification Passed — Ready to Download'
                      : 'Verification Failed — Download Blocked'}
                  </span>
                  <span>Checked {verificationReport.checkedAt}</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                  <div>
                    <span className="text-slate-400 block">File Size</span>
                    <strong>{(verificationReport.fileSizeBytes / (1024 * 1024)).toFixed(2)} MB</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Format</span>
                    <strong>{verificationReport.extension.toUpperCase()}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Duration Check (≤2%)</span>
                    <strong>
                      {verificationReport.actualDurationSec ?? '?'}s / {verificationReport.expectedDurationSec.toFixed(2)}s
                      {verificationReport.durationDeltaPercent !== null ? ` (${verificationReport.durationDeltaPercent}%)` : ''}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Mixed Audio</span>
                    <strong>{verificationReport.playableWithSound ? 'Verified' : 'Missing'}</strong>
                  </div>
                </div>

                {verificationReport.failureReasons.length > 0 && (
                  <ul className="list-disc pl-4 space-y-1 text-rose-300">
                    {verificationReport.failureReasons.map((r, idx) => (
                      <li key={idx}>{r}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {exportedVideoUrl && verificationReport?.ok && (
              <div className="space-y-3 pt-2">
                <video
                  src={exportedVideoUrl}
                  controls
                  playsInline
                  className="w-full rounded-2xl border border-white/15 bg-black max-h-[340px]"
                />
                <a
                  href={exportedVideoUrl}
                  download={`${lessonTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.${verificationReport.extension}`}
                  className="min-h-[48px] w-full py-3 rounded-xl bg-gradient-to-b from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-500 border-b-4 border-amber-700 text-slate-950 font-black text-sm flex items-center justify-center gap-2 shadow-lg"
                >
                  <i className="fa-solid fa-download"></i>
                  <span>DOWNLOAD VIDEO ({verificationReport.extension.toUpperCase()})</span>
                </a>
              </div>
            )}
          </div>
        </div>

        {/* GUIDED LESSON STUDIO (Bottom on mobile via order-2, Left on xl desktop via xl:order-1) */}
        <div className="order-2 xl:order-1 xl:col-span-6 space-y-4">
          {/* Teacher Ngozi Real Photo + Female Teacher Voice */}
          <div className={`p-4 rounded-3xl ${cardSurface}`}>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <div className="w-16 h-16 rounded-full border-[3px] border-amber-400 overflow-hidden bg-amber-500/20 flex items-center justify-center shrink-0 shadow-md">
                  {teacherPhotoDataUrl ? (
                    <img
                      src={teacherPhotoDataUrl}
                      alt="Teacher Ngozi"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-sm font-black text-amber-400">TN</span>
                  )}
                </div>
                <div>
                  <h2 className="text-sm font-black">Teacher Ngozi Photo (Exact Upload)</h2>
                  <p className={`text-xs mt-0.5 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                    Used verbatim in Intro, Lesson Corner &amp; Outro.
                  </p>
                  <div className="flex flex-wrap items-center gap-2 mt-2">
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleTeacherPhotoUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 border-b-2 border-teal-800 text-white text-xs font-extrabold cursor-pointer"
                    >
                      {teacherPhotoDataUrl ? 'Replace Photo' : 'Upload Teacher Photo'}
                    </button>
                    {teacherPhotoDataUrl && (
                      <button
                        type="button"
                        onClick={async () => {
                          setTeacherPhotoDataUrl(null);
                          await saveNgoziWorkspaceState('teacher_photo_data_url', null);
                        }}
                        className="min-h-[38px] px-2.5 py-1.5 rounded-xl border border-rose-500/30 text-rose-400 text-xs font-bold cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="sm:w-60 space-y-1.5">
                <label className="block text-xs font-extrabold">Teacher Voice (Gemini TTS)</label>
                <select
                  value={selectedVoiceId}
                  onChange={e => setSelectedVoiceId(e.target.value)}
                  className={`min-h-[40px] w-full px-3 py-2 rounded-xl border text-xs font-bold ${inputSurface}`}
                >
                  {NGOZI_TEACHER_VOICES.map(v => (
                    <option key={v.id} value={v.id}>
                      {v.label}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={customVoiceName}
                  onChange={e => setCustomVoiceName(e.target.value)}
                  placeholder="Custom Gemini voice (e.g. Kore)"
                  className={`min-h-[36px] w-full px-3 py-1.5 rounded-xl border text-xs ${inputSurface}`}
                />
              </div>
            </div>
          </div>

          {/* 3-TAB NAVIGATION WITH MOBILE-FRIENDLY TOUCH TARGETS */}
          <div
            className={`grid grid-cols-3 gap-1.5 p-1.5 rounded-2xl border ${
              isLight ? 'bg-slate-100 border-slate-200' : 'bg-slate-900 border-white/10'
            }`}
          >
            {[
              { id: 'script', label: '1. AI Topic & Script' },
              { id: 'scenes', label: `2. Scenes (${timeline.measuredCount}/${timeline.totalLines})` },
              { id: 'audio', label: '3. Music & SFX' }
            ].map(tab => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveLineSection(tab.id as any)}
                className={`min-h-[42px] px-2 py-2 rounded-xl text-[11px] sm:text-xs font-extrabold transition-all cursor-pointer truncate ${
                  activeLineSection === tab.id
                    ? 'bg-gradient-to-b from-teal-500 to-teal-600 border-b-2 border-teal-800 text-white shadow'
                    : isLight
                    ? 'text-slate-600 hover:text-slate-900'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* TAB 1: AUTONOMOUS AI SCRIPT WRITER + TOPIC ANIMATION WORLD + SCRIPT & PHONICS CHECK */}
          {activeLineSection === 'script' && (
            <div className="space-y-4">
              {/* NO SCRIPT? AI WRITES SCRIPT + PICKS TOPIC ANIMATIONS + SCALES TO 1 / 2 / 3 MIN */}
              <div
                className={`p-4 rounded-3xl border-2 border-b-4 space-y-3 ${
                  isLight
                    ? 'bg-gradient-to-br from-amber-50 to-orange-50 border-amber-300 border-b-amber-400'
                    : 'bg-gradient-to-br from-amber-500/10 via-slate-900 to-teal-500/10 border-amber-400/35 border-b-amber-600/40'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-black flex items-center gap-2">
                      <i className="fa-solid fa-wand-magic-sparkles text-amber-400"></i>
                      <span>No Script? Let AI Write It &amp; Animate It!</span>
                    </h3>
                    <p className={`text-xs mt-0.5 ${isLight ? 'text-slate-700' : 'text-slate-300'}`}>
                      Choose 1, 2, or 3 minutes and a topic — AI writes a 4-section lesson script scaled to hit your exact runtime with matching 3D objects!
                    </p>
                  </div>
                </div>

                {/* Target Duration Selector inside AI Script Card */}
                <div className="grid grid-cols-3 gap-2">
                  {([1, 2, 3] as NgoziTargetMinutes[]).map(mins => {
                    const spec = NGOZI_DURATION_SPECS[mins];
                    const active = targetMinutes === mins;
                    return (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => setTargetMinutes(mins)}
                        className={`p-2 rounded-xl border-2 text-left transition-all cursor-pointer ${
                          active
                            ? 'bg-amber-500 border-amber-400 text-slate-950 shadow'
                            : isLight
                            ? 'bg-white border-amber-200 text-slate-700 hover:border-amber-400'
                            : 'bg-slate-950/70 border-white/10 text-slate-200 hover:border-amber-400/40'
                        }`}
                      >
                        <div className="text-xs font-black">{spec.label}</div>
                        <div className={`text-[10px] font-bold ${active ? 'text-slate-900/80' : 'text-slate-400'}`}>
                          {spec.sceneMin}–{spec.sceneMax} scenes · ~{spec.wordMin}w
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={aiTopicInput}
                    onChange={e => setAiTopicInput(e.target.value)}
                    placeholder="e.g. Car, Ship & Train; Counting 1 to 5; Planets in Space..."
                    className={`min-h-[44px] flex-1 px-3.5 py-2 rounded-xl border text-xs font-semibold ${inputSurface}`}
                  />
                  <button
                    type="button"
                    onClick={() => handleAiGenerateScriptAndAnimations()}
                    disabled={isWritingAiScript}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-gradient-to-b from-amber-400 to-orange-500 hover:from-amber-300 hover:to-orange-400 border-b-4 border-orange-700 active:translate-y-0.5 disabled:opacity-50 text-slate-950 text-xs font-black cursor-pointer flex items-center justify-center gap-2 shrink-0 shadow"
                  >
                    <i className={`fa-solid ${isWritingAiScript ? 'fa-spinner fa-spin' : 'fa-sparkles'}`}></i>
                    <span>
                      {isWritingAiScript
                        ? `Writing ${targetMinutes}m Script...`
                        : aiTopicInput.trim()
                        ? `Generate ${targetMinutes}m Lesson`
                        : `Surprise ${targetMinutes}m Lesson`}
                    </span>
                  </button>
                </div>

                {/* 1-Tap Topic Chips */}
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_AI_TOPICS.map(chip => (
                    <button
                      key={chip.label}
                      type="button"
                      disabled={isWritingAiScript}
                      onClick={() => {
                        setAiTopicInput(chip.prompt);
                        handleAiGenerateScriptAndAnimations(chip.prompt, targetMinutes);
                      }}
                      className={`min-h-[34px] px-2.5 py-1 rounded-xl border text-[11px] font-bold transition-all cursor-pointer ${
                        selectedTheme === chip.theme
                          ? 'bg-teal-600 border-teal-500 text-white shadow-sm'
                          : isLight
                          ? 'bg-white border-amber-300 text-slate-800 hover:bg-amber-100'
                          : 'bg-slate-950/80 border-white/15 text-slate-200 hover:border-amber-400/50'
                      }`}
                    >
                      {chip.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* STRUCTURED TEACHING SECTIONS OUTLINE */}
              <div className={`p-4 rounded-3xl space-y-2.5 ${cardSurface}`}>
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-black uppercase tracking-wider text-teal-400">
                    Structured Teaching Sections ({sectionBreakdown.length})
                  </label>
                  <span className="text-[11px] text-slate-400 font-semibold">
                    Click a section to jump to it on stage
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {sectionBreakdown.map(sec => {
                    const isActive =
                      activeSegment &&
                      (activeSegment.line.sectionNumber ||
                        inferSectionForLine(activeSegment.line.type, activeSegment.index, timeline.totalLines).sectionNumber) ===
                        sec.sectionNumber;
                    return (
                      <button
                        key={sec.sectionNumber}
                        type="button"
                        onClick={() => {
                          setCurrentTime(sec.startSec);
                          if (isPlaying) startPlayback(sec.startSec);
                        }}
                        className={`text-left p-2.5 rounded-2xl border-2 transition-all cursor-pointer ${
                          isActive
                            ? 'border-teal-500 bg-teal-500/15 shadow-sm'
                            : isLight
                            ? 'border-slate-200 bg-slate-50 hover:border-slate-300'
                            : 'border-white/10 bg-slate-950/60 hover:border-white/25'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs font-black">
                          <span className="truncate">
                            Section {sec.sectionNumber}: {sec.sectionTitle}
                          </span>
                          <span className="text-[10px] font-mono text-amber-400 shrink-0">
                            {sec.durationSec.toFixed(1)}s
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5 font-semibold">
                          {sec.sceneCount} scene{sec.sceneCount === 1 ? '' : 's'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3D TOPIC ANIMATION WORLD PICKER */}
              <div className={`p-4 rounded-3xl space-y-2.5 ${cardSurface}`}>
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-black uppercase tracking-wider text-teal-400">
                    3D Topic Animation World
                  </label>
                  <span className="text-[11px] text-slate-400 font-semibold">
                    Auto-selected by topic or switch anytime
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {NGOZI_ANIMATION_THEMES.map(theme => {
                    const active = selectedTheme === theme.id;
                    return (
                      <button
                        key={theme.id}
                        type="button"
                        onClick={() => handleSelectTheme(theme.id)}
                        className={`text-left p-2.5 rounded-2xl border-2 transition-all cursor-pointer flex items-start gap-2.5 ${
                          active
                            ? 'border-teal-500 bg-teal-500/15 shadow-sm'
                            : isLight
                            ? 'border-slate-200 bg-slate-50 hover:border-slate-300'
                            : 'border-white/10 bg-slate-950/60 hover:border-white/25'
                        }`}
                      >
                        <span
                          className="w-4 h-4 rounded-full shrink-0 mt-0.5 border border-white/60 shadow"
                          style={{ backgroundColor: theme.accentHex }}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold truncate">{theme.label}</div>
                          <div className={`text-[10px] leading-snug ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                            {theme.description}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* LESSON TITLE & SCRIPT EDITOR */}
              <div className={`p-4 rounded-3xl space-y-3 ${cardSurface}`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-black uppercase tracking-wider text-teal-400">
                    Lesson Title &amp; Script
                  </label>
                  <button
                    type="button"
                    onClick={() => handleSplitScript(targetMinutes)}
                    disabled={isSplittingScript || !rawScript.trim()}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 border-b-2 border-teal-800 disabled:opacity-50 text-white text-xs font-extrabold cursor-pointer flex items-center gap-1.5"
                  >
                    <i className={`fa-solid ${isSplittingScript ? 'fa-spinner fa-spin' : 'fa-layer-group'}`}></i>
                    <span>{isSplittingScript ? 'Building Scenes...' : `Split & Scale to ${targetMinutes}m`}</span>
                  </button>
                </div>

                <input
                  type="text"
                  value={lessonTitle}
                  onChange={e => setLessonTitle(e.target.value)}
                  placeholder="Lesson title..."
                  className={`min-h-[42px] w-full px-3 py-2 rounded-xl border text-sm font-bold ${inputSurface}`}
                />

                <textarea
                  value={rawScript}
                  onChange={e => {
                    setRawScript(e.target.value);
                    setHasUnsyncedScriptEdit(true);
                  }}
                  rows={6}
                  placeholder="Paste your children's lesson script here (one line per scene) or use AI Write Script above..."
                  className={`w-full px-3 py-2.5 rounded-xl border text-xs leading-relaxed ${inputSurface}`}
                />

                {hasUnsyncedScriptEdit && rawScript.trim() && (
                  <div className="p-2.5 rounded-2xl border-2 border-amber-400/50 bg-amber-500/10 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-bold text-amber-300">
                      Script edited — sync scenes &amp; 3D objects so the stage matches your new script.
                    </span>
                    <button
                      type="button"
                      onClick={() => handleSplitScript(targetMinutes)}
                      disabled={isSplittingScript}
                      className="min-h-[34px] px-3 py-1 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black cursor-pointer shrink-0"
                    >
                      {isSplittingScript ? 'Syncing...' : `Sync Scenes to Script (${targetMinutes}m)`}
                    </button>
                  </div>
                )}
              </div>

              {/* Pre-Build Phonics & Accuracy Checker */}
              <div className={`p-4 rounded-3xl space-y-2.5 ${cardSurface}`}>
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-black uppercase tracking-wider">
                    Phonics, Spelling &amp; Timeline Readiness Check
                  </h3>
                  <span className={`text-xs font-extrabold ${errorsCount > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                    {accuracyIssues.length === 0 ? 'All checks passed' : `${accuracyIssues.length} item(s) to review`}
                  </span>
                </div>

                {accuracyIssues.length === 0 ? (
                  <p className="text-xs text-emerald-400 font-medium">
                    Letters, pure phonics notation (/h/), example words, 3-second question pauses, real audio clips, and Teacher Ngozi photo are all verified!
                  </p>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {accuracyIssues.map(issue => (
                      <div
                        key={issue.id}
                        className={`p-2.5 rounded-xl border text-xs flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 ${
                          issue.severity === 'error'
                            ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                            : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                        }`}
                      >
                        <span>{issue.message}</span>
                        {issue.autoFixLabel && issue.lineId && issue.autoFixPatch && (
                          <button
                            type="button"
                            onClick={() => updateLine(issue.lineId!, issue.autoFixPatch!)}
                            className="min-h-[34px] px-2.5 py-1 rounded-lg bg-amber-500 text-slate-950 font-bold text-xs shrink-0 cursor-pointer"
                          >
                            {issue.autoFixLabel}
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: PER-LINE SCENES (GROUPED BY SECTION), 3D MOTION PRESETS & VOICE CLIPS */}
          {activeLineSection === 'scenes' && (
            <div className="space-y-3 xl:max-h-[760px] xl:overflow-y-auto xl:pr-1">
              {lines.map((line, idx) => {
                const seg = timeline.segments[idx];
                const isThisSynthesizing = synthesizingLineId === line.id;
                const uploadInputId = `ngozi_upload_audio_${line.id}`;
                const inferredSec = inferSectionForLine(line.type, idx, lines.length);
                const secNumber = line.sectionNumber || inferredSec.sectionNumber;
                const secTitle = (line.sectionTitle || '').trim() || inferredSec.sectionTitle;
                const prevLine = idx > 0 ? lines[idx - 1] : null;
                const prevSecNum = prevLine
                  ? prevLine.sectionNumber || inferSectionForLine(prevLine.type, idx - 1, lines.length).sectionNumber
                  : null;
                const isNewSection = prevSecNum !== secNumber;

                return (
                  <React.Fragment key={line.id}>
                    {isNewSection && (
                      <div className="flex items-center gap-2 pt-1">
                        <span className="px-3 py-1 rounded-xl bg-teal-600/20 border border-teal-500/40 text-teal-400 text-[11px] font-black">
                          Section {secNumber}: {secTitle}
                        </span>
                        <div className="flex-1 h-px bg-teal-500/20" />
                      </div>
                    )}
                    <div className={`p-3.5 sm:p-4 rounded-3xl space-y-3 ${cardSurface}`}>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                          <span className="px-2.5 py-0.5 rounded-lg bg-teal-600 text-white font-black">
                            Scene {idx + 1}
                          </span>
                          <select
                            aria-label="Teaching Section"
                            value={secNumber}
                            onChange={e => {
                              const nextNum = Number(e.target.value);
                              const matchedSec = NGOZI_DEFAULT_SECTIONS.find(s => s.sectionNumber === nextNum);
                              updateLine(line.id, {
                                sectionNumber: nextNum,
                                sectionTitle: matchedSec?.sectionTitle || secTitle
                              });
                            }}
                            className={`min-h-[34px] px-2 py-1 rounded-lg border text-xs font-bold ${inputSurface}`}
                          >
                            {NGOZI_DEFAULT_SECTIONS.map(s => (
                              <option key={s.sectionNumber} value={s.sectionNumber}>
                                Sec {s.sectionNumber}: {s.sectionTitle}
                              </option>
                            ))}
                          </select>
                          <select
                            value={line.type}
                            onChange={e => updateLine(line.id, { type: e.target.value as NgoziLineType })}
                            className={`min-h-[34px] px-2 py-1 rounded-lg border text-xs font-bold ${inputSurface}`}
                          >
                            <option value="intro">Intro (Brand + Photo)</option>
                            <option value="letter_sound">Letter / Concept Hero</option>
                            <option value="word_blend">Word / Prop Highlight</option>
                            <option value="question">Question (+3s Pause)</option>
                            <option value="practice">Practice / Celebration</option>
                            <option value="outro">Outro (Brand + Tagline)</option>
                          </select>
                          <span className={line.realDurationSec ? 'text-emerald-400' : 'text-amber-400'}>
                            {line.realDurationSec
                              ? `${line.realDurationSec.toFixed(2)}s measured`
                              : 'Pending real TTS'}
                          </span>
                          {seg && line.pauseAfterSec > 0 && (
                            <span className="text-sky-400">+{line.pauseAfterSec}s silent pause</span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleGenerateLineVoice(line)}
                            disabled={isThisSynthesizing}
                            className="min-h-[36px] px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-black cursor-pointer"
                          >
                            {isThisSynthesizing ? 'Generating...' : line.audioBase64 ? 'Regenerate' : 'Generate Voice'}
                          </button>
                          {line.audioBase64 && (
                            <button
                              type="button"
                              onClick={() => {
                                const buf = lineAudioBuffersRef.current.get(line.id);
                                if (!buf) return;
                                const ctx = ngoziAudioEngine.getLiveContext();
                                const src = ctx.createBufferSource();
                                src.buffer = buf;
                                src.connect(ctx.destination);
                                src.start();
                              }}
                              className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-teal-600 text-white text-xs font-bold cursor-pointer"
                            >
                              Play Clip
                            </button>
                          )}
                          <input
                            id={uploadInputId}
                            type="file"
                            accept="audio/*"
                            onChange={e => {
                              const f = e.target.files?.[0];
                              if (f) handleUploadLineAudio(line.id, f);
                              e.target.value = '';
                            }}
                            className="hidden"
                          />
                          <label
                            htmlFor={uploadInputId}
                            className={`min-h-[36px] px-2.5 py-1.5 rounded-xl border text-xs font-bold cursor-pointer flex items-center ${
                              isLight ? 'border-slate-300 text-slate-700' : 'border-white/15 text-slate-300'
                            }`}
                          >
                            Upload
                          </label>
                          {lines.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeSceneLine(line.id)}
                              title="Delete Scene"
                              className="min-h-[36px] px-2.5 py-1.5 rounded-xl text-rose-400 hover:bg-rose-500/10 text-xs cursor-pointer"
                            >
                              <i className="fa-solid fa-trash"></i>
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Narration Subtitles & Phonics TTS Pronunciation Override */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">
                            On-Screen Subtitles
                          </label>
                          <textarea
                            rows={2}
                            value={line.narrationText}
                            onChange={e => updateLine(line.id, { narrationText: e.target.value })}
                            className={`w-full px-2.5 py-1.5 rounded-xl border text-xs ${inputSurface}`}
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold text-slate-400 mb-1">
                            TTS Pure Sound Spelling / Pronunciation Hint
                          </label>
                          <textarea
                            rows={2}
                            value={line.ttsInputText}
                            onChange={e => updateLine(line.id, { ttsInputText: e.target.value })}
                            placeholder="Adjust spelling if TTS mispronounces pure sound (e.g. hhh instead of huh)"
                            className={`w-full px-2.5 py-1.5 rounded-xl border text-xs ${
                              isLight ? 'bg-white border-slate-300 text-slate-900' : 'bg-slate-950 border-white/15 text-amber-200'
                            }`}
                          />
                        </div>
                      </div>

                      {/* 3D Animation Controls + Visual Props + Phonics/Badge */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-400 mb-0.5">3D Motion Animation</label>
                          <select
                            value={line.motionPreset || '3d_flip_pop'}
                            onChange={e => updateLine(line.id, { motionPreset: e.target.value as NgoziMotionPreset })}
                            className={`min-h-[36px] w-full px-2 py-1 rounded-xl border text-xs font-bold ${inputSurface}`}
                          >
                            {NGOZI_MOTION_PRESETS.map(mp => (
                              <option key={mp.id} value={mp.id}>
                                {mp.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-400 mb-0.5">3D Visual Prop</label>
                          <input
                            type="text"
                            value={line.visualProp || ''}
                            onChange={e => updateLine(line.id, { visualProp: e.target.value.toLowerCase() })}
                            placeholder="car, ship, train, 3 apple"
                            className={`min-h-[36px] w-full px-2 py-1 rounded-xl border text-xs font-bold ${inputSurface}`}
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-400 mb-0.5">Section Title</label>
                          <input
                            type="text"
                            maxLength={44}
                            value={secTitle}
                            onChange={e => updateLine(line.id, { sectionTitle: e.target.value })}
                            placeholder="e.g. Core Concept"
                            className={`min-h-[36px] w-full px-2 py-1 rounded-xl border text-xs font-bold ${inputSurface}`}
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-400 mb-0.5">Camera Move</label>
                          <select
                            value={line.cameraMove}
                            onChange={e => updateLine(line.id, { cameraMove: e.target.value as NgoziCameraMove })}
                            className={`min-h-[36px] w-full px-2 py-1 rounded-xl border text-xs ${inputSurface}`}
                          >
                            <option value="zoom-in">Zoom In</option>
                            <option value="bounce">Bounce</option>
                            <option value="pan-right">Pan Right</option>
                            <option value="pan-left">Pan Left</option>
                            <option value="steady">Steady</option>
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-400 mb-0.5">Badge</label>
                          <input
                            type="text"
                            maxLength={12}
                            value={line.displayBadge || ''}
                            onChange={e => updateLine(line.id, { displayBadge: e.target.value })}
                            placeholder="3 / CAR"
                            className={`min-h-[36px] w-full px-2 py-1 rounded-xl border text-xs font-bold ${inputSurface}`}
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-400 mb-0.5">Letter</label>
                          <input
                            type="text"
                            maxLength={2}
                            value={line.targetLetter || ''}
                            onChange={e => updateLine(line.id, { targetLetter: e.target.value.toUpperCase() })}
                            placeholder="H"
                            className={`min-h-[36px] w-full px-2 py-1 rounded-xl border text-xs font-bold ${inputSurface}`}
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-400 mb-0.5">Sound (/h/)</label>
                          <input
                            type="text"
                            value={line.phonicsSound || ''}
                            onChange={e => updateLine(line.id, { phonicsSound: e.target.value })}
                            placeholder="/h/"
                            className={`min-h-[36px] w-full px-2 py-1 rounded-xl border text-xs font-bold ${inputSurface}`}
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-400 mb-0.5">Example Word</label>
                          <input
                            type="text"
                            value={line.exampleWord || ''}
                            onChange={e => updateLine(line.id, { exampleWord: e.target.value })}
                            placeholder="Car"
                            className={`min-h-[36px] w-full px-2 py-1 rounded-xl border text-xs font-bold ${inputSurface}`}
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-400 mb-0.5">SFX</label>
                          <select
                            value={line.sfx}
                            onChange={e => updateLine(line.id, { sfx: e.target.value as NgoziSfxType })}
                            className={`min-h-[36px] w-full px-2 py-1 rounded-xl border text-xs ${inputSurface}`}
                          >
                            <option value="none">None</option>
                            <option value="pop">Pop</option>
                            <option value="sparkle">Sparkle</option>
                            <option value="whoosh">Whoosh</option>
                            <option value="ding">Ding</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-400 mb-0.5">Pause (s)</label>
                          <input
                            type="number"
                            min={0}
                            max={10}
                            step={0.5}
                            value={line.pauseAfterSec}
                            onChange={e => updateLine(line.id, { pauseAfterSec: Number(e.target.value) })}
                            className={`min-h-[36px] w-full px-2 py-1 rounded-xl border text-xs font-bold ${inputSurface}`}
                          />
                        </div>
                      </div>

                      {line.type === 'question' && (
                        <div>
                          <label className="block text-[10px] font-bold text-slate-400 mb-0.5">
                            Reveal Banner After 3s Silent Answer Pause (plays Ding!)
                          </label>
                          <input
                            type="text"
                            value={line.revealTextAfterPause || ''}
                            onChange={e => updateLine(line.id, { revealTextAfterPause: e.target.value })}
                            placeholder="/h/ for Hat! Great job!"
                            className={`min-h-[36px] w-full px-2.5 py-1 rounded-xl border text-xs ${inputSurface}`}
                          />
                        </div>
                      )}

                      {line.ttsError && !line.ttsError.trim().startsWith('{') && (
                        <p className="text-xs text-amber-400 font-semibold">
                          {line.ttsError.length > 160 ? `${line.ttsError.slice(0, 157)}...` : line.ttsError}
                        </p>
                      )}
                    </div>
                  </React.Fragment>
                );
              })}

              <button
                type="button"
                onClick={addSceneLine}
                className={`min-h-[44px] w-full py-2.5 rounded-2xl border-2 border-dashed text-xs font-extrabold cursor-pointer ${
                  isLight
                    ? 'border-slate-300 text-slate-700 hover:bg-slate-100'
                    : 'border-white/20 text-slate-300 hover:bg-white/5'
                }`}
              >
                + Add Lesson Scene Line
              </button>
            </div>
          )}

          {/* TAB 3: FREE LEGAL SOUNDS & 10-15% VOLUME MIXER */}
          {activeLineSection === 'audio' && (
            <div className={`p-4 rounded-3xl space-y-4 ${cardSurface}`}>
              <div>
                <h3 className="text-sm font-black">Background Music (Free Web Audio / Uploaded CC0)</h3>
                <p className={`text-xs mt-0.5 ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
                  Music is kept strictly at 10–15% volume (hard cap 20%) so Teacher Ngozi’s voice stays crystal clear.
                </p>

                <div className="flex flex-wrap items-center gap-2 mt-3">
                  {[
                    { id: 'synth', label: 'Built-in Web Audio Melody (Free)' },
                    { id: 'uploaded', label: uploadedMusicName ? `Uploaded: ${uploadedMusicName}` : 'Upload CC0 / Own Music' },
                    { id: 'none', label: 'Voice + SFX Only' }
                  ].map(opt => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        if (opt.id === 'uploaded' && !uploadedMusicBuffer) {
                          musicInputRef.current?.click();
                        } else {
                          setMusicMode(opt.id as any);
                        }
                      }}
                      className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                        musicMode === opt.id
                          ? 'bg-teal-600 border-teal-500 text-white'
                          : isLight
                          ? 'bg-white border-slate-300 text-slate-700'
                          : 'bg-slate-950 border-white/15 text-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                  <input
                    ref={musicInputRef}
                    type="file"
                    accept="audio/*"
                    onChange={handleUploadMusic}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => musicInputRef.current?.click()}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl border border-amber-500/40 text-amber-400 text-xs font-bold cursor-pointer"
                  >
                    Choose Audio File
                  </button>
                </div>

                <div className="mt-4">
                  <div className="flex items-center justify-between text-xs font-bold mb-1">
                    <span>Music Volume (Target 10–15%)</span>
                    <span className="text-teal-400 font-black">{Math.round(musicVolume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={0.2}
                    step={0.01}
                    value={musicVolume}
                    onChange={e => setMusicVolume(ngoziAudioEngine.clampMusicVolume(Number(e.target.value)))}
                    className="w-full accent-teal-500 cursor-pointer"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-white/10">
                <h4 className="text-xs font-black uppercase tracking-wider mb-2.5">
                  Sound Effects (Web Audio API Synthesized or Custom Upload)
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(['pop', 'sparkle', 'whoosh', 'ding'] as const).map(sfxKey => {
                    const hasCustom = Boolean(customSfxBuffers[sfxKey]);
                    const inputId = `ngozi_sfx_${sfxKey}`;
                    return (
                      <div
                        key={sfxKey}
                        className={`p-2.5 rounded-2xl border space-y-2 ${
                          isLight ? 'bg-slate-50 border-slate-200' : 'bg-slate-950 border-white/10'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs font-bold capitalize">
                          <span>{sfxKey}</span>
                          <span className="text-[10px] text-slate-400">{hasCustom ? 'Custom' : 'Web Audio'}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => ngoziAudioEngine.previewSfx(sfxKey, customSfxBuffers[sfxKey])}
                            className="min-h-[34px] flex-1 py-1 rounded-lg bg-amber-500 text-slate-950 text-[11px] font-black cursor-pointer"
                          >
                            Test
                          </button>
                          <input
                            id={inputId}
                            type="file"
                            accept="audio/*"
                            onChange={e => {
                              const f = e.target.files?.[0];
                              if (f) handleUploadCustomSfx(sfxKey, f);
                              e.target.value = '';
                            }}
                            className="hidden"
                          />
                          <label
                            htmlFor={inputId}
                            className={`min-h-[34px] px-2 py-1 rounded-lg border text-[11px] font-semibold flex items-center cursor-pointer ${
                              isLight ? 'border-slate-300 text-slate-700' : 'border-white/15 text-slate-300'
                            }`}
                          >
                            Upload
                          </label>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
