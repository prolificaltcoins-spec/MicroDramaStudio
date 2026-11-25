export interface GenreDef {
  id: string;
  label: string;
  subgenres: string[];
}

export const GENRES: GenreDef[] = [
  {
    id: 'romance', label: 'Romance', subgenres: [
      'Contemporary Romance', 'Historical Romance', 'Forbidden Love', 'Enemies to Lovers',
      'Friends to Lovers', 'Second Chance Romance', 'Billionaire Romance', 'Office Romance',
      'Royal Romance', 'Romantic Tragedy', 'Love Triangle', 'Dark Romance',
    ],
  },
  {
    id: 'thriller', label: 'Thriller', subgenres: [
      'Psychological Thriller', 'Political Thriller', 'Domestic Thriller', 'Legal Thriller',
      'Supernatural Thriller', 'Conspiracy Thriller', 'Survival Thriller', 'Action Thriller',
    ],
  },
  {
    id: 'mystery', label: 'Mystery', subgenres: [
      'Murder Mystery', 'Detective Mystery', 'Whodunit', 'Missing Person Mystery',
      'Family Secrets', 'Supernatural Mystery', 'Historical Mystery',
    ],
  },
  {
    id: 'revenge', label: 'Revenge', subgenres: [
      'Betrayal and Revenge', 'Family Revenge', 'Romantic Revenge', 'Corporate Revenge',
      'Political Revenge', 'Revenge Thriller', 'Justice and Retribution',
    ],
  },
  {
    id: 'crime', label: 'Crime', subgenres: [
      'Gangster', 'Mafia', 'Organized Crime', 'Heist', 'Serial Killer',
      'Police Procedural', 'Undercover Crime', 'Courtroom Crime', 'Detective Crime',
    ],
  },
  {
    id: 'fantasy', label: 'Fantasy', subgenres: [
      'Dark Fantasy', 'Urban Fantasy', 'Epic Fantasy', 'Magical Realism',
      'Mythological Fantasy', 'Supernatural Fantasy', 'Fairy Tale', 'Time Travel Fantasy',
    ],
  },
  {
    id: 'historical', label: 'Historical Drama', subgenres: [
      'Royal Court Drama', 'Period Romance', 'War Drama', 'Historical Political Drama',
      'Historical Mystery (Period)', 'Historical Crime', 'Biographical Drama',
    ],
  },
  {
    id: 'comedy', label: 'Comedy', subgenres: [
      'Romantic Comedy', 'Dark Comedy', 'Satire', 'Family Comedy', 'Workplace Comedy',
      'Situational Comedy', 'Comedy Drama',
    ],
  },
  {
    id: 'horror', label: 'Horror', subgenres: [
      'Psychological Horror', 'Supernatural Horror', 'Deranged', 'Ghost Story', 'Folk Horror',
      'Gothic Horror', 'Survival Horror', 'Occult Horror',
    ],
  },
  {
    id: 'kdrama', label: 'K-Drama', subgenres: [
      'Korean Romance', 'Korean Revenge', 'Korean Thriller', 'Korean Mystery', 'Korean Historical',
      'Korean Fantasy', 'Korean Crime', 'Korean Family Drama', 'Korean Melodrama', 'Korean Comedy',
    ],
  },
  {
    id: 'cdrama', label: 'C-Drama', subgenres: [
      'Chinese Romance', 'Chinese Historical', 'Wuxia', 'Xianxia', 'Xuanhuan', 'Chinese Revenge',
      'Chinese Mystery', 'Chinese Thriller', 'Chinese Fantasy', 'Chinese Family Drama',
    ],
  },
];

export const SUBGENRE_MAP: Record<string, string[]> = Object.fromEntries(
  GENRES.map((g) => [g.id, g.subgenres]),
);

export const GENRE_LABELS: Record<string, string> = Object.fromEntries(
  GENRES.map((g) => [g.id, g.label]),
);

export const SUBGENRE_DESCRIPTIONS: Record<string, string> = {
  // Romance
  'Contemporary Romance': 'Modern relationships shaped by real-world pressures — careers, social media, dating apps, and the gap between what couples want and what life allows.',
  'Historical Romance': 'Love constrained by the customs, class barriers, and moral codes of a specific past era, where courtship rituals and societal duty collide with private desire.',
  'Forbidden Love': 'A relationship that defies a hard boundary — family feud, religious or class divide, professional ethics, or a direct order — and the escalating cost of choosing love over compliance.',
  'Enemies to Lovers': 'Two people locked in genuine opposition (rivals, adversaries, or ideological foes) whose intimate knowledge of each other slowly converts hostility into respect and attraction.',
  'Friends to Lovers': 'A long-standing platonic bond tested when one or both realise the deeper feeling was always there — the risk is losing the friendship if romance fails.',
  'Second Chance Romance': 'Former partners reunite years later carrying unfinished business, regret, and changed lives; they must decide whether the past was a mistake or a foundation.',
  'Billionaire Romance': 'A power-asymmetry love story where extreme wealth opens doors and creates isolation; the emotional core is whether love can survive a relationship built on unequal leverage.',
  'Office Romance': 'Professional ambition and attraction collide inside a workplace hierarchy — promotions, NDAs, rival projects, and the threat that exposure ends a career.',
  'Royal Romance': 'A monarch or heir falls for someone outside the line of succession — duty, protocol, and dynastic expectation press against a private life that cannot be public.',
  'Romantic Tragedy': 'A love story built to break: the central relationship is doomed by circumstance, fate, or irreversible choice, and the emotional payload is the beauty of what cannot last.',
  'Love Triangle': 'One person torn between two genuine, distinct romantic options — each representing a different future — where the choice defines identity as much as the partner.',
  'Dark Romance': 'Love entangled with obsession, manipulation, or moral compromise; the attraction is real but the relationship carries psychological danger and ethical weight.',
  // Thriller
  'Psychological Thriller': 'Tension built from interior menace — gaslighting, memory gaps, paranoia, and unreliable perception — where the real threat is not knowing what is true, including about yourself.',
  'Political Thriller': 'Power is the stakes: factions, leaks, blackmail, and assassinations inside government or party machinery, where a single exposed secret topples a career or a country.',
  'Domestic Thriller': 'Danger hidden inside the home — a spouse, a neighbour, a nanny — where the intimate setting becomes a trap and trust itself is the vulnerability.',
  'Legal Thriller': 'A courtroom or litigation setting where evidence, procedure, and legal strategy are weapons; the tension is whether justice can be achieved inside a system built to obscure it.',
  'Supernatural Thriller': 'Genre thriller pacing — ticking clock, escalating jeopardy — where the threat operates outside natural law, blurring the line between a real conspiracy and something impossible.',
  'Conspiracy Thriller': 'A lone protagonist pulls at a thread and uncovers a coordinated cover-up; the tension is the expanding realisation of how many people are complicit and how deep the lie goes.',
  'Survival Thriller': 'Characters stranded in a hostile environment — wilderness, disaster, siege — where the thriller engine is resource scarcity, exposure, and the moral cost of staying alive.',
  'Action Thriller': 'Physical set-pieces drive the plot: chases, firefights, heists, and stunts intercut with a thriller mystery, where momentum and violence carry the investigation forward.',
  // Mystery
  'Murder Mystery': 'A killing has occurred; the story is the deductive process of reconstructing who, how, and why from forensic evidence, alibis, and motive, until the solution is forced by the clues.',
  'Detective Mystery': 'A professional or amateur investigator works a case methodically — interviewing witnesses, tracing timelines, and eliminating suspects — driven by procedure and inference rather than spectacle.',
  'Whodunit': 'A closed-circle mystery where a limited set of suspects are all present and all seem guilty; the pleasure is the final reveal that reinterprets every earlier clue.',
  'Missing Person Mystery': 'The crime is an absence: someone has vanished, and the search exposes secrets the missing person kept, forcing investigators to reconstruct a life they did not know.',
  'Family Secrets': 'A mystery rooted in a family\'s hidden past — an adoption, an inheritance, a covered death — where solving it reshapes the living\'s understanding of their own identity.',
  'Supernatural Mystery': 'An unexplained event — a haunting, a prophecy, an impossible disappearance — is investigated as a mystery; the tension is whether the answer is human deception or genuinely beyond nature.',
  'Historical Mystery': 'A crime or puzzle set in a researched past era, where the investigative methods, social constraints, and available knowledge belong to that time and shape what can be discovered.',
  // Revenge
  'Betrayal and Revenge': 'A trusted ally or lover commits a devastating betrayal; the story tracks the wronged party\'s calculated retaliation and the collateral damage of making the score even.',
  'Family Revenge': 'A blood grudge handed across generations or triggered by an intra-family betrayal, where loyalty and vengeance pull in opposite directions inside the same household.',
  'Romantic Revenge': 'The betrayal is romantic — infidelity, abandonment, a public humiliation — and the revenge weaponises intimacy, trust, and reputation as the tools of retribution.',
  'Corporate Revenge': 'A professional wrong — a stolen patent, a framed dismissal, a hostile takeover — is answered by an inside campaign that dismantles the perpetrator\'s career and company.',
  'Political Revenge': 'A public figure or insider settles a political score using leaks, alliances, and procedural sabotage, where the cost of vengeance is measured in constituencies and elections.',
  'Revenge Thriller': 'A vengeance plot structured as a thriller — stakes, pacing, and escalating jeopardy — where the pursuit of retribution puts the avenger in progressively greater danger.',
  'Justice and Retribution': 'The revenge story sits on the line between personal vengeance and moral justice, asking whether the wronged party is delivering repayment or becoming a new version of the original wrongdoer.',
  // Crime
  'Gangster': 'Organised criminal enterprise from the inside — hierarchy, loyalty tests, succession wars — tracing how power inside the outfit is won, held, and lost.',
  'Mafia': 'A dynastic crime family where blood, oath, and territory bind members across generations; the drama is the conflict between family obligation and individual conscience.',
  'Organized Crime': 'A broader criminal network — syndicates, cartels, rings — where the focus is the logistics, rivalries, and fragility of an illegal enterprise operating at scale.',
  'Heist': 'A meticulously planned theft is the spine: recruitment, reconnaissance, the score, and the escape, with the tension of whether the plan survives contact with reality.',
  'Serial Killer': 'A perpetrator who kills by pattern is hunted by investigators who must reverse-engineer the psychology from the crimes before the next victim is taken.',
  'Police Procedural': 'Case work driven by departmental process — evidence chain, warrants, inter-agency cooperation — where the detectives are professionals and the drama is in the institutional grind.',
  'Undercover Crime': 'A protagonist infiltrates a criminal organisation, living a double identity; the tension is the constant threat of exposure and the erosion of the undercover self.',
  'Courtroom Crime': 'The crime is contested in trial: prosecution and defence build competing narratives from the same evidence, and the verdict is the story\'s climax.',
  'Detective Crime': 'A lone or partnered detective works a criminal case outside strict procedure, relying on instinct, informants, and street-level legwork to crack it.',
  // Fantasy
  'Dark Fantasy': 'A fantasy world where magic carries a corrupting cost, the moral order is bleak or absent, and wonder is inseparable from dread.',
  'Urban Fantasy': 'Magical beings and powers hidden inside a contemporary city — werewolves in precincts, fae in nightclubs — where the fantastical must navigate modern infrastructure and law.',
  'Epic Fantasy': 'A secondary world with deep geography, history, and cosmology; the plot spans kingdoms, armies, and prophesied events, and the stakes are civilisational.',
  'Magical Realism': 'A realistically depicted world where supernatural events are treated as ordinary by the characters; the fantasy illuminates emotional and social truth rather than spectacle.',
  'Mythological Fantasy': 'Stories built directly from a specific mythos — gods, demigods, sacred quests — reworking recognised mythic figures and their archetypal conflicts.',
  'Supernatural Fantasy': 'Fantasy where the extraordinary intrudes on the ordinary — powers, spirits, curses — and the protagonist must reconcile a human life with a non-human inheritance.',
  'Fairy Tale': 'A story structured like a folk or fairy tale: archetypal roles, trials, bargains, and transformation, often reimagined with darker or modern psychological depth.',
  'Time Travel Fantasy': 'Movement between time periods is the fantastic engine; the drama is the causal paradoxes, changed histories, and the personal cost of altering what already happened.',
  // Historical Drama
  'Royal Court Drama': 'Power struggles inside a monarchy — succession, favour, marriages of state — where every private moment is political and a wrong word means exile or execution.',
  'Period Romance': 'A love story set in a researched past era, where courtship conventions, class structure, and historical events shape who can love whom and at what cost.',
  'War Drama': 'A story grounded in a specific armed conflict, following soldiers, civilians, or resistance figures, where the war is not a backdrop but the force that drives every decision.',
  'Historical Political Drama': 'Documented or plausible political intrigue in a past era — treaties, coups, factional fights — where the stakes are measured in nations and the methods belong to the period.',
  'Historical Mystery (Period)': 'A crime or puzzle investigated within the forensic, legal, and social limits of a specific past era, where the available evidence and accepted knowledge are period-accurate.',
  'Historical Crime': 'Criminal enterprise or a specific case set in a researched past, where the underworld, law enforcement, and penalties belong to that time and shape the danger.',
  'Biographical Drama': 'A dramatised account of a real historical figure\'s life, centring the formative conflicts, choices, and consequences that defined them, while staying accountable to the record.',
  // Comedy
  'Romantic Comedy': 'A love story whose engine is humour: witty banter, comic misunderstanding, and absurd situations, where the comedy and the romance pull toward the same happy ending.',
  'Dark Comedy': 'Comedy drawn from morally serious or taboo material — death, crime, despair — where the humour exposes the absurdity of the situation rather than softening it.',
  'Satire': 'Comedy aimed at a specific target — an institution, a class, a political tendency — using exaggeration, parody, and irony to expose its hypocrisies and failures.',
  'Family Comedy': 'Comedy generated by family dynamics — generational clash, sibling rivalry, parental embarrassment — where the stakes are domestic and the affection is real beneath the friction.',
  'Workplace Comedy': 'Comedy set in a professional environment where eccentric colleagues, absurd policies, and office politics generate the conflict; the job is the comic premise.',
  'Situational Comedy': 'Comedy built from a specific recurring setup — a shared apartment, a class reunion, a stranded group — where the situation itself manufactures the comic complications.',
  'Comedy Drama': 'A blend where genuinely comic and genuinely dramatic scenes alternate; the humour does not negate the emotional stakes, and the drama does not kill the comedy.',
  // Horror
  'Psychological Horror': 'Dread built from mental deterioration — obsession, hallucination, breakdown — where the question is whether the threat is external or the protagonist\'s own mind.',
  'Supernatural Horror': 'A threat from beyond natural law — demon, curse, possession — where the horror is the encounter with something the rules of the world cannot contain or explain.',
  'Deranged': 'A human antagonist whose violence is driven by pathological psychology; the horror is the proximity to a mind that operates by an alien, terrifying logic.',
  'Ghost Story': 'A haunting is the centre: a restless spirit, an unresolved death, a place marked by the past, where the horror is the persistence of the dead into the living\'s present.',
  'Folk Horror': 'Horror rooted in rural or ancestral tradition — pagan ritual, isolated communities, old beliefs — where the terror comes from a place where the old ways never died.',
  'Gothic Horror': 'Atmospheric horror in a decaying estate, castle, or family line: secrets, madness, and the weight of the past pressing a doomed protagonist toward ruin.',
  'Survival Horror': 'Characters trapped with a lethal threat in a confined or hostile space; the horror is the attrition — resources, numbers, sanity — and who is willing to do what to last.',
  'Occult Horror': 'Horror centred on esoteric knowledge and ritual — secret orders, forbidden texts, ceremonial magic — where dabbling in the hidden opens a door that cannot be closed.',
  // K-Drama
  'Korean Romance': 'A romance shaped by Korean social norms — family approval, workplace hierarchy, age hierarchy — where the love story navigates cultural pressure and the risk of public face lost.',
  'Korean Revenge': 'A vengeance saga driven by a profound initial injustice, structured across long arcs where the avenger\'s plan unfolds over years and the cost is measured in identity itself.',
  'Korean Thriller': 'A thriller that blends police, political, or corporate conspiracy with intense personal stakes, often tracking a lone protagonist against an entrenched system.',
  'Korean Mystery': 'A procedural or cold-case mystery where the investigation unearths institutional corruption or a buried family secret, linking the personal and the systemic.',
  'Korean Historical': 'A sageuk-style drama set in a Korean dynasty, where court politics, royal succession, and period-accurate social hierarchy drive the conflict.',
  'Korean Fantasy': 'Modern fantasy blending Korean folklore, shamanism, or webtoon-style supernatural elements with contemporary Seoul life and K-drama emotional structure.',
  'Korean Crime': 'Organised crime and law enforcement intersect in a Seoul or Busan underworld, where loyalty, territory, and prosecutorial pressure drive the action.',
  'Korean Family Drama': 'Multi-generational family conflict where inheritance, filial duty, and sibling rivalry are the engines, and the stakes are the family\'s survival as a unit.',
  'Korean Melodrama': 'Heightened emotional drama where suffering, sacrifice, and secret bonds are pushed to operatic intensity; the pleasure is the catharsis of extreme feeling.',
  'Korean Comedy': 'Comedy grounded in Korean social comedy — workplace absurdity, family pressure, dating culture — with the sharp wit and reaction-driven rhythm characteristic of K-drama.',
  // C-Drama
  'Chinese Romance': 'A romance shaped by Chinese family expectations, class, and regional culture, where the couple negotiates tradition and modern ambition simultaneously.',
  'Chinese Historical': 'A period drama set in a Chinese dynasty, centring on court intrigue, imperial succession, and the social structures of the era.',
  'Wuxia': 'Martial-arts heroes in a historical or semi-historical jianghu world, bound by codes of honour, rivalry, and vengeance, where swordsmanship is inseparable from morality.',
  'Xianxia': 'Cultivation fantasy where protagonists train through spiritual realms toward immortality, battling demons and tribulations, structured by a defined cosmology of power.',
  'Xuanhuan': 'A hybrid Chinese high fantasy blending xianxia, western fantasy, and original cosmology, with expansive power systems and cross-genre world-building.',
  'Chinese Revenge': 'A vengeance saga set against Chinese family, corporate, or imperial power structures, where the grudge unfolds across long arcs and dynastic or institutional stakes.',
  'Chinese Mystery': 'A procedural or historical mystery set in a Chinese context, where the investigation navigates bureaucracy, family networks, or imperial court constraints.',
  'Chinese Thriller': 'A thriller driven by Chinese institutional or corporate power, where a protagonist confronts a system whose reach makes the danger pervasive and personal.',
  'Chinese Fantasy': 'Fantasy drawing on Chinese mythology, folklore, and cosmology, set in worlds distinct from xianxia/wuxia, often with original magic systems and immortal politics.',
  'Chinese Family Drama': 'Multi-generational family drama where filial piety, inheritance, and the clash between tradition and modern city life drive the conflict.',
};

export function subgenreDescription(subgenre: string): string {
  return SUBGENRE_DESCRIPTIONS[subgenre] ?? `A ${subgenre} story shaped by strong stakes and memorable characters.`;
}
