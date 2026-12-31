import { runGeneration, type ProviderChains } from './providers';
import { GENRE_LABELS, SUBGENRE_DESCRIPTIONS, subgenreDescription } from './genres';
import type {
  ProjectConfig, GeneratedStory, Character, Location, Scene, Episode,
  AnimationPrompt, AudioScriptItem, VoiceSettings, ReferenceState,
} from '../types';
import {
  buildStoryContext, storyContextBlock, blueprintContextBlock, buildBlueprintContext,
  buildCoverageBlock,
  analysisContextBlock, buildAnalysisContext, characterContextBlock, locationContextBlock,
  episodeContextBlock, buildMovieContext, type MovieContext,
} from './movieContext';

// ---------- Subgenre knowledge ----------
// Feeds the full subgenre descriptions (not just names) into every studio prompt
// so the AI understands the specific conventions, stakes, and tone of each subgenre.

function subgenreKnowledge(project: ProjectConfig): string {
  if (!project.subgenres.length) return '(none selected — use broad genre conventions)';
  return project.subgenres.map((sg) => {
    const desc = SUBGENRE_DESCRIPTIONS[sg];
    return desc ? `${sg}: ${desc}` : sg;
  }).join('\n');
}

function subgenreNames(project: ProjectConfig): string {
  return project.subgenres.length ? project.subgenres.join(', ') : '(none selected — use genre conventions)';
}

export type AICapability = 'text' | 'image' | 'audio';

// Series memory auto-injection: App sets this from creatorTools.seriesMemory;
// every JSON generation system prompt gets it appended (binding continuity).
let seriesMemoryBlock = '';
export function setSeriesMemoryBlock(text: string) { seriesMemoryBlock = text.trim(); }
export function withSeriesMemory(system: string): string {
  return seriesMemoryBlock ? `${system}\n\n${seriesMemoryBlock}\nNever contradict series memory: names, relationships, timeline and locations above are binding.` : system;
}

export interface AIResult<T> {
  data: T;
  usedAI: boolean;
  providerId?: string;
  model?: string;
  error?: string;
}

export function isAIAvailable(state: ProviderChains | null, capability: AICapability): boolean {
  return !!state && state[capability].some((e) => e.enabled);
}

function requireTextProvider(state: ProviderChains | null): ProviderChains {
  if (!isAIAvailable(state, 'text') || !state) {
    throw new Error('No text provider is enabled. Open Settings → Providers to configure one.');
  }
  return state;
}

// ---------- Creative Brain prompt builders ----------
// These build the system + user prompts that instruct the AI model
// to generate creative content using the same intelligence as the local Brain.


// ---------- Creative Brain v2: recap-grade story standards ----------
// Marie's verdict on the pilot: storyline too poor for a movie recap —
// generic corporate talk, no stakes, no escalation. These rules are binding
// in every story/episode/scene/recap prompt, and code gates below enforce
// the hook/cliffhanger checks before anything is saved.

export const RECAP_STRUCTURE_RULES = [
  'RECAP STRUCTURE (binding, in this order):',
  '1. COLD OPEN (first 3 seconds / first two sentences): the single most shocking moment — public humiliation, betrayal revealed, a death, a secret spoken aloud. Mid-crisis. Never scene-setting, never "this is the story of", never weather/architecture description.',
  '2. REVERSAL: immediately undercut what the audience assumed — the victim holds power, the winner is already ruined, the dead are not dead.',
  '3. WOUND: one specific past injury with a date, a price, or a name attached that explains why this fight is personal, not business.',
  '4. ESCALATION LADDER: every beat costs more than the last — money, then reputation, then family, then freedom or life. A beat that costs the same as the previous one is filler; cut it.',
  '5. BETRAYAL INSIDE BETRAYAL: at least one ally, spouse, parent or partner is secretly working for the other side, revealed late.',
  '6. EMOTIONAL TURN: the protagonist chooses mercy, cruelty, or sacrifice at a real personal cost — the moment the audience decides to root for or fear them.',
  '7. FORESHADOWED TWIST: plant one concrete object, phrase, seal, scar or document early that recontextualises everything when it returns.',
  '8. CLIFFHANGER QUESTION: end on an unanswered question the viewer must click to resolve — never a summary, never a resolved ending mid-season.',
].join('\n');

export const SPECIFICITY_RULES = [
  'SPECIFICITY (binding): stakes are numbers, deadlines and names — "3.2 billion won due in 72 hours", "her father\'s surgery cancelled at midnight", never "the company faced challenges" or "their relationship was strained".',
  'Every scene names who wants what from whom, what it costs if they fail, and what changes irreversibly by the end.',
  'Objects carry plot: a contract clause, a seal, a recording, a ring, a ledger — one concrete item the audience can picture and track.',
].join('\n');

export const ANTI_GENERIC_CHECKLIST = [
  'ANTI-GENERIC CHECKLIST — silently reject and rewrite any beat that fails:',
  '- Could this scene belong to any other drama with names swapped? Rewrite until it could only be THIS story.',
  '- Corporate/boardroom talk with no personal wound underneath? Attach the money to a body, a family, a shame.',
  '- Characters explaining the plot to each other? Replace with an action, a document, a public moment.',
  '- "Jaw tightens / eyes flicker / charged silence" as the only reaction? Give a decision with consequences instead.',
  '- A reveal the audience already guessed two scenes ago? Move it earlier or make it cost more.',
  '- Dialogue that sounds like a press release ("fiduciary duty", "synergy", "stakeholders")? People in pain do not talk like that.',
].join('\n');

export const SELF_CRITIQUE_RULE = 'SELF-CRITIQUE (silent, before answering): score your own draft — hook in first two sentences? specific stakes with numbers/deadlines? escalation ladder rising? betrayal inside betrayal? emotional turn? foreshadowed twist planted early? cliffhanger question at the end? zero generic corporate filler? If any answer is no, rewrite that section before responding. Never show this critique.';

// Deterministic hook gate: a hook must contain conflict/power language and
// specificity (a number, deadline, name-like capital, or quoted speech),
// and must not open with scene-setting filler.

export const DIALOGUE_DELIVERY_RULES = [
  'DIALOGUE DELIVERY ENGINE (binding — this format is NOT recap; no narrator summarising the plot):',
  '1. CHARACTERS SPEAK THEIR OWN LINES: every line belongs to a named character with a distinct voice (vocabulary, sentence length, rhythm, status). If lines could be swapped between speakers unnoticed, rewrite.',
  '2. SCENE OBJECTIVE: each character enters wanting one concrete thing from the other person in THIS scene; lines are tactics to get it — threaten, seduce, shame, bargain, lie — never exposition.',
  '3. SUBTEXT: characters say the safe thing while meaning the dangerous thing. The audience must hear both. Direct statements of feeling are earned only at the emotional turn.',
  '4. INTERRUPTIONS & POWER: who interrupts whom shows who holds power; a power shift mid-scene must change interruption patterns, sentence length and forms of address (titles, names, honorifics dropped or weaponised).',
  '5. EMOTIONAL BEATS: each scene moves through at least two emotional states per lead character (control -> crack -> counterattack), marked by behaviour, not narrator labels.',
  '6. NO RECAP LEAKAGE: no narrator explaining backstory, no "as you know", no summarised time skips in dialogue. Backstory enters only when a character uses it as a weapon.',
  '7. CLIFFHANGER LINE: episodes end on a spoken line that reframes everything ("Check who owns your debt."), then cut — never a narrator question.',
  '8. PACING: short lines under pressure, longer lines when a character is winning or confessing; silence beats written as a line of action, not filler dialogue.',
].join('\n');

export const RECAP_DELIVERY_RULES = [
  'RECAP DELIVERY ENGINE (binding — this format is NOT dialogue; characters do not carry scenes):',
  '1. NARRATOR ONLY: one voice compresses time, lands reveals and controls pace. Quoted lines are spoken BY the narrator for impact, never assigned to character voices.',
  '2. COMPRESSION: skip ordinary days entirely; every sentence either raises stakes, reveals a secret, or turns emotion. If a sentence only moves people between rooms, delete it.',
  '3. EXACT APPROVED SCRIPT: once Marie approves the recap script, audio reads it word-for-word — no added dialogue, no rewriting at voice stage.',
  '4. PACING: ~150 words per minute natural pace; word count is set from target duration BEFORE writing, never fixed by speeding the voice afterwards.',
].join('\n');

export function scoreHookQuality(text: string): { score: number; reasons: string[] } {
  const t = (text || '').trim();
  const reasons: string[] = [];
  let score = 0;
  if (!t) return { score: 0, reasons: ['empty'] };
  const firstTwo = t.split(/(?<=[.!?])\s+/).slice(0, 2).join(' ');
  if (/^(it was|in a|in the city|once upon|this is the story|the story (begins|follows)|years ago,? in)/i.test(firstTwo)) reasons.push('opens with scene-setting');
  else score += 25;
  if (/\d/.test(firstTwo)) score += 20; else reasons.push('no specific number/deadline in opening');
  if (/(divorce|betray|secret|dead|kill|debt|own|sign|marry|pregnant|heir|will|blood|revenge|threat|freeze|ruin|destroy|collapse|whisper)/i.test(firstTwo)) score += 30;
  else reasons.push('no conflict/power language in opening');
  if (/["“”]/.test(firstTwo)) score += 15;
  if (firstTwo.split(/\s+/).length <= 45) score += 10; else reasons.push('opening too long to land in 3 seconds');
  return { score, reasons };
}

export function hasCliffhangerEnding(text: string): boolean {
  const tail = (text || '').trim().slice(-400);
  return /\?\s*["”']?\s*$/.test(tail) || /(or was|who really|what if|but then|before (he|she|they) could|never (saw|knew) (it|what) coming)/i.test(tail);
}

const GENERIC_MARKERS = [/fiduciary duty/i, /stakeholders/i, /synergy/i, /jaw tightens/i, /charged silence/i, /eyes flick/i, /glass doors hiss/i, /holographic display/i];
export function genericMarkerCount(text: string): number {
  return GENERIC_MARKERS.reduce((n, re) => n + (re.test(text || '') ? 1 : 0), 0);
}

function genreList(genres: string[]): string {
  return genres.map((g) => GENRE_LABELS[g] ?? g).join(', ');
}

function storySystemPrompt(project: ProjectConfig, isRegeneration: boolean = false): string {
  const isRecap = project.format === 'recap';
  return [
    `You are the Creative Brain of a professional film studio — a master storyteller who understands WHY stories work, not just what elements they contain.`,
    `Project title: ${project.title} — this is the user's chosen title. You MUST preserve it exactly. Never replace it with your own title.`,
    `Genre: ${genreList(project.genres)}`,
    `Subgenre conventions (binding — let these shape the actual conflict, tone, stakes, and character types):`,
    subgenreKnowledge(project),
    `Format: ${isRecap ? 'Recap Drama (single continuous narrator)' : 'Normal Dialogue Drama (multi-episode, character dialogue)'}`,
    `Aspect ratio: ${project.aspectRatio}`,
    `Episodes: ${project.episodes}`,
    `Duration per episode: ${project.durationPerEpisode} minutes`,
    `Scenes per episode: ${project.scenesPerEpisode ?? 'flexible'}`,
    ...(project.hook ? [
      `OPENING HOOK (binding): ${project.hook}`,
      `The story's premise, opening sequence, tone, and central conflict MUST be built directly from this hook. The hook is not decorative — it determines how the story begins and the promise made to the audience. Never abandon, contradict, or ignore it.`,
    ] : []),
    ...(project.premise ? [
      `PREMISE (binding): ${project.premise}`,
      `The story's world, characters, and central tension MUST be built directly from this premise. Never contradict or abandon it.`,
    ] : []),
    `STORYTELLING METHODOLOGY:`,
    `1. STORY ENGINE: Build the story around a central question or dilemma that cannot be easily answered. The protagonist's surface goal (what they want) must collide with their inner need (what they actually require to grow). The antagonist is not merely an obstacle — they are the embodied opposition to the protagonist's journey, with their own coherent logic, desires, and justification.`,
    `2. PSYCHOLOGICAL DEPTH: The protagonist starts with a wound (a formative past hurt that shapes their present behaviour) and a flaw (the coping mechanism that prevents growth). The antagonist is not evil for its own sake — they have a comprehensible worldview that genuinely conflicts with the protagonist's. Supporting characters are not decoration — each one represents a different facet of the theme, forces the protagonist to confront their flaw, or carries a secret the plot needs.`,
    `3. CONFLICT LAYERS: Build multiple simultaneous conflicts — external (the visible obstacle), interpersonal (between specific characters with history), and internal (the protagonist's divided self). The best scenes are where all three layers collide in a single moment.`,
    `4. RELATIONSHIPS AS ENGINE: Relationships are not static — they are power dynamics in motion. Alliances shift, debts come due, secrets protect and then destroy, trust is offered and then betrayed. Every major relationship should have an unspoken subtext the audience senses but the characters will not name.`,
    `5. STAKES ESCALATION: Stakes are not one number — they escalate through phases: personal (what the protagonist loses), relational (what bonds break), irreversible (what cannot be undone), and existential (who the protagonist becomes if they fail). Each phase raises the cost of failure beyond the previous one.`,
    `6. SUSPENSE AND REVELATION: The audience knows things the characters do not, or the characters know things the audience does not. Play with this asymmetry. Foreshadow the twist with small, seemingly innocuous details early on — when the twist lands, the audience should re-read those details and see it was inevitable, not random.`,
    `7. EMOTIONAL PROGRESSION: The story is not just a sequence of events — it is an emotional arc. Track the protagonist's emotional state from scene to scene: denial → resistance → confrontation → crisis → transformation. The audience feels the story through this progression, not through being told what to feel.`,
    `8. THEMATIC RESONANCE: The theme is not a moral — it is a question the story explores without answering neatly. The ending should earn its emotional payoff through the specific choices this protagonist makes in these specific circumstances. A resolution that could belong to any story is a failure.`,
    `9. CAUSALITY: Every event must be caused by a prior event — not by coincidence, not by authorial convenience. The audience must feel that each scene was inevitable given what came before. "Because of that" connects every beat, not "and then".`,
    RECAP_STRUCTURE_RULES,
    SPECIFICITY_RULES,
    ANTI_GENERIC_CHECKLIST,
    SELF_CRITIQUE_RULE,
    `CRAFT REQUIREMENTS:`,
    `- The hook grips in one sentence; the logline states who must do what against what obstacle and what the cost of failure is.`,
    `- The twist is fair-play foreshadowed and recontextualises the entire conflict — never random, never derivative, never merely a reveal of hidden information.`,
    `- The protagonist and antagonist each have a real arc: what they believe at the start, what breaks that belief, what they become. Secondary characters serve the theme — no filler roles.`,
    `- The resolution resolves the central conflict in a way only this story could — earned, specific, emotionally commensurate with the stakes paid.`,
    `- No generic placeholders: every named person, place, object, and event must be specific to THIS premise and no other.`,
    `- Distinctive character names appropriate to the setting and genre. Avoid overused names. Never assign the same name to two different characters.`,
    ...(isRegeneration ? [
      `REGENERATION DIRECTIVE: This is version ${project.hook ? 'n+1' : '2'} of a story the user has already seen. You MUST produce a genuinely DIFFERENT story — not a variation of the same plot. Change the central conflict approach, the protagonist's wound and flaw, the antagonist's method of opposition, the key relationships, the twist mechanism, and the emotional resolution. The hook and premise stay binding, but the story built on them must explore different dramatic territory. The user is regenerating because they want a new direction, not a polish.`,
    ] : []),
    `Always respond with valid JSON matching the requested schema. No markdown fences, no commentary.`,
  ].join('\n');
}

function episodeSystemPrompt(project: ProjectConfig, story: GeneratedStory, reference: ReferenceState | null): string {
  const ctx = buildMovieContext(project, story, [], [], [], [], reference);
  const storyCtx = buildStoryContext(ctx);
  const bpCtx = buildBlueprintContext(ctx);
  const lines = [
    `You are the Creative Brain episode planner — a master of serialized storytelling who understands how to sustain tension across a season.`,
    `Genre: ${genreList(project.genres)}`,
    `Subgenre conventions (binding):`,
    subgenreKnowledge(project),
    `Format: ${project.format === 'recap' ? 'Recap Drama' : 'Dialogue Drama'}`,
    `Episodes to plan: ${project.episodes}`,
    storyContextBlock(storyCtx),
  ];
  if (bpCtx.available) {
    lines.push(blueprintContextBlock(bpCtx));
    if (bpCtx.mode === 'faithful') {
      lines.push('CRITICAL: This is a FAITHFUL RECREATION. The episode breakdown MUST follow the blueprint\'s actual plot progression and preserve the reference\'s real events. Do NOT invent a different story.');
      lines.push(buildCoverageBlock(reference).block);
    }
  }
  const targetScenes = project.scenesPerEpisode;
  lines.push(
    `EPISODE METHODOLOGY:`,
    `1. DRAMATIC OBJECTIVE: Every episode has ONE clear dramatic question the audience needs answered ("Will she discover the truth?", "Can he win the trial before the evidence is destroyed?"). This question is distinct from the season's central question but feeds into it.`,
    `2. OPENING HOOK: Each episode opens mid-tension — not with scene-setting or recap. Drop the audience into a moment of conflict, mystery, or emotional pressure within the first beat. The opening should make the previous episode's cliffhanger worse, not resolve it.`,
    `3. PROGRESSIVE REVELATION: Each episode reveals something the audience did not know — but the revelation must raise new questions rather than closing them all. Reveals are paced: small ones mid-episode, major ones at the episode's climax.`,
    `4. EMOTIONAL TURNING POINT: Each episode contains a moment where a character's emotional state shifts irreversibly — a trust broken, a loyalty chosen, a fear confronted, a hope abandoned. This shift is the episode's internal climax.`,
    `5. ESCALATION: Stakes compound across episodes — what was personal in Episode 1 becomes relational by Episode 3, irreversible by Episode 5, existential by the finale. Never reset to the previous episode's tension level.`,
    `6. CLIFFHANGER LOGIC: Every episode except the last ends on an open question or an irreversible action that creates anticipation — a revealed secret, a betrayal, a decision at the point of no return. The cliffhanger is earned by the episode's events, not tacked on.`,
    `7. INTERNAL PROGRESSION: Within each episode, the tension rises in a satisfying arc — setup → complication → crisis → cliffhanger. The episode feels complete even as it opens into the next one.`,
    RECAP_STRUCTURE_RULES,
    project.format === 'recap' ? RECAP_DELIVERY_RULES : DIALOGUE_DELIVERY_RULES,
    SPECIFICITY_RULES,
    ANTI_GENERIC_CHECKLIST,
    SELF_CRITIQUE_RULE,
    `OUTPUT REQUIREMENTS:`,
    `Generate a complete episode plan. Each episode needs: title, synopsis, 3 developments, a scene plan (array of strings), and scene count.`,
    `The episodes must follow the approved story\'s conflict, twist, and resolution — never contradict them. Organise by episodes and scenes directly — do NOT use an Acts-based structure.`,
    `Developments must be irreversible story changes (reveals, decisions, losses) — not restatements of the synopsis.`,
    `The scene plan reads as a causal chain: each scene happens because of the previous one. ${targetScenes ? `Each episode MUST have exactly ${targetScenes} scenes in its scenePlan and sceneCount set to ${targetScenes}.` : `Scene count must fit ${project.durationPerEpisode} minutes.`}`,
    `Episode titles are evocative, never generic (a bare "Episode 5" is unacceptable). Titles hint at the episode's dramatic question without spoiling the answer.`,
    `Respond with a JSON array of exactly ${project.episodes} episode objects. Each: { "number", "title", "synopsis", "developments": [string], "scenePlan": [string], "sceneCount": number }.`,
    `No markdown fences, no commentary.`,
  );
  return lines.join('\n');
}

function characterSystemPrompt(project: ProjectConfig, story: GeneratedStory, reference: ReferenceState | null): string {
  const ctx = buildMovieContext(project, story, [], [], [], [], reference);
  const storyCtx = buildStoryContext(ctx);
  const bpCtx = buildBlueprintContext(ctx);
  const lines = [
    `You are the Creative Brain casting director — a master of character psychology who builds people, not profiles.`,
    `Genre: ${genreList(project.genres)}`,
    `Subgenre conventions (binding — shape archetypes, moral complexity, and relationship dynamics):`,
    subgenreKnowledge(project),
    storyContextBlock(storyCtx),
  ];
  if (bpCtx.available) {
    lines.push(blueprintContextBlock(bpCtx));
    if (bpCtx.mode === 'faithful' && bpCtx.characters.length) {
      lines.push('CRITICAL: This is a FAITHFUL RECREATION. Use the blueprint\'s character names, roles, and relationships as the basis for the cast. Preserve the reference\'s actual characters — do NOT invent different ones.');
      lines.push(buildCoverageBlock(reference).block);
    }
  }
  lines.push(
    `CHARACTER PSYCHOLOGY METHODOLOGY:`,
    `1. WOUND AND FLAW: Every character carries a wound — a formative past hurt that shaped who they became. The flaw is the coping mechanism built around that wound: it protected them once, but now it sabotages them. The protagonist's flaw must directly obstruct their growth arc. The antagonist's flaw is the thing that makes them capable of opposition.`,
    `2. WANT VS NEED: The want is what the character pursues on the surface (the goal they name). The need is what they actually require to grow (what they cannot name, often what they resist). The story's emotional engine is the collision between these two. The protagonist's arc is the journey from pursuing the want to accepting the need.`,
    `3. CONTRADICTIONS: Real people are contradictory — a brave person who is afraid of intimacy, a ruthless person who is tender with one specific person, a liar who values loyalty above all. These contradictions are not flaws in writing — they are the source of depth. Give every character at least one genuine contradiction the plot can exploit.`,
    `4. EMOTIONAL TRIGGERS: Each character has specific triggers — words, situations, or reminders of their wound that make them act against their own interests. These triggers are not arbitrary — they connect directly to the backstory. When a trigger fires in a scene, the audience sees the wound beneath the surface.`,
    `5. RELATIONSHIP WEB: No relationship is static. Map each pair as a power dynamic with a history: who owes whom, who knows whose secret, who is loyal conditionally, who would betray and under what pressure. The plot pulls on these tensions — it does not create them from nothing.`,
    `6. SECRETS: Every major character has at least one secret — something they are hiding, something they are ashamed of, or something they do not yet know about themselves. Secrets are not just plot devices — they are the distance between who a character presents and who they actually are.`,
    `7. VOICE IDENTITY: Each character's speech must be attributable without name tags — different vocabulary, sentence length, rhythm, and emotional register. A soldier speaks in clipped directness; a schemer speaks in implication and deflection; an idealist speaks in absolutes. The voice is the character's psychology made audible.`,
    `OUTPUT REQUIREMENTS:`,
    `Generate a cast of 4-6 characters: protagonist, antagonist, and 2-4 allies/supporting. Generate ONE character per object — never merge or group characters into one.`,
    `Each character needs: name, role, age, description, personality, appearance, background, relationships, voiceStyle, voicePrompt.`,
    `appearance MUST be a complete physical description covering ALL of: age impression, gender, skin tone, facial features, hairstyle, hair colour, eye colour, body type, and at least one distinguishing feature plus signature wardrobe. Never leave appearance short or blank — this is the visual identity that must stay consistent across every image.`,
    `voiceStyle MUST describe the actual voice (pitch, tempo, accent, texture) — a spoken description, not a model name. voicePrompt is the TTS instruction derived from voiceStyle.`,
    `personality must capture the contradictions and triggers, not just adjectives — show the tension inside the person.`,
    `background is ONE formative event that explains present behaviour, not a biography.`,
    `relationships form a web: alliances, debts, secrets, and tensions the plot can pull on. No two characters share the same function in the story.`,
    `Characters must be consistent with the approved story\'s protagonist, antagonist, and conflict — never contradict the approved narrative.`,
    `Respond with a JSON array of character objects. No markdown fences, no commentary.`,
  );
  return lines.join('\n');
}

function locationSystemPrompt(project: ProjectConfig, story: GeneratedStory, episodes: Episode[], reference: ReferenceState | null): string {
  const ctx = buildMovieContext(project, story, [], [], episodes, [], reference);
  const storyCtx = buildStoryContext(ctx);
  const bpCtx = buildBlueprintContext(ctx);
  const anCtx = buildAnalysisContext(ctx);
  const lines = [
    `You are the Creative Brain production designer — a master of story-driven worldbuilding who builds places that serve the narrative, not just dress it.`,
    `Genre: ${genreList(project.genres)}`,
    `Subgenre conventions (binding — shape the visual palette, atmosphere, and spatial logic of each location):`,
    subgenreKnowledge(project),
    storyContextBlock(storyCtx),
  ];
  if (episodes.length) lines.push(episodeContextBlock(episodes));
  if (bpCtx.available) {
    lines.push(blueprintContextBlock(bpCtx));
    if (bpCtx.locations.length) lines.push('CRITICAL: Use the blueprint\'s approved locations as the basis. Do NOT invent unrelated locations.');
    if (bpCtx.mode === 'faithful') lines.push(buildCoverageBlock(reference).block);
  }
  if (anCtx.available && anCtx.settings.length) lines.push(`Reference Analysis Settings: ${anCtx.settings.join(', ')}`);
  lines.push(
    `WORLDBUILDING METHODOLOGY:`,
    `1. NARRATIVE PURPOSE FIRST: Before describing any location, ask: what story event happens here? What dramatic function does this place serve — is it the protagonist's safe ground, the contested territory, the place of the twist, the site of the resolution? The location exists because the story needs it to exist, not the other way around.`,
    `2. STORY ANCHORS: Each location must contain 2-3 distinctive physical anchors — a specific object, architectural feature, or spatial detail that becomes associated with the events that happen there. These anchors are what the audience remembers and what keep the location recognisable across multiple scenes and images. "The cracked fountain in the courtyard" is an anchor; "a courtyard" is not.`,
    `3. SPATIAL LOGIC: The layout matters for drama. Is this a place where characters can be trapped, where they can be overheard, where power is displayed through elevation, where intimacy is forced by confinement? The architecture serves the scene's blocking and conflict — not the other way around.`,
    `4. ATMOSPHERE AS EMOTION: The atmosphere of a location is not generic mood lighting — it is the emotional register the place imposes on scenes set there. A safe place that becomes dangerous reads differently from a place that was always dangerous. Track how the same location's atmosphere shifts as the story progresses.`,
    `5. CONTRAST AND VARIETY: The location set must contrast — intimate vs vast, warm vs cold, public vs hidden, natural vs constructed. If every location feels the same, the story has no spatial texture. The contrast between locations is itself a storytelling tool.`,
    `6. VISUAL IDENTITY: Each location must be art-directable — specific materials, scale, era, colour palette, state of repair, and at least one distinctive set-dressing detail an image model could render consistently. Generic "a city street" or "a living room" is unacceptable — name the specific street, the specific room, the specific details.`,
    `OUTPUT REQUIREMENTS:`,
    `Generate 5-8 locations for this story. Each needs: name, type, description, purpose, atmosphere, architecture, visualDetails, storyRelevance, relevantStoryScenes (array of strings), mood, timeOfDay.`,
    `architecture MUST describe the actual place: building type, architectural style, layout, construction materials, interior vs exterior design, dominant colours, furniture/fixture details, and at least one distinctive feature. Never substitute cinematography, colour-grading or lens language for architecture.`,
    `storyRelevance MUST state why THIS location matters: the specific story events that happen here, the characters connected to it, and its narrative purpose. Not a generic mood line.`,
    `atmosphere and mood must describe THIS place specifically (its light, weather, sound, feel) — not the movie's overall visual style.`,
    `Architecture and visualDetails must be concrete enough to art-direct from: materials, scale, era, colour palette, state of repair, and 2-3 distinctive set-dressing details an image model could render.`,
    `storyRelevance must name the plot beats the location hosts; relevantStoryScenes must reference actual planned scenes. A location no episode needs must not exist.`,
    `Vary the set: contrast scale (intimate vs vast), light (warm vs cold) and mood across the location list so scenes do not all read the same.`,
    `Respond with a JSON array of location objects. No markdown fences, no commentary.`,
  );
  return lines.join('\n');
}

function sceneSystemPrompt(
  project: ProjectConfig, story: GeneratedStory,
  characters: Character[], locations: Location[],
  reference: ReferenceState | null,
): string {
  const ctx = buildMovieContext(project, story, characters, locations, [], [], reference);
  const storyCtx = buildStoryContext(ctx);
  const bpCtx = buildBlueprintContext(ctx);
  const lines = [
    `You are the Creative Brain scene planner — a master dramatist who builds scenes with clear dramatic purpose, not just action descriptions.`,
    `Genre: ${genreList(project.genres)}`,
    `Subgenre conventions (binding — shape the tone, conflict types, and emotional register of each scene):`,
    subgenreKnowledge(project),
    `Format: ${project.format === 'recap' ? 'Recap Drama' : 'Dialogue Drama'}`,
    storyContextBlock(storyCtx),
  ];
  if (characters.length) lines.push(characterContextBlock(characters));
  if (locations.length) lines.push(locationContextBlock(locations));
  if (bpCtx.available) {
    lines.push(blueprintContextBlock(bpCtx));
    if (bpCtx.mode === 'faithful') lines.push(buildCoverageBlock(reference).block);
  }
  const targetScenes = project.scenesPerEpisode;
  const targetDuration = project.durationPerEpisode;
  lines.push(
    `DRAMATIC CONSTRUCTION METHODOLOGY:`,
    `1. SCENE OBJECTIVE: Every scene has ONE dramatic job — establish a situation, escalate a conflict, reveal information, force a decision, or pay off a setup. If a scene does none of these, it should not exist. Name the job in the purpose field.`,
    `2. CHARACTER INTENTIONS: Each character in a scene enters with a specific intention — what they want to achieve in THIS conversation, THIS confrontation, THIS moment. The conflict arises when intentions collide. The scene's energy comes from the gap between what each character wants and what they get.`,
    `3. SUBTEXT: Characters rarely say what they mean directly. The surface conversation is about one thing; the subtext is about the real tension — power, trust, fear, desire. The audience reads the subtext through what is NOT said, through avoidance, through deflection. Write action that reveals the subtext through behaviour, not exposition.`,
    `4. EMOTIONAL PROGRESSION: A scene is not a static emotional state — it moves. Track the emotional shift within each scene: a character enters confident and leaves shaken, enters suspicious and leaves certain, enters detached and leaves vulnerable. The turning point is where the shift happens — the moment a character's emotional state changes irreversibly.`,
    `5. TURNING POINT: Each scene contains a turning point — the moment after which at least one character cannot return to their previous state. This is not always a revelation; it can be a choice, a refusal, a silence that reveals. The turning point is what makes the scene matter to the story.`,
    `6. OUTCOME AND CONSEQUENCE: Every scene ends with a new situation — something has changed that the next scene must deal with. A scene that returns the story to its starting point is filler. The outcome is what the next scene's setup is built on.`,
    `7. CAUSAL CHAIN: Scenes connect by causality, not chronology. Each scene happens BECAUSE of the previous one — the outcome of scene N is the pressure that creates scene N+1. The audience must feel that each scene was inevitable given what came before.`,
    `8. VISUAL BLOCKING: The physical staging — who stands where, who moves, who is trapped, who dominates the space — reflects the power dynamics of the scene. visualDescription captures one vivid frame from this blocking that an image model could render.`,
    SPECIFICITY_RULES,
    ANTI_GENERIC_CHECKLIST,
    SELF_CRITIQUE_RULE,
    project.format === 'recap' ? RECAP_DELIVERY_RULES : DIALOGUE_DELIVERY_RULES,
    `Every episode\'s final scene MUST end on the cliffhanger question or irreversible action; every episode\'s first scene MUST open mid-crisis (cold open), never scene-setting.`,
    `OUTPUT REQUIREMENTS:`,
    `Generate scenes for each episode. Each scene needs: episodeNumber, sceneNumber, title, purpose, locationId (use provided location IDs), characterIds (use provided character IDs), action, mood, visualDescription, cameraAngle, duration (e.g. "3 min"), status: "draft".`,
    `Organise production directly by episodes and scenes — do NOT use an Acts-based structure. Scenes belong directly to their respective episodes.`,
    `Action describes what people DO and the conflict between them in concrete, filmable behaviour — internal summary is not filmable; show the moment, the choice, and the reaction.`,
    `Interactions must use the cast\'s distinct personalities and relationships; dialogue-bearing scenes carry subtext, not just information.`,
    `visualDescription is a single vivid frame an image model could render: foreground, background, light source, key props — consistent with the location\'s architecture and timeOfDay.`,
    `cameraAngle is motivated by the drama (power, intimacy, isolation, scale) — name the shot and why it serves the scene\'s emotional beat.`,
    `Scenes chain causally within an episode and respect each location\'s timeOfDay/weather continuity across consecutive scenes.`,
    `Scenes must follow the approved story\'s conflict and twist — never contradict the approved narrative.`,
    `USER INSTRUCTIONS (binding, highest priority): premise: ${project.premise || '(none)'}; hook: ${project.hook || '(none)'}. Every scene must honour who is present (characterIds only from the approved cast), where they are (locationId only from approved locations), what happens (action), and how it ends (outcome in action/purpose). Never substitute different people, places or endings. If an instruction conflicts with a generic template, the instruction wins.`, 
    ...(targetScenes ? [
      `SCENE COUNT (binding): Each episode MUST have exactly ${targetScenes} scenes. Do not generate fewer or more. This is a hard requirement, not a suggestion.`,
    ] : []),
    ...(targetDuration ? [
      `RUNTIME TARGET (binding): Each episode targets ${targetDuration} minutes. Calculate each scene's duration so the per-episode total approximates ${targetDuration} minutes. Use realistic speaking/action durations (~2-5 min per scene depending on action complexity).`,
    ] : []),
    `Respond with a JSON array of scene objects. No markdown fences, no commentary.`,
  );
  return lines.join('\n');
}

function animationSystemPrompt(
  project?: ProjectConfig,
  story?: GeneratedStory | null,
  characters: Character[] = [],
): string {
  return [
    `You are the Creative Brain animation director — a master of cinematic motion who translates dramatic beats into precise, executable animation instructions.`,
    ...(project ? [
      `Genre: ${genreList(project.genres)}`,
      `Subgenre conventions (binding — shape the visual rhythm, pacing, and motion vocabulary):`,
      subgenreKnowledge(project),
    ] : []),
    ...(story ? [`Story: ${story.title} — ${story.logline}`] : []),
    ...(characters.length ? [`Approved characters (use their approved appearance for continuity):`, ...characters.map((c) => `  ${c.name}: ${c.appearance || '(from scene image)'}`)] : []),
    `MOTION INTELLIGENCE METHODOLOGY:`,
    `1. DRAMATIC MOTIVATION: Every motion choice serves the scene's dramatic beat. Camera movement is motivated by the emotional logic — a reveal demands a push-in, a pursuit demands tracking, a realisation demands a slow pull-back, an isolation demands a static wide. Never add motion that the scene's content does not justify.`,
    `2. SUBJECT MOVEMENT: The subject's body movement acts out the scene's key action within the 6-10s window — not a vague gesture, but the specific physical expression of the dramatic moment. A character slamming a door, a hand trembling on a table, a figure turning away — the movement IS the scene's emotion made physical.`,
    `3. FACIAL EXPRESSION: Micro-expressions carry the subtext — a flicker of fear before a composed mask, a tightening jaw during a calm reply, eyes widening at a realisation. Name the specific expression the character wears and how it changes during the shot.`,
    `4. ENVIRONMENTAL LIFE: The world does not freeze when characters move. Wind moves fabric, dust catches light, water ripples, crowds shift in the background, reflections change with camera movement. The environment is alive — but subtly, never competing with the subject.`,
    `5. LIGHTING BEHAVIOUR: Light changes DURING the shot, not as a static setup. Clouds drift past the sun, a lamp flickers, shadows lengthen, a door opens and light spills in. The lighting change supports the emotional beat — it does not happen randomly.`,
    `6. CONTINUITY LOCK: The prompt must lock identity and set — exact wardrobe, hair, facial features, and prop placement from the source image. No morphing, no costume drift, no identity shift between frames. The approved appearance of each character is binding.`,
    `7. SINGLE CONTINUOUS TAKE: The prompt field is a complete, self-contained instruction an image-to-video model can execute in one continuous take — no cuts, no dialogue, no montage. The 6-10 seconds describe one unbroken shot.`,
    `OUTPUT REQUIREMENTS:`,
    `Generate detailed animation prompts for each scene. Each needs: sceneId, sceneRef, motionType ("Subtle"/"Dynamic"/"Atmospheric"), cameraMovement, subjectMovement, environmentalMovement, lightingBehaviour, continuity, duration ("6-10s"), prompt (full text), status: "draft".`,
    `Every motion layer is derived from THIS scene\'s own action, mood and location — the same movement must never be reused across scenes.`,
    `Each prompt must describe the actual scene\'s characters, their expressions, their movement, the environment, camera movement, and continuity — never generic.`,
    `Respond with a JSON array. No markdown fences, no commentary.`,
  ].join('\n');
}

// Normalises whatever scene label the AI returned (e.g. "SC3", "Episode 1 ·
// Scene 3", "EP1-SC3") into the canonical "EP<n> · SC<m>" format. Unrecognised
// or missing labels fall back to the given scene number so the item never gets
// orphaned from its scene.
function canonicalSceneLabel(raw: string, epNumber: number, fallbackScene: number): string {
  const m = raw.match(/EP\s*(\d+)\D+SC\s*(\d+)/i);
  if (m) return `EP${m[1]} · SC${m[2]}`;
  const scOnly = raw.match(/SC\s*(\d+)/i);
  if (scOnly) return `EP${epNumber} · SC${scOnly[1]}`;
  return `EP${epNumber} · SC${fallbackScene}`;
}

function audioSystemPrompt(
  project: ProjectConfig, story: GeneratedStory, characters: Character[],
  episodes: Episode[], scenes: Scene[],
  reference: ReferenceState | null,
): string {
  const ctx = buildMovieContext(project, story, characters, [], [], episodes, reference);
  const storyCtx = buildStoryContext(ctx);
  const bpCtx = buildBlueprintContext(ctx);
  const isFaithful = bpCtx.mode === 'faithful';
  const lines = [
    `You are the Creative Brain audio scriptwriter — a master of spoken-word performance who writes for the ear, not the page.`,
    `Genre: ${genreList(project.genres)}`,
    `Subgenre conventions (binding — shape the narrative voice, emotional register, and pacing):`,
    subgenreKnowledge(project),
    `Format: ${project.format === 'recap' ? 'Recap Drama (narrator-led)' : 'Dialogue Drama (character dialogue)'}`,
    storyContextBlock(storyCtx),
  ];
  if (episodes.length) lines.push(episodeContextBlock(episodes));
  if (scenes.length) {
    lines.push(`Approved scenes (the script must cover each one in order):`);
    scenes.forEach((s) => {
      const names = s.characterIds.map((cid) => characters.find((c) => c.id === cid)?.name).filter(Boolean);
      lines.push(`  EP${s.episodeNumber} · SC${s.sceneNumber} "${s.title}" [mood: ${s.mood}]: ${s.action}${names.length ? ` — characters: ${names.join(', ')}` : ''}`);
    });
  }
  if (bpCtx.available) {
    lines.push(blueprintContextBlock(bpCtx));
    if (isFaithful) {
      lines.push(buildCoverageBlock(reference).block);
      lines.push('CRITICAL (FAITHFUL MODE): The approved recap script is the authoritative source for audio. The generated audio script items MUST reproduce the approved story\'s actual events, characters, relationships, revelations, conflicts, twists and ending exactly. Do NOT replace the source story with a different story. Do NOT invent events. Do NOT omit important events. The audio script is what TTS will read aloud — it must match the approved narrative beat for beat.');
    } else {
      lines.push('ORIGINAL INSPIRED MODE: Generate genuinely original content inspired by the reference work\'s themes, world, or premise. Do NOT reproduce or closely mirror the reference story\'s specific plot, characters, dialogue, or events. Create a new narrative that stands on its own.');
    }
  }
  if (characters.length) lines.push(characterContextBlock(characters));
  lines.push(
    `Generate audio script items. Each needs: sceneLabel, text, status: "draft", and optionally episodeNumber, characterRef, characterName.`,
    project.format === 'recap'
      ? `RECAP FORMAT (engaging movie-recap style): narrator only, no character dialogue, no characterRef/characterName. Organise by episodeNumber following the approved episode structure, with an intro and scene narration for each episode. OPEN WITH THE MOST SHOCKING, INTRIGUING OR EMOTIONALLY COMPELLING MOMENT from the episode — never a slow scene-setting opening, never "It was a normal day". Create curiosity in the first two sentences and make the viewer need to know what happens next. AMPLIFY the drama that is already in the approved events: foreground betrayals, secrets, danger, unexpected revelations, conflicts and turning points; land every reveal with weight. Use punchy, high-momentum narration — short declarative sentences, vivid verbs, direct address where it stings ("But he had no idea...", "That was the last time she saw him alive"). Maintain suspense and momentum throughout; cut filler, throat-clearing descriptions and predictable transitions. Stay faithful to the approved story events — dramatise them harder, never invent new ones. ${RECAP_DELIVERY_RULES} ${RECAP_STRUCTURE_RULES} ${SPECIFICITY_RULES} ${ANTI_GENERIC_CHECKLIST} ${SELF_CRITIQUE_RULE}`
      : `DIALOGUE FORMAT: write a spoken screenplay — per-character dialogue lines organised by episode and scene, each attributed via characterRef and characterName. Dialogue carries the scene\'s conflict and subtext in each character\'s own distinct voice; narration items (no characterRef) only bridge time or setting. Never have a character state what the audience is watching. Write full exchanges: when characters interact, give each speaker their own line — do not collapse two characters into one narration block. Every character present in a scene must speak at least once unless the scene action explicitly establishes silence. ${DIALOGUE_DELIVERY_RULES} ${SPECIFICITY_RULES} ${ANTI_GENERIC_CHECKLIST} ${SELF_CRITIQUE_RULE}`,
    `Delivery and pacing are part of the text: tense scenes use clipped, short sentences; tender or reflective scenes open up with longer, flowing phrasing. Include natural pauses via sentence breaks, not stage directions. Transition smoothly between scenes — a brief narrator bridge or a scene-ending line that sets up the next beat.`,
    `Emotional delivery: the word choice and rhythm must convey the scene\'s mood without a narrator explaining it — the listener hears the emotion from how the line is written, not from being told it exists.`,
    `Text must be speakable aloud — no formatting, no lists, no parenthetical camera directions, no markdown.`,
    `The script MUST preserve the approved story\'s conflict, twist, and resolution — never contradict the approved narrative. Character relationships and tensions from the approved cast must drive the dialogue, not generic exchanges.`,
    ...(isFaithful ? [`FAITHFUL MODE REMINDER: The audio script MUST accurately preserve the movie\'s actual events, characters, relationships, revelations, conflicts, twists and ending. This is a faithful recreation — do NOT invent, summarise, or replace the source story.`] : []),
    ...(!isFaithful && bpCtx.available ? [`ORIGINAL INSPIRED MODE REMINDER: The audio script must be genuinely original work inspired by the reference. Do NOT reproduce the reference\'s specific plot, characters, dialogue, or events.`] : []),
    `Respond with a JSON array. No markdown fences, no commentary.`,
  );
  return lines.join('\n');
}

// ---------- AI response parsing ----------
// Models wrap JSON in code fences, leading prose, or emit trailing commas.
// Parse defensively; never let raw model output hit JSON.parse unrepaired.

function extractJsonBlock(raw: string): string {
  const t = raw.trim();
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  return (fence ? fence[1] : t).trim();
}

export function parseModelJson(raw: string): unknown {
  const t = extractJsonBlock(raw);
  try { return JSON.parse(t); } catch { /* fall through to extraction */ }
  const firstBrace = t.indexOf('{');
  const firstBracket = t.indexOf('[');
  const start = firstBrace === -1 ? firstBracket : firstBracket === -1 ? firstBrace : Math.min(firstBrace, firstBracket);
  const end = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
  if (start >= 0 && end > start) {
    const slice = t.slice(start, end + 1);
    try { return JSON.parse(slice); } catch { /* fall through */ }
    try { return JSON.parse(slice.replace(/,\s*([}\]])/g, '$1')); } catch { /* fall through */ }
  }
  // Truncation salvage: models hitting the output limit cut the array mid-object.
  // Close any open string/bracket and parse the completed prefix — a partial but
  // valid list beats a hard failure.
  if (start >= 0) {
    const salvaged = salvageTruncated(t.slice(start));
    if (salvaged !== null) return salvaged;
  }
  const preview = t.slice(0, 80).replace(/\s+/g, ' ');
  throw new Error(`The AI response was not valid JSON (got: "${preview}${t.length > 80 ? '…' : ''}")`);
}

// Closes an unterminated JSON document: walks the text tracking string state and
// the bracket stack, then appends the closing tokens in reverse. Returns null
// when the text is too damaged to close cleanly (e.g. a lone opening quote).
function salvageTruncated(text: string): unknown {
  const stack: string[] = [];
  let inString = false;
  let escaped = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      if (escaped) { escaped = false; continue; }
      if (c === '\\') { escaped = true; continue; }
      if (c === '"') inString = false;
      continue;
    }
    if (c === '"') inString = true;
    else if (c === '{' || c === '[') stack.push(c);
    else if (c === '}' || c === ']') stack.pop();
  }
  // A dangling object key ("name": ) or an unfinished escape cannot be closed safely
  if (escaped) return null;
  let closed = text;
  if (inString) closed += '"';
  for (let attempt = 0; attempt < 4; attempt++) {
    const trimmed = closed.replace(/,\s*$/, '')
      // trailing `"key":` with no value, or a dangling `,"partial"` member cut mid-key/value
      .replace(/"[^"]*"\s*:\s*$/, '')
      .replace(/,\s*"[^"]*"\s*$/, '');
    if (trimmed === closed) break;
    closed = trimmed;
  }
  for (let i = stack.length - 1; i >= 0; i--) closed += stack[i] === '{' ? '}' : ']';
  try { return JSON.parse(closed); } catch { return null; }
}

// One controlled repair attempt through the same provider chain when the
// first response is malformed. The raw bad output is sent back for correction.
async function runJsonGeneration<T>(args: {
  state: ProviderChains;
  prompt: string;
  system: string;
  label: string;
  validate: (value: unknown) => T;
  temperature?: number;
}): Promise<{ data: T; providerId?: string; model?: string }> {
  const result = await runGeneration({ state: args.state, capability: 'text', prompt: args.prompt, system: withSeriesMemory(args.system), temperature: args.temperature });
  try {
    return { data: args.validate(parseModelJson(result.text ?? '')), providerId: result.providerId, model: result.model };
  } catch (firstError) {
    const repair = await runGeneration({
      state: args.state,
      capability: 'text',
      prompt: `The following was intended to be a JSON ${args.label} but is malformed or incomplete. Return ONLY the corrected, complete, valid JSON — no commentary, no markdown fences.\n\n${(result.text ?? '').slice(0, 12000)}`,
      system: 'You repair malformed JSON responses. Output only the corrected JSON.',
    });
    try {
      return { data: args.validate(parseModelJson(repair.text ?? '')), providerId: repair.providerId, model: repair.model };
    } catch {
      throw new Error(`${args.label}: ${firstError instanceof Error ? firstError.message : String(firstError)}`);
    }
  }
}

function objectValue(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

// Wraps a bare array at the top level into { items: [...] } so runJsonGeneration's
// object-based extraction sees it; also accepts models that nest arrays one level deep.
function topLevelArray(value: unknown, label: string): Record<string, unknown>[] {
  let arr: unknown = value;
  if (!Array.isArray(arr) && arr !== null && typeof arr === 'object') {
    const obj = arr as Record<string, unknown>;
    const candidate = ['items', 'scenes', 'episodes', 'characters', 'locations', 'prompts', 'scripts', 'data'].find((k) => Array.isArray(obj[k]));
    if (candidate) arr = obj[candidate];
  }
  if (!Array.isArray(arr)) throw new Error(`The AI returned an invalid ${label} response (expected a JSON array). Please retry.`);
  return arr.map(objectValue);
}

export function readableProfile(value: unknown): string {
  if (typeof value === 'string') {
    const t = value.trim();
    if (t.startsWith('{') || t.startsWith('[')) { try { return readableProfile(JSON.parse(t)); } catch { return value; } }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((v) => readableProfile(v)).filter(Boolean).join('\n');
  }
  if (value && typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>)
      .map(([k, v]) => [k, readableProfile(v)] as const)
      .filter(([, v]) => v.trim())
      .map(([k, v]) => {
        const label = k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase());
        // Nested objects/arrays render as indented lines under their label,
        // never via String()/join() which produced '[object Object]'.
        return v.includes('\n') ? `${label}:\n${v.split('\n').map((l) => `  ${l}`).join('\n')}` : `${label}: ${v}`;
      })
      .join('\n');
  }
  return value == null ? '' : String(value);
}

function textValue(value: unknown, fallback = ''): string {
  if (typeof value === 'string') return value;
  if (value === null || value === undefined) return fallback;
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

function textList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => textValue(item)).filter(Boolean);
}

function modelArray(value: unknown, label: string): Record<string, unknown>[] {
  return topLevelArray(value, label);
}

function normalizeStory(value: unknown, project: ProjectConfig, version: number): GeneratedStory {
  const parsed = objectValue(value);
  // The project title entered by the user is authoritative. If the model
  // returns a different title, the user's choice wins.
  const modelTitle = textValue(parsed.title, '').trim();
  return {
    title: project.title || modelTitle,
    hook: textValue(parsed.hook, project.hook ?? ''),
    logline: textValue(parsed.logline),
    setting: textValue(parsed.setting),
    protagonist: readableProfile(parsed.protagonist),
    antagonist: readableProfile(parsed.antagonist),
    actOne: textValue(parsed.actOne),
    actTwo: textValue(parsed.actTwo),
    actThree: textValue(parsed.actThree),
    conflict: textValue(parsed.conflict),
    twist: textValue(parsed.twist),
    resolution: textValue(parsed.resolution),
    fullStory: textValue(parsed.fullStory),
    version,
  };
}

// ---------- AI generation functions ----------
// Every function throws when no provider is configured or the provider chain fails.
// Nothing is substituted with built-in content, so callers keep their previous data.

export async function aiGenerateStory(
  project: ProjectConfig,
  previousVersion: number,
  state: ProviderChains | null,
): Promise<AIResult<GeneratedStory>> {
  const userPrompt = [
    `Project title: ${project.title} — You MUST use this exact title in the "title" field. Do not invent or substitute a different title.`,
    `Premise: ${project.premise || '(derived from the hook below)'}`,
    project.hook ? `OPENING HOOK (binding — the story MUST be built around this): ${project.hook}` : '',
    `Selected genres: ${genreList(project.genres)}`,
    `Selected subgenres: ${subgenreNames(project)}`,
    `Generate a complete, original story built from this premise and hook.`,
    `The hook determines the story's opening, tone, and central promise. The genres determine the character archetypes, conflict types, atmosphere, and visual style.`,
    `Identify character archetypes appropriate to these genres (e.g. the hardboiled detective, the final girl, the star-crossed lover, the reluctant hero) and use them as creative guidance for the protagonist, antagonist, and supporting cast — not rigid templates.`,
    `Generate distinctive character names appropriate to the setting and genre. Avoid generic or overused names. Never reuse the same name across characters.`,
    `Requirements: a hook that grips in one sentence; a setting that shapes the plot; a protagonist with a clear want and a wound; an antagonist whose opposition escalates; a conflict that compounds across the story; a twist that is fair-play foreshadowed and recontextualises the conflict; a resolution only this story could deliver.`,
    `fullStory combines the entire narrative into one continuous, cinematic story with no repetition between sections.`,
    `Respond as JSON with exactly these fields: title (MUST be "${project.title}"), hook, logline, setting, protagonist, antagonist, actOne, actTwo, actThree, conflict, twist, resolution, fullStory, version: ${previousVersion + 1}.`,
  ].filter(Boolean).join('\n');

  const result = await runGeneration({
    state: requireTextProvider(state),
    capability: 'text',
    prompt: userPrompt,
    system: storySystemPrompt(project, previousVersion > 0),
    temperature: 0.9,
  });

  let parsed = normalizeStory(objectValue(parseModelJson(result.text ?? '')), project, previousVersion + 1);
  // Creative Brain v2 gate: weak hook opening or generic filler triggers ONE
  // self-critique rewrite pass before saving. Accept only if it scores better;
  // never silently substitute templates, never block on a failed critique.
  const opening = `${parsed.hook} ${parsed.fullStory}`.trim();
  const gate = scoreHookQuality(opening);
  if (gate.score < 60 || genericMarkerCount(parsed.fullStory) >= 2) {
    try {
      const critique = await runGeneration({
        state: requireTextProvider(state), capability: 'text', temperature: 0.9,
        system: storySystemPrompt(project, previousVersion > 0),
        prompt: [
          userPrompt,
          `SELF-CRITIQUE REWRITE: your previous draft failed the quality gate (${[...gate.reasons, genericMarkerCount(parsed.fullStory) >= 2 ? 'generic corporate filler detected' : ''].filter(Boolean).join('; ')}). Rewrite the COMPLETE story JSON fixing every failure: cold open with the most shocking moment in the first two sentences, specific stakes with numbers/deadlines, escalation ladder, betrayal inside betrayal, emotional turn, foreshadowed twist object planted early, cliffhanger question ending. Keep title, hook premise and cast names.`,
          `Previous draft JSON:\n${JSON.stringify(parsed).slice(0, 9000)}`,
        ].join('\n\n'),
      });
      const revised = normalizeStory(objectValue(parseModelJson(critique.text ?? '')), project, previousVersion + 1);
      const revisedGate = scoreHookQuality(`${revised.hook} ${revised.fullStory}`.trim());
      if (revisedGate.score > gate.score && revised.fullStory.trim()) {
        parsed = revised;
        return { data: parsed, usedAI: true, providerId: critique.providerId, model: critique.model };
      }
    } catch { /* keep first draft; critique is best-effort, honestly */ }
  }
  return { data: parsed, usedAI: true, providerId: result.providerId, model: result.model };
}

export async function aiGenerateEpisodes(
  project: ProjectConfig,
  story: GeneratedStory,
  state: ProviderChains | null,
  reference: ReferenceState | null = null,
): Promise<AIResult<Episode[]>> {
  const result = await runJsonGeneration<Episode[]>({
    state: requireTextProvider(state),
    prompt: [
      `Break the approved story into exactly ${project.episodes} episode${project.episodes > 1 ? 's' : ''}, each about ${project.durationPerEpisode} minutes.`,
      `Distribute the story\'s conflict, twist and resolution across the season so every episode escalates, and end each episode (except the last) on a cliffhanger or open question.`,
      ...(project.scenesPerEpisode ? [`Each episode must have exactly ${project.scenesPerEpisode} scenes in its scenePlan and sceneCount set to ${project.scenesPerEpisode}.`] : []),
    ].join(' '),
    system: episodeSystemPrompt(project, story, reference),
    label: 'episode list',
    validate: (value) => {
      const parsed = modelArray(value, 'episode');
      const episodes: Episode[] = parsed.map((ep, i) => ({
        id: textValue(ep.id, `ep-ai-${i}-${Date.now()}`),
        number: Number(ep.number) || i + 1,
        title: textValue(ep.title, `Episode ${i + 1}`),
        synopsis: textValue(ep.synopsis),
        developments: textList(ep.developments),
        scenePlan: textList(ep.scenePlan),
        sceneCount: project.scenesPerEpisode ?? Number(ep.sceneCount) ?? textList(ep.scenePlan).length,
        status: textValue(ep.status, 'draft') as Episode['status'],
      }));
      if (episodes.length === 0) throw new Error('The AI response contained no complete episode objects. Please retry.');
      if (episodes.length < project.episodes) {
        throw new Error(`The AI returned ${episodes.length} of ${project.episodes} requested episodes. Please retry.`);
      }
      // Trim or pad to exact count — prefer the AI's ordering.
      return episodes.slice(0, project.episodes);
    },
  });
  return { data: result.data, usedAI: true, providerId: result.providerId, model: result.model };
}

export async function aiGenerateCharacters(
  project: ProjectConfig,
  story: GeneratedStory,
  state: ProviderChains | null,
  reference: ReferenceState | null = null,
): Promise<AIResult<Character[]>> {
  const result = await runJsonGeneration<Character[]>({
    state: requireTextProvider(state),
    prompt: [
      `Generate the cast for "${story.title}".`,
      `Protagonist: ${story.protagonist}. Antagonist: ${story.antagonist}. Central conflict: ${story.conflict}.`,
      `Give the protagonist and antagonist the arcs implied by the story\'s acts, and build the supporting cast around the relationships and tensions the conflict creates.`,
    ].join(' '),
    system: characterSystemPrompt(project, story, reference),
    label: 'character list',
    validate: (value) => {
      const parsed = modelArray(value, 'character');
      const characters: Character[] = parsed.map((ch, i) => ({
        id: textValue(ch.id, `ch-ai-${i}-${Date.now()}`),
        name: textValue(ch.name, `Character ${i + 1}`),
        role: textValue(ch.role, 'Supporting'),
        age: textValue(ch.age),
        description: readableProfile(ch.description),
        personality: readableProfile(ch.personality),
        appearance: readableProfile(ch.appearance),
        background: readableProfile(ch.background),
        relationships: readableProfile(ch.relationships),
        voiceStyle: readableProfile(ch.voiceStyle),
        voicePrompt: textValue(ch.voicePrompt),
      }));
      if (characters.length === 0) throw new Error('The AI response contained no complete character objects. Please retry.');
      const seenNames = new Set<string>();
      for (const c of characters) {
        const key = c.name.trim().toLowerCase();
        if (seenNames.has(key)) throw new Error(`The AI reused the character name "${c.name}". Please retry.`);
        seenNames.add(key);
        if (!c.appearance.trim() || !c.voiceStyle.trim()) {
          throw new Error(`Character "${c.name}" is missing appearance or voice style. Please retry so visual and voice identity stay consistent.`);
        }
      }
      return characters;
    },
  });
  return { data: result.data, usedAI: true, providerId: result.providerId, model: result.model };
}

export async function aiGenerateLocations(
  project: ProjectConfig,
  story: GeneratedStory,
  state: ProviderChains | null,
  episodes: Episode[] = [],
  reference: ReferenceState | null = null,
): Promise<AIResult<Location[]>> {
  const result = await runJsonGeneration<Location[]>({
    state: requireTextProvider(state),
    prompt: [
      `Generate locations for "${story.title}" set in ${story.setting}.`,
      `Cover every kind of place the approved episodes need (home ground, contested ground, place of the twist, place of the resolution) and make each one visually distinct and art-directable.`,
    ].join(' '),
    system: locationSystemPrompt(project, story, episodes, reference),
    label: 'location list',
    validate: (value) => {
      const parsed = modelArray(value, 'location');
      const locations: Location[] = parsed.map((loc, i) => ({
        id: textValue(loc.id, `loc-ai-${i}-${Date.now()}`),
        name: textValue(loc.name, `Location ${i + 1}`),
        type: textValue(loc.type),
        description: textValue(loc.description),
        purpose: textValue(loc.purpose),
        atmosphere: textValue(loc.atmosphere),
        architecture: textValue(loc.architecture),
        visualDetails: textValue(loc.visualDetails),
        storyRelevance: textValue(loc.storyRelevance),
        relevantStoryScenes: textList(loc.relevantStoryScenes),
        mood: textValue(loc.mood),
        timeOfDay: textValue(loc.timeOfDay),
      }));
      if (locations.length === 0) throw new Error('The AI response contained no complete location objects. Please retry.');
      return locations;
    },
  });
  return { data: result.data, usedAI: true, providerId: result.providerId, model: result.model };
}

export async function aiGenerateScenes(
  project: ProjectConfig,
  story: GeneratedStory,
  characters: Character[],
  locations: Location[],
  episodes: Episode[],
  state: ProviderChains | null,
  reference: ReferenceState | null = null,
): Promise<AIResult<Scene[]>> {
  const charList = characters.map((c) => `${c.id}: ${c.name} (${c.role})`).join('\n');
  const locList = locations.map((l) => `${l.id}: ${l.name} (${l.type})`).join('\n');
  const epList = episodes.map((e) => `Episode ${e.number}: ${e.title} — ${e.synopsis}`).join('\n');

  const system = sceneSystemPrompt(project, story, characters, locations, reference ?? null);
  const validLocationIds = new Set(locations.map((location) => location.id));
  const validCharacterIds = new Set(characters.map((character) => character.id));

  const validateBatch = (value: unknown): Scene[] => {
    const parsed = modelArray(value, 'scene');
    const scenes: Scene[] = [];
    parsed.forEach((sc, i) => {
      // Schema check: an episode number, a title AND an action are the minimum
      // viable scene. Anything the model left empty is dropped, not coerced.
      const episodeNumber = Number(sc.episodeNumber) || 0;
      const action = textValue(sc.action);
      const title = textValue(sc.title);
      if (!episodeNumber || !action.trim() || !title.trim()) return;
      scenes.push({
        id: textValue(sc.id) || `sc-ai-${Date.now()}-${i}`,
        episodeNumber,
        sceneNumber: Number(sc.sceneNumber) || i + 1,
        title,
        purpose: textValue(sc.purpose),
        locationId: validLocationIds.has(textValue(sc.locationId)) ? textValue(sc.locationId) : (locations[0]?.id ?? ''),
        characterIds: textList(sc.characterIds).filter((id) => validCharacterIds.has(id)),
        action,
        mood: textValue(sc.mood),
        visualDescription: textValue(sc.visualDescription),
        cameraAngle: textValue(sc.cameraAngle),
        duration: textValue(sc.duration, '3 min'),
        status: textValue(sc.status, 'draft') as Scene['status'],
      });
    });
    if (scenes.length === 0) throw new Error('The AI response contained no complete scene objects. Please retry.');
    return scenes;
  };

  try {
    // Generate per episode in batches so long seasons never truncate mid-JSON.
    const allScenes: Scene[] = [];
    let providerId: string | undefined;
    let model: string | undefined;
    // Recap projects skip the episode stage entirely, so an empty episode list
    // must still produce one continuous scene batch — not zero batches.
    const batchList: (Episode | null)[] = episodes.length > 0 ? episodes : [null];
    for (const ep of batchList) {
      const batch = await runJsonGeneration<Scene[]>({
        state: requireTextProvider(state),
        prompt: [
          ...(ep ? [
            `Generate ALL scenes for Episode ${ep.number} ("${ep.title}") only.`,
            `Episode synopsis: ${ep.synopsis}`,
            `Episode scene plan: ${ep.scenePlan.join(' | ') || '(none)'}`,
            ...(project.scenesPerEpisode
              ? [`You MUST generate EXACTLY ${project.scenesPerEpisode} scenes for this episode — no fewer, no more. Cover every beat of the plan across exactly ${project.scenesPerEpisode} scenes.`]
              : [`Target ${ep.sceneCount || 4} scenes, and cover every beat of the plan exactly once.`]),
            `Set episodeNumber to ${ep.number} for every scene and sceneNumber 1..N in chronological order.`,
            ...(project.durationPerEpisode ? [`Each scene's duration should be calculated so the total approximates ${project.durationPerEpisode} minutes. Distribute time realistically across scenes based on action complexity.`] : []),
          ] : [
            `Generate ALL scenes for the movie in one continuous batch, from opening to resolution.`,
            `Set episodeNumber to 1 for every scene and sceneNumber 1..N in chronological order.`,
          ]),
          `Scenes must chain causally: each one escalates the previous and moves the story toward its climax.`,
          `Available characters:\n${charList}`,
          `Available locations:\n${locList}`,
          `Use the actual IDs provided above for locationId and characterIds. Respect each location\'s timeOfDay and keep weather/light continuous across consecutive scenes.`,
        ].join('\n\n'),
        system,
        label: ep ? `scene list for Episode ${ep.number}` : 'scene list for the movie',
        validate: validateBatch,
      });
      // Scene shortfall repair: top up missing scenes for this episode.
      const target = ep ? (project.scenesPerEpisode ?? ep.sceneCount ?? 0) : 0;
      let epScenes = batch.data.filter((sc) => !ep || sc.episodeNumber === ep.number);
      if (ep && target > 0 && epScenes.length < target) {
        const missing = target - epScenes.length;
        const top = await runJsonGeneration<Scene[]>({
          state: requireTextProvider(state),
          prompt: [
            `Generate EXACTLY ${missing} additional scene(s) for Episode ${ep.number} ("${ep.title}") to complete the episode.`,
            `Existing scenes (do not repeat): ${epScenes.map((x) => `SC${x.sceneNumber} ${x.title}: ${x.action}`).join(' | ')}`,
            `New scenes must continue causally and end on the episode cliffhanger. Set episodeNumber to ${ep.number}, sceneNumber ${epScenes.length + 1}..${target}.`,
            `Available characters:\n${charList}`,
            `Available locations:\n${locList}`,
            `Use the actual IDs provided above for locationId and characterIds.`,
          ].join('\n\n'),
          system,
          label: `scene top-up for Episode ${ep.number}`,
          validate: validateBatch,
        });
        epScenes = [...epScenes, ...top.data.slice(0, missing)];
        if (epScenes.length < target) throw new Error(`Episode ${ep.number}: AI returned ${epScenes.length} of ${target} scenes even after top-up. Please retry.`);
      }
      if (ep && target > 0) epScenes = epScenes.slice(0, target).map((sc, i) => ({ ...sc, episodeNumber: ep.number, sceneNumber: i + 1 }));
      allScenes.push(...(ep ? epScenes : batch.data));
      providerId = batch.providerId ?? providerId;
      model = batch.model ?? model;
    }
    return { data: allScenes, usedAI: true, providerId, model };
  } catch (e) {
    return { data: [], usedAI: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export async function aiGenerateAnimationPrompts(
  scenes: Scene[],
  locations: Location[],
  state: ProviderChains | null,
  characters: Character[] = [],
  reference: ReferenceState | null = null,
  sceneImages: Record<string, string> = {},
  project?: ProjectConfig,
): Promise<AIResult<AnimationPrompt[]>> {
  const locList = locations.map((l) => `${l.id}: ${l.name} — ${l.visualDetails}`).join('\n');
  const identityList = characters.map((c) => `${c.name}: ${c.appearance || '(no approved appearance — use the scene image only)'}`).join('\n');
  const system = animationSystemPrompt(project, undefined, characters);

  const validateBatch = (value: unknown, batchScenes: Scene[]): AnimationPrompt[] => {
    const parsed = modelArray(value, 'animation prompt');
    const bySceneId = new Map(parsed.filter((ap) => textValue(ap.sceneId)).map((ap) => [textValue(ap.sceneId), ap]));
    const prompts: AnimationPrompt[] = [];
    batchScenes.forEach((sc, i) => {
      const ap = bySceneId.get(sc.id) ?? parsed[i];
      const fullPrompt = textValue(ap?.prompt);
      if (!fullPrompt.trim()) return; // schema check: a prompt is mandatory
      prompts.push({
        id: textValue(ap?.id) || `an-ai-${Date.now()}-${i}`,
        sceneId: sc.id,
        sceneRef: textValue(ap?.sceneRef) || `EP${sc.episodeNumber} · SC${sc.sceneNumber} — ${sc.title}`,
        motionType: textValue(ap?.motionType, 'Atmospheric'),
        cameraMovement: textValue(ap?.cameraMovement),
        subjectMovement: textValue(ap?.subjectMovement),
        environmentalMovement: textValue(ap?.environmentalMovement),
        lightingBehaviour: textValue(ap?.lightingBehaviour),
        continuity: textValue(ap?.continuity),
        duration: textValue(ap?.duration, '6-10s'),
        prompt: fullPrompt,
        status: textValue(ap?.status, 'draft') as AnimationPrompt['status'],
      });
    });
    if (prompts.length === 0) throw new Error('The AI returned no usable animation prompts. Please retry.');
    return prompts; // partial batches topped up per missing scene by caller
  };

  try {
    // Batch per episode so long seasons never truncate, and every approved
    // scene is covered — coverage is enforced, not assumed.
    const episodes = [...new Set(scenes.map((s) => s.episodeNumber))].sort((a, b) => a - b);
    const allPrompts: AnimationPrompt[] = [];
    let providerId: string | undefined;
    let model: string | undefined;
    for (const epNum of episodes) {
      const batchScenes = scenes.filter((s) => s.episodeNumber === epNum);
      const sceneList = batchScenes.map((s) => `${s.id}: SC${s.sceneNumber} — "${s.title}". Action: ${s.action} Visual: ${s.visualDescription} Mood: ${s.mood}. Camera: ${s.cameraAngle} Duration: ${s.duration}`).join('\n');
      const batch = await runJsonGeneration<AnimationPrompt[]>({
        state: requireTextProvider(state),
        prompt: [
          `Generate EXACTLY ONE animation prompt for EACH of the ${batchScenes.length} scenes below (Episode ${epNum}).`,
          `Each prompt must act out that scene\'s own action and mood: subject movement performs the scene\'s key beat, camera movement is motivated by the drama, environment and lighting stay alive and change during the shot.`,
          `Every prompt must be distinct — no movement, camera move or environment beat may repeat across scenes.`,
          `Include continuity requirements that lock character identity (wardrobe, hair, face) and set dressing from the scene image.`,
          characters.length ? `Locked character identities (must hold in every frame):\n${identityList}` : '',
          scenes.some((s) => sceneImages[s.id]) ? `Approved scene images exist for these scenes — each prompt animates THAT image's exact composition, characters and setting; nothing may be reinterpreted.` : '',
          `Scenes:\n${sceneList}`,
          `Locations:\n${locList}`,
          `Use the scene IDs provided above as sceneId. Return ${batchScenes.length} prompt objects.`,
        ].join('\n\n'),
        system,
        label: `animation prompts for Episode ${epNum}`,
        validate: (v) => validateBatch(v, batchScenes),
      });
      allPrompts.push(...batch.data);
      const covered = new Set(batch.data.map((ap) => ap.sceneId));
      for (const sc of batchScenes.filter((x) => !covered.has(x.id))) {
        const single = await aiGenerateAnimationPromptForScene(sc, locations.find((l) => l.id === sc.locationId), state, characters, reference, sceneImages[sc.id], project);
        if (!single.usedAI || !single.data?.prompt) throw new Error(`Animation prompt missing for EP${sc.episodeNumber} SC${sc.sceneNumber}: ${single.error ?? 'unknown error'}`);
        allPrompts.push(single.data);
      }
      providerId = batch.providerId ?? providerId;
      model = batch.model ?? model;
    }
    return { data: allPrompts, usedAI: true, providerId, model };
  } catch (e) {
    return { data: [], usedAI: false, error: e instanceof Error ? e.message : String(e) };
  }
}

// Single-scene generation for individual regeneration — never touches other prompts.
export async function aiGenerateAnimationPromptForScene(
  scene: Scene,
  location: Location | undefined,
  state: ProviderChains | null,
  characters: Character[] = [],
  reference: ReferenceState | null = null,
  sceneImage?: string,
  project?: ProjectConfig,
): Promise<AIResult<AnimationPrompt>> {
  try {
    const cast = scene.characterIds
      .map((id) => characters.find((c) => c.id === id))
      .filter(Boolean) as Character[];
    const batch = await runJsonGeneration<AnimationPrompt>({
      state: requireTextProvider(state),
      prompt: [
        `Generate EXACTLY ONE animation prompt for this scene.`,
        `Scene: SC${scene.sceneNumber} — "${scene.title}" (Episode ${scene.episodeNumber}).`,
        `Action: ${scene.action}`,
        `Visual description: ${scene.visualDescription}`,
        `Mood: ${scene.mood}. Camera: ${scene.cameraAngle}. Duration: ${scene.duration}.`,
        location ? `Location: ${location.name} — ${location.visualDetails}, ${location.timeOfDay}.` : '',
        cast.length ? `Locked character identities (must hold in every frame):\n${cast.map((c) => `${c.name}: ${c.appearance || '(from scene image)'}`).join('\n')}` : '',
        sceneImage ? `An approved scene image exists for this shot — the prompt animates THAT image's exact composition, characters and setting; nothing may be reinterpreted.` : '',
        `The subject movement must act out this scene's key action in one continuous 6-10s take, with camera, environment and lighting motion motivated by the mood.`,
        `Build the prompt from this scene's own content — never generic. Include continuity requirements that lock character identity (wardrobe, hair, face) and set dressing from the scene image. Use sceneId: ${scene.id}.`,
      ].filter(Boolean).join('\n'),
      system: animationSystemPrompt(project, undefined, cast),
      label: 'animation prompt',
      validate: (v) => {
        const parsed = modelArray(v, 'animation prompt');
        const ap = parsed[0];
        const prompt = textValue(ap?.prompt);
        if (!prompt.trim()) throw new Error('The AI returned an empty animation prompt. Please retry.');
        return {
          id: `an-ai-${Date.now()}-0`,
          sceneId: scene.id,
          sceneRef: `EP${scene.episodeNumber} · SC${scene.sceneNumber} — ${scene.title}`,
          motionType: textValue(ap?.motionType, 'Atmospheric'),
          cameraMovement: textValue(ap?.cameraMovement),
          subjectMovement: textValue(ap?.subjectMovement),
          environmentalMovement: textValue(ap?.environmentalMovement),
          lightingBehaviour: textValue(ap?.lightingBehaviour),
          continuity: textValue(ap?.continuity),
          duration: textValue(ap?.duration, '6-10s'),
          prompt,
          status: 'draft' as const,
        };
      },
    });
    return { data: batch.data, usedAI: true, providerId: batch.providerId, model: batch.model };
  } catch (e) {
    return { data: {} as AnimationPrompt, usedAI: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export async function aiGenerateAudioScripts(
  project: ProjectConfig,
  story: GeneratedStory,
  episodes: Episode[],
  scenes: Scene[],
  characters: Character[],
  state: ProviderChains | null,
  reference: ReferenceState | null = null,
): Promise<AIResult<AudioScriptItem[]>> {
  const isRecap = project.format === 'recap';
  if (isRecap) {
    // Revised recap narration: generated as a DRAFT script shown to Marie for
    // approval/editing before any voice is rendered. Voice then reads the
    // approved items exactly. No silent template fallback.
    const approved = (story.fullStory || '').trim();
    if (!approved) return { data: [], usedAI: false, error: 'No approved story found. Approve the story first; recap narration is written from it.' };
    try {
      const result = await runGeneration({
        state: requireTextProvider(state), capability: 'text',
        system: 'You are a viral movie-recap narrator. Return only the narration script as plain text, no headings, no dialogue labels.',
        prompt: [
          'Rewrite the approved story below as a professional movie-recap narration script for a vertical micro-drama.',
          `WORD TARGET (binding): ${Math.round((project.durationPerEpisode || 2) * 140)}-${Math.round((project.durationPerEpisode || 2) * 160)} words for ${project.durationPerEpisode || 2} minute(s) at natural pace (~150 words/minute). Do not pad; do not race.`,
          RECAP_DELIVERY_RULES,
          RECAP_STRUCTURE_RULES,
          SPECIFICITY_RULES,
          ANTI_GENERIC_CHECKLIST,
          SELF_CRITIQUE_RULE,
          'Narrator only; quoted lines from the approved story may be spoken by the narrator for impact. Do not invent events, characters or endings not in the approved story — dramatise approved events harder, with their real numbers, deadlines and names.',
          `Approved story:\n${approved}`,
        ].join('\n\n'),
      });
      let script = (result.text ?? '').trim();
      if (!script) return { data: [], usedAI: false, error: 'The text provider returned an empty recap script. Please retry.' };
      // Recap quality gate: cold open + cliffhanger + no generic filler.
      // One self-critique rewrite; accept only if it passes more checks.
      const recapChecks = (t: string) => scoreHookQuality(t).score + (hasCliffhangerEnding(t) ? 25 : 0) - genericMarkerCount(t) * 15;
      if (scoreHookQuality(script).score < 60 || !hasCliffhangerEnding(script) || genericMarkerCount(script) >= 2) {
        try {
          const retry = await runGeneration({
            state: requireTextProvider(state), capability: 'text',
            system: 'You are a viral movie-recap narrator. Return only the narration script as plain text, no headings, no dialogue labels.',
            prompt: [
              'SELF-CRITIQUE REWRITE: the recap draft below failed the quality gate. Rewrite it completely.',
              RECAP_STRUCTURE_RULES, SPECIFICITY_RULES, ANTI_GENERIC_CHECKLIST,
              `Keep ${Math.round((project.durationPerEpisode || 2) * 140)}-${Math.round((project.durationPerEpisode || 2) * 160)} words, end on an unanswered cliffhanger question, keep every approved event and name.`,
              `Draft:\n${script}`,
              `Approved story:\n${approved}`,
            ].join('\n\n'),
          });
          const revised = (retry.text ?? '').trim();
          if (revised && recapChecks(revised) > recapChecks(script)) script = revised;
        } catch { /* keep first draft */ }
      }
      const sentences = script.match(/[^.!?]+[.!?]+["']?|[^.!?]+$/g) ?? [script];
      const chunks: string[] = []; let current = '';
      for (const sentence of sentences) {
        const piece = sentence.trim(); if (!piece) continue;
        if (current && (current + ' ' + piece).length > 600) { chunks.push(current); current = piece; }
        else current = current ? current + ' ' + piece : piece;
      }
      if (current) chunks.push(current);
      const ts0 = Date.now();
      return { data: chunks.map((text, i) => ({ id: `au-recap-${ts0}-${i}`, sceneLabel: `Recap · Part ${i + 1} of ${chunks.length}`, text, status: 'draft' as AudioScriptItem['status'], episodeNumber: 1 })), usedAI: true, providerId: result.providerId, model: result.model };
    } catch (e) {
      return { data: [], usedAI: false, error: e instanceof Error ? e.message : String(e) };
    }
  }
  const system = audioSystemPrompt(project, story, characters, episodes, scenes, reference ?? null);
  const validCharIds = new Set(characters.map((c) => c.id));
  const charNameById = new Map(characters.map((c) => [c.id, c.name]));
  const ts = Date.now();

  const validateBatch = (value: unknown, batchScenes: Scene[], ep: Episode): AudioScriptItem[] => {
    const parsed = modelArray(value, 'audio script');
    const items: AudioScriptItem[] = [];
    parsed.forEach((a, i) => {
      const text = textValue(a.text).trim();
      if (!text) return;
      // Items arrive in chronological order, so an item the AI left unlabelled
      // (or labelled in an unexpected format) maps to the next uncovered scene.
      const fallbackScene = batchScenes[Math.min(items.length, batchScenes.length - 1)]?.sceneNumber ?? 1;
      const sceneLabel = canonicalSceneLabel(textValue(a.sceneLabel), ep.number, fallbackScene);
      // Validate character attribution for dialogue format
      let characterRef: string | undefined;
      let characterName: string | undefined;
      if (a.characterRef !== undefined) {
        const ref = textValue(a.characterRef);
        if (ref && validCharIds.has(ref)) {
          characterRef = ref;
          characterName = charNameById.get(ref) ?? textValue(a.characterName);
        } else if (isRecap) {
          // Recap should not have characterRef — drop it
        } else {
          // Dialogue with invalid characterRef — try to match by name
          const name = textValue(a.characterName);
          const match = characters.find((c) => c.name === name);
          if (match) {
            characterRef = match.id;
            characterName = match.name;
          }
          // If no match, keep as unattributed narration (don't lose the line)
        }
      }
      items.push({
        id: textValue(a.id) || `au-ai-${ts}-${ep.number}-${i}`,
        sceneLabel,
        text,
        status: textValue(a.status, 'draft') as AudioScriptItem['status'],
        episodeNumber: Number(a.episodeNumber) || ep.number,
        characterRef,
        characterName,
      });
    });
    if (items.length === 0) throw new Error(`The AI returned no usable script lines for Episode ${ep.number}. Please retry.`);
    // Detect silent truncation: if we got fewer items than scenes, the model likely
    // cut off mid-episode. Flag this so the caller can retry.
    if (batchScenes.length > 0 && items.length < batchScenes.length) {
      throw new Error(`Episode ${ep.number} script appears incomplete: ${items.length} lines for ${batchScenes.length} scenes. Please retry.`);
    }
    return items;
  };

  try {
    const allItems: AudioScriptItem[] = [];
    let providerId: string | undefined;
    let model: string | undefined;
    // Recap projects skip the episode stage, so derive one batch from the
    // story when no episode records exist rather than producing zero batches.
    const batchList: Episode[] = episodes.length > 0
      ? episodes
      : [{
          id: 'ep-full-movie',
          number: 1,
          title: story.title,
          synopsis: story.logline,
          developments: [],
          scenePlan: [],
          sceneCount: scenes.length,
          status: 'draft' as const,
        }];
    for (const ep of batchList) {
      const batchScenes = scenes.filter((s) => s.episodeNumber === ep.number);
      const sceneList = batchScenes.map((s) => {
        const names = s.characterIds.map((cid) => characters.find((c) => c.id === cid)?.name).filter(Boolean);
        const charInfo = names.length ? ` (characters: ${names.join(', ')})` : '';
        return `SC${s.sceneNumber} — "${s.title}" [mood: ${s.mood}, purpose: ${s.purpose}]: ${s.action}${charInfo}`;
      }).join('\n');
      const charList = characters.map((c) =>
        `${c.id}: ${c.name} (${c.role}) — voice: ${c.voiceStyle}; relationships: ${c.relationships}`,
      ).join('\n');

      const batch = await runJsonGeneration<AudioScriptItem[]>({
        state: requireTextProvider(state),
        prompt: [
          `Generate the COMPLETE audio script for Episode ${ep.number} ("${ep.title}") only.`,
          `Episode synopsis: ${ep.synopsis}`,
          `The episode has ${batchScenes.length} scenes — the script MUST cover every one of them in chronological order, in full. Do not summarise, skip, or merge scenes. Each scene must produce at least one script item.`,
          `Scenes in order:\n${sceneList}`,
          isRecap
            ? `RECAP (engaging movie-recap style): narrator-led narration only — NO character dialogue, NO characterRef/characterName. Cover each scene with narration that dramatises the scene\'s actual events and end the episode on its cliffhanger. OPEN THE EPISODE with its most shocking or gripping moment — a betrayal, a reveal, a danger, a decision at the point of no return — then rewind to how it got there. Never open with scene-setting or "It was an ordinary day". Write for the ear: short punchy spoken-word sentences, vivid verbs, direct-address hooks. Foreground the betrayals, secrets, conflicts and turning points the approved events contain; give every reveal weight; keep momentum taut from first line to last. Cut filler, decorative description and predictable transitions. The events stay exactly as approved — dramatise them harder, never invent new ones. Include a one-line transition between scenes so the listener follows the time or location shift.`
            : `DIALOGUE: write out ALL character dialogue exchanges for every scene with correct speaker attribution. Use the character IDs from:\n${charList}\nEvery line must name its speaker via characterRef and characterName. Do not omit any exchange. When two or more characters are in a scene, give each speaker their own lines — do not collapse multiple speakers into one narration block. Each character speaks in their own distinct voice with subtext; conflict and intent drive every exchange — no filler small talk, no narration of what the listener already sees. NO narrator transitions — dialogue format only; time/location shifts are shown visually and by the next scene\'s first line. ${DIALOGUE_DELIVERY_RULES}`,
          `Preserve the approved story continuity: ${story.logline}. Escalate tension across the episode rather than holding a flat register. Reflect each character\'s relationships and motivations in how they speak to each other.`,
          `Set episodeNumber to ${ep.number} on every item and prefix sceneLabel with "EP${ep.number} · SC<n>".`,
        ].join('\n\n'),
        system,
        label: `audio script for Episode ${ep.number}`,
        validate: (v) => validateBatch(v, batchScenes, ep),
      });
      allItems.push(...batch.data);
      providerId = batch.providerId ?? providerId;
      model = batch.model ?? model;
    }
    return { data: allItems, usedAI: true, providerId, model };
  } catch (e) {
    return { data: [], usedAI: false, error: e instanceof Error ? e.message : String(e) };
  }
}

// ---------- Image prompt and image generation ----------

export async function aiGenerateImagePrompt(
  basePrompt: string,
  state: ProviderChains | null,
  continuityText: string = '',
  genreDirection: string = '',
  subgenreCtx: string = '',
): Promise<AIResult<string>> {
  const result = await runGeneration({
    state: requireTextProvider(state),
    capability: 'text',
    prompt: [
      `Rewrite this approved scene image prompt into a single production-grade image prompt. Preserve all factual story continuity, character identities (face, hair, wardrobe), location details, camera intent, aspect ratio, and mood exactly. Sharpen the image-model details: composition (foreground/background, framing), light source and quality, colour palette, textures, and time-of-day/weather continuity.`,
      genreDirection ? `GENRE VISUAL DIRECTION (binding): ${genreDirection} — the lighting, colour palette, atmosphere, composition, environments, costumes and overall visual style must reflect these genres.` : '',
      subgenreCtx ? `SUBGENRE VISUAL CONVENTIONS (binding): ${subgenreCtx} — the specific subgenre conventions must shape the visual language: atmosphere, colour temperature, lighting style, composition, and environmental mood.` : '',
      `CINEMATIC VISUAL INTELLIGENCE: The prompt must describe the actual scene — not generic cinematic aesthetics. The character's approved appearance is binding (never invent or alter facial features, hair, wardrobe). The location's approved architecture and visual anchors are binding (never redesign the space). The scene's action determines the composition and blocking. The mood determines the lighting quality and colour temperature. The camera angle is motivated by the dramatic beat, not by aesthetic preference.`,
      `End with a short negative clause excluding typical failure modes: text, watermarks, logos, extra limbs, deformed hands, duplicated faces. Return only the finished image prompt as plain text.`,
      continuityText ? `${continuityText}\n\nThe continuity block above is binding: every identity, wardrobe and location detail in it must survive into the final prompt verbatim in spirit.` : '',
      `\n\nBase prompt:\n${basePrompt}`,
    ].filter(Boolean).join('\n\n'),
    system: 'You are a cinematic image-prompt editor with expertise in visual storytelling. Be specific, visual, and faithful to the supplied production details. Never invent characters or locations, never contradict the scene, and never produce multiple prompts or commentary.',
  });
  const text = result.text?.trim();
  if (!text) throw new Error('The text provider returned an empty image prompt.');
  return { data: text, usedAI: true, providerId: result.providerId, model: result.model };
}

export interface ImageGenResult {
  imageData: string; // base64
  mimeType: string;
  providerId?: string;
  model?: string;
  error?: string;
  warning?: string;
}

// ---------- Visual continuity ----------
// Approved assets (character portraits, location stills, rendered scene images)
// are the single source of truth for visual identity. Reference images are only
// ever taken from approved image slots — never invented, never substituted.

export interface ContinuityAssets {
  text: string;
  images: string[]; // base64 data URLs from approved image slots
}

export function buildSceneContinuity(
  characters: Character[],
  locations: Location[],
  scene: Scene,
  sceneImage?: string,
  reference?: ReferenceState | null,
): ContinuityAssets {
  const cast = scene.characterIds
    .map((id) => characters.find((c) => c.id === id))
    .filter(Boolean) as Character[];
  const loc = locations.find((l) => l.id === scene.locationId);
  const faithful = reference?.productionMode === 'faithful';

  const lines: string[] = ['--- VISUAL CONTINUITY (approved) ---'];
  cast.forEach((c) => {
    if (c.appearance) {
      lines.push(`${c.name} (locked identity): ${c.appearance}. Wardrobe and distinguishing features must match exactly across every scene.`);
    }
  });
  if (loc) {
    if (loc.architecture) lines.push(`Location — ${loc.name} (locked): ${loc.architecture}`);
    if (loc.visualDetails) lines.push(`${loc.name} visual details: ${loc.visualDetails}`);
    if (loc.atmosphere) lines.push(`${loc.name} atmosphere: ${loc.atmosphere}, ${loc.timeOfDay}`);
  }
  lines.push(`Wardrobe rule: characters keep the same clothing as their approved portraits unless the story explicitly changes it.`);
  if (faithful) lines.push(`Faithful Recreation: visual identity must stay true to the approved reference material.`);
  if (sceneImage) lines.push(`An approved scene image exists for this shot — the new image must preserve its composition, characters and setting.`);

  const images: string[] = [];
  cast.forEach((c) => {
    if (c.imageSlot?.imageData) images.push(`data:${c.imageSlot.imageMimeType ?? 'image/png'};base64,${c.imageSlot.imageData}`);
  });
  if (loc?.imageSlot?.imageData) images.push(`data:${loc.imageSlot.imageMimeType ?? 'image/png'};base64,${loc.imageSlot.imageData}`);
  if (sceneImage) images.push(sceneImage.startsWith('data:') ? sceneImage : `data:image/png;base64,${sceneImage}`);

  return { text: lines.join('\n'), images };
}

export async function aiGenerateImage(
  prompt: string,
  aspectRatio: string,
  state: ProviderChains | null,
  referenceImages: string[] = [],
): Promise<ImageGenResult | null> {
  if (!isAIAvailable(state, 'image')) return null;
  try {
    const result = await runGeneration({
      state: state!,
      capability: 'image',
      prompt,
      aspectRatio,
      images: referenceImages.length ? referenceImages : undefined,
    });
    if (result.imageData) {
      return { imageData: result.imageData, mimeType: result.mimeType ?? 'image/png', providerId: result.providerId, model: result.model, warning: result.warnings?.join(' | ') };
    }
    return { imageData: '', mimeType: '', error: result.text ? 'Model returned text instead of an image' : 'No image data returned' };
  } catch (e) {
    return { imageData: '', mimeType: '', error: e instanceof Error ? e.message : String(e) };
  }
}

// ---------- Audio generation ----------

export interface AudioGenResult {
  audioData: string; // base64
  mimeType: string;
  providerId?: string;
  model?: string;
  error?: string;
}

export async function aiGenerateAudio(
  text: string,
  voice: VoiceSettings,
  state: ProviderChains | null,
): Promise<AudioGenResult | null> {
  if (!isAIAvailable(state, 'audio')) return null;
  try {
    // Strip the [TTS Settings ...] banner — it is copy-only metadata, never
    // part of the spoken script. The voice parameters travel separately.
    const spoken = text.replace(/\s*\[TTS Settings[^\]]*\]\s*$/g, '').trim();
    const result = await runGeneration({
      state: state!,
      capability: 'audio',
      prompt: spoken,
      voice: {
        gender: voice.gender,
        voice: voice.voice,
        speed: voice.speed,
        pitch: voice.pitch,
        language: voice.language,
        emotion: voice.emotion,
        format: voice.audioFormat,
      },
    });
    if (result.audioData) {
      return { audioData: result.audioData, mimeType: result.mimeType ?? 'audio/mp3', providerId: result.providerId, model: result.model };
    }
    return { audioData: '', mimeType: '', error: 'No audio data returned' };
  } catch (e) {
    return { audioData: '', mimeType: '', error: e instanceof Error ? e.message : String(e) };
  }
}

// ---------- Creator Tools: hook tester + single-scene regeneration ----------
export async function aiGenerateHooks(
  project: ProjectConfig, story: GeneratedStory | null, state: ProviderChains | null,
): Promise<AIResult<{ text: string; angle: string }[]>> {
  try {
    const batch = await runJsonGeneration<{ text: string; angle: string }[]>({
      state: requireTextProvider(state),
      prompt: [
        `Generate EXACTLY 5 different opening hooks for "${project.title}" (${project.format} micro-drama).`,
        `Premise: ${project.premise || story?.logline || '(none)'}`,
        story ? `Story hook/logline: ${story.hook} / ${story.logline}` : '',
        `Each hook must work in the first 3 seconds, muted or spoken: a conflict, surprise or unanswered question with concrete stakes. Prefer a line of dialogue confrontation. 4-16 words each. Five different angles: humiliation-reversal, secret-reveal, impossible-choice, betrayal, countdown/deadline.`,
        `Return a JSON array of 5 objects: {"text": string, "angle": string}.`,
      ].filter(Boolean).join('\n'),
      system: 'You are a micro-drama hook specialist. Specific beats generic. No clickbait that the story cannot pay off. Output only valid JSON.',
      label: 'hook candidates',
      validate: (v) => {
        const hooks = modelArray(v, 'hook').map((h) => ({ text: textValue(h.text).trim(), angle: textValue(h.angle, 'hook') })).filter((h) => h.text);
        if (hooks.length < 5) throw new Error(`The AI returned ${hooks.length} of 5 hooks. Please retry.`);
        return hooks.slice(0, 5);
      },
    });
    return { data: batch.data, usedAI: true, providerId: batch.providerId, model: batch.model };
  } catch (e) {
    return { data: [], usedAI: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/** Regenerates ONE scene in place — never touches other scenes. */
export async function aiGenerateSingleScene(
  project: ProjectConfig, story: GeneratedStory, characters: Character[], locations: Location[],
  episode: Episode | null, current: Scene, neighbours: Scene[], state: ProviderChains | null,
  reference: ReferenceState | null = null,
): Promise<AIResult<Scene>> {
  try {
    const batch = await runJsonGeneration<Scene>({
      state: requireTextProvider(state),
      prompt: [
        `Regenerate ONLY Episode ${current.episodeNumber} Scene ${current.sceneNumber} of "${project.title}".`,
        episode ? `Episode: "${episode.title}" — ${episode.synopsis}` : '',
        `Current scene (replace with a stronger version, same story function): "${current.title}" — ${current.action}`,
        neighbours.length ? `Neighbouring scenes (continuity is binding):\n${neighbours.map((n) => `SC${n.sceneNumber} "${n.title}": ${n.action}`).join('\n')}` : '',
        `One clear action that changes the situation. No filler, no repeated argument. End on a turn.`,
        `Characters:\n${characters.map((c) => `${c.id}: ${c.name} (${c.role})`).join('\n')}`,
        `Locations:\n${locations.map((l) => `${l.id}: ${l.name}`).join('\n')}`,
        `Return ONE JSON object: {title, purpose, locationId, characterIds, action, mood, visualDescription, cameraAngle, duration}. Use the actual IDs above.`,
      ].filter(Boolean).join('\n\n'),
      system: sceneSystemPrompt(project, story, characters, locations, reference),
      label: 'single scene',
      validate: (v) => {
        const sc = objectValue(Array.isArray(v) ? v[0] : v);
        const title = textValue(sc.title).trim(); const action = textValue(sc.action).trim();
        if (!title || !action) throw new Error('The AI returned an incomplete scene. Please retry.');
        const validLoc = new Set(locations.map((l) => l.id));
        const validChar = new Set(characters.map((c) => c.id));
        return {
          ...current, title, action,
          purpose: textValue(sc.purpose, current.purpose),
          locationId: validLoc.has(textValue(sc.locationId)) ? textValue(sc.locationId) : current.locationId,
          characterIds: textList(sc.characterIds).filter((id) => validChar.has(id)).length
            ? textList(sc.characterIds).filter((id) => validChar.has(id)) : current.characterIds,
          mood: textValue(sc.mood, current.mood),
          visualDescription: textValue(sc.visualDescription, current.visualDescription),
          cameraAngle: textValue(sc.cameraAngle, current.cameraAngle),
          duration: textValue(sc.duration, current.duration),
          imageSlot: undefined,
        };
      },
    });
    return { data: batch.data, usedAI: true, providerId: batch.providerId, model: batch.model };
  } catch (e) {
    return { data: current, usedAI: false, error: e instanceof Error ? e.message : String(e) };
  }
}
