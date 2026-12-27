// Bundled HD-2D watercolor-ink assets & static illustration paths for Shield Master: Chronicles of Gray Shell
import cutsceneCasselClashUrl from '../assets/images/cutscene_cassel_clash_1798294116096.jpg';
import cutscenePrologueGravesUrl from '../assets/images/cutscene_prologue_graves_1798294105636.jpg';
import cutsceneSkullCliffUrl from '../assets/images/cutscene_skull_cliff_1798294109121.jpg';
import cutsceneWailingValleyUrl from '../assets/images/cutscene_wailing_valley_1798294107090.jpg';
import garonV2WalkBackUrl from '../assets/images/garon_v2_walk_back_1798288206026.jpg';
import garonV2WalkFrontUrl from '../assets/images/garon_v2_walk_front_1798288202594.jpg';
import garonWalkSideUrl from '../assets/images/garon_walk_side_1798286384527.jpg';
import hd2dForgeUrl from '../assets/images/hd2d_forge_1798283694436.jpg';
import hd2dInnUrl from '../assets/images/hd2d_inn_1798283696026.jpg';
import hd2dKeepUrl from '../assets/images/hd2d_keep_1798283637842.jpg';
import hd2dPotionUrl from '../assets/images/hd2d_potion_1798283693437.jpg';
import hd2dSlateRoofUrl from '../assets/images/hd2d_slate_roof_1798285153349.jpg';
import hd2dStoneWallUrl from '../assets/images/hd2d_stone_wall_1798285150986.jpg';
import portraitsAlliesGridUrl from '../assets/images/portraits_allies_grid_1798294120455.jpg';
import portraitsBossesGridUrl from '../assets/images/portraits_bosses_grid_1798294116367.jpg';
import sdBaratUrl from '../assets/images/sd_barat_1798285207549.jpg';
import sdEdanUrl from '../assets/images/sd_edan_1798285262443.jpg';
import sdEllaUrl from '../assets/images/sd_ella_1798285261812.jpg';
import sdGaronUrl from '../assets/images/sd_garon_1798285152770.jpg';
import sdHansUrl from '../assets/images/sd_hans_1798285205840.jpg';
import sdMarthaUrl from '../assets/images/sd_martha_1798285207890.jpg';
import sdVillagerUrl from '../assets/images/sd_villager_1798285264048.jpg';
import monsterCasselSheetUrl from '../assets/images/monster_cassel_sheet_1798289998381.jpg';
import monsterGoblinSheetUrl from '../assets/images/monster_goblin_sheet_1798290000666.jpg';
import monsterGrogSheetUrl from '../assets/images/monster_grog_sheet_1798289996370.jpg';
import monsterOgreSheetUrl from '../assets/images/monster_ogre_sheet_1798289995913.jpg';
import monsterOrcSheetUrl from '../assets/images/monster_orc_sheet_1798289997604.jpg';
import monsterWolfSheetUrl from '../assets/images/monster_wolf_sheet_1798289991962.jpg';
import shopNpcsTurnaroundUrl from '../assets/images/shop_npcs_turnaround_1798292840015.jpg';
import villagerGirlSheetUrl from '../assets/images/villager_girl_sheet_1798292830028.jpg';
import villagerGuardSheetUrl from '../assets/images/villager_guard_sheet_1798292828878.jpg';
import villagerMaidenSheetUrl from '../assets/images/villager_maiden_sheet_1798292824785.jpg';
import villagerMatronSheetUrl from '../assets/images/villager_matron_sheet_1798292825697.jpg';
import villagerMerchantSheetUrl from '../assets/images/villager_merchant_sheet_1798292832867.jpg';
import villagerWalkBackUrl from '../assets/images/villager_walk_back_1798286441189.jpg';
import villagerV3WalkFrontUrl from '../assets/images/villager_v3_walk_front_1798288253326.jpg';
import villagerWalkSideUrl from '../assets/images/villager_walk_side_1798286440762.jpg';
import type { CutsceneBgId } from './types';

export const ARTWORK = {
  townPanorama: '/assets/aistudio/Gemini_Generated_Image_760761c49e742b65_faa2c1e4.png',
  southGateArena: '/assets/aistudio/Gemini_Generated_Image_eb1f12af9b2c9f93_9ca0833b.png',
  keepGreatHall: '/assets/aistudio/Gemini_Generated_Image_97973615a1e40d85_71e8a4d8.png',
  hansPortrait: '/assets/aistudio/Gemini_Generated_Image_3bcc20897de87466_e1776c37.png',
  garonPortrait: '/assets/aistudio/Gemini_Generated_Image_5c4ee9953d03fe61_3b787127.png',
} as const;

export const CUTSCENE_BACKDROPS: Record<CutsceneBgId, string> = {
  prologue_graves: cutscenePrologueGravesUrl,
  town_panorama: ARTWORK.townPanorama,
  south_gate: ARTWORK.southGateArena,
  keep_hall: ARTWORK.keepGreatHall,
  wailing_valley: cutsceneWailingValleyUrl,
  skull_cliff: cutsceneSkullCliffUrl,
  cassel_clash: cutsceneCasselClashUrl,
};

export const PORTRAIT_SHEETS = {
  allies: portraitsAlliesGridUrl,
  bosses: portraitsBossesGridUrl,
} as const;

export const HD2D_ARTWORK = {
  keep: hd2dKeepUrl,
  forge: hd2dForgeUrl,
  inn: hd2dInnUrl,
  potion: hd2dPotionUrl,
  stoneWall: hd2dStoneWallUrl,
  slateRoof: hd2dSlateRoofUrl,
  garon: sdGaronUrl,
  hans: sdHansUrl,
  barat: sdBaratUrl,
  martha: sdMarthaUrl,
  ella: sdEllaUrl,
  edan: sdEdanUrl,
  villager: sdVillagerUrl,
} as const;

export const HD2D_SHEETS = {
  garon: {
    front: garonV2WalkFrontUrl,
    back: garonV2WalkBackUrl,
    sideFallback: garonWalkSideUrl,
  },
  villager: {
    front: villagerV3WalkFrontUrl,
    back: villagerWalkBackUrl,
    side: villagerWalkSideUrl,
  },
} as const;

export interface VillagerGridSheetSpec {
  url: string;
  expectedPerRow: readonly number[];
  /** [row, col] triplets for 3-frame walk cycles (left stride, neutral, right stride) */
  front: readonly [number, number][];
  back: readonly [number, number][];
  /** Right-facing side profile frames (mirrored automatically for left!) */
  side: readonly [number, number][];
}

/** 5 unique Hans-quality watercolor northern villagers (3 female + 2 male) */
export const VILLAGER_DIRECTIONAL_SHEETS = {
  matron: {
    url: villagerMatronSheetUrl,
    expectedPerRow: [5, 5],
    front: [[0, 2], [0, 1], [0, 2]],
    back: [[0, 3], [1, 1], [0, 3]],
    side: [[1, 2], [1, 3], [1, 4]],
  },
  maiden: {
    url: villagerMaidenSheetUrl,
    expectedPerRow: [6, 6],
    front: [[0, 0], [0, 1], [0, 2]],
    back: [[0, 3], [1, 1], [0, 4]],
    side: [[1, 2], [1, 3], [1, 5]],
  },
  girl: {
    url: villagerGirlSheetUrl,
    expectedPerRow: [5, 5],
    front: [[0, 0], [0, 2], [0, 3]],
    back: [[1, 1], [1, 1], [1, 1]],
    side: [[1, 2], [1, 3], [1, 4]],
  },
  guard: {
    url: villagerGuardSheetUrl,
    expectedPerRow: [7, 7],
    front: [[0, 0], [0, 1], [0, 2]],
    back: [[0, 4], [0, 5], [0, 6]],
    side: [[1, 4], [1, 5], [1, 6]],
  },
  merchant: {
    url: villagerMerchantSheetUrl,
    expectedPerRow: [5, 5],
    front: [[0, 0], [0, 1], [0, 3]],
    back: [[1, 0], [1, 1], [1, 0]],
    side: [[1, 2], [1, 3], [1, 4]],
  },
} as const satisfies Record<string, VillagerGridSheetSpec>;

export type UniqueVillagerId = keyof typeof VILLAGER_DIRECTIONAL_SHEETS;

/** Reference-locked 3-angle standing turnaround sheet for Barat, Martha, and Ella (2 rows x 6 cols) */
export const SHOP_NPC_TURNAROUND_SHEET = shopNpcsTurnaroundUrl;

/** User-provided 5-row full-action watercolor sprite sheets for the 4 playable heroes */
export const HERO_ACTION_SHEETS = {
  garon: '/assets/aistudio/Gemini_Generated_Image_720d4a2f5786fbc3_1dff0315.png',
  rokan: '/assets/aistudio/Gemini_Generated_Image_0fb5f034450e7776_7a380d4f.png',
  elena: '/assets/aistudio/Gemini_Generated_Image_0fb5f034450e7776__2__a3c89a50.png',
  zed: '/assets/aistudio/Gemini_Generated_Image_0fb5f034450e7776__1__80b63275.png',
} as const;

export type ActionSheetHeroId = keyof typeof HERO_ACTION_SHEETS;

/** 5-row full-action watercolor sprite sheets for all enemy archetypes (facing RIGHT) */
export const MONSTER_ACTION_SHEETS = {
  wolf: monsterWolfSheetUrl,
  barkas: monsterWolfSheetUrl,
  ogre: monsterOgreSheetUrl,
  grog: monsterGrogSheetUrl,
  orc: monsterOrcSheetUrl,
  goblin: monsterGoblinSheetUrl,
  cassel: monsterCasselSheetUrl,
  knight: monsterCasselSheetUrl,
} as const;

export type ActionSheetMonsterId = keyof typeof MONSTER_ACTION_SHEETS;

const imageCache = new Map<string, Promise<HTMLImageElement>>();

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  const existing = imageCache.get(src);
  if (existing) return existing;
  const promise = new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
  imageCache.set(src, promise);
  return promise;
}
