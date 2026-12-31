import { useState, useCallback, useMemo, useRef, useEffect } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { Sidebar } from './components/Sidebar';
import { Header } from './components/Header';
import { Dashboard } from './components/sections/Dashboard';
import { ProjectCreationModal } from './components/sections/ProjectCreationModal';
import { SettingsPanel } from './components/sections/SettingsPanel';
import { StoryStudio } from './components/sections/StoryStudio';
import { EpisodeStudio } from './components/sections/EpisodeStudio';
import { CharacterStudio } from './components/sections/CharacterStudio';
import { LocationStudio } from './components/sections/LocationStudio';
import { SceneStudio } from './components/sections/SceneStudio';
import { ImageStudio } from './components/sections/ImageStudio';
import { AnimationPrompts } from './components/sections/AnimationPrompts';
import { AudioPrompts } from './components/sections/AudioPrompts';
import { Gallery } from './components/sections/Gallery';
import { CreatorTools } from './components/sections/CreatorTools';
import { RenderStudio } from './components/sections/RenderStudio';
import { ReferenceMovieStudio } from './components/sections/ReferenceMovieStudio';
import { ProjectContext } from './lib/projectContext';
import { createProject, saveProject, deleteProject as dbDeleteProject, type ProjectData, type SaveStatus } from './lib/db';
import { blueprintToCharacters, blueprintToLocations, blueprintToEpisodes } from './lib/referenceStudio';
import { computeResumeStage } from './lib/resume';
import { signOutUser } from './lib/auth';
import { loadProviderChains, type ProviderChains } from './lib/providers';
import { compressStoredImage } from './lib/imageCompress';
import { EMPTY_CREATOR_TOOLS, DEFAULT_PACING } from './types';
import { setSeriesMemoryBlock } from './lib/aiGeneration';
import { buildSeriesMemory, seriesMemoryText } from './lib/studioFeatures';
import type { SectionId, ProjectConfig, ProductionStage, GeneratedStory, Character, Location, Scene, Episode, AnimationPrompt, AudioScriptItem, VoiceSettings, ImageSlot, CharacterVoiceAssignment, ReferenceState, CreatorToolsState, ReferenceTranscript, ReferenceAnalysis, ReferenceBlueprint, ReferenceStyle } from './types';

const PRODUCTION_STAGES: { id: SectionId; label: string }[] = [
  { id: 'story', label: 'Story' },
  { id: 'episodes', label: 'Episodes' },
  { id: 'characters', label: 'Characters' },
  { id: 'locations', label: 'Locations' },
  { id: 'scenes', label: 'Scenes' },
  { id: 'image', label: 'Image' },
  { id: 'animation', label: 'Animation' },
  { id: 'audio', label: 'Audio' },
];

const DEFAULT_VOICE: VoiceSettings = {
  gender: 'female',
  age: 'young-adult',
  language: 'English',
  accent: 'American',
  voice: 'Luna — warm, measured',
  speed: 1.0,
  pitch: 1.0,
  volume: 80,
  emotion: 'calm',
  narrationStyle: 'cinematic-narrator',
  pauseLength: 'medium',
  emphasis: 'natural',
  audioFormat: 'mp3',
};

interface AppProps {
  userEmail: string;
}

function emptyProjectData(config: ProjectConfig): ProjectData {
  return {
    config,
    story: null,
    storyApproved: false,
    episodes: [],
    characters: [],
    locations: [],
    scenes: [],
    imagePrompts: {},
    imageHistory: [],
    animationPrompts: [],
    audioScripts: [],
    voiceSettings: DEFAULT_VOICE,
    characterVoices: [],
    approvals: {},
    reference: null,
    creatorTools: EMPTY_CREATOR_TOOLS,
  };
}

function App({ userEmail }: AppProps) {
  const [activeSection, setActiveSection] = useState<SectionId>('dashboard');
  const [project, setProject] = useState<ProjectConfig | null>(null);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showComplete, setShowComplete] = useState(false);

  // Project content state — survives navigation
  const [story, setStoryState] = useState<GeneratedStory | null>(null);
  const [storyApproved, setStoryApproved] = useState(false);
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [characters, setCharacters] = useState<Character[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [scenes, setScenes] = useState<Scene[]>([]);
  const [imagePrompts, setImagePrompts] = useState<Record<string, string>>({});
  const [imageHistory, setImageHistory] = useState<{ id: string; prompt: string; aspectRatio: string; timestamp: string; imageData?: string; imageMimeType?: string; providerId?: string; model?: string }[]>([]);
  const [animationPrompts, setAnimationPrompts] = useState<AnimationPrompt[]>([]);
  const [audioScripts, setAudioScripts] = useState<AudioScriptItem[]>([]);
  const [voiceSettings, setVoiceSettingsState] = useState<VoiceSettings>(DEFAULT_VOICE);
  const [characterVoices, setCharacterVoices] = useState<CharacterVoiceAssignment[]>([]);
  const [approvals, setApprovals] = useState<Record<string, boolean>>({});
  const [lastStage, setLastStage] = useState<string | null>(null);
  const [reference, setReferenceState] = useState<ReferenceState | null>(null);
  const [creatorTools, setCreatorToolsState] = useState<CreatorToolsState>(EMPTY_CREATOR_TOOLS);
  const [providersState, setProvidersState] = useState<ProviderChains | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saveRetry, setSaveRetry] = useState(0);
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const saveSeqRef = useRef(0);
  const creatingRef = useRef(false);

  useEffect(() => { loadProviderChains().then(setProvidersState).catch(() => {}); }, []);
  // Series memory auto-injection: keep generation prompts bound to approved continuity.
  useEffect(() => {
    const mem = creatorTools.seriesMemory ?? (story ? buildSeriesMemory(story, characters, episodes, locations) : null);
    setSeriesMemoryBlock(mem ? seriesMemoryText(mem) : '');
  }, [creatorTools.seriesMemory, story, characters, episodes, locations]);

  const stageStatuses = useMemo(() => {
    const map: Record<string, 'pending' | 'in-progress' | 'completed'> = {};
    PRODUCTION_STAGES.forEach((s) => {
      if (approvals[s.id]) map[s.id] = 'completed';
      else if (activeSection === s.id) map[s.id] = 'in-progress';
      else map[s.id] = 'pending';
    });
    return map;
  }, [approvals, activeSection]);

  const stages: ProductionStage[] = PRODUCTION_STAGES
    .filter((s) => !(project?.format === 'recap' && s.id === 'episodes'))
    .map((s) => ({ ...s, status: stageStatuses[s.id] }));

  const isRecap = project?.format === 'recap';

  const requiredStages = useMemo(() => {
    return PRODUCTION_STAGES.filter((s) => !(isRecap && s.id === 'episodes'));
  }, [isRecap]);

  const allComplete = useMemo(() => {
    return project !== null && requiredStages.every((s) => approvals[s.id]);
  }, [project, approvals, requiredStages]);

  const resetAllRef = useRef<() => void>(() => {});

  const dismissComplete = useCallback(() => {
    try { localStorage.setItem(`complete-popup-shown:${projectId ?? project?.title ?? ''}`, '1'); } catch { /* ignore */ }
    setShowComplete(false);
  }, [projectId, project?.title]);

  const handleNavigate = useCallback((section: SectionId) => {
    setActiveSection(section); // completion popup shows once on completion, never on navigation
  }, [allComplete]);

  // Remember the production stage the user last worked in so Continue reopens it
  useEffect(() => {
    if (project && PRODUCTION_STAGES.some((s) => s.id === activeSection)) setLastStage(activeSection);
  }, [activeSection, project]);

  const handleCreateProject = async (config: ProjectConfig) => {
    if (creatingRef.current) return;
    creatingRef.current = true;
    try {
      const saved = await createProject(emptyProjectData(config));
      setProjectId(saved.id);
      setProject(config);
      setStoryState(null);
      setStoryApproved(false);
      setEpisodes([]);
      setCharacters([]);
      setLocations([]);
      setScenes([]);
      setImagePrompts({});
      setImageHistory([]);
      setAnimationPrompts([]);
      setAudioScripts([]);
      setVoiceSettingsState(DEFAULT_VOICE);
      setCharacterVoices([]);
      setApprovals({});
      setLastStage('story');
      setReferenceState(null);
      setCreatorToolsState(EMPTY_CREATOR_TOOLS);
      setShowComplete(false);
      setSaveStatus('saved');
      setSaveError(null);
      setShowCreateModal(false);
      setActiveSection(config.format ? 'story' : 'story');
    } finally {
      creatingRef.current = false;
    }
  };

  const handleCreateReferenceProject = async (config: ProjectConfig, refState: ReferenceState, derivedStory: GeneratedStory) => {
    if (creatingRef.current) return;
    creatingRef.current = true;
    try {
      const bp = refState.blueprint;
      const seededEpisodes = bp ? blueprintToEpisodes(bp) : [];
      const seededCharacters = bp ? blueprintToCharacters(bp) : [];
      const seededLocations = bp ? blueprintToLocations(bp, refState.analysis) : [];

      const payload: ProjectData = {
        ...emptyProjectData(config),
        reference: refState,
        story: derivedStory,
        storyApproved: true,
        approvals: { story: true },
        episodes: seededEpisodes,
        characters: seededCharacters,
        locations: seededLocations,
      };
      const saved = await createProject(payload);
      setProjectId(saved.id);
      setProject(config);
      setStoryState(derivedStory);
      setStoryApproved(true);
      setEpisodes(seededEpisodes);
      setCharacters(seededCharacters);
      setLocations(seededLocations);
      setScenes([]);
      setImagePrompts({});
      setImageHistory([]);
      setAnimationPrompts([]);
      setAudioScripts([]);
      setVoiceSettingsState(DEFAULT_VOICE);
      setCharacterVoices([]);
      setApprovals({ story: true });
      setLastStage('story');
      setReferenceState(refState);
      setShowComplete(false);
      setSaveStatus('saved');
      setSaveError(null);
      setActiveSection('story');
    } finally {
      creatingRef.current = false;
    }
  };

  const handleSignOut = useCallback(async () => {
    await signOutUser();
  }, []);

  const goBack = useCallback(() => {
    const idx = stages.findIndex((s) => s.id === activeSection);
    if (idx > 0) {
      setActiveSection(stages[idx - 1].id);
    } else {
      setActiveSection('dashboard');
    }
  }, [activeSection, stages]);

  const approveStage = useCallback((stage: string) => {
    setApprovals((prev) => ({ ...prev, [stage]: true }));
    // Move to next stage
    const idx = stages.findIndex((s) => s.id === stage);
    if (idx >= 0 && idx < stages.length - 1) {
      setActiveSection(stages[idx + 1].id);
    } else if (idx === stages.length - 1) {
      // Last stage approved
      const allDone = requiredStages.every((s) => s.id === stage || approvals[s.id] || stage === s.id);
      if (allDone && !localStorage.getItem(`complete-popup-shown:${projectId ?? project?.title ?? ''}`)) setShowComplete(true);
      else setActiveSection('gallery');
    }
  }, [stages, approvals, requiredStages]);

  const openProject = useCallback((id: string, data: ProjectData) => {
    setProjectId(id);
    setProject(data.config);
    setStoryState(data.story);
    setStoryApproved(data.storyApproved);
    setEpisodes(data.episodes);
    setCharacters(data.characters);
    setLocations(data.locations);
    setScenes(data.scenes);
    setImagePrompts(data.imagePrompts);
    setImageHistory(data.imageHistory);
    setAnimationPrompts(data.animationPrompts);
    setAudioScripts(data.audioScripts);
    setVoiceSettingsState(data.voiceSettings);
    setCharacterVoices(data.characterVoices);
    setApprovals(data.approvals);
    setReferenceState(data.reference ?? null);
    // Normalise so projects saved before pacing/motionStyle existed get defaults.
    setCreatorToolsState({
      ...EMPTY_CREATOR_TOOLS, ...data.creatorTools,
      pacing: { ...DEFAULT_PACING, ...data.creatorTools?.pacing },
    });
    setShowComplete(false);
    // Continue = resume the exact stage where the user last stopped
    const resume = computeResumeStage(data.config.format, data.approvals, data.lastStage);
    setActiveSection(resume.stage);
  }, []);

  const handleDeleteProject = useCallback(async (id: string) => {
    await dbDeleteProject(id);
    if (projectId === id) resetAllRef.current();
  }, [projectId]);

  const setStory = useCallback((s: GeneratedStory) => setStoryState(s), []);
  const updateProjectConfig = useCallback((patch: Partial<ProjectConfig>) => {
    setProject((prev) => (prev ? { ...prev, ...patch } : prev));
  }, []);
  const approveStory = useCallback(() => {
    setStoryApproved(true);
    setApprovals((prev) => ({ ...prev, story: true }));
    setActiveSection(isRecap ? 'characters' : 'episodes');
  }, [isRecap]);

  const updateEpisode = useCallback((id: string, patch: Partial<Episode>) => {
    setEpisodes((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  }, []);
  const updateCharacter = useCallback((id: string, patch: Partial<Character>) => {
    setCharacters((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  }, []);
  const updateLocation = useCallback((id: string, patch: Partial<Location>) => {
    setLocations((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  }, []);
  const updateScene = useCallback((id: string, patch: Partial<Scene>) => {
    setScenes((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  }, []);
  const setImagePrompt = useCallback((sceneId: string, prompt: string) => {
    setImagePrompts((prev) => ({ ...prev, [sceneId]: prompt }));
  }, []);
  const addImageHistory = useCallback((entry: { prompt: string; aspectRatio: string; imageData?: string; imageMimeType?: string; providerId?: string; model?: string }) => {
    const id = `img-${Date.now()}`;
    const timestamp = new Date().toISOString();
    setImageHistory((prev) => [{ id, ...entry, timestamp }, ...prev]);
    if (entry.imageData) {
      // Compress for persistence — the full-size version stays in this session
      void compressStoredImage(entry.imageData, entry.imageMimeType).then(({ imageData: compressed, mimeType }) => {
        setImageHistory((prev) => prev.map((img) => (img.id === id ? { ...img, imageData: compressed, imageMimeType: mimeType } : img)));
      });
    }
  }, []);
  const removeImageHistory = useCallback((id: string) => {
    setImageHistory((prev) => prev.filter((img) => img.id !== id));
  }, []);
  const updateAnimationPrompt = useCallback((id: string, patch: Partial<AnimationPrompt>) => {
    setAnimationPrompts((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)));
  }, []);
  const updateAudioScript = useCallback((id: string, patch: Partial<AudioScriptItem>) => {
    setAudioScripts((prev) => prev.map((a) => (a.id === id ? { ...a, ...patch } : a)));
  }, []);
  const setVoiceSettings = useCallback((v: Partial<VoiceSettings>) => {
    setVoiceSettingsState((prev) => ({ ...prev, ...v }));
  }, []);
  const attachImage = useCallback((kind: 'character' | 'location' | 'scene', id: string, slot: ImageSlot) => {
    if (kind === 'character') setCharacters((prev) => prev.map((c) => (c.id === id ? { ...c, imageSlot: slot } : c)));
    if (kind === 'location') setLocations((prev) => prev.map((l) => (l.id === id ? { ...l, imageSlot: slot } : l)));
    if (kind === 'scene') setScenes((prev) => prev.map((s) => (s.id === id ? { ...s, imageSlot: slot } : s)));
    const historyId = `img-${Date.now()}`;
    setImageHistory((prev) => [{ id: historyId, prompt: slot.prompt, aspectRatio: project?.aspectRatio ?? '16:9', timestamp: slot.queuedAt, imageData: slot.imageData, imageMimeType: slot.imageMimeType, providerId: slot.providerId, model: slot.model }, ...prev]);
    if (slot.imageData) {
      // Compress for persistence — the full-size version stays in this session
      void compressStoredImage(slot.imageData, slot.imageMimeType).then(({ imageData: compressed, mimeType }) => {
        if (compressed === slot.imageData) return;
        if (kind === 'character') setCharacters((prev) => prev.map((c) => (c.id === id ? { ...c, imageSlot: { ...c.imageSlot, imageData: compressed, imageMimeType: mimeType } } : c)));
        if (kind === 'location') setLocations((prev) => prev.map((l) => (l.id === id ? { ...l, imageSlot: { ...l.imageSlot, imageData: compressed, imageMimeType: mimeType } } : l)));
        if (kind === 'scene') setScenes((prev) => prev.map((s) => (s.id === id ? { ...s, imageSlot: { ...s.imageSlot, imageData: compressed, imageMimeType: mimeType } } : s)));
        setImageHistory((prev) => prev.map((img) => (img.id === historyId ? { ...img, imageData: compressed, imageMimeType: mimeType } : img)));
      });
    }
  }, [project]);

  const resetAll = useCallback(() => {
    setProjectId(null);
    setProject(null);
    setStoryState(null);
    setStoryApproved(false);
    setEpisodes([]);
    setCharacters([]);
    setLocations([]);
    setScenes([]);
    setImagePrompts({});
    setImageHistory([]);
    setAnimationPrompts([]);
    setAudioScripts([]);
    setCharacterVoices([]);
    setApprovals({});
    setLastStage(null);
    setReferenceState(null);
    setCreatorToolsState(EMPTY_CREATOR_TOOLS);
    setShowComplete(false);
    setActiveSection('dashboard');
  }, []);
  resetAllRef.current = resetAll;

  const startNewReferenceProject = useCallback(() => {
    resetAll();
    setActiveSection('reference');
  }, [resetAll]);

  const retrySave = useCallback(() => setSaveRetry((n) => n + 1), []);

  const queueSave = useCallback((id: string, data: ProjectData) => {
    const t = setTimeout(() => {
      const seq = ++saveSeqRef.current;
      setSaveStatus('saving');
      saveQueueRef.current = saveQueueRef.current
        .then(() => saveProject(id, data))
        .then(
          () => {
            if (seq !== saveSeqRef.current) return;
            setSaveStatus('saved');
            setSaveError((prev) => (prev && prev.startsWith('Some rendered') ? prev : null));
          },
          (e: unknown) => {
            if (seq !== saveSeqRef.current) return;
            setSaveStatus('error');
            setSaveError(e instanceof Error ? e.message : 'Unknown error');
          },
        );
    }, 800);
    return () => clearTimeout(t);
  }, []);

  // Auto-save the active project to the database, one save at a time, newest
  // state wins. Rendered images/audio are embedded as base64 text; when the
  // payload exceeds what one save request can carry, media is dropped from the
  // saved copy (the session keeps everything) so the rest still persists.
  useEffect(() => {
    if (!projectId || !project) return;
    const MAX_SAVE_BYTES = 6_000_000;
    const heavy = (v: string | undefined | null) => (v ? v.length > 200_000 : false);
    const buildPayload = (withMedia: boolean): ProjectData => ({
      config: project, story, storyApproved,
      episodes, characters: withMedia ? characters : characters.map((c) => (heavy(c.imageSlot?.imageData) ? { ...c, imageSlot: { ...c.imageSlot, imageData: undefined } } : c)),
      locations: withMedia ? locations : locations.map((l) => (heavy(l.imageSlot?.imageData) ? { ...l, imageSlot: { ...l.imageSlot, imageData: undefined } } : l)),
      scenes: withMedia ? scenes : scenes.map((s) => (heavy(s.imageSlot?.imageData) ? { ...s, imageSlot: { ...s.imageSlot, imageData: undefined } } : s)),
      imagePrompts,
      imageHistory: withMedia ? imageHistory : imageHistory.map((h) => (heavy(h.imageData) ? { ...h, imageData: undefined } : h)),
      animationPrompts,
      audioScripts: withMedia ? audioScripts : audioScripts.map((a) => (heavy(a.audioData) ? { ...a, audioData: undefined, audioMimeType: undefined } : a)),
      voiceSettings, characterVoices, approvals, reference, lastStage, creatorTools,
    });
    const full = buildPayload(true);
    const light = buildPayload(false);
    const fullSize = JSON.stringify(full).length;
    if (fullSize <= MAX_SAVE_BYTES) {
      queueSave(projectId, full);
      return;
    }
    if (JSON.stringify(light).length > MAX_SAVE_BYTES) {
      setSaveStatus('error');
      setSaveError('This project is too large to save (too many embedded images/audio). Export your work, then start a new project or remove some rendered media.');
      return;
    }
    setSaveError('Some rendered images/audio were too large to save and were left out of this save. They remain available in this session.');
    queueSave(projectId, light);
  }, [projectId, project, story, storyApproved, episodes, characters, locations, scenes,
    imagePrompts, imageHistory, animationPrompts, audioScripts, voiceSettings, characterVoices, approvals, reference, lastStage, creatorTools, saveRetry, queueSave]);

  const ctxValue = useMemo(() => ({
    project, projectId, story, storyApproved,
    episodes, characters, locations, scenes,
    imagePrompts, imageHistory, animationPrompts, audioScripts, voiceSettings, characterVoices, approvals, reference, creatorTools,
    providersState, setProvidersState,
    setStory, approveStory,
    setEpisodes, updateEpisode,
    setCharacters, updateCharacter,
    setLocations, updateLocation,
    setScenes, updateScene,
    setImagePrompt, addImageHistory, removeImageHistory,
    setAnimationPrompts, updateAnimationPrompt,
    setAudioScripts, updateAudioScript,
    setVoiceSettings, setCharacterVoices,
    approveStage, resetAll, attachImage, openProject, deleteProject: handleDeleteProject,
    setReference: setReferenceState,
    setReferenceTranscript: (t: ReferenceTranscript | null) => setReferenceState((prev) => ({ transcript: t, transcriptApproved: false, style: prev?.style ?? null, analysis: null, analysisApproved: false, blueprint: null, blueprintApproved: false })),
    setReferenceStyle: (style: ReferenceStyle | null) => setReferenceState((prev) => prev ? { ...prev, style, analysis: null, analysisApproved: false, blueprint: null, blueprintApproved: false } : { transcript: null, transcriptApproved: false, style, analysis: null, analysisApproved: false, blueprint: null, blueprintApproved: false }),
    setReferenceAnalysis: (a: ReferenceAnalysis | null) => setReferenceState((prev) => prev ? { ...prev, analysis: a, analysisApproved: false, blueprint: null, blueprintApproved: false } : null),
    setReferenceBlueprint: (b: ReferenceBlueprint | null) => setReferenceState((prev) => prev ? { ...prev, blueprint: b, blueprintApproved: false } : null),
    setReferenceApproval: (key: 'transcriptApproved' | 'analysisApproved' | 'blueprintApproved', value: boolean) => setReferenceState((prev) => prev ? { ...prev, [key]: value } : null),
    setCreatorTools: (patch: Partial<CreatorToolsState>) => setCreatorToolsState((prev) => ({ ...prev, ...patch })),
    updateProjectConfig,
    createReferenceProject: handleCreateReferenceProject,
    startNewReferenceProject,
  }), [
    project, projectId, story, storyApproved, episodes, characters, locations, scenes,
    imagePrompts, imageHistory, animationPrompts, audioScripts, voiceSettings, characterVoices, approvals, reference, creatorTools,
    providersState, setProvidersState,
    setStory, approveStory, setEpisodes, updateEpisode, setCharacters, updateCharacter,
    setLocations, updateLocation, setScenes, updateScene, setImagePrompt, addImageHistory, removeImageHistory,
    setAnimationPrompts, updateAnimationPrompt, setAudioScripts, updateAudioScript,
    setVoiceSettings, setCharacterVoices, approveStage, resetAll, attachImage,
    openProject, handleDeleteProject, reference, creatorTools, updateProjectConfig, handleCreateReferenceProject,
    startNewReferenceProject,
  ]);

  const renderSection = () => {
    const createProps = { onCreateProject: () => setShowCreateModal(true), goDashboard: () => setActiveSection('dashboard') };
    switch (activeSection) {
      case 'dashboard':
        return <Dashboard onNavigate={handleNavigate} onCreateProject={() => setShowCreateModal(true)} />;
      case 'reference':
        return <ReferenceMovieStudio onNavigate={handleNavigate} onBack={() => setActiveSection('dashboard')} onProceed={() => setActiveSection('story')} />;
      case 'story':
        return <StoryStudio stages={stages} onNavigate={handleNavigate} onBack={() => setActiveSection('dashboard')} onApprove={() => approveStory()} {...createProps} />;
      case 'episodes':
        return isRecap
          ? <Dashboard onNavigate={handleNavigate} onCreateProject={() => setShowCreateModal(true)} />
          : <EpisodeStudio stages={stages} onNavigate={handleNavigate} onBack={goBack} onApprove={() => approveStage('episodes')} {...createProps} />;
      case 'characters':
        return <CharacterStudio stages={stages} onNavigate={handleNavigate} onBack={goBack} onApprove={() => approveStage('characters')} {...createProps} />;
      case 'locations':
        return <LocationStudio stages={stages} onNavigate={handleNavigate} onBack={goBack} onApprove={() => approveStage('locations')} {...createProps} />;
      case 'scenes':
        return <SceneStudio stages={stages} onNavigate={handleNavigate} onBack={goBack} onApprove={() => approveStage('scenes')} {...createProps} />;
      case 'image':
        return <ImageStudio stages={stages} onNavigate={handleNavigate} onBack={goBack} onApprove={() => approveStage('image')} {...createProps} />;
      case 'animation':
        return <AnimationPrompts stages={stages} onNavigate={handleNavigate} onBack={goBack} onApprove={() => approveStage('animation')} {...createProps} />;
      case 'audio':
        return <AudioPrompts stages={stages} onNavigate={handleNavigate} onBack={goBack} onApprove={() => approveStage('audio')} {...createProps} />;
      case 'gallery':
        return <Gallery />;
      case 'render':
        return <RenderStudio onNavigate={handleNavigate} onCreateProject={() => setShowCreateModal(true)} goDashboard={() => setActiveSection('dashboard')} />;
      case 'tools':
        return <CreatorTools onNavigate={handleNavigate} onCreateProject={() => setShowCreateModal(true)} goDashboard={() => setActiveSection('dashboard')} />;
      default:
        return <Dashboard onNavigate={handleNavigate} onCreateProject={() => setShowCreateModal(true)} />;
    }
  };

  return (
    <ProjectContext.Provider value={ctxValue}>
      <div className="flex h-screen bg-app-bg text-white overflow-hidden">
        <Sidebar
          active={activeSection}
          onNavigate={handleNavigate}
          onOpenSettings={() => setShowSettings(true)}
          format={project?.format ?? null}
        />

        <div className="flex flex-col flex-1 min-w-0">
          <Header
            projectTitle={project?.title ?? null}
            onCreateProject={() => setShowCreateModal(true)}
            onSearch={() => {}}
            saveStatus={projectId ? saveStatus : null}
            saveError={saveError}
            onRetrySave={retrySave}
            userEmail={userEmail}
            onSignOut={handleSignOut}
          />

          <main className="flex-1 overflow-y-auto">
            {renderSection()}
          </main>
        </div>

        <ProjectCreationModal
          open={showCreateModal}
          onClose={() => setShowCreateModal(false)}
          onCreate={handleCreateProject}
        />

        <SettingsPanel
          open={showSettings}
          onClose={() => setShowSettings(false)}
        />

        {/* Completion ribbon */}
        {allComplete && showComplete && project && (
          <div className="fixed inset-0 z-[200] bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in" onClick={dismissComplete}>
            <div className="bg-app-card border-2 border-success/40 rounded-3xl p-8 md:p-12 max-w-lg w-full text-center shadow-3xl animate-scale-in" onClick={(e) => e.stopPropagation()}>
              <div className="w-20 h-20 rounded-full bg-success/10 border-2 border-success/30 flex items-center justify-center mx-auto mb-6">
                <CheckCircle2 size={40} className="text-success" />
              </div>
              <div className="text-xs font-black text-success tracking-[0.3em] uppercase mb-2">Production Complete</div>
              <h2 className="text-2xl md:text-4xl font-black text-white tracking-tight mb-4">{project.title}</h2>
              <p className="text-sm text-secondary mb-6">All required stages have been approved. Your production is ready.</p>
              <div className="flex gap-3 justify-center">
                <button onClick={() => { dismissComplete(); setActiveSection('gallery'); }} className="px-5 py-2.5 rounded-xl text-sm font-black bg-primary text-primary-foreground hover:shadow-glow transition-all">
                  View Gallery
                </button>
                <button onClick={dismissComplete} className="px-5 py-2.5 rounded-xl text-sm font-bold text-white/60 hover:text-white hover:bg-white/5 transition-all">
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </ProjectContext.Provider>
  );
}

export default App;
