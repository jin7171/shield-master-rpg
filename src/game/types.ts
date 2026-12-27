export type GameScreen = 'title' | 'town' | 'story' | 'battle';
export type LightingMode = 'day' | 'sunset' | 'night';
export type RowPosition = 'front' | 'back';
export type HeroId = 'garon' | 'rokan' | 'elena' | 'zed' | 'edan';
export type StatKey = 'hp' | 'str' | 'vit' | 'agi' | 'wil';
export type EnemyArchetype = 'wolf' | 'ogre' | 'barkas' | 'grog' | 'cassel' | 'goblin' | 'orc' | 'knight';
export type ArenaTheme = 'snow_road' | 'wailing_valley' | 'skull_cliff' | 'gray_shell_gate' | 'northern_plain';

export interface BonusStats {
  hp: number;
  str: number;
  vit: number;
  agi: number;
  wil: number;
}

export interface HeroProgress {
  level: number;
  exp: number;
  statPoints: number;
  bonusStats: BonusStats;
}

export interface DerivedHeroStats {
  level: number;
  exp: number;
  expToNext: number;
  maxHp: number;
  atk: number;
  def: number;
  spd: number;
  wil: number;
  abyssBonusPct: number;
}

export interface HeroLevelUpReport {
  heroId: HeroId;
  name: string;
  participated: boolean;
  expGained: number;
  prevLevel: number;
  newLevel: number;
  expAfter: number;
  expToNext: number;
  statPointsGained: number;
  unlockedSkillNames: string[];
}

export interface InventoryItem {
  id: 'jerky' | 'potion_hp' | 'abyss_elixir' | 'frost_bomb';
  name: string;
  desc: string;
  count: number;
  heal?: number;
  spRestore?: number;
  aoeDamage?: number;
  price: number;
}

export interface SaveState {
  gold: number;
  abyssalIron: number;
  shieldLv: number;
  maceLv: number;
  wallLv: number;
  foodPct: number;
  highestClearedChapter: number; // 0..5
  recruitedHeroes: HeroId[];
  heroes: Record<HeroId, HeroProgress>;
  garonHp: number;
  garonMaxHp: number;
  items: InventoryItem[];
  totalBattlesWon: number;
  totalDamageAbsorbed: number;
  prologueSeen?: boolean;
}

export type PortraitId =
  | 'garon'
  | 'hans'
  | 'rokan'
  | 'elena'
  | 'zed'
  | 'edan'
  | 'barat'
  | 'martha'
  | 'ella'
  | 'barkas'
  | 'grog'
  | 'cassel'
  | 'narrator';

export type CutsceneBgId =
  | 'prologue_graves'
  | 'town_panorama'
  | 'south_gate'
  | 'keep_hall'
  | 'wailing_valley'
  | 'skull_cliff'
  | 'cassel_clash';

export interface SkillDef {
  id: string;
  name: string;
  spCost: number;
  target: 'enemy' | 'all_enemies' | 'self' | 'all_allies';
  desc: string;
  shortEffect: string;
  power?: number;
  vfx: 'slash' | 'mace' | 'abyss' | 'static' | 'pulse' | 'embrace' | 'crimson' | 'frost' | 'lightning' | 'shadow' | 'shield';
  requiresAbyss?: boolean;
  hpCostRatio?: number;
  unlockLevel: number;
  unlockChapter?: number;
}

export interface HeroComboDef {
  id: string;
  name: string;
  partners: [HeroId, HeroId];
  spCostEach: number;
  target: 'enemy' | 'all_enemies' | 'all_allies';
  desc: string;
  shortEffect: string;
  power: number;
  vfx: 'combo_crimson' | 'combo_storm' | 'combo_shadow' | 'combo_fortress';
}

export interface HeroTemplate {
  id: HeroId;
  name: string;
  title: string;
  row: RowPosition;
  maxHp: number;
  atk: number;
  def: number;
  spd: number;
  wil: number;
  growthPerLevel: {
    hp: number;
    atk: number;
    def: number;
    spd: number;
    wil: number;
  };
  accentColor: string;
  cloakColor: string;
  armorColor: string;
  hairColor: string;
  weaponType: 'shield_mace' | 'greatsword' | 'staff' | 'daggers' | 'tower_shield';
  skills: SkillDef[];
}

export interface EnemyTemplate {
  id: string;
  name: string;
  title: string;
  archetype: EnemyArchetype;
  isBoss: boolean;
  maxHp: number;
  atk: number;
  def: number;
  spd: number;
  scale: number;
  telegraphName: string;
  telegraphMult: number;
  telegraphAoe?: boolean;
  telegraphCooldown: number;
  primaryColor: string;
  accentColor: string;
}

export interface StoryLine {
  speaker: string;
  role: string;
  text: string;
  accent: string;
  portrait?: PortraitId;
  side?: 'left' | 'right' | 'center';
  backdrop?: CutsceneBgId;
  effect?: 'none' | 'shake' | 'flash' | 'snow';
  subtitle?: string;
}

export interface ChapterDef {
  id: number; // 0 = Northern Road Patrol, 1..5 = Story Chapters
  code: string;
  title: string;
  location: string;
  summary: string;
  lighting: LightingMode;
  arena: ArenaTheme;
  recommendedLevel: number;
  rewardGold: number;
  rewardIron: number;
  rewardExp: number;
  isPatrol?: boolean;
  guestHeroes?: HeroId[];
  unlocksHeroes?: HeroId[];
  enemies: EnemyTemplate[];
  preStory: StoryLine[];
  postStory: StoryLine[];
}

export interface BattleActor {
  uid: string;
  templateId: string;
  side: 'ally' | 'enemy';
  name: string;
  title: string;
  level: number;
  row: RowPosition;
  slotIndex: number;
  hp: number;
  maxHp: number;
  sp: number;
  maxSp: number;
  atk: number;
  def: number;
  spd: number;
  wil: number;
  alive: boolean;
  guarding: boolean;
  shieldBarrier: number;
  // Garon signature mechanics
  bpm: number;
  abyssStance: boolean;
  embraceStance: boolean;
  abyssCharge: number;
  // Status modifiers
  atkBuffTurns: number;
  defBuffTurns: number;
  slowTurns: number;
  armorBreakTurns: number;
  stealthTurns: number;
  tauntTurns: number;
  // Enemy AI state
  isBoss: boolean;
  archetype?: EnemyArchetype;
  telegraphing: boolean;
  telegraphName?: string;
  telegraphMult?: number;
  telegraphAoe?: boolean;
  turnsUntilTelegraph: number;
  actionCount: number;
  // Visual palette
  primaryColor: string;
  accentColor: string;
  hairColor?: string;
  weaponType?: HeroTemplate['weaponType'];
  scale: number;
  // Gauge for turn order
  turnMeter: number;
}

export interface TimelineEntry {
  uid: string;
  name: string;
  side: 'ally' | 'enemy';
  isBoss: boolean;
  accentColor: string;
  telegraphing: boolean;
}

export type BattleCommand =
  | { type: 'attack'; actorUid: string; targetUid: string }
  | { type: 'guard'; actorUid: string }
  | { type: 'skill'; actorUid: string; skillId: string; targetUid?: string }
  | { type: 'combo'; actorUid: string; comboId: string; targetUid?: string }
  | { type: 'item'; actorUid: string; itemId: InventoryItem['id']; targetUid?: string };

export interface BattleEvent {
  kind: 'dash' | 'vfx' | 'damage' | 'absorb' | 'heal' | 'buff' | 'telegraph' | 'ko' | 'banner';
  sourceUid?: string;
  targetUid?: string;
  value?: number;
  label?: string;
  vfx?: SkillDef['vfx'] | HeroComboDef['vfx'] | 'hit_basic' | 'enemy_heavy';
  crit?: boolean;
  heavy?: boolean;
}

export interface BattleState {
  chapterId: number;
  highestClearedChapter?: number;
  turnNumber: number;
  actors: BattleActor[];
  activeActorUid: string;
  status: 'ongoing' | 'victory' | 'defeat';
  items: InventoryItem[];
  lastBanner: string;
  damageAbsorbed: number;
  damageDealt: number;
  combosUsed: number;
}

export interface CustomAssets {
  fullBg: HTMLImageElement | null;
  groundTile: HTMLImageElement | null;
  keep: HTMLImageElement | null;
  forge: HTMLImageElement | null;
  inn: HTMLImageElement | null;
  potion: HTMLImageElement | null;
  gate: HTMLImageElement | null;
  garon: HTMLImageElement | null;
  bossSprite: HTMLImageElement | null;
}
