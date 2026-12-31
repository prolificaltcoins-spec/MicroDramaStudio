import { createContext, useContext } from 'react';
import type {
  ProjectConfig, GeneratedStory, Character, Location, Scene, Episode,
  AnimationPrompt, AudioScriptItem, VoiceSettings, ImageSlot, CharacterVoiceAssignment,
  ReferenceState, CreatorToolsState, ReferenceTranscript, ReferenceAnalysis, ReferenceBlueprint, ReferenceStyle,
} from '../types';
import type { ProjectData } from './db';
import type { ProviderChains } from './providers';

export interface ProjectState {
  project: ProjectConfig | null;
  projectId: string | null;
  story: GeneratedStory | null;
  storyApproved: boolean;
  episodes: Episode[];
  characters: Character[];
  locations: Location[];
  scenes: Scene[];
  imagePrompts: Record<string, string>;
  imageHistory: { id: string; prompt: string; aspectRatio: string; timestamp: string; imageData?: string; imageMimeType?: string; providerId?: string; model?: string }[];
  animationPrompts: AnimationPrompt[];
  audioScripts: AudioScriptItem[];
  voiceSettings: VoiceSettings;
  characterVoices: CharacterVoiceAssignment[];
  approvals: Record<string, boolean>;
  providersState: ProviderChains | null;
  reference: ReferenceState | null;
  creatorTools: CreatorToolsState;
}

export interface ProjectActions {
  setStory: (s: GeneratedStory) => void;
  approveStory: () => void;
  setEpisodes: (eps: Episode[]) => void;
  updateEpisode: (id: string, patch: Partial<Episode>) => void;
  setCharacters: (c: Character[]) => void;
  updateCharacter: (id: string, patch: Partial<Character>) => void;
  setLocations: (l: Location[]) => void;
  updateLocation: (id: string, patch: Partial<Location>) => void;
  setScenes: (s: Scene[]) => void;
  updateScene: (id: string, patch: Partial<Scene>) => void;
  setImagePrompt: (sceneId: string, prompt: string) => void;
  addImageHistory: (entry: { prompt: string; aspectRatio: string; imageData?: string; imageMimeType?: string; providerId?: string; model?: string }) => void;
  removeImageHistory: (id: string) => void;
  setAnimationPrompts: (a: AnimationPrompt[]) => void;
  updateAnimationPrompt: (id: string, patch: Partial<AnimationPrompt>) => void;
  setAudioScripts: (a: AudioScriptItem[]) => void;
  updateAudioScript: (id: string, patch: Partial<AudioScriptItem>) => void;
  setVoiceSettings: (v: Partial<VoiceSettings>) => void;
  setCharacterVoices: (v: CharacterVoiceAssignment[]) => void;
  approveStage: (stage: string) => void;
  resetAll: () => void;
  attachImage: (kind: 'character' | 'location' | 'scene', id: string, slot: ImageSlot) => void;
  openProject: (id: string, data: ProjectData) => void;
  deleteProject: (id: string) => Promise<void>;
  setReference: (ref: Partial<ReferenceState> | null) => void;
  setReferenceTranscript: (t: ReferenceTranscript | null) => void;
  setReferenceStyle: (style: ReferenceStyle | null) => void;
  setReferenceAnalysis: (a: ReferenceAnalysis | null) => void;
  setReferenceBlueprint: (b: ReferenceBlueprint | null) => void;
  setReferenceApproval: (key: 'transcriptApproved' | 'analysisApproved' | 'blueprintApproved', value: boolean) => void;
  setCreatorTools: (patch: Partial<CreatorToolsState>) => void;
  updateProjectConfig: (patch: Partial<ProjectConfig>) => void;
  createReferenceProject: (config: ProjectConfig, refState: ReferenceState, derivedStory: GeneratedStory) => Promise<void>;
  startNewReferenceProject: () => void;
}

export interface ProjectContextValue extends ProjectState, ProjectActions {}

export const ProjectContext = createContext<ProjectContextValue | null>(null);

export const useProject = (): ProjectContextValue => {
  const ctx = useContext(ProjectContext);
  if (!ctx) throw new Error('useProject must be used inside ProjectContext.Provider');
  return ctx;
};
