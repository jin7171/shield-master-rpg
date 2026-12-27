import {
  CHAPTERS,
  createInitialHeroesProgress,
  getChapterById,
  HERO_COMBOS,
  HERO_TEMPLATES,
  PATROL_CHAPTER,
} from './data';
import type {
  BattleActor,
  BattleCommand,
  BattleEvent,
  BattleState,
  DerivedHeroStats,
  HeroComboDef,
  HeroId,
  HeroLevelUpReport,
  HeroProgress,
  InventoryItem,
  SaveState,
  SkillDef,
  StatKey,
  TimelineEntry,
} from './types';

const TURN_THRESHOLD = 100;

export const STAT_BONUS_PER_POINT: Record<StatKey, { amount: number; label: string; effect: string }> = {
  hp: { amount: 18, label: '체력', effect: '최대 HP +18' },
  str: { amount: 4, label: '근력', effect: '공격력 +4' },
  vit: { amount: 3, label: '견고', effect: '방어력 +3' },
  agi: { amount: 2, label: '민첩', effect: '속도 +2' },
  wil: { amount: 3, label: '정신', effect: '정신 +3 (심연·치유 증폭)' },
};

function hasBatchim(word: string): boolean {
  if (!word) return false;
  const code = word.charCodeAt(word.length - 1);
  if (code < 0xac00 || code > 0xd7a3) return false;
  return (code - 0xac00) % 28 !== 0;
}

function josa(word: string, pair: '이가' | '을를'): string {
  const b = hasBatchim(word);
  if (pair === '이가') return `${word}${b ? '이' : '가'}`;
  return `${word}${b ? '을' : '를'}`;
}

function cloneHeroes(heroes?: Record<HeroId, HeroProgress>): Record<HeroId, HeroProgress> {
  const fallback = createInitialHeroesProgress();
  const ids: HeroId[] = ['garon', 'rokan', 'elena', 'zed', 'edan'];
  const out = {} as Record<HeroId, HeroProgress>;
  for (const id of ids) {
    const src = heroes?.[id] ?? fallback[id];
    out[id] = {
      level: src.level,
      exp: src.exp,
      statPoints: src.statPoints,
      bonusStats: { ...src.bonusStats },
    };
  }
  return out;
}

export function expRequiredForLevel(level: number): number {
  const lv = Math.max(1, level);
  return Math.round(75 + (lv - 1) * 55 + (lv - 1) * (lv - 1) * 12);
}

export function computeHeroDerivedStats(heroId: HeroId, save: SaveState): DerivedHeroStats {
  const tmpl = HERO_TEMPLATES[heroId];
  const fallback = createInitialHeroesProgress()[heroId];
  const prog = save.heroes?.[heroId] ?? fallback;
  const lvDiff = Math.max(0, prog.level - 1);
  const isGaron = heroId === 'garon';

  const maxHp =
    tmpl.maxHp +
    lvDiff * tmpl.growthPerLevel.hp +
    prog.bonusStats.hp * STAT_BONUS_PER_POINT.hp.amount +
    (isGaron ? (save.shieldLv - 1) * 25 : 0);

  const atk =
    tmpl.atk +
    lvDiff * tmpl.growthPerLevel.atk +
    prog.bonusStats.str * STAT_BONUS_PER_POINT.str.amount +
    (isGaron ? (save.maceLv - 1) * 9 : 0);

  const def =
    tmpl.def +
    lvDiff * tmpl.growthPerLevel.def +
    prog.bonusStats.vit * STAT_BONUS_PER_POINT.vit.amount +
    (isGaron ? (save.shieldLv - 1) * 7 : 0);

  const spd =
    tmpl.spd +
    lvDiff * tmpl.growthPerLevel.spd +
    prog.bonusStats.agi * STAT_BONUS_PER_POINT.agi.amount;

  const wil =
    tmpl.wil +
    lvDiff * tmpl.growthPerLevel.wil +
    prog.bonusStats.wil * STAT_BONUS_PER_POINT.wil.amount;

  const abyssBonusPct = Math.max(0, Math.round((wil - 20) * 1.5));

  return {
    level: prog.level,
    exp: prog.exp,
    expToNext: expRequiredForLevel(prog.level),
    maxHp,
    atk,
    def,
    spd,
    wil,
    abyssBonusPct,
  };
}

export function isSkillUnlocked(
  skill: SkillDef,
  heroLevel: number,
  highestClearedChapter: number
): boolean {
  if (skill.unlockChapter) {
    return heroLevel >= skill.unlockLevel || highestClearedChapter >= skill.unlockChapter;
  }
  return heroLevel >= skill.unlockLevel;
}

export function getHeroSkillsWithStatus(
  heroId: HeroId,
  heroLevel: number,
  highestClearedChapter: number
): Array<{ skill: SkillDef; unlocked: boolean; unlockLabel: string }> {
  const tmpl = HERO_TEMPLATES[heroId];
  return tmpl.skills.map((skill) => {
    const unlocked = isSkillUnlocked(skill, heroLevel, highestClearedChapter);
    const unlockLabel = skill.unlockChapter
      ? `Lv.${skill.unlockLevel} 또는 제${skill.unlockChapter}장 클리어`
      : `Lv.${skill.unlockLevel} 해금`;
    return { skill, unlocked, unlockLabel };
  });
}

export function getHeroSkills(
  heroId: HeroId,
  highestClearedChapter: number,
  heroLevel = 1
): SkillDef[] {
  return getHeroSkillsWithStatus(heroId, heroLevel, highestClearedChapter)
    .filter((entry) => entry.unlocked)
    .map((entry) => entry.skill);
}

export function getTotalUnspentStatPoints(save: SaveState): number {
  return save.recruitedHeroes.reduce((sum, hid) => sum + (save.heroes?.[hid]?.statPoints ?? 0), 0);
}

export function allocateHeroStatPoint(
  prev: SaveState,
  heroId: HeroId,
  stat: StatKey
): { next: SaveState; ok: boolean; message: string } {
  const heroes = cloneHeroes(prev.heroes);
  const prog = heroes[heroId];
  if (!prog || prog.statPoints <= 0) {
    return { next: prev, ok: false, message: '남은 능력치 포인트가 없습니다.' };
  }

  prog.statPoints -= 1;
  prog.bonusStats[stat] += 1;

  const next: SaveState = {
    ...prev,
    recruitedHeroes: [...prev.recruitedHeroes],
    items: prev.items.map((i) => ({ ...i })),
    heroes,
  };

  if (heroId === 'garon') {
    const derived = computeHeroDerivedStats('garon', next);
    next.garonMaxHp = derived.maxHp;
    if (stat === 'hp') {
      next.garonHp = Math.min(next.garonMaxHp, next.garonHp + STAT_BONUS_PER_POINT.hp.amount);
    }
  }

  const heroName = HERO_TEMPLATES[heroId].name;
  const meta = STAT_BONUS_PER_POINT[stat];
  return {
    next,
    ok: true,
    message: `${heroName}의 ${meta.label} 강화 완료 (${meta.effect})`,
  };
}

export function getPatrolScaledRewards(highestClearedChapter: number): {
  recommendedLevel: number;
  rewardGold: number;
  rewardIron: number;
  rewardExp: number;
  enemyScale: number;
} {
  const tier = Math.max(0, highestClearedChapter);
  return {
    recommendedLevel: Math.max(1, 1 + tier),
    rewardGold: Math.round(PATROL_CHAPTER.rewardGold * (1 + tier * 0.3)),
    rewardIron: tier >= 3 ? 2 : 1,
    rewardExp: Math.round(PATROL_CHAPTER.rewardExp * (1 + tier * 0.38)),
    enemyScale: 1 + tier * 0.32,
  };
}

export function getAvailableCombos(state: BattleState, actorUid: string): HeroComboDef[] {
  const actor = state.actors.find((a) => a.uid === actorUid);
  if (!actor || actor.side !== 'ally') return [];

  return HERO_COMBOS.filter((combo) => {
    if (!combo.partners.includes(actor.templateId as HeroId)) return false;
    return combo.partners.every((pid) => {
      const mate = state.actors.find((a) => a.side === 'ally' && a.templateId === pid && a.alive);
      return Boolean(mate && mate.sp >= combo.spCostEach);
    });
  });
}

export function effectiveSpeed(actor: BattleActor): number {
  const slowMult = actor.slowTurns > 0 ? 0.62 : 1;
  return Math.max(8, Math.round(actor.spd * slowMult));
}

export function advanceToNextActor(actors: BattleActor[]): { actors: BattleActor[]; activeUid: string } {
  const cloned = actors.map((a) => ({ ...a }));
  const alive = cloned.filter((a) => a.alive);
  if (alive.length === 0) return { actors: cloned, activeUid: '' };

  let safety = 0;
  while (safety < 200) {
    safety += 1;
    let ready: BattleActor | null = null;
    for (const a of alive) {
      if (a.turnMeter >= TURN_THRESHOLD) {
        if (
          !ready ||
          a.turnMeter > ready.turnMeter ||
          (a.turnMeter === ready.turnMeter && effectiveSpeed(a) > effectiveSpeed(ready))
        ) {
          ready = a;
        }
      }
    }
    if (ready) {
      ready.turnMeter -= TURN_THRESHOLD;
      if (ready.side === 'ally') {
        ready.sp = Math.min(ready.maxSp, ready.sp + 1);
      }
      ready.guarding = false;
      ready.abyssStance = false;
      ready.embraceStance = false;
      if (ready.templateId === 'garon' && ready.bpm < 58) {
        ready.bpm = Math.min(64, ready.bpm + 14);
      }
      return { actors: cloned, activeUid: ready.uid };
    }

    for (const a of alive) {
      a.turnMeter += effectiveSpeed(a);
    }
  }

  return { actors: cloned, activeUid: alive[0].uid };
}

export function computeTurnTimeline(state: BattleState, count = 8): TimelineEntry[] {
  const alive = state.actors.filter((a) => a.alive);
  if (alive.length === 0) return [];

  const result: TimelineEntry[] = [];
  const active = alive.find((a) => a.uid === state.activeActorUid);
  if (active) {
    result.push({
      uid: active.uid,
      name: active.name,
      side: active.side,
      isBoss: active.isBoss,
      accentColor: active.accentColor,
      telegraphing: active.telegraphing,
    });
  }

  const sim = alive.map((a) => ({
    uid: a.uid,
    name: a.name,
    side: a.side,
    isBoss: a.isBoss,
    accentColor: a.accentColor,
    telegraphing: a.telegraphing,
    spd: effectiveSpeed(a),
    meter: a.turnMeter,
  }));

  let guard = 0;
  while (result.length < count && guard < 400) {
    guard += 1;
    let readyIdx = -1;
    for (let i = 0; i < sim.length; i++) {
      if (sim[i].meter >= TURN_THRESHOLD) {
        if (readyIdx === -1 || sim[i].meter > sim[readyIdx].meter) {
          readyIdx = i;
        }
      }
    }
    if (readyIdx !== -1) {
      sim[readyIdx].meter -= TURN_THRESHOLD;
      result.push({
        uid: sim[readyIdx].uid,
        name: sim[readyIdx].name,
        side: sim[readyIdx].side,
        isBoss: sim[readyIdx].isBoss,
        accentColor: sim[readyIdx].accentColor,
        telegraphing: sim[readyIdx].telegraphing,
      });
    } else {
      for (const s of sim) s.meter += s.spd;
    }
  }

  return result;
}

export function createBattleState(chapterId: number, save: SaveState): BattleState {
  const chapter = getChapterById(chapterId);
  const partyIds: HeroId[] = [...save.recruitedHeroes];
  for (const guest of chapter.guestHeroes ?? []) {
    if (!partyIds.includes(guest)) partyIds.push(guest);
  }

  const wallBonusBarrier =
    chapter.id === 4 ? save.wallLv * 28 : Math.max(0, (save.wallLv - 1) * 14);
  const foodBonusHp = save.foodPct >= 80 ? 20 : 0;

  let frontIdx = 0;
  let backIdx = 0;

  const allies: BattleActor[] = partyIds.map((hid) => {
    const t = HERO_TEMPLATES[hid];
    const isGaron = hid === 'garon';
    const derived = computeHeroDerivedStats(hid, save);
    const maxHp = derived.maxHp + foodBonusHp;
    const startHp = isGaron
      ? Math.min(maxHp, Math.max(Math.round(maxHp * 0.55), save.garonHp + foodBonusHp))
      : maxHp;
    const slotIndex = t.row === 'front' ? frontIdx++ : backIdx++;

    return {
      uid: `ally_${hid}`,
      templateId: hid,
      side: 'ally',
      name: t.name,
      title: t.title,
      level: derived.level,
      row: t.row,
      slotIndex,
      hp: startHp,
      maxHp,
      sp: isGaron ? 2 : 1,
      maxSp: 5,
      atk: derived.atk,
      def: derived.def,
      spd: derived.spd,
      wil: derived.wil,
      alive: true,
      guarding: false,
      shieldBarrier: wallBonusBarrier,
      bpm: 64,
      abyssStance: false,
      embraceStance: false,
      abyssCharge: 0,
      atkBuffTurns: 0,
      defBuffTurns: 0,
      slowTurns: 0,
      armorBreakTurns: 0,
      stealthTurns: 0,
      tauntTurns: 0,
      isBoss: false,
      telegraphing: false,
      turnsUntilTelegraph: 99,
      actionCount: 0,
      primaryColor: t.armorColor,
      accentColor: t.accentColor,
      hairColor: t.hairColor,
      weaponType: t.weaponType,
      scale: 1,
      turnMeter: derived.spd * 2,
    };
  });

  const patrolScaling = chapter.isPatrol ? getPatrolScaledRewards(save.highestClearedChapter) : null;
  const enemyScale = patrolScaling ? patrolScaling.enemyScale : 1;
  const enemyLevel = patrolScaling ? patrolScaling.recommendedLevel : chapter.recommendedLevel;

  const enemies: BattleActor[] = chapter.enemies.map((e, idx) => {
    const scaledMaxHp = Math.round(e.maxHp * enemyScale);
    const scaledAtk = Math.round(e.atk * (1 + (enemyScale - 1) * 0.72));
    const scaledDef = Math.round(e.def * (1 + (enemyScale - 1) * 0.65));

    return {
      uid: `enemy_${e.id}_${idx}`,
      templateId: e.id,
      side: 'enemy',
      name: e.name,
      title: e.title,
      level: enemyLevel,
      row: e.isBoss ? 'front' : 'back',
      slotIndex: idx,
      hp: scaledMaxHp,
      maxHp: scaledMaxHp,
      sp: 0,
      maxSp: 3,
      atk: scaledAtk,
      def: scaledDef,
      spd: e.spd,
      wil: 15,
      alive: true,
      guarding: false,
      shieldBarrier: 0,
      bpm: 80,
      abyssStance: false,
      embraceStance: false,
      abyssCharge: 0,
      atkBuffTurns: 0,
      defBuffTurns: 0,
      slowTurns: 0,
      armorBreakTurns: 0,
      stealthTurns: 0,
      tauntTurns: 0,
      isBoss: e.isBoss,
      archetype: e.archetype,
      telegraphing: false,
      telegraphName: e.telegraphName,
      telegraphMult: e.telegraphMult,
      telegraphAoe: e.telegraphAoe,
      turnsUntilTelegraph: Math.max(1, e.telegraphCooldown - 1),
      actionCount: 0,
      primaryColor: e.primaryColor,
      accentColor: e.accentColor,
      scale: e.scale,
      turnMeter: e.spd * 1.6,
    };
  });

  const advanced = advanceToNextActor([...allies, ...enemies]);

  return {
    chapterId,
    highestClearedChapter: save.highestClearedChapter,
    turnNumber: 1,
    actors: advanced.actors,
    activeActorUid: advanced.activeUid,
    status: 'ongoing',
    items: save.items.map((i) => ({ ...i })),
    lastBanner: `${chapter.code} · ${chapter.title} 전투 개시!`,
    damageAbsorbed: 0,
    damageDealt: 0,
    combosUsed: 0,
  };
}

export interface DamageCalcResult {
  finalDamage: number;
  absorbed: number;
  barrierBlocked: number;
  crit: boolean;
}

export function calculateHit(
  attacker: BattleActor,
  defender: BattleActor,
  multiplier: number,
  options?: { ignoreDefRatio?: number; forceCrit?: boolean; bonusFlat?: number; hasFrontAllies?: boolean }
): DamageCalcResult {
  const atkBoost = attacker.atkBuffTurns > 0 ? 1.28 : 1;
  const effectiveAtk = attacker.atk * atkBoost;
  const defMod = defender.armorBreakTurns > 0 ? 0.55 : defender.defBuffTurns > 0 ? 1.32 : 1;
  const effectiveDef = defender.def * defMod * (1 - (options?.ignoreDefRatio ?? 0));

  const rawBase = Math.max(12, effectiveAtk * multiplier - effectiveDef * 0.45) + (options?.bonusFlat ?? 0);
  const crit = Boolean(options?.forceCrit);
  let dmg = Math.round(rawBase * (crit ? 1.45 : 1));

  if (defender.side === 'ally' && defender.row === 'back' && options?.hasFrontAllies) {
    dmg = Math.round(dmg * 0.78);
  }

  // Garon's Iron Mountain Abyss / Embrace: absorbs 100% of incoming damage into abyssCharge!
  if (defender.abyssStance || defender.embraceStance) {
    const wilMult = 1 + Math.max(0, (defender.wil - 20) * 0.015);
    return { finalDamage: 0, absorbed: Math.max(18, Math.round(dmg * wilMult)), barrierBlocked: 0, crit: false };
  }

  if (defender.guarding) {
    dmg = Math.max(4, Math.round(dmg * 0.45));
  }

  let barrierBlocked = 0;
  if (defender.shieldBarrier > 0) {
    barrierBlocked = Math.min(defender.shieldBarrier, dmg);
    dmg -= barrierBlocked;
  }

  return { finalDamage: Math.max(0, dmg), absorbed: 0, barrierBlocked, crit };
}

function tickActorStatusesEndOfTurn(actor: BattleActor): void {
  if (actor.atkBuffTurns > 0) actor.atkBuffTurns -= 1;
  if (actor.defBuffTurns > 0) actor.defBuffTurns -= 1;
  if (actor.slowTurns > 0) actor.slowTurns -= 1;
  if (actor.armorBreakTurns > 0) actor.armorBreakTurns -= 1;
  if (actor.stealthTurns > 0) actor.stealthTurns -= 1;
  if (actor.tauntTurns > 0) actor.tauntTurns -= 1;
}

function applyDamageToTarget(
  state: BattleState,
  attacker: BattleActor,
  target: BattleActor,
  multiplier: number,
  events: BattleEvent[],
  vfx: BattleEvent['vfx'],
  options?: { ignoreDefRatio?: number; forceCrit?: boolean; bonusFlat?: number; heavy?: boolean }
): void {
  if (!target.alive) return;
  const hasFrontAllies = state.actors.some((a) => a.side === 'ally' && a.row === 'front' && a.alive);
  const hit = calculateHit(attacker, target, multiplier, { ...options, hasFrontAllies });

  if (hit.absorbed > 0) {
    target.abyssCharge = Math.min(240, target.abyssCharge + hit.absorbed);
    target.bpm = Math.max(4, target.bpm - 18);
    state.damageAbsorbed += hit.absorbed;
    events.push({
      kind: 'absorb',
      sourceUid: attacker.uid,
      targetUid: target.uid,
      value: hit.absorbed,
      label: target.embraceStance ? `포용 흡수 +${hit.absorbed}` : `심연 흡수 +${hit.absorbed}`,
      vfx: target.embraceStance ? 'embrace' : 'abyss',
      heavy: true,
    });
    return;
  }

  if (hit.barrierBlocked > 0) {
    target.shieldBarrier = Math.max(0, target.shieldBarrier - hit.barrierBlocked);
  }

  target.hp = Math.max(0, target.hp - hit.finalDamage);
  if (attacker.side === 'ally') {
    state.damageDealt += hit.finalDamage;
  }

  events.push({
    kind: 'damage',
    sourceUid: attacker.uid,
    targetUid: target.uid,
    value: hit.finalDamage,
    vfx,
    crit: hit.crit,
    heavy: Boolean(options?.heavy || hit.crit || hit.finalDamage >= 95),
    label: hit.barrierBlocked > 0 && hit.finalDamage === 0 ? '방어막 차단!' : undefined,
  });

  if (target.hp <= 0) {
    target.alive = false;
    target.telegraphing = false;
    events.push({ kind: 'ko', targetUid: target.uid, label: `${target.name} 격파!` });
  }
}

export function checkBattleStatus(actors: BattleActor[]): 'ongoing' | 'victory' | 'defeat' {
  const anyEnemyAlive = actors.some((a) => a.side === 'enemy' && a.alive);
  if (!anyEnemyAlive) return 'victory';
  const anyAllyAlive = actors.some((a) => a.side === 'ally' && a.alive);
  if (!anyAllyAlive) return 'defeat';
  return 'ongoing';
}

export function executeAction(
  prevState: BattleState,
  command: BattleCommand
): { nextState: BattleState; events: BattleEvent[] } {
  const state: BattleState = {
    ...prevState,
    actors: prevState.actors.map((a) => ({ ...a })),
    items: prevState.items.map((i) => ({ ...i })),
  };
  const events: BattleEvent[] = [];

  if (state.status !== 'ongoing') {
    return { nextState: state, events };
  }

  const actor = state.actors.find((a) => a.uid === command.actorUid && a.alive);
  if (!actor) return { nextState: state, events };

  const aliveEnemies = state.actors.filter((a) => a.side === 'enemy' && a.alive);
  const aliveAllies = state.actors.filter((a) => a.side === 'ally' && a.alive);

  const resolveSingleTarget = (uid?: string): BattleActor | undefined => {
    const preferred = state.actors.find((a) => a.uid === uid && a.alive);
    if (preferred) return preferred;
    return actor.side === 'ally' ? aliveEnemies[0] : aliveAllies[0];
  };

  if (command.type === 'attack') {
    const target = resolveSingleTarget(command.targetUid);
    if (target) {
      events.push({ kind: 'dash', sourceUid: actor.uid, targetUid: target.uid });
      applyDamageToTarget(state, actor, target, 1.0, events, actor.weaponType === 'greatsword' ? 'slash' : 'hit_basic');
      if (actor.side === 'ally') {
        actor.sp = Math.min(actor.maxSp, actor.sp + 1);
      }
      state.lastBanner = `${actor.name}의 기본 공격!`;
    }
  } else if (command.type === 'guard') {
    actor.guarding = true;
    actor.sp = Math.min(actor.maxSp, actor.sp + 1);
    actor.shieldBarrier += Math.round(actor.def * 0.85);
    if (actor.templateId === 'garon') {
      actor.bpm = Math.max(12, actor.bpm - 16);
      actor.abyssCharge = Math.min(240, actor.abyssCharge + 22);
    }
    events.push({
      kind: 'buff',
      sourceUid: actor.uid,
      targetUid: actor.uid,
      vfx: 'shield',
      label: actor.templateId === 'garon' ? '철산 태세 · 심연+22' : '방어 태세 · SP+1',
    });
    state.lastBanner = `${josa(actor.name, '이가')} 단단히 방어 태세를 굳혔다!`;
  } else if (command.type === 'skill') {
    const tmpl = HERO_TEMPLATES[actor.templateId as HeroId];
    const skill = tmpl?.skills.find((s) => s.id === command.skillId);
    const unlocked = skill
      ? isSkillUnlocked(skill, actor.level, state.highestClearedChapter ?? 0)
      : false;
    if (!skill || !unlocked || actor.sp < skill.spCost) {
      return { nextState: prevState, events };
    }

    actor.sp -= skill.spCost;

    if (skill.hpCostRatio) {
      const hpLoss = Math.max(1, Math.round(actor.maxHp * skill.hpCostRatio));
      actor.hp = Math.max(1, actor.hp - hpLoss);
    }

    if (skill.id === 'iron_abyss') {
      actor.abyssStance = true;
      actor.tauntTurns = 2;
      actor.bpm = Math.max(6, actor.bpm - 36);
      events.push({
        kind: 'buff',
        sourceUid: actor.uid,
        targetUid: actor.uid,
        vfx: 'abyss',
        label: `철산의 심연 · ${actor.bpm} BPM`,
        heavy: true,
      });
      state.lastBanner = `${actor.name}: "철산의 심연!" 심박수를 늦추고 모든 충격을 흡수할 태세를 갖췄다.`;
    } else if (skill.id === 'iron_embrace') {
      actor.embraceStance = true;
      actor.tauntTurns = 2;
      actor.bpm = 4;
      actor.abyssCharge = Math.min(240, actor.abyssCharge + 75);
      for (const ally of aliveAllies) {
        ally.shieldBarrier += 65 + Math.round(actor.wil * 0.5);
      }
      events.push({
        kind: 'buff',
        sourceUid: actor.uid,
        targetUid: actor.uid,
        vfx: 'embrace',
        label: '철산의 포용 · 4 BPM',
        heavy: true,
      });
      state.lastBanner = `${actor.name}: "철산의 포용!" 검기와 충격을 삼킬 절대 정적이 펼쳐졌다.`;
    } else if (skill.id === 'iron_pulse') {
      const target = resolveSingleTarget(command.targetUid);
      if (target) {
        const wilScale = 1.45 + Math.max(0, (actor.wil - 20) * 0.012);
        const bonusFlat = Math.round(actor.abyssCharge * wilScale);
        const stored = actor.abyssCharge;
        actor.abyssCharge = 0;
        actor.bpm = 68;
        events.push({ kind: 'dash', sourceUid: actor.uid, targetUid: target.uid });
        applyDamageToTarget(state, actor, target, skill.power ?? 1.58, events, 'pulse', {
          ignoreDefRatio: 0.45,
          bonusFlat,
          heavy: true,
        });
        state.lastBanner =
          stored > 0
            ? `${actor.name}의 [철산의 고동]! 축적된 심연(${stored})이 대지 충격파로 폭발했다!`
            : `${actor.name}의 [철산의 고동]이 적을 강타했다!`;
      }
    } else if (skill.id === 'iron_static') {
      events.push({ kind: 'vfx', sourceUid: actor.uid, vfx: 'static', heavy: true });
      for (const enemy of aliveEnemies) {
        enemy.slowTurns = 2;
        enemy.turnMeter = Math.max(0, enemy.turnMeter - 28);
        applyDamageToTarget(state, actor, enemy, skill.power ?? 0.98, events, 'static');
      }
      state.lastBanner = `${actor.name}의 [철산의 정적]! 중력장이 적들의 움직임을 짓눌렀다.`;
    } else if (skill.id === 'blood_reflux') {
      const target = resolveSingleTarget(command.targetUid);
      if (target) {
        actor.atkBuffTurns = 2;
        events.push({ kind: 'dash', sourceUid: actor.uid, targetUid: target.uid });
        applyDamageToTarget(state, actor, target, skill.power ?? 2.35, events, 'crimson', {
          forceCrit: true,
          heavy: true,
        });
        state.lastBanner = `${actor.name}의 [혈액 역류]! 진홍의 대검이 적을 꿰뚫었다!`;
      }
    } else if (skill.id === 'crimson_judgment') {
      events.push({ kind: 'vfx', sourceUid: actor.uid, vfx: 'crimson', heavy: true });
      for (const enemy of aliveEnemies) {
        applyDamageToTarget(state, actor, enemy, skill.power ?? 2.05, events, 'crimson', {
          forceCrit: true,
          heavy: true,
        });
      }
      state.lastBanner = `${actor.name}의 [도살 연무: 진홍의 궤적]! 전장을 가르는 진홍빛 대검기!`;
    } else if (skill.id === 'earth_blessing') {
      for (const ally of aliveAllies) {
        const healAmt = Math.round(ally.maxHp * 0.26 + 18 + actor.wil * 0.65);
        ally.hp = Math.min(ally.maxHp, ally.hp + healAmt);
        ally.shieldBarrier += 40 + Math.round(actor.wil * 0.4);
        events.push({ kind: 'heal', sourceUid: actor.uid, targetUid: ally.uid, value: healAmt, vfx: 'shield' });
      }
      state.lastBanner = `${actor.name}의 [대지의 가호]! 아군 전원이 치유와 보호막을 얻었다.`;
    } else if (skill.id === 'abyss_maelstrom') {
      events.push({ kind: 'vfx', sourceUid: actor.uid, vfx: 'lightning', heavy: true });
      for (const enemy of aliveEnemies) {
        enemy.slowTurns = 2;
        applyDamageToTarget(state, actor, enemy, skill.power ?? 2.15, events, 'lightning', {
          bonusFlat: Math.round(actor.wil * 0.6),
          heavy: true,
        });
      }
      state.lastBanner = `${actor.name}의 [심연의 대소용돌이]! 중력과 빙화의 폭풍이 전장을 휩쓸었다!`;
    } else if (skill.id === 'steel_aegis') {
      for (const ally of aliveAllies) {
        ally.shieldBarrier += 65;
        ally.defBuffTurns = 2;
        events.push({ kind: 'buff', sourceUid: actor.uid, targetUid: ally.uid, vfx: 'shield', label: '강철 보호막 +65' });
      }
      actor.tauntTurns = 2;
      state.lastBanner = `${actor.name}의 [강철의 가호]! 단단한 방패 진형이 아군을 감쌌다.`;
    } else if (skill.id === 'absolute_point') {
      for (const ally of aliveAllies) {
        const healAmt = Math.round(ally.maxHp * 0.22 + actor.wil * 0.8);
        ally.hp = Math.min(ally.maxHp, ally.hp + healAmt);
        ally.shieldBarrier += 110;
        ally.defBuffTurns = 2;
        events.push({ kind: 'heal', sourceUid: actor.uid, targetUid: ally.uid, value: healAmt, vfx: 'shield' });
      }
      actor.tauntTurns = 2;
      state.lastBanner = `${actor.name}의 [절대의 점 · 충격 분산]! 강철 성벽이 아군 전원을 수호한다!`;
    } else if (skill.id === 'shadow_bind') {
      const target = resolveSingleTarget(command.targetUid);
      if (target) {
        target.armorBreakTurns = 2;
        target.slowTurns = 2;
        target.turnMeter = Math.max(0, target.turnMeter - 30);
        events.push({ kind: 'dash', sourceUid: actor.uid, targetUid: target.uid });
        applyDamageToTarget(state, actor, target, skill.power ?? 1.32, events, 'shadow');
        state.lastBanner = `${actor.name}의 [그림자 속박]! 적의 방어가 무너지고 행동이 지연됐다.`;
      }
    } else if (skill.id === 'soul_ambush') {
      const target = resolveSingleTarget(command.targetUid);
      if (target) {
        events.push({ kind: 'dash', sourceUid: actor.uid, targetUid: target.uid });
        applyDamageToTarget(state, actor, target, skill.power ?? 1.98, events, 'shadow', {
          forceCrit: true,
          ignoreDefRatio: 0.3,
          heavy: true,
        });
        state.lastBanner = `${actor.name}의 [심연의 암습]! 그림자 속에서 치명타가 작렬했다!`;
      }
    } else if (skill.id === 'myriad_soul_slash') {
      const target = resolveSingleTarget(command.targetUid);
      if (target) {
        events.push({ kind: 'dash', sourceUid: actor.uid, targetUid: target.uid });
        applyDamageToTarget(state, actor, target, skill.power ?? 2.75, events, 'shadow', {
          forceCrit: true,
          ignoreDefRatio: 0.75,
          heavy: true,
        });
        state.lastBanner = `${actor.name}의 [만혼의 참격]! 보이지 않는 암살 극의가 급소를 관통했다!`;
      }
    } else if (skill.id === 'fortress_bash') {
      const target = resolveSingleTarget(command.targetUid);
      if (target) {
        target.turnMeter = Math.max(0, target.turnMeter - 35);
        events.push({ kind: 'dash', sourceUid: actor.uid, targetUid: target.uid });
        applyDamageToTarget(state, actor, target, skill.power ?? 1.65, events, 'mace', {
          bonusFlat: Math.round(actor.def * 0.9),
          heavy: true,
        });
        state.lastBanner = `${actor.name}의 [강철 성벽 강타]! 적을 밀쳐내며 행동을 늦췄다.`;
      }
    } else if (skill.target === 'all_enemies') {
      events.push({ kind: 'vfx', sourceUid: actor.uid, vfx: skill.vfx, heavy: true });
      for (const enemy of aliveEnemies) {
        applyDamageToTarget(state, actor, enemy, skill.power ?? 1.35, events, skill.vfx, { heavy: true });
      }
      state.lastBanner = `${actor.name}의 [${skill.name}]이 전장을 휩쓸었다!`;
    } else {
      const target = resolveSingleTarget(command.targetUid);
      if (target) {
        if (skill.id === 'frost_spear') target.slowTurns = 1;
        events.push({ kind: 'dash', sourceUid: actor.uid, targetUid: target.uid });
        applyDamageToTarget(state, actor, target, skill.power ?? 1.5, events, skill.vfx, { heavy: true });
        state.lastBanner = `${actor.name}의 [${skill.name}]!`;
      }
    }
  } else if (command.type === 'combo') {
    const combo = HERO_COMBOS.find((c) => c.id === command.comboId);
    if (combo) {
      const mates = combo.partners
        .map((pid) => state.actors.find((a) => a.side === 'ally' && a.templateId === pid && a.alive))
        .filter((a): a is BattleActor => Boolean(a));

      if (mates.length === 2 && mates.every((m) => m.sp >= combo.spCostEach)) {
        for (const m of mates) m.sp -= combo.spCostEach;
        state.combosUsed += 1;

        if (combo.id === 'combo_iron_wall') {
          for (const ally of aliveAllies) {
            const healAmt = Math.round(ally.maxHp * 0.25 + 30);
            ally.hp = Math.min(ally.maxHp, ally.hp + healAmt);
            ally.shieldBarrier += 95;
            ally.defBuffTurns = 2;
            events.push({ kind: 'heal', sourceUid: actor.uid, targetUid: ally.uid, value: healAmt, vfx: 'combo_fortress' });
          }
          const garon = state.actors.find((a) => a.templateId === 'garon' && a.alive);
          if (garon) garon.abyssCharge = Math.min(240, garon.abyssCharge + 50);
          state.lastBanner = `영웅 합동기 [${combo.name}]! 난공불락의 쌍방패가 아군을 지켰다!`;
        } else if (combo.target === 'all_enemies') {
          events.push({ kind: 'vfx', sourceUid: actor.uid, vfx: combo.vfx, heavy: true });
          for (const enemy of aliveEnemies) {
            enemy.slowTurns = 2;
            applyDamageToTarget(state, actor, enemy, combo.power, events, combo.vfx, {
              bonusFlat: 24,
              heavy: true,
            });
          }
          state.lastBanner = `영웅 합동기 [${combo.name}]! 전장을 뒤흔드는 연계 폭발!`;
        } else {
          const target = resolveSingleTarget(command.targetUid);
          if (target) {
            if (combo.id === 'combo_crimson_mountain') target.armorBreakTurns = 2;
            if (combo.id === 'combo_abyss_shadow') {
              const garon = state.actors.find((a) => a.templateId === 'garon' && a.alive);
              if (garon) garon.abyssCharge = Math.min(240, garon.abyssCharge + 35);
            }
            events.push({ kind: 'dash', sourceUid: actor.uid, targetUid: target.uid });
            applyDamageToTarget(state, actor, target, combo.power, events, combo.vfx, {
              forceCrit: combo.id === 'combo_abyss_shadow',
              ignoreDefRatio: 0.35,
              bonusFlat: 28,
              heavy: true,
            });
            state.lastBanner = `영웅 합동기 [${combo.name}] 작렬!`;
          }
        }
      }
    }
  } else if (command.type === 'item') {
    const item = state.items.find((i) => i.id === command.itemId && i.count > 0);
    if (item) {
      item.count -= 1;
      if (item.aoeDamage) {
        events.push({ kind: 'vfx', sourceUid: actor.uid, vfx: 'frost', heavy: true });
        for (const enemy of aliveEnemies) {
          enemy.hp = Math.max(0, enemy.hp - item.aoeDamage);
          state.damageDealt += item.aoeDamage;
          events.push({ kind: 'damage', sourceUid: actor.uid, targetUid: enemy.uid, value: item.aoeDamage, vfx: 'frost', heavy: true });
          if (enemy.hp <= 0) {
            enemy.alive = false;
            events.push({ kind: 'ko', targetUid: enemy.uid, label: `${enemy.name} 격파!` });
          }
        }
        state.lastBanner = `${josa(actor.name, '이가')} [${item.name}]을 투척했다!`;
      } else {
        const allyTarget =
          state.actors.find((a) => a.uid === command.targetUid && a.side === 'ally' && a.alive) ??
          actor;
        if (item.heal) {
          allyTarget.hp = Math.min(allyTarget.maxHp, allyTarget.hp + item.heal);
          events.push({ kind: 'heal', sourceUid: actor.uid, targetUid: allyTarget.uid, value: item.heal, vfx: 'shield' });
        }
        if (item.spRestore) {
          allyTarget.sp = Math.min(allyTarget.maxSp, allyTarget.sp + item.spRestore);
        }
        state.lastBanner = `${josa(actor.name, '이가')} ${allyTarget.name}에게 [${item.name}]을 사용했다!`;
      }
    }
  }

  tickActorStatusesEndOfTurn(actor);
  state.status = checkBattleStatus(state.actors);

  if (state.status === 'ongoing') {
    const next = advanceToNextActor(state.actors);
    state.actors = next.actors;
    state.activeActorUid = next.activeUid;
    state.turnNumber += 1;
  }

  return { nextState: state, events };
}

export function executeEnemyTurn(prevState: BattleState): { nextState: BattleState; events: BattleEvent[] } {
  const state: BattleState = {
    ...prevState,
    actors: prevState.actors.map((a) => ({ ...a })),
    items: prevState.items.map((i) => ({ ...i })),
  };
  const events: BattleEvent[] = [];

  if (state.status !== 'ongoing') return { nextState: state, events };

  const enemy = state.actors.find((a) => a.uid === state.activeActorUid && a.side === 'enemy' && a.alive);
  if (!enemy) return { nextState: state, events };

  const aliveAllies = state.actors.filter((a) => a.side === 'ally' && a.alive);
  if (aliveAllies.length === 0) {
    state.status = 'defeat';
    return { nextState: state, events };
  }

  const pickTarget = (): BattleActor => {
    const taunter = aliveAllies.find((a) => a.tauntTurns > 0 || a.abyssStance || a.embraceStance);
    if (taunter) return taunter;
    const frontAllies = aliveAllies.filter((a) => a.row === 'front');
    if (enemy.archetype === 'barkas' || enemy.archetype === 'wolf') {
      const pool = frontAllies.length > 0 ? frontAllies : aliveAllies;
      return [...pool].sort((a, b) => a.hp - b.hp)[0];
    }
    return frontAllies[0] ?? aliveAllies[0];
  };

  enemy.actionCount += 1;

  if (enemy.telegraphing) {
    enemy.telegraphing = false;
    enemy.turnsUntilTelegraph = enemy.isBoss ? 2 : 3;
    const mult = enemy.telegraphMult ?? 1.9;

    if (enemy.telegraphAoe) {
      const absorber = aliveAllies.find((a) => a.abyssStance || a.embraceStance);
      events.push({ kind: 'dash', sourceUid: enemy.uid, targetUid: absorber?.uid ?? aliveAllies[0].uid });
      if (absorber) {
        applyDamageToTarget(state, enemy, absorber, mult * 1.15, events, 'enemy_heavy', { heavy: true });
        state.lastBanner = `${josa(absorber.name, '이가')} [${enemy.telegraphName}]의 충격을 정면에서 전부 받아냈다!`;
      } else {
        for (const ally of aliveAllies) {
          applyDamageToTarget(state, enemy, ally, mult * 0.78, events, 'enemy_heavy', { heavy: true });
        }
        state.lastBanner = `${enemy.name}의 강공격 [${enemy.telegraphName}]이 아군 전체를 강타했다!`;
      }
    } else {
      const target = pickTarget();
      events.push({ kind: 'dash', sourceUid: enemy.uid, targetUid: target.uid });
      applyDamageToTarget(state, enemy, target, mult, events, 'enemy_heavy', { heavy: true });
      state.lastBanner = `${enemy.name}의 강공격 [${enemy.telegraphName}]!`;
    }
  } else if (enemy.isBoss && enemy.turnsUntilTelegraph <= 0) {
    enemy.telegraphing = true;
    enemy.atkBuffTurns = Math.max(enemy.atkBuffTurns, 2);
    events.push({
      kind: 'telegraph',
      sourceUid: enemy.uid,
      label: `강공격 예고: ${enemy.telegraphName}`,
      heavy: true,
    });
    state.lastBanner = `경고! ${josa(enemy.name, '이가')} [${enemy.telegraphName}]을 준비합니다 — 철산의 심연으로 대비하세요!`;
  } else {
    enemy.turnsUntilTelegraph = Math.max(0, enemy.turnsUntilTelegraph - 1);
    const target = pickTarget();
    events.push({ kind: 'dash', sourceUid: enemy.uid, targetUid: target.uid });
    const basicMult = enemy.archetype === 'cassel' ? 1.18 : enemy.archetype === 'grog' ? 1.12 : 1.0;
    applyDamageToTarget(state, enemy, target, basicMult, events, 'hit_basic');
    state.lastBanner = `${josa(enemy.name, '이가')} ${josa(target.name, '을를')} 공격했다!`;
  }

  tickActorStatusesEndOfTurn(enemy);
  state.status = checkBattleStatus(state.actors);

  if (state.status === 'ongoing') {
    const next = advanceToNextActor(state.actors);
    state.actors = next.actors;
    state.activeActorUid = next.activeUid;
    state.turnNumber += 1;
  }

  return { nextState: state, events };
}

export type TownUpgradeAction =
  | { type: 'wall' }
  | { type: 'food' }
  | { type: 'shield' }
  | { type: 'mace' }
  | { type: 'rest' }
  | { type: 'buy_item'; itemId: InventoryItem['id'] }
  | { type: 'use_item'; itemId: InventoryItem['id'] };

export function applyTownAction(
  prev: SaveState,
  action: TownUpgradeAction
): { next: SaveState; ok: boolean; message: string } {
  const next: SaveState = {
    ...prev,
    recruitedHeroes: [...prev.recruitedHeroes],
    heroes: cloneHeroes(prev.heroes),
    items: prev.items.map((i) => ({ ...i })),
  };

  if (action.type === 'wall') {
    const cost = 55 + (next.wallLv - 1) * 35;
    if (next.gold < cost) return { next: prev, ok: false, message: `금화가 부족합니다. (${cost}G 필요)` };
    next.gold -= cost;
    next.wallLv += 1;
    return { next, ok: true, message: `그레이 쉘 성벽 Lv.${next.wallLv} 달성! 전투 시작 보호막 증가` };
  }

  if (action.type === 'food') {
    const cost = 35;
    if (next.foodPct >= 100) return { next: prev, ok: false, message: '식량 창고가 이미 가득 차 있습니다.' };
    if (next.gold < cost) return { next: prev, ok: false, message: `금화가 부족합니다. (${cost}G 필요)` };
    next.gold -= cost;
    next.foodPct = Math.min(100, next.foodPct + 25);
    return { next, ok: true, message: `겨울 식량 ${next.foodPct}% 비축 완료! (80% 이상 시 출정 HP+20)` };
  }

  if (action.type === 'shield') {
    const cost = 65 + (next.shieldLv - 1) * 40;
    if (next.gold < cost) return { next: prev, ok: false, message: `금화가 부족합니다. (${cost}G 필요)` };
    next.gold -= cost;
    next.shieldLv += 1;
    const derived = computeHeroDerivedStats('garon', next);
    next.garonMaxHp = derived.maxHp;
    next.garonHp = Math.min(next.garonMaxHp, next.garonHp + 25);
    return { next, ok: true, message: `철산의 방패 Lv.${next.shieldLv} 강화! 방어력 및 최대 체력 상승` };
  }

  if (action.type === 'mace') {
    const cost = 50 + (next.maceLv - 1) * 35;
    if (next.gold < cost) return { next: prev, ok: false, message: `금화가 부족합니다. (${cost}G 필요)` };
    next.gold -= cost;
    next.maceLv += 1;
    return { next, ok: true, message: `전쟁 철퇴 Lv.${next.maceLv} 연마 완료! 공격력 상승` };
  }

  if (action.type === 'rest') {
    const cost = 15;
    if (next.gold < cost) return { next: prev, ok: false, message: `금화가 부족합니다. (${cost}G 필요)` };
    next.gold -= cost;
    next.garonHp = next.garonMaxHp;
    return { next, ok: true, message: '잿빛 화로 여관에서 휴식하여 체력을 완전히 회복했습니다.' };
  }

  if (action.type === 'buy_item') {
    const item = next.items.find((i) => i.id === action.itemId);
    if (!item) return { next: prev, ok: false, message: '존재하지 않는 보급품입니다.' };
    if (next.gold < item.price) return { next: prev, ok: false, message: `금화가 부족합니다. (${item.price}G 필요)` };
    next.gold -= item.price;
    item.count += 1;
    return { next, ok: true, message: `${item.name}을(를) 배낭에 담았습니다.` };
  }

  if (action.type === 'use_item') {
    const item = next.items.find((i) => i.id === action.itemId && i.count > 0);
    if (!item || !item.heal) return { next: prev, ok: false, message: '사용할 수 없는 아이템입니다.' };
    if (next.garonHp >= next.garonMaxHp) return { next: prev, ok: false, message: '이미 체력이 가득 차 있습니다.' };
    item.count -= 1;
    next.garonHp = Math.min(next.garonMaxHp, next.garonHp + item.heal);
    return { next, ok: true, message: `${item.name} 사용! 체력 +${item.heal}` };
  }

  return { next: prev, ok: false, message: '' };
}

export function applyBattleVictory(
  prev: SaveState,
  battle: BattleState
): {
  next: SaveState;
  newlyRecruited: HeroId[];
  firstClear: boolean;
  levelReports: HeroLevelUpReport[];
  rewardGold: number;
  rewardIron: number;
} {
  const chapter = getChapterById(battle.chapterId);
  const isPatrol = Boolean(chapter.isPatrol);
  const firstClear = !isPatrol && prev.highestClearedChapter < chapter.id;
  const newlyRecruited: HeroId[] = [];
  const recruited = [...prev.recruitedHeroes];

  if (!isPatrol) {
    for (const hid of chapter.unlocksHeroes ?? []) {
      if (!recruited.includes(hid)) {
        recruited.push(hid);
        newlyRecruited.push(hid);
      }
    }
  }

  const patrolRewards = isPatrol ? getPatrolScaledRewards(prev.highestClearedChapter) : null;
  const rewardGold = patrolRewards
    ? patrolRewards.rewardGold
    : firstClear
      ? chapter.rewardGold
      : Math.round(chapter.rewardGold * 0.6);
  const rewardIron = patrolRewards
    ? patrolRewards.rewardIron
    : firstClear
      ? chapter.rewardIron
      : 1;
  const baseExp = patrolRewards
    ? patrolRewards.rewardExp
    : firstClear
      ? chapter.rewardExp
      : Math.round(chapter.rewardExp * 0.75);

  const nextHighestCleared = isPatrol
    ? prev.highestClearedChapter
    : Math.max(prev.highestClearedChapter, chapter.id);

  const heroes = cloneHeroes(prev.heroes);
  const participatedSet = new Set<HeroId>(
    battle.actors.filter((a) => a.side === 'ally').map((a) => a.templateId as HeroId)
  );

  const levelReports: HeroLevelUpReport[] = [];

  for (const hid of recruited) {
    const prog = heroes[hid];
    const participated = participatedSet.has(hid);
    const expGained = participated ? baseExp : Math.round(baseExp * 0.6);
    const prevLevel = prog.level;
    let statPointsGained = 0;

    prog.exp += expGained;
    while (prog.exp >= expRequiredForLevel(prog.level)) {
      prog.exp -= expRequiredForLevel(prog.level);
      prog.level += 1;
      prog.statPoints += 2;
      statPointsGained += 2;
    }

    const tmpl = HERO_TEMPLATES[hid];
    const unlockedSkillNames: string[] = [];
    for (const skill of tmpl.skills) {
      const wasUnlocked = isSkillUnlocked(skill, prevLevel, prev.highestClearedChapter);
      const nowUnlocked = isSkillUnlocked(skill, prog.level, nextHighestCleared);
      if (!wasUnlocked && nowUnlocked) {
        unlockedSkillNames.push(skill.name);
      }
    }

    levelReports.push({
      heroId: hid,
      name: tmpl.name,
      participated,
      expGained,
      prevLevel,
      newLevel: prog.level,
      expAfter: prog.exp,
      expToNext: expRequiredForLevel(prog.level),
      statPointsGained,
      unlockedSkillNames,
    });
  }

  const next: SaveState = {
    ...prev,
    gold: prev.gold + rewardGold,
    abyssalIron: prev.abyssalIron + rewardIron,
    highestClearedChapter: nextHighestCleared,
    recruitedHeroes: recruited,
    heroes,
    garonHp: prev.garonHp,
    garonMaxHp: prev.garonMaxHp,
    items: battle.items.map((i) => ({ ...i })),
    totalBattlesWon: prev.totalBattlesWon + 1,
    totalDamageAbsorbed: prev.totalDamageAbsorbed + battle.damageAbsorbed,
  };

  const garonDerived = computeHeroDerivedStats('garon', next);
  next.garonMaxHp = garonDerived.maxHp;

  const garonInBattle = battle.actors.find((a) => a.templateId === 'garon');
  const garonLeveled = (levelReports.find((r) => r.heroId === 'garon')?.statPointsGained ?? 0) > 0;
  const restoredHp = garonInBattle
    ? garonInBattle.hp + (garonLeveled ? 50 : 0)
    : next.garonHp;
  next.garonHp = Math.max(
    Math.round(next.garonMaxHp * 0.45),
    Math.min(next.garonMaxHp, restoredHp)
  );

  return { next, newlyRecruited, firstClear, levelReports, rewardGold, rewardIron };
}

export function getNextQuestObjective(save: SaveState): { chapterId: number; title: string; hint: string } {
  const nextId = Math.min(CHAPTERS.length, save.highestClearedChapter + 1);
  const ch = getChapterById(nextId);
  if (save.highestClearedChapter >= CHAPTERS.length) {
    return {
      chapterId: CHAPTERS.length,
      title: '2부 완결 · 하드버그 백작위 달성',
      hint: '남쪽 성문 에단에게서 순찰전과 모든 보스전을 다시 도전할 수 있습니다.',
    };
  }
  return {
    chapterId: ch.id,
    title: `${ch.code} · ${ch.title} (권장 Lv.${ch.recommendedLevel})`,
    hint: '남쪽 성문 에단에게 출정하거나 순찰전으로 레벨을 올리세요.',
  };
}
