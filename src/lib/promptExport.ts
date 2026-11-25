import type {
  ProjectConfig, Character, Location, Scene, AnimationPrompt, AudioScriptItem, VoiceSettings,
} from '../types';
import type { ChainEntry } from './providerTypes';
import {
  buildSceneImagePrompt, buildCharacterImagePrompt, buildLocationImagePrompt,
} from './generation';

export interface ExportablePrompt {
  creativePrompt: string;
  providerSettings: string;
  fullPrompt: string;
}

function providerSettingsBlock(entry: ChainEntry | undefined, aspectRatio?: string): string {
  if (!entry) return '';
  const lines = [
    '--- PROVIDER PAYLOAD SETTINGS (not part of the creative prompt) ---',
    `Provider: ${entry.providerId}`,
    `Model: ${entry.modelId}`,
    `Base URL: ${entry.baseUrl}`,
  ];
  if (entry.accountId) lines.push(`Account ID: ${entry.accountId}`);
  if (aspectRatio) lines.push(`Aspect ratio: ${aspectRatio}`);
  return lines.join('\n');
}

function assemble(creativePrompt: string, continuityText: string, providerSettings: string): ExportablePrompt {
  const creative = [creativePrompt, continuityText ? `\n${continuityText}` : ''].join('');
  const full = [creative, providerSettings ? `\n\n${providerSettings}` : ''].join('');
  return { creativePrompt: creative.trim(), providerSettings, fullPrompt: full.trim() };
}

export function exportSceneImagePrompt(
  project: ProjectConfig,
  scene: Scene,
  location: Location | undefined,
  castNames: string[],
  continuityText: string,
  aiRewrittenPrompt: string | undefined,
  imageChain: ChainEntry[] | undefined,
): ExportablePrompt {
  const base = aiRewrittenPrompt ?? buildSceneImagePrompt(project, scene, location, castNames);
  const entry = imageChain?.find((e) => e.enabled);
  return assemble(base, continuityText, providerSettingsBlock(entry, project.aspectRatio));
}

export function exportCharacterImagePrompt(
  project: ProjectConfig,
  character: Character,
  continuityText: string,
  imageChain: ChainEntry[] | undefined,
): ExportablePrompt {
  const base = buildCharacterImagePrompt(project, character);
  const entry = imageChain?.find((e) => e.enabled);
  return assemble(base, continuityText, providerSettingsBlock(entry, project.aspectRatio));
}

export function exportLocationImagePrompt(
  project: ProjectConfig,
  location: Location,
  continuityText: string,
  imageChain: ChainEntry[] | undefined,
): ExportablePrompt {
  const base = buildLocationImagePrompt(project, location);
  const entry = imageChain?.find((e) => e.enabled);
  return assemble(base, continuityText, providerSettingsBlock(entry, project.aspectRatio));
}

export function exportAnimationPrompt(
  ap: AnimationPrompt,
  videoChain: ChainEntry[] | undefined,
): ExportablePrompt {
  const creative = [
    ap.prompt,
    `\n--- STRUCTURED MOTION DIRECTIVES ---`,
    `Motion type: ${ap.motionType}`,
    `Camera movement: ${ap.cameraMovement}`,
    `Subject movement: ${ap.subjectMovement}`,
    `Environmental movement: ${ap.environmentalMovement}`,
    `Lighting behaviour: ${ap.lightingBehaviour}`,
    `Continuity: ${ap.continuity}`,
    `Duration: ${ap.duration}`,
  ].join('\n');
  const entry = videoChain?.find((e) => e.enabled);
  return assemble(creative, '', providerSettingsBlock(entry));
}

export function stripTtsBanner(text: string): string {
  return text.replace(/\s*\[TTS Settings[^\]]*\]\s*$/g, '').trim();
}

export function extractTtsBanner(text: string): string {
  const m = text.match(/(\[TTS Settings[^\]]*\])/);
  return m ? m[1] : '';
}

export function buildTtsSettingsBlock(voice: VoiceSettings): string {
  return [
    '--- VOICE & TTS INSTRUCTIONS (not part of the spoken script) ---',
    `Voice: ${voice.voice}`,
    `Gender: ${voice.gender}`,
    `Age: ${voice.age.replace('-', ' ')}`,
    `Language: ${voice.language} (${voice.accent})`,
    `Speed: ${voice.speed}x | Pitch: ${voice.pitch} | Volume: ${voice.volume}%`,
    `Emotion: ${voice.emotion}`,
    `Narration style: ${voice.narrationStyle.replace('-', ' ')}`,
    `Pauses: ${voice.pauseLength} | Emphasis: ${voice.emphasis}`,
    `Audio format: ${voice.audioFormat.toUpperCase()}`,
  ].join('\n');
}

export function exportAudioScript(
  item: AudioScriptItem,
  voice: VoiceSettings,
  audioChain: ChainEntry[] | undefined,
): ExportablePrompt {
  const spoken = stripTtsBanner(item.text);
  const ttsBlock = buildTtsSettingsBlock(voice);
  const entry = audioChain?.find((e) => e.enabled);
  const settings = [ttsBlock, providerSettingsBlock(entry)].filter(Boolean).join('\n\n');
  return assemble(spoken, '', settings);
}

export function exportAudioScriptSet(
  items: AudioScriptItem[],
  voice: VoiceSettings,
  audioChain: ChainEntry[] | undefined,
): ExportablePrompt {
  const spoken = items
    .map((item) => `[${item.sceneLabel}${item.characterName ? ` — ${item.characterName}` : ''}]\n${stripTtsBanner(item.text)}`)
    .join('\n\n');
  const ttsBlock = buildTtsSettingsBlock(voice);
  const entry = audioChain?.find((e) => e.enabled);
  const settings = [ttsBlock, providerSettingsBlock(entry)].filter(Boolean).join('\n\n');
  return assemble(spoken, '', settings);
}
