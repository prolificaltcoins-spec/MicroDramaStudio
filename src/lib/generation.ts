import type {
  ProjectConfig, GeneratedStory, Character, Location, Scene, Episode,
  AnimationPrompt, AudioScriptItem, VoiceSettings,
} from '../types';

const hashString = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
};

const mulberry32 = (seed: number) => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const pick = <T,>(rng: () => number, arr: T[]): T => arr[Math.floor(rng() * arr.length)];

const MALE_NAMES = ['Adrian Cole', 'Marcus Renn', 'Elias Thorn', 'Julian Marsh', 'Victor Kane', 'Damien Cross', 'Raymond Vale', 'Owen Blackwood'];
const FEMALE_NAMES = ['Elena Voss', 'Selena March', 'Iris Calder', 'Vivian Rooks', 'Clara Whitmore', 'Nadia Frost', 'Lena Moreau', 'Aria Danning'];
const SURNAMES = ['Voss', 'Kane', 'Thorn', 'Renn', 'Calder', 'Marsh', 'Cross', 'Blackwood'];

const OCCUPATIONS = ['investigative journalist', 'corporate lawyer', 'surgeon', 'detective', 'architect', 'professor of history', 'art restorer', 'financial analyst'];
const ANTAGONIST_ROLES = ['ruthless mogul', 'trusted mentor', 'family patriarch', 'childhood friend turned rival', 'senior partner', 'estranged sibling'];
const SETTINGS = ['a rain-slicked coastal city', 'a glittering capital of glass towers', 'a small town with buried secrets', 'a historic university district', 'a sprawling mountain estate', 'a neon-lit metropolis'];
const FLAWS = ['cannot let go of the past', 'trusts no one', 'buries grief beneath work', 'confuses ambition with worth', 'hides behind charm', 'carries a family debt'];
const TWISTS = [
  'the antagonist is bound by blood to the protagonist',
  'the evidence everyone chased was planted to expose a bigger traitor',
  'the person the protagonist protected most orchestrated the original betrayal',
  'the mentor who guided every step was buying silence all along',
  'the rescue mission was a decoy for a quieter, colder theft',
  'the letter that started everything was written by the victim, not the villain',
];
const RESOLUTIONS = [
  'justice arrives through sacrifice rather than triumph',
  'the truth is won, but the family that remains is smaller than the one that began',
  'power changes hands, and mercy is the hardest choice the protagonist makes',
  'the secret is published, the guilty fall, and the protagonist walks away from the prize',
  'reconciliation comes only after the last denial collapses',
];

const BACKGROUNDS = [
  'Raised in the shadow of a family scandal they were too young to understand; spent their early years learning to read rooms before they could read books.',
  'Grew up in a working-class district where loyalty was survival; put themselves through school on grit and a scholarship nobody expected them to keep.',
  'Born into privilege they never asked for, then lost everything in a single year — the fall taught them more than the wealth ever did.',
  'A childhood marked by displacement and reinvention; they learned early that home is a decision, not a place.',
  'Trained in a demanding profession from a young age, shaped by mentors who demanded excellence and offered little warmth in return.',
  'Lost someone central before they could make amends; everything since has been an attempt to settle a debt that can never be repaid.',
];

export function generateStory(project: ProjectConfig, variant = 0): GeneratedStory {
  const seed = hashString(`${project.title}|${project.premise}|${project.hook ?? ''}|${project.genres.join(',')}|${variant}`);
  const rng = mulberry32(seed);
  const premise = project.premise.trim() || `a story of ambition and consequence in ${pick(rng, SETTINGS)}`;
  const userHook = project.hook?.trim();
  const genreLabel = project.genres.length ? project.genres.map((g) => g).join(' / ') : 'drama';

  const heroName = pick(rng, rng() > 0.5 ? MALE_NAMES : FEMALE_NAMES);
  const villainName = pick(rng, [...MALE_NAMES, ...FEMALE_NAMES].filter((n) => n !== heroName));
  const occupation = pick(rng, OCCUPATIONS);
  const setting = pick(rng, SETTINGS);
  const flaw = pick(rng, FLAWS);
  const twist = pick(rng, TWISTS);
  const resolution = pick(rng, RESOLUTIONS);
  const antagonistRole = pick(rng, ANTAGONIST_ROLES);

  const hook = userHook
    ? userHook
    : `${heroName} thought the worst day of their life was behind them — until the morning a letter arrived that proved it was only the beginning.`;

  const logline = `When ${premise}, ${heroName}, a ${occupation} haunted by a past they ${flaw}, must risk everything to expose the truth before ${villainName}, a ${antagonistRole}, buries it forever.`;

  const actOne = `Set in ${setting}, the story opens on ${heroName} at the center of ${premise}. An ordinary day fractures: a discovery, a death, or a message that should never have arrived. Within days, ${heroName} realizes the surface story everyone accepts is a lie told by people with power. The first act ends when ${heroName} chooses to dig, knowing the last person who asked these questions disappeared.`;

  const actTwo = `The investigation pulls ${heroName} into ${villainName}'s orbit — a ${antagonistRole} whose generosity is a leash. Allies gather and fracture: a colleague with divided loyalties, a witness who lies to protect someone, a rule-keeper who bends. Every gain costs something. Midway, the genre engine of this ${genreLabel} story turns: ${heroName} wins a battle and loses the protection that kept the fight safe, and the cost lands on someone they love.`;

  const actThree = `Cornered, ${heroName} discovers the truth behind the truth — ${twist}. The final confrontation is not a duel of weapons but of wills, staged where the first lie was told. ${villainName} falls not by accident but by the weight of choices, and the resolution is ${resolution}. ${heroName} leaves changed: scarred, wiser, and no longer the person who began the story.`;

  const fullStory = `${hook}\n\n${actOne}\n\n${actTwo}\n\n${actThree}`;

  return {
    title: project.title,
    hook,
    logline,
    setting: `${setting}, present day — a world of ${genreLabel.toLowerCase()} tension where reputations are currency.`,
    protagonist: `${heroName} — a ${occupation} who ${flaw}. Strength: refuses to look away. Cost: the people closest become collateral.`,
    antagonist: `${villainName} — a ${antagonistRole} who believes the ends justify every means. Public charm, private ledger of favors and threats.`,
    conflict: `Personal truth versus institutional power. ${heroName} fights not just ${villainName} but the system that protects them, while doubting whether the truth is worth what it costs.`,
    twist: `At the story's midpoint-to-final turn: ${twist}.`,
    resolution: resolution.charAt(0).toUpperCase() + resolution.slice(1) + '.',
    fullStory,
    actOne, actTwo, actThree,
    version: variant + 1,
  };
}

export function generateCharacters(project: ProjectConfig, story: GeneratedStory): Character[] {
  const seed = hashString(`chars|${project.title}|${story.logline}|${story.version}`);
  const rng = mulberry32(seed);
  const protName = story.protagonist.split('—')[0].trim() || 'The Protagonist';
  const antName = story.antagonist.split('—')[0].trim() || 'The Antagonist';

  const allies = [
    { first: 'Nadia', role: 'Ally / Confidant' },
    { first: 'Ray', role: 'Mentor' },
    { first: 'Sofia', role: 'Sibling / Family' },
    { first: 'Marcus', role: 'Rival' },
  ];
  const voices = ['warm, measured, unhurried', 'clipped, precise, guarded', 'rough, low, weathered', 'bright, quick, urgent'];

  const cast: Character[] = [
    {
      id: `ch-prot-${seed % 9999}`, name: protName, role: 'Protagonist', age: `${28 + Math.floor(rng() * 15)}`,
      description: `${protName} drives the story: the one who asks the question nobody wants answered and pays the price for the answer.`,
      personality: `Determined, quietly stubborn, ${pick(rng, FLAWS)}.`,
      appearance: `Distinctive silhouette — ${pick(rng, ['sharp tailored coat', 'worn field jacket', 'crisp dark suit', 'layered practical wear'])}, expressive eyes that give away more than intended.`,
      background: pick(rng, BACKGROUNDS),
      relationships: `Opposed to ${antName}; bound by loyalty to their small circle of allies.`,
      voiceStyle: pick(rng, voices),
      voicePrompt: `Natural, intimate delivery with controlled tension. Slight rasp on emphasis. Medium pace.`,
    },
    {
      id: `ch-ant-${seed % 9999}`, name: antName, role: 'Antagonist', age: `${42 + Math.floor(rng() * 20)}`,
      description: `${antName} believes order is worth any price, and the story proves how far that conviction stretches.`,
      personality: `Charismatic, patient, ruthless when cornered.`,
      appearance: `Imposing, immaculate — ${pick(rng, ['tailored charcoal suits', 'expensive restraint', 'silver-streaked polish'])}, a smile that never reaches the eyes.`,
      background: `Built their empire from nothing by learning early that trust is a liability; every relationship is a ledger entry, and the books always balance.`,
      relationships: `Controls or compromises nearly everyone in ${protName}'s circle; the connection that cuts deepest is personal.`,
      voiceStyle: pick(rng, ['smooth, authoritative', 'soft-spoken, dangerous', 'commanding, resonant']),
      voicePrompt: `Low, measured authority. Never raises voice. Pauses before threats as if choosing words carefully.`,
    },
  ];

  allies.slice(0, 2 + Math.floor(rng() * 2)).forEach((a, i) => {
    const name = `${a.first} ${SURNAMES[(seed + i) % SURNAMES.length]}`;
    cast.push({
      id: `ch-ally-${i}-${seed % 9999}`, name, role: a.role, age: `${24 + Math.floor(rng() * 30)}`,
      description: `${name} stands beside ${protName} — sometimes steadily, sometimes at a cost the story makes them pay.`,
      personality: pick(rng, ['Loyal but skeptical', 'Idealistic and brave', 'Pragmatic, quietly brave', 'Wounded, protective']),
      appearance: pick(rng, ['Casual, unassuming, kind eyes', 'Sharp and energetic', 'Weathered and steady', 'Polished but tired']),
      background: pick(rng, BACKGROUNDS),
      relationships: `Trusted by ${protName}; watched by ${antName}.`,
      voiceStyle: pick(rng, voices),
      voicePrompt: `Grounded, believable delivery. Emotion held just under the surface.`,
    });
  });

  return cast;
}

const antHouse = (story: GeneratedStory) => story.antagonist.split('—')[0].trim().split(' ').slice(-1)[0] || 'Antagonist';

export function generateLocations(project: ProjectConfig, story: GeneratedStory): Location[] {
  const seed = hashString(`locs|${project.title}|${story.logline}|${story.version}`);
  const rng = mulberry32(seed);
  const settingPhrase = story.setting.split(',')[0].trim();

  const blueprints = [
    { name: `${project.title.split(' ')[0]} District Rooftops`, type: 'Urban — Exterior', purpose: 'Where the protagonist first sees the full scope of the corruption and decides to act.', scenes: ['The inciting discovery', 'The first confrontation'] },
    { name: `${antHouse(story)}'s Office`, type: 'Interior — Power', purpose: 'The antagonist\'s seat of power — every conversation here is a negotiation or a veiled threat.', scenes: ['The mid-point confrontation', 'The final showdown'] },
    { name: 'The Quiet Café', type: 'Interior — Sanctuary', purpose: 'A safe ground where the protagonist regroups and allies share intelligence.', scenes: ['Ally recruitment', 'The plan takes shape'] },
    { name: 'Harbor Warehouse', type: 'Industrial — Exterior', purpose: 'Where evidence is hidden and the story\'s twist is uncovered.', scenes: ['Evidence discovery', 'The twist reveal'] },
    { name: 'Family Home', type: 'Interior — Domestic', purpose: 'The emotional anchor — where the personal cost of the story is felt most.', scenes: ['The cost lands on family', 'The quiet before the storm'] },
    { name: 'City Records Hall', type: 'Civic — Interior', purpose: 'Where the institutional corruption is documented and exposed.', scenes: ['Research montage', 'The truth is confirmed'] },
  ];

  return blueprints.map((b, i) => ({
    id: `loc-${i}-${seed % 9999}`,
    name: b.name,
    type: b.type,
    description: `${b.name} sits at the heart of ${settingPhrase}. In this story it is where ${i === 1 ? 'decisions are made that others pay for' : i === 2 ? 'the protagonist catches their breath and their resolve' : 'the story\'s pressure becomes visible in concrete, glass and light'}.`,
    purpose: b.purpose,
    atmosphere: pick(rng, ['Tense and watchful', 'Cold and imposing', 'Warm but fragile', 'Suspended, expectant', 'Decaying under pressure']),
    architecture: pick(rng, ['Glass and steel with hard sightlines', 'Brick, narrow windows, heavy doors', 'Open industrial spans, exposed beams', 'Layered old bones with modern patchwork']),
    visualDetails: pick(rng, ['Long shadows, practical tungsten pools, rain-lens flare', 'Cold blue monitor glow, blinds slicing light', 'Afternoon dust motes, amber slats, worn wooden grain', 'Sodium-orange spill, wet asphalt mirror, distant signage']),
    storyRelevance: i === 0 ? 'Where the decision to pursue the truth hardens.' : i === 1 ? 'The antagonist\'s territory — every conversation here is a negotiation.' : 'Recurring ground that anchors the story\'s emotional turns.',
    relevantStoryScenes: b.scenes,
    mood: pick(rng, ['Tense', 'Cold', 'Intimate', 'Ominous', 'Bittersweet']),
    timeOfDay: pick(rng, ['Dawn', 'Day', 'Dusk', 'Night']),
  }));
}

export function generateEpisodes(project: ProjectConfig, story: GeneratedStory): Episode[] {
  const seed = hashString(`eps|${project.title}|${story.logline}|${project.episodes}|${story.version}`);
  const rng = mulberry32(seed);
  const count = project.episodes;
  const protName = story.protagonist.split('—')[0].trim();
  const antName = story.antagonist.split('—')[0].trim();

  const episodeShapes = [
    { verb: 'Fractures', beat: 'The inciting crack: an ordinary day breaks and the question takes hold.' },
    { verb: 'Deepens', beat: 'First descent: allies gathered, first lies caught, the stakes priced in people.' },
    { verb: 'Tightens', beat: 'Pressure from above and inside; the enemy\'s smile shows teeth.' },
    { verb: 'Breaks', beat: 'Midpoint reversal — a victory that strips away protection.' },
    { verb: 'Burns', beat: 'Consequences land on the people the protagonist loves.' },
    { verb: 'Bends', beat: 'A fragile alliance; the plan takes shape at real cost.' },
    { verb: 'Confronts', beat: 'The truth behind the truth surfaces; the twist detonates.' },
    { verb: 'Collides', beat: 'Enemy and protagonist meet where the first lie was told.' },
    { verb: 'Cuts', beat: 'The last leverage spends itself; nothing held back.' },
    { verb: 'Ends', beat: 'Resolution, changed people, the price made visible.' },
  ];

  return Array.from({ length: count }, (_, i) => {
    const shape = episodeShapes[Math.min(i, episodeShapes.length - 1)];
    const sceneCount = project.format === 'recap' ? 6 : 5 + Math.floor(rng() * 4);
    return {
      id: `ep-${i + 1}-${seed % 9999}`,
      number: i + 1,
      title: `Episode ${i + 1}: ${shape.verb}`,
      synopsis: count === 1
        ? `A single continuous telling of ${project.title}: ${protName} against ${antName}. ${story.logline}`
        : `${protName}'s ${shape.verb.toLowerCase()} — ${shape.beat} ${protName} moves against ${antName}, and the cost climbs.`,
      developments: [
        shape.beat,
        `${protName} ${i < count / 2 ? 'gains ground and makes an enemy of comfort' : 'pays in full for the ground already gained'}.`,
        i === count - 1 ? story.resolution : `${antName} adapts, tightening the ledger.`,
      ],
      scenePlan: Array.from({ length: Math.min(sceneCount, 6) }, (_, s) =>
        `Scene ${s + 1}: ${pick(rng, ['Open on', 'Cut to', 'Push into'])} ${pick(rng, ['the aftermath', 'a confrontation', 'a quiet discovery', 'the trap closing', 'a moment of peace before the turn'])} — ${pick(rng, ['raise the question', 'pay a cost', 'reveal a face', 'turn the screw'])}`
      ),
      sceneCount,
      status: 'draft' as const,
    };
  });
}

export function generateScenes(
  project: ProjectConfig, story: GeneratedStory,
  characters: Character[], locations: Location[], episodes: Episode[],
): Scene[] {
  const seed = hashString(`scenes|${project.title}|${story.logline}|${story.version}`);
  const rng = mulberry32(seed);
  const scenes: Scene[] = [];
  let sceneNumber = 0;

  for (const ep of episodes) {
    const perEpisode = project.format === 'recap' ? 6 : 4;
    for (let s = 0; s < perEpisode; s++) {
      sceneNumber++;
      const loc = locations[(sceneNumber * 3 + s) % locations.length];
      const c1 = characters[(sceneNumber * 2) % characters.length];
      const c2 = characters[(sceneNumber * 2 + 1) % characters.length];
      const purpose = pick(rng, [
        'Raise the stakes', 'Reveal a secret', 'Force a choice', 'Pay a cost', 'Set a trap', 'Turn the screw',
      ]);
      scenes.push({
        id: `sc-${ep.number}-${s + 1}-${seed % 9999}`,
        episodeNumber: ep.number,
        sceneNumber: s + 1,
        title: `${purpose} — ${loc.name.split(' ')[0]}`,
        purpose,
        locationId: loc.id,
        characterIds: rng() > 0.5 ? [c1.id, c2.id] : [c1.id],
        action: `${c1.name} ${pick(rng, ['arrives unannounced', 'confronts', 'negotiates with', 'outmaneuvers', 'confides in'])} ${c2.name === c1.name ? 'their own doubts' : c2.name} at ${loc.name}. ${pick(rng, ['A truth slips out.', 'A line is crossed.', 'A debt is named.', 'An ultimatum lands.'])}`,
        mood: loc.mood,
        visualDescription: `${loc.visualDetails}. ${c1.name} framed against ${pick(rng, ['hard practical light', 'rain-streaked glass', 'deep shadow and spill', 'cold blue ambient'])}.`,
        cameraAngle: pick(rng, ['Slow push-in', 'Wide establishing', 'Handheld close', 'Static two-shot', 'Tracking follow']),
        duration: `${2 + Math.floor(rng() * 4)} min`,
        status: 'draft',
      });
    }
  }
  return scenes;
}

export function buildSceneImagePrompt(
  project: ProjectConfig, scene: Scene, location: Location | undefined, castNames: string[],
): string {
  const parts = [
    `Cinematic still — ${project.title}`,
    scene.visualDescription,
    scene.action,
    location ? `Setting: ${location.name} — ${location.architecture}, ${location.visualDetails}, ${location.timeOfDay.toLowerCase()}.` : '',
    castNames.length ? `Characters (keep each identity consistent: face, hair, wardrobe): ${castNames.join(', ')}.` : '',
    `Mood: ${scene.mood}. ${scene.cameraAngle} — ${scene.purpose}. ${scene.duration} beat.`,
    `Photorealistic, high dynamic range, cinematic lighting with a clear light source, ${project.aspectRatio} framing.`,
    'Negative: text, watermark, logo, extra limbs, deformed hands, duplicated faces.',
  ];
  return parts.filter(Boolean).join(' ');
}

export function buildCharacterImagePrompt(project: ProjectConfig, character: Character): string {
  // Honest-missing rule: if a visual field was never generated, say so instead of
  // silently letting the image model invent details the user believes are approved.
  const missing: string[] = [];
  if (!character.appearance.trim()) missing.push('appearance');
  if (!character.age.trim()) missing.push('age');
  if (!character.personality.trim()) missing.push('personality');
  return [
    `Cinematic character portrait — ${project.title}`,
    `EXACTLY ONE character in this image: ${character.name}, ${character.role}, age ${character.age}.`,
    character.appearance,
    character.personality ? `Personality expressed through facial expression and posture only (physical appearance stays as described): ${character.personality}` : '',
    character.background ? `History visible in bearing: ${character.background}` : '',
    character.relationships ? `Story context (do not depict the other person): ${character.relationships}` : '',
    'Photorealistic, 85mm portrait lens, shallow depth of field, studio-grade lighting with a clear key light.',
    'One person only, one subject, solo portrait, full body or bust framing of this single character.',
    'Negative: text, watermark, logo, extra limbs, deformed hands, duplicated faces, a second person, group shot, background characters, twins, crowd.',
    missing.length ? `INCOMPLETE DATA — the following character fields are empty and must not be invented at generation time: ${missing.join(', ')}. Fix them in Character Studio first.` : '',
  ].filter(Boolean).join(' ');
}

export function buildLocationImagePrompt(project: ProjectConfig, location: Location): string {
  const missing: string[] = [];
  if (!location.architecture.trim()) missing.push('architecture');
  if (!location.atmosphere.trim()) missing.push('atmosphere');
  if (!location.storyRelevance.trim()) missing.push('story relevance');
  return [
    `Cinematic establishing shot — ${project.title}`,
    `Location: ${location.name} (${location.type}). Describe THIS actual place — its real architecture and contents — not a generic cinematic style.`,
    location.description,
    location.architecture,
    location.visualDetails,
    location.atmosphere ? `Atmosphere: ${location.atmosphere}.` : '',
    location.mood ? `Mood: ${location.mood}. ${location.timeOfDay.toLowerCase()}.` : `${location.timeOfDay.toLowerCase()}.`,
    location.storyRelevance ? `Story context: ${location.storyRelevance}` : '',
    `Photorealistic, wide angle, clear light source and weather, ${project.aspectRatio}.`,
    'No people. Negative: text, watermark, logo, humans, figures, silhouettes.',
    missing.length ? `INCOMPLETE DATA — the following location fields are empty and must not be invented at generation time: ${missing.join(', ')}. Fix them in Location Studio first.` : '',
  ].filter(Boolean).join(' ');
}

const CAMERA_MOVEMENTS = [
  'Slow push-in toward the subject',
  'Lateral tracking shot moving left to right',
  'Handheld drift with subtle sway',
  'Crane down from high angle to eye level',
  'Static hold with a live background',
  'Orbital arc around the subject',
];
const SUBJECT_MOVEMENTS = [
  'Subject turns slowly toward camera, expression shifting from calm to tense',
  'Subject steps forward two paces, then stops — a held beat of realization',
  'Subject reaches out toward something off-frame, hand trembling slightly',
  'Subject remains still while breathing visibly quickens',
  'Subject glances over their shoulder, then back — a moment of suspicion',
];
const ENV_MOVEMENTS = [
  'Rain continues to fall and pool on reflective surfaces',
  'Wind shifts debris and loose papers across the foreground',
  'Ambient traffic lights streak through wet glass in the background',
  'Dust particles drift through shafts of light',
  'Steam vents pulse rhythmically from grates in the mid-ground',
];
const LIGHTING_BEHAVIOURS = [
  'Practical tungsten pools flicker subtly; key light holds steady then dims',
  'Cold monitor glow pulses as screens refresh; ambient blue shifts warmer',
  'Shadows lengthen as a cloud passes; hard edge light returns sharply',
  'Sodium-orange street spill intensifies, then a passing headlight sweeps the frame',
  'Daylight dims through blinds in real-time, casting moving slats across the subject',
];
const CONTINUITY_NOTES = [
  'Maintain exact wardrobe, hair and facial features from the source image. No morphing of identity.',
  'Keep the subject\'s eye color, skin tone and silhouette identical to the reference. No costume changes.',
  'Preserve background architecture and prop placement from the source. Lighting may shift but geometry must hold.',
  'Lock the subject\'s position relative to the frame edge — the camera moves, the subject\'s screen position holds.',
  'Maintain all surface textures (fabric, skin, concrete) consistent with the source. No smoothing or stylization.',
];

export function generateAnimationPrompts(scenes: Scene[], locations: Location[]): AnimationPrompt[] {
  const rng = mulberry32(hashString(`anim|${scenes.map((s) => s.id).join('|')}`));
  return scenes.map((sc, i) => {
    const loc = locations.find((l) => l.id === sc.locationId);
    const camMove = CAMERA_MOVEMENTS[i % CAMERA_MOVEMENTS.length];
    const subMove = SUBJECT_MOVEMENTS[(i + 1) % SUBJECT_MOVEMENTS.length];
    const envMove = ENV_MOVEMENTS[(i + 2) % ENV_MOVEMENTS.length];
    const lightBeh = LIGHTING_BEHAVIOURS[(i + 3) % LIGHTING_BEHAVIOURS.length];
    const cont = CONTINUITY_NOTES[(i + 4) % CONTINUITY_NOTES.length];
    const fullPrompt = [
      `Animate the approved image for "${sc.title}".`,
      `Camera: ${camMove}.`,
      `Subject: ${subMove}.`,
      `Environment: ${envMove}.`,
      `Lighting: ${lightBeh}.`,
      `Continuity: ${cont}`,
      `${loc ? `Setting detail: ${loc.visualDetails}.` : ''}`,
      `Mood: ${sc.mood}. No cuts — single continuous move, 6–10 seconds.`,
    ].filter(Boolean).join(' ');

    return {
      id: `an-${sc.id}-${i}`,
      sceneId: sc.id,
      sceneRef: `EP${sc.episodeNumber} · SC${sc.sceneNumber} — ${sc.title}`,
      motionType: ['Subtle', 'Dynamic', 'Atmospheric'][i % 3],
      cameraMovement: camMove,
      subjectMovement: subMove,
      environmentalMovement: envMove,
      lightingBehaviour: lightBeh,
      continuity: cont,
      duration: '6-10s',
      prompt: fullPrompt,
      status: 'draft' as const,
    };
  });
}

export const LANGUAGES = [
  'English', 'Spanish', 'French', 'German', 'Portuguese', 'Italian', 'Korean', 'Mandarin Chinese', 'Japanese', 'Hindi', 'Arabic',
];

export const ACCENTS: Record<string, string[]> = {
  English: ['American', 'British RP', 'Australian', 'Southern US', 'Neutral'],
  Spanish: ['Castilian', 'Latin American', 'Neutral'],
  French: ['Parisian', 'Québécois', 'Neutral'],
  German: ['Standard', 'Bavarian'],
  Portuguese: ['Brazilian', 'European'],
  Italian: ['Standard', 'Neutral'],
  Korean: ['Seoul Standard'],
  'Mandarin Chinese': ['Mainland Standard', 'Taiwanese'],
  Japanese: ['Tokyo Standard'],
  Hindi: ['Standard'],
  Arabic: ['MSA', 'Levantine', 'Egyptian'],
};

export const VOICES: Record<'male' | 'female' | 'neutral', string[]> = {
  male: ['Atlas — deep, resonant', 'Orion — warm, gravel', 'Phoenix — bright, energetic', 'Nova — calm, neutral'],
  female: ['Luna — warm, measured', 'Vega — clear, precise', 'Iris — soft, intimate', 'Ember — bold, dynamic'],
  neutral: ['Sage — balanced, clear', 'Echo — soft, neutral', 'Quill — measured, calm'],
};

export function buildAudioScripts(
  project: ProjectConfig,
  story: GeneratedStory,
  episodes: Episode[],
  scenes: Scene[],
  voice: VoiceSettings,
  characters: Character[],
): AudioScriptItem[] {
  const styleNote = `[TTS Settings — Voice: ${voice.voice} | Gender: ${voice.gender} | Age: ${voice.age.replace('-', ' ')} | Language: ${voice.language} (${voice.accent}) | Speed: ${voice.speed}x | Pitch: ${voice.pitch} | Volume: ${voice.volume}% | Emotion: ${voice.emotion} | Narration: ${voice.narrationStyle.replace('-', ' ')} | Pauses: ${voice.pauseLength} | Emphasis: ${voice.emphasis} | Format: ${voice.audioFormat.toUpperCase()}]`;

  if (project.format === 'recap') {
    const items: AudioScriptItem[] = [];
    episodes.forEach((ep, idx) => {
      items.push({
        id: `au-ep-${ep.id}`,
        episodeNumber: ep.number,
        sceneLabel: `Episode ${ep.number} — ${ep.title}`,
        text: `Narrator: ${idx === 0 ? `${story.hook} ${story.logline}` : ep.synopsis} ${styleNote}`,
        status: 'draft',
      });
      scenes.filter((s) => s.episodeNumber === ep.number).forEach((sc) => {
        const involvedNames = sc.characterIds
          .map((cid) => characters.find((c) => c.id === cid)?.name)
          .filter(Boolean) as string[];
        items.push({
          id: `au-sc-${sc.id}`,
          episodeNumber: ep.number,
          sceneLabel: `EP${ep.number} · SC${sc.sceneNumber} — ${sc.title}`,
          text: `Narrator: ${sc.action} ${involvedNames.length ? `Featuring ${involvedNames.join(' and ')}.` : ''} ${styleNote}`,
          status: 'draft',
        });
      });
      if (idx === episodes.length - 1) {
        items.push({
          id: 'au-close',
          episodeNumber: ep.number,
          sceneLabel: `Closing — Episode ${ep.number}`,
          text: `Narrator: ${story.resolution} ${styleNote}`,
          status: 'draft',
        });
      }
    });
    return items;
  }

  const items: AudioScriptItem[] = [];
  episodes.forEach((ep) => {
    items.push({
      id: `au-ep-${ep.id}`,
      episodeNumber: ep.number,
      sceneLabel: `Episode ${ep.number} — ${ep.title}`,
      text: `Narrator (intro): Episode ${ep.number}. ${ep.synopsis} ${styleNote}`,
      status: 'draft',
    });
    scenes.filter((s) => s.episodeNumber === ep.number).forEach((sc) => {
      const involved = sc.characterIds
        .map((cid) => characters.find((c) => c.id === cid))
        .filter(Boolean) as Character[];
      if (involved.length === 0) {
        items.push({
          id: `au-sc-${sc.id}`,
          episodeNumber: ep.number,
          sceneLabel: `EP${ep.number} · SC${sc.sceneNumber} — ${sc.title}`,
          text: `Narrator: ${sc.action} ${styleNote}`,
          status: 'draft',
        });
      } else {
        involved.forEach((ch) => {
          items.push({
            id: `au-sc-${sc.id}-${ch.id}`,
            episodeNumber: ep.number,
            sceneLabel: `EP${ep.number} · SC${sc.sceneNumber} — ${sc.title}`,
            characterRef: ch.id,
            characterName: ch.name,
            text: `${ch.name}: ${sc.action} ${styleNote}`,
            status: 'draft',
          });
        });
      }
    });
  });
  return items;
}
