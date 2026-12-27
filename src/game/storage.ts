import { createInitialHeroesProgress, DEFAULT_ITEMS, INITIAL_SAVE_STATE } from './data';
import type { HeroId, HeroProgress, SaveState } from './types';

const STORAGE_KEY = 'shield_master_gray_shell_save_v1';

function mergeHeroesProgress(saved?: Partial<Record<HeroId, Partial<HeroProgress>>>): Record<HeroId, HeroProgress> {
  const base = createInitialHeroesProgress();
  if (!saved) return base;
  for (const id of Object.keys(base) as HeroId[]) {
    const entry = saved[id];
    if (entry) {
      base[id] = {
        level: Math.max(1, Number(entry.level) || base[id].level),
        exp: Math.max(0, Number(entry.exp) || 0),
        statPoints: Math.max(0, Number(entry.statPoints) || 0),
        bonusStats: {
          hp: Math.max(0, Number(entry.bonusStats?.hp) || 0),
          str: Math.max(0, Number(entry.bonusStats?.str) || 0),
          vit: Math.max(0, Number(entry.bonusStats?.vit) || 0),
          agi: Math.max(0, Number(entry.bonusStats?.agi) || 0),
          wil: Math.max(0, Number(entry.bonusStats?.wil) || 0),
        },
      };
    }
  }
  return base;
}

export function loadSaveState(): { save: SaveState; hasSavedGame: boolean } {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { save: cloneInitialSave(), hasSavedGame: false };
    const parsed = JSON.parse(raw) as Partial<SaveState>;
    const mergedItems = DEFAULT_ITEMS.map((def) => {
      const saved = parsed.items?.find((i) => i.id === def.id);
      return saved ? { ...def, count: Math.max(0, Number(saved.count) || 0) } : { ...def };
    });

    const save: SaveState = {
      ...cloneInitialSave(),
      ...parsed,
      prologueSeen: Boolean(parsed.prologueSeen ?? (Number(parsed.highestClearedChapter) > 0)),
      heroes: mergeHeroesProgress(parsed.heroes),
      recruitedHeroes:
        Array.isArray(parsed.recruitedHeroes) && parsed.recruitedHeroes.length > 0
          ? parsed.recruitedHeroes
          : ['garon'],
      items: mergedItems,
    };
    return { save, hasSavedGame: true };
  } catch {
    return { save: cloneInitialSave(), hasSavedGame: false };
  }
}

export function persistSaveState(save: SaveState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    // Ignore storage quota errors in restricted sandboxes
  }
}

export function clearSaveState(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}

export function cloneInitialSave(): SaveState {
  return {
    ...INITIAL_SAVE_STATE,
    heroes: createInitialHeroesProgress(),
    recruitedHeroes: [...INITIAL_SAVE_STATE.recruitedHeroes],
    items: DEFAULT_ITEMS.map((i) => ({ ...i })),
  };
}
