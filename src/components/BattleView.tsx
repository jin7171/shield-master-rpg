import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Lock, LogOut, Package, Pause, Shield, Sparkles, Sword, Users, Volume2, VolumeX } from 'lucide-react';
import { soundEngine } from '../game/audio';
import {
  computeTurnTimeline,
  createBattleState,
  executeAction,
  executeEnemyTurn,
  getAvailableCombos,
  getHeroSkillsWithStatus,
} from '../game/battleEngine';
import { BattleStageRenderer } from '../game/battleRenderer';
import { getChapterById, HERO_TEMPLATES } from '../game/data';
import type {
  BattleCommand,
  BattleEvent,
  BattleState,
  CustomAssets,
  HeroId,
  SaveState,
} from '../game/types';

interface BattleViewProps {
  chapterId: number;
  saveState: SaveState;
  customAssets: CustomAssets;
  paused: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onVictory: (finalBattle: BattleState) => void;
  onRetreat: () => void;
  onRetry: () => void;
}

type SubMenu = 'none' | 'skill' | 'combo' | 'item';

export function BattleView({
  chapterId,
  saveState,
  customAssets,
  paused,
  muted,
  onToggleMute,
  onTogglePause,
  onVictory,
  onRetreat,
  onRetry,
}: BattleViewProps) {
  const chapter = useMemo(() => getChapterById(chapterId), [chapterId]);
  const [battle, setBattle] = useState<BattleState>(() => createBattleState(chapterId, saveState));
  const [selectedTargetUid, setSelectedTargetUid] = useState<string>(() => {
    const init = createBattleState(chapterId, saveState);
    return init.actors.find((a) => a.side === 'enemy' && a.isBoss)?.uid ?? '';
  });
  const [subMenu, setSubMenu] = useState<SubMenu>('none');
  const [busy, setBusy] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<BattleStageRenderer | null>(null);
  const victoryTriggeredRef = useRef(false);

  // Sync valid target whenever enemies die
  useEffect(() => {
    const aliveEnemies = battle.actors.filter((a) => a.side === 'enemy' && a.alive);
    if (aliveEnemies.length > 0 && !aliveEnemies.some((e) => e.uid === selectedTargetUid)) {
      setSelectedTargetUid(aliveEnemies[0].uid);
    }
  }, [battle.actors, selectedTargetUid]);

  // Mount 2.5D Battle Canvas once
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const renderer = new BattleStageRenderer(
      canvas,
      battle,
      chapter.arena,
      customAssets,
      (enemyUid) => {
        soundEngine.play('click');
        setSelectedTargetUid(enemyUid);
      }
    );
    rendererRef.current = renderer;
    renderer.start();
    return () => {
      renderer.destroy();
      rendererRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapterId]);

  useEffect(() => {
    rendererRef.current?.syncState(battle, selectedTargetUid);
  }, [battle, selectedTargetUid]);

  // Trigger battle outcome state
  useEffect(() => {
    if (battle.status === 'victory' && !victoryTriggeredRef.current) {
      victoryTriggeredRef.current = true;
      soundEngine.play('victory');
      document.body.dataset.state = 'gameover';
      const timer = window.setTimeout(() => {
        onVictory(battle);
      }, 650);
      return () => window.clearTimeout(timer);
    }
    if (battle.status === 'defeat') {
      soundEngine.play('defeat');
      document.body.dataset.state = 'gameover';
    }
  }, [battle, onVictory]);

  const playEventsAudio = useCallback((events: BattleEvent[]) => {
    for (const ev of events) {
      if (ev.kind === 'absorb') soundEngine.play('abyss');
      else if (ev.kind === 'telegraph') soundEngine.play('telegraph');
      else if (ev.kind === 'heal') soundEngine.play('heal');
      else if (ev.kind === 'buff') soundEngine.play(ev.vfx === 'abyss' || ev.vfx === 'embrace' ? 'abyss' : 'shield_clang');
      else if (ev.kind === 'damage') {
        if (ev.vfx === 'pulse') soundEngine.play('pulse');
        else if (ev.vfx === 'lightning' || ev.vfx === 'combo_storm') soundEngine.play('lightning');
        else if (ev.vfx === 'combo_crimson' || ev.vfx === 'combo_shadow') soundEngine.play('combo');
        else if (ev.heavy) soundEngine.play('heavy_hit');
        else soundEngine.play('slash');
      }
    }
  }, []);

  const activeActor = useMemo(
    () => battle.actors.find((a) => a.uid === battle.activeActorUid) ?? null,
    [battle.actors, battle.activeActorUid]
  );

  // Automatic enemy turn driver (550ms–800ms dramatic pacing)
  useEffect(() => {
    if (paused || battle.status !== 'ongoing' || !activeActor || activeActor.side !== 'enemy') return;
    setBusy(true);
    setSubMenu('none');
    const timer = window.setTimeout(() => {
      setBattle((prev) => {
        const res = executeEnemyTurn(prev);
        rendererRef.current?.triggerEvents(res.events);
        playEventsAudio(res.events);
        return res.nextState;
      });
      window.setTimeout(() => setBusy(false), 520);
    }, 580);
    return () => window.clearTimeout(timer);
  }, [activeActor, battle.status, battle.turnNumber, paused, playEventsAudio]);

  const runPlayerCommand = useCallback(
    (cmd: BattleCommand) => {
      if (busy || paused || battle.status !== 'ongoing') return;
      setBusy(true);
      setSubMenu('none');
      setBattle((prev) => {
        const res = executeAction(prev, cmd);
        rendererRef.current?.triggerEvents(res.events);
        playEventsAudio(res.events);
        return res.nextState;
      });
      window.setTimeout(() => setBusy(false), 640);
    },
    [busy, paused, battle.status, playEventsAudio]
  );

  // Keyboard shortcuts 1-5 for snappy JRPG combat feel
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (paused || busy || battle.status !== 'ongoing' || !activeActor || activeActor.side !== 'ally') return;
      if (e.key === '1') {
        runPlayerCommand({ type: 'attack', actorUid: activeActor.uid, targetUid: selectedTargetUid });
      } else if (e.key === '2') {
        runPlayerCommand({ type: 'guard', actorUid: activeActor.uid });
      } else if (e.key === '3') {
        setSubMenu((s) => (s === 'skill' ? 'none' : 'skill'));
      } else if (e.key === '4') {
        setSubMenu((s) => (s === 'combo' ? 'none' : 'combo'));
      } else if (e.key === '5') {
        setSubMenu((s) => (s === 'item' ? 'none' : 'item'));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeActor, battle.status, busy, paused, runPlayerCommand, selectedTargetUid]);

  const timeline = useMemo(() => computeTurnTimeline(battle, 7), [battle]);
  const allies = useMemo(() => battle.actors.filter((a) => a.side === 'ally'), [battle.actors]);
  const boss = useMemo(
    () => battle.actors.find((a) => a.side === 'enemy' && a.isBoss) ?? battle.actors.find((a) => a.side === 'enemy'),
    [battle.actors]
  );
  const aliveEnemies = useMemo(() => battle.actors.filter((a) => a.side === 'enemy' && a.alive), [battle.actors]);

  const activeSkills = useMemo(() => {
    if (!activeActor || activeActor.side !== 'ally') return [];
    return getHeroSkillsWithStatus(
      activeActor.templateId as HeroId,
      activeActor.level,
      saveState.highestClearedChapter
    );
  }, [activeActor, saveState.highestClearedChapter]);

  const availableCombos = useMemo(() => {
    if (!activeActor || activeActor.side !== 'ally') return [];
    return getAvailableCombos(battle, activeActor.uid);
  }, [activeActor, battle]);

  const usableItems = useMemo(() => battle.items.filter((i) => i.count > 0), [battle.items]);

  const isPlayerTurn = Boolean(activeActor && activeActor.side === 'ally' && !busy && battle.status === 'ongoing');

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#181412] select-none" data-testid="battle-screen">
      {/* Full-bleed 2.5D Side-View Battle Canvas */}
      <canvas ref={canvasRef} data-testid="battle-canvas" className="block w-full h-full cursor-crosshair" />

      {/* Pointer pass-through HUD wrapper */}
      <div className="pointer-events-none fixed inset-0 z-10">
        {/* TOP LEFT: Boss Info Plaque (Eiyuden style) */}
        {boss && (
          <div className="pointer-events-auto absolute top-3 left-3 iron-panel rounded-xl px-3 sm:px-4 py-2 sm:py-2.5 w-60 sm:w-80 text-[#F5ECD7]">
            <div className="flex items-baseline justify-between gap-2">
              <span className="font-title font-black text-sm sm:text-base text-[#FDE68A] truncate">
                {boss.name}
              </span>
              <span className="font-num text-xs text-[#D6C7AE] shrink-0">
                {boss.hp} / {boss.maxHp}
              </span>
            </div>
            <div className="text-[11px] text-[#B8A890] mb-1.5 flex items-center justify-between">
              <span>{boss.title}</span>
              <span className="font-num">
                {chapter.code} · Lv.{boss.level}
              </span>
            </div>
            <div className="w-full h-2.5 rounded-sm bg-[#0F0C0B] border border-[#E6B84C]/40 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#991B1B] via-[#DC2626] to-[#F59E0B] transition-all duration-300"
                style={{ width: `${Math.max(0, (boss.hp / boss.maxHp) * 100)}%` }}
              />
            </div>

            {boss.telegraphing && boss.alive && (
              <div
                className="mt-2 px-2.5 py-1 rounded bg-[#7F1D1D]/90 border border-[#F87171] text-[11px] font-bold text-[#FEF2F2] flex items-center justify-between"
                role="alert"
              >
                <span>강공격 예고 · {boss.telegraphName}</span>
                <span className="text-[#FDE047]">심연 권장</span>
              </div>
            )}

            {/* Quick Enemy Target Switcher if minions alive */}
            {aliveEnemies.length > 1 && (
              <div className="mt-2 flex gap-1.5">
                {aliveEnemies.map((enemy) => (
                  <button
                    key={enemy.uid}
                    type="button"
                    onClick={() => {
                      soundEngine.play('click');
                      setSelectedTargetUid(enemy.uid);
                    }}
                    className={`px-2 py-0.5 rounded text-[11px] font-bold transition whitespace-nowrap ${
                      selectedTargetUid === enemy.uid
                        ? 'bg-[#E6B84C] text-[#1C1714]'
                        : 'bg-[#2A231F] text-[#D6C7AE] hover:bg-[#3A302B]'
                    }`}
                  >
                    표적: {enemy.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TOP CENTER: Turn Order Timeline Bar (matching video!) */}
        <div
          className="pointer-events-auto hidden md:flex absolute top-3 left-1/2 -translate-x-1/2 iron-panel rounded-xl px-3.5 py-2 items-center gap-2"
          aria-label="행동 순서 타임라인"
        >
          <span className="text-[11px] font-bold text-[#C7B69B] pr-1 border-r border-[#E6B84C]/25 whitespace-nowrap">
            행동 순서
          </span>
          <div className="flex items-center gap-1.5">
            {timeline.map((entry, idx) => (
              <div
                key={`${entry.uid}_${idx}`}
                className={`relative flex items-center justify-center rounded-full font-title font-black text-xs transition-transform ${
                  idx === 0
                    ? 'w-9 h-9 ring-2 ring-[#E6B84C] scale-105 text-[#181412]'
                    : 'w-7 h-7 text-[#F5ECD7] opacity-90'
                }`}
                style={{
                  backgroundColor:
                    idx === 0
                      ? entry.accentColor
                      : entry.side === 'ally'
                        ? '#2E3A46'
                        : '#571D1D',
                  border: entry.telegraphing
                    ? '2px solid #F87171'
                    : `1.5px solid ${entry.accentColor}`,
                }}
                title={`${entry.name}${entry.telegraphing ? ' (강공격 예고)' : ''}`}
              >
                {entry.name.slice(0, 1)}
              </div>
            ))}
          </div>
        </div>

        {/* TOP RIGHT: Compact Square Utility Controls */}
        <div className="pointer-events-auto absolute top-3 right-3 flex items-center gap-1.5">
          <button
            type="button"
            tabIndex={-1}
            aria-label={muted ? '소리 켜기' : '음소거'}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="w-9 h-9 iron-panel rounded-lg flex items-center justify-center text-[#F5ECD7] hover:border-[#E6B84C] transition"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
          <button
            type="button"
            tabIndex={-1}
            aria-label="일시정지"
            onClick={(e) => {
              e.currentTarget.blur();
              onTogglePause();
            }}
            className="w-9 h-9 iron-panel rounded-lg flex items-center justify-center text-[#F5ECD7] hover:border-[#E6B84C] transition"
          >
            <Pause className="w-4 h-4" />
          </button>
        </div>

        {/* RIGHT SIDE: Vertical Party Status Cards (matching Eiyuden HUD!) */}
        <div className="pointer-events-auto absolute top-14 sm:top-15 right-2 sm:right-3 w-44 sm:w-64 flex flex-col gap-1.5 sm:gap-2">
          {allies.map((ally) => {
            const isCurrent = battle.activeActorUid === ally.uid && ally.alive;
            const hpPct = Math.max(0, (ally.hp / ally.maxHp) * 100);
            const isGaron = ally.templateId === 'garon';

            return (
              <div
                key={ally.uid}
                className={`rounded-xl px-3 py-2 text-[#F5ECD7] transition ${
                  isCurrent ? 'iron-card-active' : 'iron-card'
                } ${!ally.alive ? 'opacity-45 grayscale' : ''}`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-6 h-6 rounded-full flex items-center justify-center font-title font-black text-xs text-[#181412] shrink-0"
                      style={{ backgroundColor: ally.accentColor }}
                    >
                      {ally.name.slice(0, 1)}
                    </span>
                    <div className="min-w-0">
                      <div className="font-title font-bold text-xs sm:text-sm truncate leading-tight flex items-baseline gap-1.5">
                        <span className="truncate">{ally.name}</span>
                        <span className="font-num text-[10px] text-[#FDE68A] shrink-0">Lv.{ally.level}</span>
                      </div>
                      <div className="text-[10px] text-[#C7B69B] flex items-center gap-1.5">
                        <span>{ally.row === 'front' ? '전열' : '후열'}</span>
                        {ally.abyssStance && <span className="text-[#FDE047]">· 심연 전개</span>}
                        {ally.embraceStance && <span className="text-[#FDE047]">· 포용 전개</span>}
                        {ally.shieldBarrier > 0 && (
                          <span className="text-[#93C5FD] font-num">· 보호막 {ally.shieldBarrier}</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <span className="font-num text-xs font-bold text-[#F5ECD7] shrink-0">
                    {ally.hp}/{ally.maxHp}
                  </span>
                </div>

                {/* HP Bar */}
                <div className="w-full h-2 rounded-sm bg-[#0F0C0B] overflow-hidden mb-1.5">
                  <div
                    className={`h-full transition-all duration-300 ${
                      hpPct > 40 ? 'bg-[#22C55E]' : hpPct > 20 ? 'bg-[#F59E0B]' : 'bg-[#EF4444]'
                    }`}
                    style={{ width: `${hpPct}%` }}
                  />
                </div>

                {/* SP Pips Row */}
                <div className="flex items-center justify-between text-[10px]">
                  <span className="text-[#C7B69B] font-bold">SP</span>
                  <div className="flex items-center gap-1" aria-label={`SP ${ally.sp} / ${ally.maxSp}`}>
                    {Array.from({ length: ally.maxSp }).map((_, idx) => (
                      <span
                        key={idx}
                        className={`w-3.5 h-1.5 rounded-[2px] ${
                          idx < ally.sp ? 'bg-[#E6B84C]' : 'bg-[#3A302B]'
                        }`}
                      />
                    ))}
                    <span className="font-num text-[#FDE68A] ml-1">{ally.sp}</span>
                  </div>
                </div>

                {/* Garon Signature Gauge: BPM & Iron Mountain Abyss Charge */}
                {isGaron && (
                  <div className="mt-1.5 pt-1.5 border-t border-[#E6B84C]/25">
                    <div className="flex items-center justify-between text-[10px] mb-0.5">
                      <span className="text-[#FDE68A] font-bold">철산의 심연 축적</span>
                      <span className="font-num text-[#E6B84C]">
                        {ally.abyssCharge}/240 · {ally.bpm} BPM
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-sm bg-[#0F0C0B] overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-[#B45309] via-[#E6B84C] to-[#FEF08A] transition-all duration-300"
                        style={{ width: `${Math.min(100, (ally.abyssCharge / 240) * 100)}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* BOTTOM LEFT: Classic JRPG Command Menu + Adjacent Sub-Menu */}
        <div className="pointer-events-auto absolute bottom-3 left-2 sm:left-3 flex items-end gap-2">
          <div className="iron-panel rounded-xl p-2.5 sm:p-3 w-48 sm:w-56 text-[#F5ECD7]">
            <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#E6B84C]/30">
              <span className="font-title font-black text-sm text-[#FDE68A] truncate">
                {activeActor && activeActor.side === 'ally' ? `${activeActor.name} 차례` : '적 행동 중...'}
              </span>
              <button
                type="button"
                onClick={onRetreat}
                className="text-[11px] text-[#C7B69B] hover:text-[#F5ECD7] flex items-center gap-1 whitespace-nowrap"
                title="전투에서 후퇴하여 그레이 쉘로 복귀"
              >
                <LogOut className="w-3 h-3" /> 후퇴
              </button>
            </div>

            <div className="flex flex-col gap-1.5">
              <button
                type="button"
                disabled={!isPlayerTurn}
                onClick={() =>
                  activeActor &&
                  runPlayerCommand({ type: 'attack', actorUid: activeActor.uid, targetUid: selectedTargetUid })
                }
                className="w-full px-3 py-2 rounded-lg bg-[#2B2420] hover:bg-[#3D322B] disabled:opacity-45 border border-[#E6B84C]/30 text-left text-xs sm:text-sm font-title font-bold flex items-center justify-between transition whitespace-nowrap"
              >
                <span className="flex items-center gap-2">
                  <Sword className="w-4 h-4 text-[#E6B84C]" /> 공격
                </span>
                <span className="font-num text-[11px] text-[#C7B69B]">[1] SP+1</span>
              </button>

              <button
                type="button"
                disabled={!isPlayerTurn}
                onClick={() => activeActor && runPlayerCommand({ type: 'guard', actorUid: activeActor.uid })}
                className="w-full px-3 py-2 rounded-lg bg-[#2B2420] hover:bg-[#3D322B] disabled:opacity-45 border border-[#E6B84C]/30 text-left text-xs sm:text-sm font-title font-bold flex items-center justify-between transition whitespace-nowrap"
              >
                <span className="flex items-center gap-2">
                  <Shield className="w-4 h-4 text-[#93C5FD]" /> 방어 태세
                </span>
                <span className="font-num text-[11px] text-[#C7B69B]">[2] SP+1</span>
              </button>

              <button
                type="button"
                disabled={!isPlayerTurn}
                onClick={() => setSubMenu((s) => (s === 'skill' ? 'none' : 'skill'))}
                className={`w-full px-3 py-2 rounded-lg border text-left text-xs sm:text-sm font-title font-bold flex items-center justify-between transition whitespace-nowrap disabled:opacity-45 ${
                  subMenu === 'skill'
                    ? 'bg-[#E6B84C] text-[#181412] border-[#FEF08A]'
                    : 'bg-[#2B2420] hover:bg-[#3D322B] border-[#E6B84C]/30'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4" /> 스킬
                </span>
                <span className="font-num text-[11px] opacity-80">[3]</span>
              </button>

              <button
                type="button"
                disabled={!isPlayerTurn}
                onClick={() => setSubMenu((s) => (s === 'combo' ? 'none' : 'combo'))}
                className={`w-full px-3 py-2 rounded-lg border text-left text-xs sm:text-sm font-title font-bold flex items-center justify-between transition whitespace-nowrap disabled:opacity-45 ${
                  subMenu === 'combo'
                    ? 'bg-[#E6B84C] text-[#181412] border-[#FEF08A]'
                    : 'bg-[#2B2420] hover:bg-[#3D322B] border-[#E6B84C]/30'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Users className="w-4 h-4" /> 영웅 합동기
                </span>
                <span className="font-num text-[11px] opacity-80">
                  {availableCombos.length > 0 ? `${availableCombos.length} 가능` : '[4]'}
                </span>
              </button>

              <button
                type="button"
                disabled={!isPlayerTurn}
                onClick={() => setSubMenu((s) => (s === 'item' ? 'none' : 'item'))}
                className={`w-full px-3 py-2 rounded-lg border text-left text-xs sm:text-sm font-title font-bold flex items-center justify-between transition whitespace-nowrap disabled:opacity-45 ${
                  subMenu === 'item'
                    ? 'bg-[#E6B84C] text-[#181412] border-[#FEF08A]'
                    : 'bg-[#2B2420] hover:bg-[#3D322B] border-[#E6B84C]/30'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Package className="w-4 h-4" /> 아이템
                </span>
                <span className="font-num text-[11px] opacity-80">[5]</span>
              </button>
            </div>
          </div>

          {/* Sub-menu drawer (Skills / Hero Combos / Items) */}
          {isPlayerTurn && subMenu !== 'none' && activeActor && (
            <div className="iron-panel rounded-xl p-3 w-72 sm:w-80 text-[#F5ECD7] max-h-72 overflow-y-auto">
              {subMenu === 'skill' && (
                <div className="flex flex-col gap-1.5">
                  <div className="text-[11px] font-bold text-[#C7B69B] pb-1 border-b border-[#E6B84C]/25">
                    {activeActor.name} 스킬 · 보유 SP {activeActor.sp}
                  </div>
                  {activeSkills.map(({ skill: sk, unlocked, unlockLabel }) => {
                    const canAfford = unlocked && activeActor.sp >= sk.spCost;
                    return (
                      <button
                        key={sk.id}
                        type="button"
                        disabled={!canAfford}
                        onClick={() =>
                          runPlayerCommand({
                            type: 'skill',
                            actorUid: activeActor.uid,
                            skillId: sk.id,
                            targetUid: selectedTargetUid,
                          })
                        }
                        className={`w-full p-2.5 rounded-lg border text-left transition ${
                          unlocked
                            ? 'bg-[#2B2420] hover:bg-[#3D322B] disabled:opacity-45 border-[#E6B84C]/25'
                            : 'bg-[#1F1A17] opacity-55 border-[#E6B84C]/15 cursor-not-allowed'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-title font-bold text-xs sm:text-sm text-[#FDE68A] flex items-center gap-1.5">
                            {!unlocked && <Lock className="w-3.5 h-3.5 text-[#C7B69B] shrink-0" />}
                            {sk.name}
                          </span>
                          <span
                            className={`font-num text-xs font-bold shrink-0 ${
                              unlocked ? 'text-[#E6B84C]' : 'text-[#FCA5A5]'
                            }`}
                          >
                            {unlocked ? `SP ${sk.spCost}` : unlockLabel}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#D6C7AE] mt-0.5">{sk.shortEffect}</div>
                      </button>
                    );
                  })}
                </div>
              )}

              {subMenu === 'combo' && (
                <div className="flex flex-col gap-1.5">
                  <div className="text-[11px] font-bold text-[#C7B69B] pb-1 border-b border-[#E6B84C]/25">
                    영웅 합동기 (파트너와 각 SP 2 소모)
                  </div>
                  {availableCombos.length === 0 ? (
                    <div className="text-xs text-[#C7B69B] py-3 leading-relaxed">
                      현재 발동 가능한 합동기가 없습니다. 가론과 동료가 함께 생존해 있고 각자 SP 2 이상일 때 발동할 수 있습니다.
                    </div>
                  ) : (
                    availableCombos.map((cb) => (
                      <button
                        key={cb.id}
                        type="button"
                        onClick={() =>
                          runPlayerCommand({
                            type: 'combo',
                            actorUid: activeActor.uid,
                            comboId: cb.id,
                            targetUid: selectedTargetUid,
                          })
                        }
                        className="w-full p-2.5 rounded-lg bg-[#3A2B1D] hover:bg-[#4F3923] border border-[#E6B84C] text-left transition"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-title font-black text-xs sm:text-sm text-[#FEF08A]">
                            {cb.name}
                          </span>
                          <span className="font-num text-[11px] text-[#FDE68A]">
                            {cb.partners.map((p) => HERO_TEMPLATES[p].name.split(' ')[0]).join(' + ')}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#F5ECD7] mt-0.5">{cb.shortEffect}</div>
                      </button>
                    ))
                  )}
                </div>
              )}

              {subMenu === 'item' && (
                <div className="flex flex-col gap-1.5">
                  <div className="text-[11px] font-bold text-[#C7B69B] pb-1 border-b border-[#E6B84C]/25">
                    전투 보급품 (사용 시 현재 영웅 적용)
                  </div>
                  {usableItems.length === 0 ? (
                    <div className="text-xs text-[#C7B69B] py-3">남은 아이템이 없습니다.</div>
                  ) : (
                    usableItems.map((it) => (
                      <button
                        key={it.id}
                        type="button"
                        onClick={() =>
                          runPlayerCommand({
                            type: 'item',
                            actorUid: activeActor.uid,
                            itemId: it.id,
                            targetUid: activeActor.uid,
                          })
                        }
                        className="w-full p-2.5 rounded-lg bg-[#2B2420] hover:bg-[#3D322B] border border-[#E6B84C]/25 text-left transition"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-title font-bold text-xs sm:text-sm text-[#FDE68A]">
                            {it.name} ×{it.count}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#D6C7AE] mt-0.5">{it.desc}</div>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* BOTTOM RIGHT-CENTER: Live Combat Narration Banner */}
        <div className="pointer-events-none hidden lg:block absolute bottom-4 right-72 max-w-md">
          <div className="iron-panel rounded-lg px-4 py-2 text-xs sm:text-sm text-[#F5ECD7] font-medium">
            {battle.lastBanner}
          </div>
        </div>
      </div>

      {/* Defeat Modal */}
      {battle.status === 'defeat' && (
        <div className="fixed inset-0 z-40 bg-black/75 flex items-center justify-center p-4">
          <div className="parchment-panel rounded-2xl max-w-md w-full p-6 text-center">
            <div className="text-xs font-bold tracking-widest text-[#991B1B] mb-1">DEFEAT</div>
            <h2 className="font-title font-black text-2xl text-[#2C221E] mb-2">전선 붕괴</h2>
            <p className="text-sm text-[#4A3B31] mb-4">
              {chapter.title} 공략에 실패했습니다. 그레이 쉘에서 철산의 방패와 성벽을 강화하거나 물약을 보충한 뒤 다시 도전하세요.
            </p>
            <div className="grid grid-cols-2 gap-2 mb-5 text-left">
              <div className="p-3 rounded-xl bg-[#2C221E]/8 border border-[#2C221E]/20">
                <div className="text-[11px] text-[#6B5444]">남은 보스 체력</div>
                <div className="font-num font-bold text-lg text-[#991B1B]">{boss?.hp ?? 0}</div>
              </div>
              <div className="p-3 rounded-xl bg-[#2C221E]/8 border border-[#2C221E]/20">
                <div className="text-[11px] text-[#6B5444]">심연으로 흡수한 피해</div>
                <div className="font-num font-bold text-lg text-[#2C221E]">{battle.damageAbsorbed}</div>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                data-start="true"
                onClick={onRetry}
                className="flex-1 py-2.5 px-4 rounded-xl bg-[#2C221E] text-[#FDE68A] font-title font-bold text-sm hover:brightness-115 transition"
              >
                다시 도전
              </button>
              <button
                type="button"
                onClick={onRetreat}
                className="flex-1 py-2.5 px-4 rounded-xl bg-white/75 border border-[#2C221E]/40 text-[#2C221E] font-title font-bold text-sm hover:bg-white transition"
              >
                그레이 쉘로 귀환
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
