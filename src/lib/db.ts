import { supabase } from './dbClient';
import type {
  ProjectConfig, GeneratedStory, Character, Location, Scene, Episode,
  AnimationPrompt, AudioScriptItem, VoiceSettings, CharacterVoiceAssignment,
  ReferenceState, CreatorToolsState,
} from '../types';

export interface ProjectData {
  config: ProjectConfig;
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
  reference: ReferenceState | null;
  creatorTools?: CreatorToolsState;
  lastStage?: string | null;
}

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export interface SavedProject {
  id: string;
  data: ProjectData;
  updated_at: string;
}

export async function fetchProjects(): Promise<SavedProject[]> {
  const { data, error } = await supabase
    .from('projects')
    .select('id, data, updated_at')
    .order('updated_at', { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as SavedProject[];
}

export async function createProject(payload: ProjectData): Promise<SavedProject> {
  const { data, error } = await supabase
    .from('projects')
    .insert({ data: payload })
    .select('id, data, updated_at')
    .single();
  if (error) throw new Error(error.message);
  if (!data) throw new Error('The project was not created. Please try again.');
  return data as SavedProject;
}

export async function saveProject(id: string, payload: ProjectData): Promise<void> {
  const { data, error } = await supabase
    .from('projects')
    .update({ data: payload, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select('id');
  if (error) throw new Error(error.message);
  if (!data || data.length === 0) throw new Error('This project could not be saved. It may have been removed.');
}

export async function deleteProject(id: string): Promise<void> {
  const { error } = await supabase.from('projects').delete().eq('id', id);
  if (error) throw new Error(error.message);
}
