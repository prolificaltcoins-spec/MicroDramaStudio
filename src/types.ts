export type SectionId =
  | 'dashboard'
  | 'reference'
  | 'story'
  | 'episodes'
  | 'characters'
  | 'locations'
  | 'scenes'
  | 'image'
  | 'animation'
  | 'audio'
  | 'gallery'
  | 'render'
  | 'tools';

export type ReferenceStyle = 'recap' | 'dialogue';
export type ProductionMode = 'faithful' | 'original';

export interface ReferenceTranscript {
  source: 'youtube' | 'paste';
  youtubeUrl?: string;
  videoId?: string;
  content: string;
  extractedAt?: string;
  metadata?: {
    title?: string;
    author?: string;
    lengthText?: string;
  };
}

export interface ReferenceAnalysis {
  premise: string;
  plotProgression: string;
  majorTurningPoints: string[];
  characters: { name: string; motivation: string; relationships: string }[];
  conflicts: string;
  emotionalProgression: string;
  genre: string;
  storytellingTechniques: string[];
  episodeDevelopments: string[];
  cliffhangers: string[];
  settings: string[];
  themes: string[];
  atmosphere: string;
  aiInterpretations: string;
  generatedAt: string;
}

export interface ReferenceBlueprint {
  title: string;
  premise: string;
  storyline: string;
  plotProgression: string;
  characters: { name: string; role: string; personality: string; relationships: string }[];
  conflicts: string;
  twists: string;
  emotionalArcs: string;
  locations: string[];
  worldBuilding: string;
  episodeBreakdown: { number: number; title: string; synopsis: string }[];
  visualDirection: string;
  generatedAt: string;
}

export interface ReferenceState {
  transcript: ReferenceTranscript | null;
  transcriptApproved: boolean;
  style: ReferenceStyle | null;
  productionMode: ProductionMode | null;
  analysis: ReferenceAnalysis | null;
  analysisApproved: boolean;
  blueprint: ReferenceBlueprint | null;
  blueprintApproved: boolean;
}

export type StoryFormat = 'recap' | 'dialogue';
export type AspectRatio = '16:9' | '9:16' | '1:1' | '21:9' | '4:5';

export interface ProjectConfig {
  title: string;
  format: StoryFormat;
  genres: string[];
  subgenres: string[];
  aspectRatio: AspectRatio;
  episodes: number;
  durationPerEpisode: number;
  scenesPerEpisode?: number;
  premise: string;
  hook?: string;
  isReference?: boolean;
  productionMode?: ProductionMode;
  createdAt: string;
}

export interface GeneratedStory {
  title: string;
  hook: string;
  logline: string;
  setting: string;
  protagonist: string;
  antagonist: string;
  actOne: string;
  actTwo: string;
  actThree: string;
  conflict: string;
  twist: string;
  resolution: string;
  fullStory: string;
  version: number;
}

export interface ImageSlot {
  prompt: string;
  queuedAt: string;
  imageData?: string; // base64 encoded image data
  imageMimeType?: string;
  providerId?: string;
  model?: string;
  error?: string;
  warning?: string;
}

export interface Character {
  id: string;
  name: string;
  role: string;
  age: string;
  description: string;
  personality: string;
  appearance: string;
  background: string;
  relationships: string;
  voiceStyle: string;
  voicePrompt: string;
  imageSlot?: ImageSlot;
}

export interface Location {
  id: string;
  name: string;
  type: string;
  description: string;
  purpose: string;
  atmosphere: string;
  architecture: string;
  visualDetails: string;
  storyRelevance: string;
  relevantStoryScenes: string[];
  mood: string;
  timeOfDay: string;
  imageSlot?: ImageSlot;
}

export interface Scene {
  id: string;
  episodeNumber: number;
  sceneNumber: number;
  title: string;
  purpose: string;
  locationId: string;
  characterIds: string[];
  action: string;
  mood: string;
  visualDescription: string;
  cameraAngle: string;
  duration: string;
  status: 'draft' | 'review' | 'approved';
  imageSlot?: ImageSlot;
}

export interface Episode {
  id: string;
  number: number;
  title: string;
  synopsis: string;
  developments: string[];
  scenePlan: string[];
  sceneCount: number;
  status: 'draft' | 'in-progress' | 'completed';
}

export interface AnimationPrompt {
  id: string;
  sceneId: string;
  sceneRef: string;
  motionType: string;
  cameraMovement: string;
  subjectMovement: string;
  environmentalMovement: string;
  lightingBehaviour: string;
  continuity: string;
  duration: string;
  prompt: string;
  status: 'draft' | 'ready';
}

export type VoiceGender = 'male' | 'female' | 'neutral';
export type VoiceAge = 'child' | 'young-adult' | 'middle-aged' | 'elderly';
export type VoiceEmotion =
  | 'calm' | 'sad' | 'happy' | 'angry' | 'fearful'
  | 'excited' | 'romantic' | 'suspenseful' | 'authoritative'
  | 'whispering' | 'dramatic';
export type NarrationStyle =
  | 'cinematic-narrator' | 'documentary' | 'storytelling' | 'conversational' | 'dramatic' | 'intense';
export type AudioFormat = 'mp3' | 'wav' | 'ogg' | 'flac';

export interface VoiceSettings {
  gender: VoiceGender;
  age: VoiceAge;
  language: string;
  accent: string;
  voice: string;
  speed: number;
  pitch: number;
  volume: number;
  emotion: VoiceEmotion;
  narrationStyle: NarrationStyle;
  pauseLength: 'short' | 'medium' | 'long';
  emphasis: 'subtle' | 'natural' | 'strong';
  audioFormat: AudioFormat;
}

export interface CharacterVoiceAssignment {
  characterId: string;
  characterName: string;
  gender: VoiceGender;
  age: VoiceAge;
  voice: string;
  emotion: VoiceEmotion;
  speed: number;
}

export interface AudioScriptItem {
  id: string;
  episodeNumber?: number;
  sceneLabel: string;
  characterRef?: string;
  characterName?: string;
  text: string;
  status: 'draft' | 'ready' | 'rendered';
  audioData?: string; // base64 encoded audio data
  audioMimeType?: string;
  audioProviderId?: string;
  audioModel?: string;
  audioError?: string;
}

export interface GenerationHistoryItem {
  id: string;
  prompt: string;
  aspectRatio: AspectRatio;
  camera: string;
  lens: string;
  focal: number;
  aperture: string;
  timestamp: string;
  imageUrl?: string;
}

export interface CameraSettings {
  camera: string;
  lens: string;
  focal: number;
  aperture: string;
}

export interface ProductionStage {
  id: SectionId;
  label: string;
  status: 'pending' | 'in-progress' | 'completed';
}

// ---------- Creator Tools (approved additive features) ----------
export interface ShotRow {
  sceneId: string; episodeNumber: number; sceneNumber: number; title: string;
  durationSeconds: number; action: string; camera: string; location: string;
  characters: string[]; wardrobe: string; dialogueLines: number; hasImage: boolean; hasAnimationPrompt: boolean; prompt: string;
}
export interface HookCandidate { id: string; text: string; angle: string; score: number; reasons: string[]; }
export type CaptionPresetId = 'bold-center' | 'karaoke-bottom' | 'minimal-safe' | 'recap-narrator';
export interface VoiceCastEntry {
  id: string; characterName: string; voice: string; gender: VoiceGender; age: VoiceAge;
  emotion: VoiceEmotion; speed: number; voiceStyle: string; savedAt: string;
}
export interface SeriesMemory {
  characters: { name: string; role: string; relationships: string }[];
  timeline: { episode: number; title: string; synopsis: string }[];
  locations: string[]; updatedAt: string;
}
export interface CoverDraft { episodeNumber: number; coverText: string; caption: string; hashtags: string[]; }
/** Camera-motion style for stills-to-video assembly/export, stored per project. */
export type MotionStyleId = 'zoom' | 'pan' | 'parallax' | 'cinematic';
/** Episode pacing target: global voice speed + desired episode length. */
export interface PacingSettings {
  voiceSpeed: number; // 0.75–1.5
  targetDurationSeconds: number;
}
export const DEFAULT_PACING: PacingSettings = { voiceSpeed: 1, targetDurationSeconds: 90 };
export interface CreatorToolsState {
  hookCandidates: HookCandidate[];
  selectedHook?: string;
  captionPreset: CaptionPresetId;
  coverDrafts: CoverDraft[];
  seriesMemory: SeriesMemory | null;
  // Optional so projects saved before these fields existed still load;
  // App normalises them to the defaults on open. Stored inside the existing
  // project JSON (data.creatorTools) — no DB schema change.
  pacing?: PacingSettings;
  motionStyle?: MotionStyleId;
}
export const EMPTY_CREATOR_TOOLS: CreatorToolsState = {
  hookCandidates: [], captionPreset: 'bold-center', coverDrafts: [], seriesMemory: null,
  pacing: { ...DEFAULT_PACING }, motionStyle: 'cinematic',
};
