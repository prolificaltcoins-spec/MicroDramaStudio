import { useState, type ReactNode } from 'react';
import { Mic, MicVocal, Music2, Globe, Gauge, User, ChevronDown, Headphones } from 'lucide-react';
import { Dropdown } from '@/components/ui/Dropdown';
import { ACCENTS, LANGUAGES, VOICES } from '@/lib/generation';
import type {
  VoiceGender, VoiceAge, VoiceEmotion, NarrationStyle,
  CharacterVoiceAssignment, VoiceSettings, Character,
} from '@/types';

export const EMOTIONS: VoiceEmotion[] = ['calm', 'sad', 'happy', 'angry', 'fearful', 'excited', 'romantic', 'suspenseful', 'authoritative', 'whispering', 'dramatic'];
export const STYLES: NarrationStyle[] = ['cinematic-narrator', 'documentary', 'storytelling', 'conversational', 'dramatic', 'intense'];
export const AGES: VoiceAge[] = ['child', 'young-adult', 'middle-aged', 'elderly'];
export const GENDERS: VoiceGender[] = ['male', 'female', 'neutral'];

export interface AudioVoicePanelProps {
  isRecap: boolean;
  voiceSettings: VoiceSettings;
  setVoiceSettings: (v: Partial<VoiceSettings>) => void;
  accents: string[];
  narratorVoices: string[];
  characters: Character[];
  characterVoices: CharacterVoiceAssignment[];
  initCharVoices: () => void;
  updateCharVoice: (charId: string, patch: Partial<CharacterVoiceAssignment>) => void;
  globalSpeed: number;
  applyGlobalSpeed: (speed: number) => void;
  audioAI: boolean;
}

export function AudioVoicePanel(props: AudioVoicePanelProps) {
  const { isRecap, voiceSettings, setVoiceSettings, accents, narratorVoices,
    characters, characterVoices, initCharVoices, updateCharVoice,
    globalSpeed, applyGlobalSpeed, audioAI } = props;

  const [expandedChar, setExpandedChar] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'narrator' | 'cast'>('narrator');

  const showTabs = !isRecap && characters.length > 0;
  const showNarrator = isRecap || !showTabs || activeTab === 'narrator';
  const showCast = showTabs && activeTab === 'cast';

  return (
    <aside className="rounded-2xl border border-white/[0.06] bg-white/[0.015]">
      <div className="flex items-center justify-between gap-3 border-b border-white/5 px-5 py-4">
        <div className="flex items-center gap-2">
          <Headphones size={14} className="text-primary" />
          <span className="text-[11px] font-black uppercase tracking-[0.15em] text-white">Voice Controls</span>
        </div>
        <span className={`flex items-center gap-1.5 text-[10px] font-bold ${audioAI ? 'text-success' : 'text-muted'}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${audioAI ? 'bg-success' : 'bg-white/20'}`} />
          {audioAI ? 'Provider connected' : 'No audio provider'}
        </span>
      </div>

      {showTabs && (
        <div className="mx-5 mt-5 flex gap-1 rounded-xl bg-white/[0.03] p-1">
          <TabButton active={activeTab === 'narrator'} onClick={() => setActiveTab('narrator')} icon={<Mic size={12} />} label="Narrator" />
          <TabButton active={activeTab === 'cast'} onClick={() => setActiveTab('cast')} icon={<MicVocal size={12} />} label="Cast" />
        </div>
      )}

      <div className="space-y-6 p-5">
        {showNarrator && (
          <div className="space-y-5">
            <SectionTitle icon={<Mic size={13} />}>
              {isRecap ? 'Narrator Voice' : 'Narrator (Intros & Transitions)'}
            </SectionTitle>

            <div>
              <FieldLabel icon={<Music2 size={10} />}>Voice Profile</FieldLabel>
              <Dropdown
                options={narratorVoices.map((v) => ({ value: v, label: v.replace(/—/g, ' · ') }))}
                value={voiceSettings.voice}
                onChange={(v) => setVoiceSettings({ voice: v })}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Choice label="Gender" value={voiceSettings.gender} options={GENDERS}
                onChange={(v) => setVoiceSettings({ gender: v as VoiceGender, voice: VOICES[v as VoiceGender][0] })} />
              <Choice label="Age" value={voiceSettings.age} options={AGES}
                onChange={(v) => setVoiceSettings({ age: v as VoiceAge })} />
            </div>

            <Choice label="Delivery / Emotion" value={voiceSettings.emotion} options={EMOTIONS}
              onChange={(v) => setVoiceSettings({ emotion: v as VoiceEmotion })} />
            <Choice label="Narration Style" value={voiceSettings.narrationStyle} options={STYLES}
              onChange={(v) => setVoiceSettings({ narrationStyle: v as NarrationStyle })} />

            <div className="grid grid-cols-2 gap-3">
              <div>
                <FieldLabel icon={<Globe size={10} />}>Language</FieldLabel>
                <Dropdown
                  options={LANGUAGES.map((l) => ({ value: l, label: l }))}
                  value={voiceSettings.language}
                  onChange={(v) => setVoiceSettings({ language: v, accent: (ACCENTS[v] || ['Neutral'])[0] })}
                />
              </div>
              <div>
                <FieldLabel>Accent</FieldLabel>
                <Dropdown
                  options={accents.map((a) => ({ value: a, label: a }))}
                  value={voiceSettings.accent}
                  onChange={(v) => setVoiceSettings({ accent: v })}
                />
              </div>
            </div>

            <div className="space-y-4 border-t border-white/5 pt-5">
              <Slider label="Speed" display={`${voiceSettings.speed.toFixed(1)}x`}
                min={0.5} max={2} step={0.1} value={voiceSettings.speed}
                onChange={(v) => setVoiceSettings({ speed: v })} />
              <div>
                <Slider label="Pitch" display={voiceSettings.pitch.toFixed(1)}
                  min={0.5} max={2} step={0.1} value={voiceSettings.pitch}
                  onChange={(v) => setVoiceSettings({ pitch: v })} />
                <p className="mt-1 text-[9px] font-bold text-secondary/60">Not supported by current TTS providers — saved but ignored during rendering</p>
              </div>
            </div>
          </div>
        )}

        {showCast && (
          <div className="space-y-5">
            <div className="flex items-center justify-between">
              <SectionTitle icon={<MicVocal size={13} />}>Character Voices</SectionTitle>
              {characterVoices.length === 0 && characters.length > 0 && (
                <button onClick={initCharVoices} className="text-[10px] font-bold text-primary hover:text-white transition-colors">Assign</button>
              )}
            </div>

            {characterVoices.length > 0 && (
              <div className="border-b border-white/5 pb-5">
                <Slider label="Global Speed" display={`${globalSpeed.toFixed(1)}x`}
                  min={0.5} max={2} step={0.1} value={globalSpeed} onChange={applyGlobalSpeed} />
              </div>
            )}

            {characters.length === 0 ? (
              <p className="text-[11px] leading-relaxed text-secondary">Generate characters first to assign voices.</p>
            ) : characterVoices.length === 0 ? (
              <p className="text-[11px] leading-relaxed text-secondary">Click "Assign" to create a voice profile for each character. Voices persist across all episodes.</p>
            ) : (
              <div className="space-y-2">
                {characterVoices.map((cv) => {
                  const expanded = expandedChar === cv.characterId;
                  return (
                    <div key={cv.characterId} className="overflow-hidden rounded-xl border border-white/5 bg-white/[0.02]">
                      <button onClick={() => setExpandedChar(expanded ? null : cv.characterId)}
                        className="flex w-full items-center gap-3 px-3.5 py-3 text-left transition-colors hover:bg-white/[0.03]">
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-primary/10">
                          <User size={12} className="text-primary" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-xs font-bold text-white">{cv.characterName}</div>
                          <div className="truncate text-[9px] font-bold uppercase tracking-wider text-secondary">{cv.voice.split('—')[0].trim()}</div>
                        </div>
                        <ChevronDown size={12} className={`shrink-0 text-white/30 transition-transform ${expanded ? 'rotate-180' : ''}`} />
                      </button>
                      {expanded && (
                        <div className="space-y-3 border-t border-white/5 px-3.5 pb-4 pt-3">
                          <div className="grid grid-cols-2 gap-3">
                            <Choice label="Gender" value={cv.gender} options={GENDERS}
                              onChange={(v) => updateCharVoice(cv.characterId, { gender: v as VoiceGender, voice: VOICES[v as VoiceGender][0] })} />
                            <Choice label="Age" value={cv.age} options={AGES}
                              onChange={(v) => updateCharVoice(cv.characterId, { age: v as VoiceAge })} />
                          </div>
                          <div>
                            <FieldLabel>Voice</FieldLabel>
                            <Dropdown
                              options={VOICES[cv.gender].map((v) => ({ value: v, label: v.replace(/—/g, ' · ') }))}
                              value={cv.voice}
                              onChange={(v) => updateCharVoice(cv.characterId, { voice: v })}
                            />
                          </div>
                          <Choice label="Delivery" value={cv.emotion} options={EMOTIONS}
                            onChange={(v) => updateCharVoice(cv.characterId, { emotion: v as VoiceEmotion })} />
                          <Slider label="Speed" display={`${(cv.speed ?? globalSpeed).toFixed(1)}x`}
                            min={0.5} max={2} step={0.1} value={cv.speed ?? globalSpeed}
                            onChange={(v) => updateCharVoice(cv.characterId, { speed: v })} />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}

function TabButton({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: ReactNode; label: string }) {
  return (
    <button onClick={onClick}
      className={`flex flex-1 items-center justify-center gap-1.5 h-8 rounded-lg text-[11px] font-bold transition-all ${
        active ? 'bg-primary/15 text-primary shadow-sm' : 'text-secondary hover:text-white'
      }`}>
      {icon} {label}
    </button>
  );
}

function SectionTitle({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <h3 className="flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.15em] text-white">
      <span className="text-primary">{icon}</span>
      {children}
    </h3>
  );
}

function FieldLabel({ children, icon }: { children: ReactNode; icon?: ReactNode }) {
  return (
    <label className="mb-1.5 flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-secondary">
      {icon}
      {children}
    </label>
  );
}

function Choice({ label, value, options, onChange }: { label: string; value: string; options: readonly string[]; onChange: (v: string) => void }) {
  return (
    <div>
      <FieldLabel>{label}</FieldLabel>
      <Dropdown options={options.map((o) => ({ value: o, label: o.replace(/-/g, ' ') }))} value={value} onChange={onChange} />
    </div>
  );
}

function Slider({ label, display, min, max, step, value, onChange }: { label: string; display: string; min: number; max: number; step: number; value: number; onChange: (v: number) => void }) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <label className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-secondary">
          <Gauge size={10} />
          {label}
        </label>
        <span className="text-[10px] font-bold tabular-nums text-primary">{display}</span>
      </div>
      <input type="range" min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="h-1 w-full cursor-pointer accent-primary" />
    </div>
  );
}
