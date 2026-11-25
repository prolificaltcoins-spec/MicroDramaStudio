import type {
  ProjectConfig, GeneratedStory, Character, Location, Scene, Episode,
  ReferenceState, ReferenceBlueprint, ReferenceAnalysis,
} from '../types';

export interface MovieContext {
  project: ProjectConfig;
  story: GeneratedStory | null;
  characters: Character[];
  locations: Location[];
  episodes: Episode[];
  scenes: Scene[];
  reference: ReferenceState | null;
}

export interface StoryContext {
  title: string;
  logline: string;
  premise: string;
  hook: string;
  setting: string;
  protagonist: string;
  antagonist: string;
  actOne: string;
  actTwo: string;
  actThree: string;
  fullStory: string;
  conflict: string;
  twist: string;
  resolution: string;
  isReference: boolean;
  productionMode: string;
}

export interface BlueprintContext {
  available: boolean;
  mode: string;
  storyline: string;
  plotProgression: string;
  conflicts: string;
  twists: string;
  emotionalArcs: string;
  visualDirection: string;
  worldBuilding: string;
  characters: { name: string; role: string; personality: string; relationships: string }[];
  locations: string[];
  episodeBreakdown: { number: number; title: string; synopsis: string }[];
}

export interface AnalysisContext {
  available: boolean;
  premise: string;
  plotProgression: string;
  majorTurningPoints: string[];
  conflicts: string;
  emotionalProgression: string;
  episodeDevelopments: string[];
  cliffhangers: string[];
  settings: string[];
  themes: string[];
  atmosphere: string;
}

export function buildStoryContext(ctx: MovieContext): StoryContext {
  const story = ctx.story;
  const isRef = ctx.project.isReference === true;
  return {
    title: story?.title ?? ctx.project.title,
    logline: story?.logline ?? ctx.project.premise,
    premise: ctx.project.premise,
    hook: story?.hook ?? ctx.project.hook ?? '',
    setting: story?.setting ?? '',
    protagonist: story?.protagonist ?? '',
    antagonist: story?.antagonist ?? '',
    actOne: story?.actOne ?? '',
    actTwo: story?.actTwo ?? '',
    actThree: story?.actThree ?? '',
    fullStory: story?.fullStory ?? '',
    conflict: story?.conflict ?? '',
    twist: story?.twist ?? '',
    resolution: story?.resolution ?? '',
    isReference: isRef,
    productionMode: ctx.project.productionMode ?? '',
  };
}

export function buildBlueprintContext(ctx: MovieContext): BlueprintContext {
  const bp = ctx.reference?.blueprint;
  if (!bp) {
    return {
      available: false, mode: '', storyline: '', plotProgression: '', conflicts: '',
      twists: '', emotionalArcs: '', visualDirection: '', worldBuilding: '',
      characters: [], locations: [], episodeBreakdown: [],
    };
  }
  return {
    available: true,
    mode: ctx.reference?.productionMode ?? '',
    storyline: bp.storyline,
    plotProgression: bp.plotProgression,
    conflicts: bp.conflicts,
    twists: bp.twists,
    emotionalArcs: bp.emotionalArcs,
    visualDirection: bp.visualDirection,
    worldBuilding: bp.worldBuilding,
    characters: bp.characters,
    locations: bp.locations,
    episodeBreakdown: bp.episodeBreakdown,
  };
}

export function buildAnalysisContext(ctx: MovieContext): AnalysisContext {
  const an = ctx.reference?.analysis;
  if (!an) {
    return {
      available: false, premise: '', plotProgression: '', majorTurningPoints: [],
      conflicts: '', emotionalProgression: '', episodeDevelopments: [],
      cliffhangers: [], settings: [], themes: [], atmosphere: '',
    };
  }
  return {
    available: true,
    premise: an.premise,
    plotProgression: an.plotProgression,
    majorTurningPoints: an.majorTurningPoints,
    conflicts: an.conflicts,
    emotionalProgression: an.emotionalProgression,
    episodeDevelopments: an.episodeDevelopments,
    cliffhangers: an.cliffhangers,
    settings: an.settings,
    themes: an.themes,
    atmosphere: an.atmosphere,
  };
}

export function storyContextBlock(s: StoryContext): string {
  const lines: string[] = [];
  if (s.title) lines.push(`Title: ${s.title}`);
  if (s.logline) lines.push(`Logline: ${s.logline}`);
  if (s.premise) lines.push(`Premise: ${s.premise}`);
  if (s.hook) lines.push(`Hook: ${s.hook}`);
  if (s.setting) lines.push(`Setting: ${s.setting}`);
  if (s.protagonist) lines.push(`Protagonist: ${s.protagonist}`);
  if (s.antagonist) lines.push(`Antagonist: ${s.antagonist}`);
  if (s.actOne) lines.push(`Act One: ${s.actOne}`);
  if (s.actTwo) lines.push(`Act Two: ${s.actTwo}`);
  if (s.actThree) lines.push(`Act Three: ${s.actThree}`);
  if (s.fullStory) lines.push(`Full Story: ${s.fullStory}`);
  if (s.conflict) lines.push(`Central Conflict: ${s.conflict}`);
  if (s.twist) lines.push(`Key Twist: ${s.twist}`);
  if (s.resolution) lines.push(`Resolution: ${s.resolution}`);
  return lines.join('\n');
}

export function blueprintContextBlock(bp: BlueprintContext): string {
  if (!bp.available) return '';
  const lines: string[] = [];
  lines.push(`--- APPROVED PRODUCTION BLUEPRINT (${bp.mode === 'faithful' ? 'Faithful Recreation' : 'Original Inspired'}) ---`);
  if (bp.storyline) lines.push(`Storyline: ${bp.storyline}`);
  if (bp.plotProgression) lines.push(`Plot Progression: ${bp.plotProgression}`);
  if (bp.conflicts) lines.push(`Conflicts: ${bp.conflicts}`);
  if (bp.twists) lines.push(`Twists: ${bp.twists}`);
  if (bp.emotionalArcs) lines.push(`Emotional Arcs: ${bp.emotionalArcs}`);
  if (bp.visualDirection) lines.push(`Visual Direction: ${bp.visualDirection}`);
  if (bp.worldBuilding) lines.push(`World-Building: ${bp.worldBuilding}`);
  if (bp.characters.length) {
    lines.push(`Blueprint Characters:`);
    bp.characters.forEach((c) => lines.push(`  - ${c.name} (${c.role}): ${c.personality}. ${c.relationships}`));
  }
  if (bp.locations.length) lines.push(`Blueprint Locations: ${bp.locations.join(', ')}`);
  if (bp.episodeBreakdown.length) {
    lines.push(`Blueprint Episode Breakdown:`);
    bp.episodeBreakdown.forEach((e) => lines.push(`  EP${e.number}: ${e.title} — ${e.synopsis}`));
  }
  return lines.join('\n');
}

export function analysisContextBlock(an: AnalysisContext): string {
  if (!an.available) return '';
  const lines: string[] = [];
  lines.push('--- REFERENCE ANALYSIS ---');
  if (an.premise) lines.push(`Premise: ${an.premise}`);
  if (an.plotProgression) lines.push(`Plot Progression: ${an.plotProgression}`);
  if (an.majorTurningPoints.length) lines.push(`Major Turning Points: ${an.majorTurningPoints.join('; ')}`);
  if (an.conflicts) lines.push(`Conflicts: ${an.conflicts}`);
  if (an.emotionalProgression) lines.push(`Emotional Progression: ${an.emotionalProgression}`);
  if (an.episodeDevelopments.length) lines.push(`Episode Developments: ${an.episodeDevelopments.join('; ')}`);
  if (an.cliffhangers.length) lines.push(`Cliffhangers: ${an.cliffhangers.join('; ')}`);
  if (an.settings.length) lines.push(`Settings: ${an.settings.join(', ')}`);
  if (an.themes.length) lines.push(`Themes: ${an.themes.join(', ')}`);
  if (an.atmosphere) lines.push(`Atmosphere: ${an.atmosphere}`);
  return lines.join('\n');
}

// Faithful-recreation coverage ledger: the source-to-output mapping that keeps a
// faithful adaptation honest. Built from the approved reference state and passed
// into every studio prompt so generation can be checked against the source.
export interface CoverageCheck {
  available: boolean;
  block: string;
}

export function buildCoverageBlock(reference: ReferenceState | null): CoverageCheck {
  const bp = reference?.blueprint;
  const an = reference?.analysis;
  if (reference?.productionMode !== 'faithful' || !bp) return { available: false, block: '' };

  const lines: string[] = [
    '--- FAITHFUL RECREATION COVERAGE (binding) ---',
    'This production is a FAITHFUL RECREATION. The approved reference blueprint below is the authoritative source for the entire production.',
    'Every episode and scene must map back to real events from the reference. Preserve the original storyline, chronological events, characters, relationships, conflicts, reveals, twists, major scenes and ending.',
    'Do NOT invent a different storyline, replace characters, skip important events, add unrelated plotlines, or change the ending. Write original narration and dialogue — never copy the reference transcript verbatim.',
    'COVERAGE LEDGER — before finishing, verify each source beat is represented:',
  ];
  if (bp.episodeBreakdown.length) {
    bp.episodeBreakdown.forEach((e) => lines.push(`  Source EP${e.number} (${e.title}): ${e.synopsis}`));
  }
  if (an?.majorTurningPoints.length) {
    lines.push('  Turning points that MUST appear in the output:');
    an.majorTurningPoints.forEach((t) => lines.push(`    - ${t}`));
  }
  if (an?.cliffhangers.length) lines.push(`  Cliffhangers to preserve: ${an.cliffhangers.join('; ')}`);
  lines.push('If any source event is missing, altered, or replaced with an invented event, revise the output until the coverage is complete.');
  return { available: true, block: lines.join('\n') };
}

export function characterContextBlock(characters: Character[]): string {
  if (!characters.length) return '';
  const lines = ['Approved Characters:'];
  characters.forEach((c) => {
    lines.push(`  ${c.id}: ${c.name} (${c.role}, age ${c.age})`);
    if (c.personality) lines.push(`    Personality: ${c.personality}`);
    if (c.appearance) lines.push(`    Appearance: ${c.appearance}`);
    if (c.background) lines.push(`    Background: ${c.background}`);
    if (c.relationships) lines.push(`    Relationships: ${c.relationships}`);
  });
  return lines.join('\n');
}

export function locationContextBlock(locations: Location[]): string {
  if (!locations.length) return '';
  const lines = ['Approved Locations:'];
  locations.forEach((l) => {
    lines.push(`  ${l.id}: ${l.name} (${l.type})`);
    if (l.atmosphere) lines.push(`    Atmosphere: ${l.atmosphere}`);
    if (l.architecture) lines.push(`    Architecture: ${l.architecture}`);
    if (l.visualDetails) lines.push(`    Visual: ${l.visualDetails}`);
    if (l.mood) lines.push(`    Mood: ${l.mood}`);
    if (l.timeOfDay) lines.push(`    Time: ${l.timeOfDay}`);
  });
  return lines.join('\n');
}

export function episodeContextBlock(episodes: Episode[]): string {
  if (!episodes.length) return '';
  const lines = ['Approved Episodes:'];
  episodes.forEach((e) => {
    lines.push(`  EP${e.number}: ${e.title} — ${e.synopsis}`);
    if (e.developments.length) lines.push(`    Developments: ${e.developments.join('; ')}`);
    if (e.scenePlan.length) lines.push(`    Scene Plan: ${e.scenePlan.join(' | ')}`);
  });
  return lines.join('\n');
}

export function buildMovieContext(
  project: ProjectConfig,
  story: GeneratedStory | null,
  characters: Character[],
  locations: Location[],
  episodes: Episode[],
  scenes: Scene[],
  reference: ReferenceState | null,
): MovieContext {
  return { project, story, characters, locations, episodes, scenes, reference };
}

export function fullContextBlock(ctx: MovieContext): string {
  const parts: string[] = [];
  const sCtx = buildStoryContext(ctx);
  const storyBlock = storyContextBlock(sCtx);
  if (storyBlock) parts.push(storyBlock);

  const bpBlock = blueprintContextBlock(buildBlueprintContext(ctx));
  if (bpBlock) parts.push(bpBlock);

  const anBlock = analysisContextBlock(buildAnalysisContext(ctx));
  if (anBlock) parts.push(anBlock);

  const charBlock = characterContextBlock(ctx.characters);
  if (charBlock) parts.push(charBlock);

  const locBlock = locationContextBlock(ctx.locations);
  if (locBlock) parts.push(locBlock);

  const epBlock = episodeContextBlock(ctx.episodes);
  if (epBlock) parts.push(epBlock);

  return parts.join('\n\n');
}
