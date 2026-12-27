import assert from 'node:assert/strict';
import test from 'node:test';
import {
  allocateHeroStatPoint,
  applyBattleVictory,
  applyTownAction,
  computeHeroDerivedStats,
  computeTurnTimeline,
  createBattleState,
  executeAction,
  executeEnemyTurn,
  expRequiredForLevel,
  getAvailableCombos,
  getHeroSkillsWithStatus,
  getPatrolScaledRewards,
  getTotalUnspentStatPoints,
} from './battleEngine';
import {
  CHAPTERS,
  createInitialHeroesProgress,
  getChapterById,
  getTownNpcDialogue,
  INITIAL_SAVE_STATE,
  PROLOGUE_CHAPTER,
} from './data';
import type { SaveState } from './types';

function makeSave(overrides?: Partial<SaveState>): SaveState {
  const baseHeroes = createInitialHeroesProgress();
  return {
    ...INITIAL_SAVE_STATE,
    recruitedHeroes: [...INITIAL_SAVE_STATE.recruitedHeroes],
    heroes: overrides?.heroes ?? baseHeroes,
    items: INITIAL_SAVE_STATE.items.map((i) => ({ ...i })),
    ...overrides,
  };
}

test('createBattleState spawns Chapter 2 with guest allies and valid turn timeline', () => {
  const save = makeSave();
  const battle = createBattleState(2, save);

  const allies = battle.actors.filter((a) => a.side === 'ally');
  const enemies = battle.actors.filter((a) => a.side === 'enemy');
  assert.equal(allies.length, 4); // Garon + guest Rokan, Elena, Zed
  assert.equal(enemies.length, 2); // Variant Ogre + Goblin

  const timeline = computeTurnTimeline(battle, 8);
  assert.equal(timeline.length, 8);
  assert.equal(timeline[0].uid, battle.activeActorUid);
});

test('Garon Iron Mountain Abyss absorbs 100% boss damage into abyssCharge and Pulse unleashes scaled counter', () => {
  const heroes = createInitialHeroesProgress();
  heroes.garon.level = 2; // Lv.2 unlocks iron_pulse
  const save = makeSave({ shieldLv: 2, maceLv: 2, heroes });
  let state = createBattleState(1, save);

  const garon = state.actors.find((a) => a.templateId === 'garon')!;
  const boss = state.actors.find((a) => a.isBoss)!;
  state.activeActorUid = garon.uid;
  garon.turnMeter = 0;
  garon.sp = 4;

  // 1. Activate Iron Mountain Abyss
  const abyssRes = executeAction(state, {
    type: 'skill',
    actorUid: garon.uid,
    skillId: 'iron_abyss',
  });
  state = abyssRes.nextState;
  const garonAfterAbyss = state.actors.find((a) => a.uid === garon.uid)!;
  assert.equal(garonAfterAbyss.abyssStance, true);
  assert.ok(garonAfterAbyss.bpm < 50, 'BPM should decelerate under Iron Mountain Abyss');

  // 2. Boss telegraphs & attacks Garon while Abyss Stance is active
  const hpBeforeHit = garonAfterAbyss.hp;
  state.activeActorUid = boss.uid;
  const bossActor = state.actors.find((a) => a.uid === boss.uid)!;
  bossActor.turnMeter = 0;
  bossActor.telegraphing = true;

  const enemyTurnRes = executeEnemyTurn(state);
  state = enemyTurnRes.nextState;
  const garonAfterHit = state.actors.find((a) => a.uid === garon.uid)!;

  assert.equal(garonAfterHit.hp, hpBeforeHit, 'Garon must take 0 HP damage when Abyss absorbs hit');
  assert.ok(garonAfterHit.abyssCharge > 0, 'Absorbed damage must charge abyssCharge');
  assert.ok(
    enemyTurnRes.events.some((e) => e.kind === 'absorb'),
    'Absorb event should be emitted'
  );

  // 3. Unleash Iron Mountain Pulse and confirm bonus damage consumes abyssCharge
  const storedBeforePulse = garonAfterHit.abyssCharge;
  state.activeActorUid = garon.uid;
  garonAfterHit.turnMeter = 0;
  garonAfterHit.sp = 3;
  const bossHpBefore = state.actors.find((a) => a.uid === boss.uid)!.hp;

  const pulseRes = executeAction(state, {
    type: 'skill',
    actorUid: garon.uid,
    skillId: 'iron_pulse',
    targetUid: boss.uid,
  });
  state = pulseRes.nextState;
  const bossHpAfter = state.actors.find((a) => a.uid === boss.uid)!.hp;
  const garonAfterPulse = state.actors.find((a) => a.uid === garon.uid)!;

  assert.equal(garonAfterPulse.abyssCharge, 0, 'Pulse must consume stored abyssCharge');
  assert.ok(
    bossHpBefore - bossHpAfter > storedBeforePulse,
    'Pulse damage should scale beyond stored abyss charge'
  );
});

test('Locked skills cannot execute until hero reaches unlockLevel, and Lv.7-8 awakening skills execute properly', () => {
  const saveLv1 = makeSave();
  const battleLv1 = createBattleState(1, saveLv1);
  const garonLv1 = battleLv1.actors.find((a) => a.templateId === 'garon')!;
  const bossLv1 = battleLv1.actors.find((a) => a.isBoss)!;
  battleLv1.activeActorUid = garonLv1.uid;
  garonLv1.turnMeter = 0;
  garonLv1.sp = 5;

  // At Lv.1, iron_pulse (Lv.2 unlock) must be rejected without spending SP
  const blocked = executeAction(battleLv1, {
    type: 'skill',
    actorUid: garonLv1.uid,
    skillId: 'iron_pulse',
    targetUid: bossLv1.uid,
  });
  assert.equal(blocked.events.length, 0);
  assert.equal(blocked.nextState.actors.find((a) => a.uid === garonLv1.uid)!.sp, 5);

  // At Lv.7, Rokan's crimson_judgment executes against all enemies
  const heroes = createInitialHeroesProgress();
  heroes.rokan.level = 7;
  const saveLv7 = makeSave({ recruitedHeroes: ['garon', 'rokan'], heroes });
  const battleLv7 = createBattleState(3, saveLv7);
  const rokan = battleLv7.actors.find((a) => a.templateId === 'rokan')!;
  battleLv7.activeActorUid = rokan.uid;
  rokan.turnMeter = 0;
  rokan.sp = 4;

  const awakening = executeAction(battleLv7, {
    type: 'skill',
    actorUid: rokan.uid,
    skillId: 'crimson_judgment',
  });
  assert.ok(awakening.events.some((e) => e.kind === 'damage'));
  assert.equal(awakening.nextState.actors.find((a) => a.uid === rokan.uid)!.sp, 1);
});

test('Stat allocation spends points, raises derived stats, and syncs Garon maxHp', () => {
  const save = makeSave();
  assert.equal(getTotalUnspentStatPoints(save), 2);
  const before = computeHeroDerivedStats('garon', save);

  const resHp = allocateHeroStatPoint(save, 'garon', 'hp');
  assert.equal(resHp.ok, true);
  assert.equal(resHp.next.heroes.garon.statPoints, 1);
  assert.equal(resHp.next.garonMaxHp, before.maxHp + 18);

  const resWil = allocateHeroStatPoint(resHp.next, 'garon', 'wil');
  assert.equal(resWil.ok, true);
  const after = computeHeroDerivedStats('garon', resWil.next);
  assert.equal(after.wil, before.wil + 3);
  assert.ok(after.abyssBonusPct > before.abyssBonusPct);

  const depleted = allocateHeroStatPoint(resWil.next, 'garon', 'str');
  assert.equal(depleted.ok, false);
});

test('Victory awards EXP, triggers Lv.1->Lv.2 skill unlock, and shares 60% EXP with benched allies', () => {
  const save = makeSave({ recruitedHeroes: ['garon', 'rokan'] });
  // Simulate a battle where only Garon participated (rokan is benched)
  const battle = createBattleState(1, makeSave({ recruitedHeroes: ['garon'] }));
  battle.status = 'victory';

  const result = applyBattleVictory(save, battle);
  assert.equal(result.firstClear, true);
  assert.equal(result.next.heroes.garon.level, 2);
  assert.equal(result.next.heroes.garon.statPoints, 4); // starter 2 + level-up 2

  const garonReport = result.levelReports.find((r) => r.heroId === 'garon')!;
  assert.equal(garonReport.participated, true);
  assert.equal(garonReport.prevLevel, 1);
  assert.equal(garonReport.newLevel, 2);
  assert.ok(garonReport.unlockedSkillNames.includes('철산의 고동'));

  const rokanReport = result.levelReports.find((r) => r.heroId === 'rokan')!;
  assert.equal(rokanReport.participated, false);
  assert.equal(rokanReport.expGained, Math.round(115 * 0.6));
  assert.equal(result.next.heroes.rokan.exp, Math.round(115 * 0.6));

  const garonSkillsLv2 = getHeroSkillsWithStatus('garon', 2, 1);
  assert.equal(garonSkillsLv2.find((s) => s.skill.id === 'iron_pulse')!.unlocked, true);
  assert.equal(garonSkillsLv2.find((s) => s.skill.id === 'iron_static')!.unlocked, false);
  assert.ok(expRequiredForLevel(2) > expRequiredForLevel(1));
});

test('Northern Road Patrol scales with story progress without altering highestClearedChapter', () => {
  const earlySave = makeSave({ highestClearedChapter: 0 });
  const lateSave = makeSave({ highestClearedChapter: 3 });

  const earlyPatrol = createBattleState(0, earlySave);
  const latePatrol = createBattleState(0, lateSave);
  const earlyBoss = earlyPatrol.actors.find((a) => a.isBoss)!;
  const lateBoss = latePatrol.actors.find((a) => a.isBoss)!;
  assert.ok(lateBoss.maxHp > earlyBoss.maxHp, 'Patrol enemies should scale with highestClearedChapter');

  latePatrol.status = 'victory';
  const scaled = getPatrolScaledRewards(3);
  const victory = applyBattleVictory(lateSave, latePatrol);
  assert.equal(victory.firstClear, false);
  assert.equal(victory.next.highestClearedChapter, 3);
  assert.equal(victory.rewardGold, scaled.rewardGold);
  assert.equal(victory.levelReports[0].expGained, scaled.rewardExp);
});

test('Hero Combo requires both partners alive with sufficient SP and deals heavy combo damage', () => {
  const save = makeSave({ recruitedHeroes: ['garon', 'rokan', 'elena', 'zed'] });
  const state = createBattleState(3, save);

  const garon = state.actors.find((a) => a.templateId === 'garon')!;
  const rokan = state.actors.find((a) => a.templateId === 'rokan')!;
  const boss = state.actors.find((a) => a.isBoss)!;

  garon.sp = 3;
  garon.turnMeter = 0;
  rokan.sp = 3;
  state.activeActorUid = garon.uid;

  const combos = getAvailableCombos(state, garon.uid);
  assert.ok(combos.some((c) => c.id === 'combo_crimson_mountain'));

  const bossHpBefore = boss.hp;
  const res = executeAction(state, {
    type: 'combo',
    actorUid: garon.uid,
    comboId: 'combo_crimson_mountain',
    targetUid: boss.uid,
  });

  const garonNext = res.nextState.actors.find((a) => a.uid === garon.uid)!;
  const rokanNext = res.nextState.actors.find((a) => a.uid === rokan.uid)!;
  const bossNext = res.nextState.actors.find((a) => a.uid === boss.uid)!;

  assert.equal(garonNext.sp, 1);
  assert.equal(rokanNext.sp, res.nextState.activeActorUid === rokanNext.uid ? 2 : 1);
  assert.ok(bossHpBefore - bossNext.hp >= 120);
  assert.equal(res.nextState.combosUsed, 1);
});

test('Town upgrades enforce gold costs and Chapter 2 victory unlocks Rokan, Elena, and Zed', () => {
  const poor = makeSave({ gold: 10 });
  const failed = applyTownAction(poor, { type: 'shield' });
  assert.equal(failed.ok, false);
  assert.equal(failed.next.shieldLv, 1);

  const rich = makeSave({ gold: 200 });
  const upgraded = applyTownAction(rich, { type: 'shield' });
  assert.equal(upgraded.ok, true);
  assert.equal(upgraded.next.shieldLv, 2);
  assert.equal(upgraded.next.garonMaxHp, rich.garonMaxHp + 25);

  const battle = createBattleState(2, upgraded.next);
  battle.status = 'victory';
  battle.damageAbsorbed = 140;

  const reward = applyBattleVictory(upgraded.next, battle);
  assert.equal(reward.firstClear, true);
  assert.equal(reward.next.highestClearedChapter, 2);
  assert.deepEqual(reward.newlyRecruited, ['rokan', 'elena', 'zed']);
  assert.ok(reward.next.recruitedHeroes.includes('rokan'));
  assert.equal(reward.next.totalDamageAbsorbed, 140);
});

test('Prologue, Chapters 1-5 story scripts, and progression-reactive NPC dialogues are wired cleanly', () => {
  assert.equal(getChapterById(-1).id, PROLOGUE_CHAPTER.id);
  assert.ok(PROLOGUE_CHAPTER.preStory.length >= 6);
  assert.ok(
    PROLOGUE_CHAPTER.preStory.some((l) => l.backdrop === 'prologue_graves' && l.portrait === 'garon'),
    'Prologue should feature Garon at his parents graves'
  );

  for (const ch of CHAPTERS) {
    assert.ok(ch.preStory.length > 0, `Chapter ${ch.id} must have preStory`);
    assert.ok(ch.postStory.length > 0, `Chapter ${ch.id} must have postStory`);
    assert.ok(ch.preStory[0].backdrop, `Chapter ${ch.id} preStory should specify a cutscene backdrop`);
  }

  const hansCh0 = getTownNpcDialogue('hans', 0, 'fallback');
  const hansCh5 = getTownNpcDialogue('hans', 5, 'fallback');
  assert.notEqual(hansCh0, hansCh5);
  assert.ok(hansCh5.includes('백작님'), 'Hans should address Garon as Count Hardburg after Chapter 5');

  const baratCh1 = getTownNpcDialogue('barat', 1, 'fallback');
  const baratCh5 = getTownNpcDialogue('barat', 5, 'fallback');
  assert.notEqual(baratCh1, baratCh5);
  assert.equal(getTownNpcDialogue('unknown_npc', 2, 'fallback'), 'fallback');
});

