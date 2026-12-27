import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Backpack,
  BookOpen,
  Compass,
  Maximize2,
  Minimize2,
  Palette,
  Pause,
  RotateCcw,
  RotateCw,
  Shield,
  Swords,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ARTWORK } from '../game/artwork';
import { soundEngine } from '../game/audio';
import {
  allocateHeroStatPoint,
  applyTownAction,
  computeHeroDerivedStats,
  getNextQuestObjective,
  getPatrolScaledRewards,
  getTotalUnspentStatPoints,
  type TownUpgradeAction,
} from '../game/battleEngine';
import { CHAPTERS, getTownNpcDialogue, HERO_TEMPLATES, PATROL_CHAPTER } from '../game/data';
import {
  GrayShellHD2DEngine,
  type BuildingAnchor,
  type TownNpcDef,
} from '../game/town3DEngine';
import type { CustomAssets, HeroId, LightingMode, PortraitId, SaveState, StatKey } from '../game/types';
import { AssetStudioModal } from './AssetStudioModal';
import { CharacterPortrait } from './CharacterPortrait';
import { HeroStatusModal } from './HeroStatusModal';

function resolveNpcPortraitId(npcId: string): PortraitId | null {
  switch (npcId) {
    case 'hans':
      return 'hans';
    case 'barat':
      return 'barat';
    case 'martha':
      return 'martha';
    case 'ella':
      return 'ella';
    case 'edan':
      return 'edan';
    case 'ally_rokan':
      return 'rokan';
    case 'ally_elena':
      return 'elena';
    case 'ally_zed':
      return 'zed';
    default:
      return null;
  }
}

interface TownHubProps {
  saveState: SaveState;
  lightingMode: LightingMode;
  customAssets: CustomAssets;
  paused: boolean;
  muted: boolean;
  onUpdateSave: (next: SaveState) => void;
  onChangeLighting: (mode: LightingMode) => void;
  onUploadAsset: (key: keyof CustomAssets, file: File) => void;
  onClearAsset: (key: keyof CustomAssets) => void;
  onResetAllAssets: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onLaunchChapter: (chapterId: number) => void;
  onWatchPrologue: () => void;
}

export function TownHub({
  saveState,
  lightingMode,
  customAssets,
  paused,
  muted,
  onUpdateSave,
  onChangeLighting,
  onUploadAsset,
  onClearAsset,
  onResetAllAssets,
  onToggleMute,
  onTogglePause,
  onLaunchChapter,
  onWatchPrologue,
}: TownHubProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const miniCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GrayShellHD2DEngine | null>(null);

  const [zoneName, setZoneName] = useState('그레이 쉘 중앙 광장');
  const [nearbyNpc, setNearbyNpc] = useState<TownNpcDef | null>(null);
  const [activeNpc, setActiveNpc] = useState<TownNpcDef | null>(null);
  const [invOpen, setInvOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const [minimapOpen, setMinimapOpen] = useState(false);
  const [minimapExpanded, setMinimapExpanded] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2500);
  }, []);

  const anyModalOpen = Boolean(activeNpc || invOpen || statusOpen || studioOpen || paused);

  // Mount Gray Shell HD-2D 3D Three.js Engine once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;
    const engine = new GrayShellHD2DEngine(
      container,
      customAssets,
      {
        onZoneChange: (z) => setZoneName(z),
        onNearbyNpcChange: (npc) => setNearbyNpc(npc),
        onInteractNpc: (npc) => {
          soundEngine.play('click');
          setActiveNpc(npc);
        },
        onToast: (msg) => showToast(msg),
      },
      {
        tourMode: false,
        lightingMode,
        wallLv: saveState.wallLv,
        recruitedHeroes: saveState.recruitedHeroes,
      }
    );
    engineRef.current = engine;
    engine.start();

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    engineRef.current?.setInputLocked(anyModalOpen);
  }, [anyModalOpen]);

  useEffect(() => {
    engineRef.current?.setLightingMode(lightingMode);
  }, [lightingMode]);

  useEffect(() => {
    engineRef.current?.syncProgression(saveState.wallLv, saveState.recruitedHeroes);
  }, [saveState.wallLv, saveState.recruitedHeroes]);

  useEffect(() => {
    engineRef.current?.updateAssets(customAssets);
  }, [customAssets]);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    if (minimapOpen && miniCanvasRef.current) {
      engine.setMinimapCanvas(miniCanvasRef.current);
      engine.setMinimapExpanded(minimapExpanded);
    } else {
      engine.setMinimapCanvas(null);
    }
  }, [minimapOpen, minimapExpanded]);

  // Town keyboard shortcuts [C] Status, [I] Inventory, [M] Map toggle, [Escape] close sub-modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (paused) return;
      if (e.code === 'Escape') {
        if (activeNpc) {
          e.stopPropagation();
          setActiveNpc(null);
        } else if (statusOpen) {
          e.stopPropagation();
          setStatusOpen(false);
        } else if (invOpen) {
          e.stopPropagation();
          setInvOpen(false);
        } else if (studioOpen) {
          e.stopPropagation();
          setStudioOpen(false);
        } else if (minimapOpen) {
          e.stopPropagation();
          setMinimapOpen(false);
        }
      } else if (e.code === 'KeyC' && !activeNpc && !studioOpen && !invOpen) {
        setStatusOpen((v) => !v);
      } else if (e.code === 'KeyI' && !activeNpc && !studioOpen && !statusOpen) {
        setInvOpen((v) => !v);
      } else if (e.code === 'KeyM' && !anyModalOpen) {
        setMinimapOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [activeNpc, anyModalOpen, invOpen, minimapOpen, paused, statusOpen, studioOpen]);

  const handleTownAction = (action: TownUpgradeAction) => {
    const res = applyTownAction(saveState, action);
    if (res.ok) {
      soundEngine.play(action.type === 'rest' || action.type === 'use_item' ? 'heal' : 'shield_clang');
      onUpdateSave(res.next);
    } else {
      soundEngine.play('click');
    }
    if (res.message) showToast(res.message);
  };

  const handleAllocateStat = (heroId: HeroId, stat: StatKey) => {
    const res = allocateHeroStatPoint(saveState, heroId, stat);
    if (res.ok) {
      soundEngine.play('shield_clang');
      onUpdateSave(res.next);
    } else {
      soundEngine.play('click');
    }
    if (res.message) showToast(res.message);
  };

  const handleFastTravel = (anchorId: BuildingAnchor['id'], openDialog = true) => {
    soundEngine.play('click');
    engineRef.current?.fastTravelTo(anchorId, openDialog);
  };

  const handleExportManifest = () => {
    const data = engineRef.current?.exportManifest();
    if (!data) return;
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'gray_shell_manifest.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('Unity 2D URP용 gray_shell_manifest.json을 다운로드했습니다.');
  };

  const quest = useMemo(() => getNextQuestObjective(saveState), [saveState]);
  const garonDerived = useMemo(() => computeHeroDerivedStats('garon', saveState), [saveState]);
  const unspentPoints = useMemo(() => getTotalUnspentStatPoints(saveState), [saveState]);
  const patrolRewards = useMemo(
    () => getPatrolScaledRewards(saveState.highestClearedChapter),
    [saveState.highestClearedChapter]
  );
  const wallCost = 55 + (saveState.wallLv - 1) * 35;
  const shieldCost = 65 + (saveState.shieldLv - 1) * 40;
  const maceCost = 50 + (saveState.maceLv - 1) * 35;

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#1B1715] select-none" data-testid="town-hub">
      {/* Main 3D HD-2D Gray Shell WebGL Container */}
      <div ref={mountRef} className="w-full h-full cursor-pointer" />

      {/* Pointer Pass-Through HUD */}
      <div className="pointer-events-none fixed inset-0 z-10">
        {/* TOP LEFT: Garon Status + Current Chapter Objective */}
        <div className="pointer-events-auto absolute top-3 left-3 flex flex-col gap-2 w-60 sm:w-80">
          <div className="parchment-panel rounded-xl px-4 py-3">
            <div className="flex items-start justify-between gap-2 mb-2">
              <div>
                <div className="text-[11px] font-bold text-[#8C5E3C]">{zoneName}</div>
                <div className="flex items-baseline gap-1.5">
                  <span className="font-title font-black text-base text-[#2C221E]">가론 하드버그</span>
                  <span className="font-num text-xs font-black text-[#8C5E3C]">
                    Lv.{garonDerived.level}
                  </span>
                </div>
              </div>
              <div className="text-right font-num text-xs font-bold text-[#8C5E3C]">
                <div>{saveState.gold}G</div>
                <div className="text-[11px] text-[#5B7A4A]">심연 철광 {saveState.abyssalIron}</div>
              </div>
            </div>

            {/* HP Bar */}
            <div className="mb-1.5">
              <div className="flex justify-between text-[11px] font-bold mb-0.5">
                <span className="text-[#7F1D1D]">체력</span>
                <span className="font-num text-[#2C221E]">
                  {saveState.garonHp} / {saveState.garonMaxHp}
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-[#2C221E]/20 border border-[#2C221E]/60 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#991B1B] to-[#DC2626] transition-all duration-300"
                  style={{ width: `${Math.max(0, (saveState.garonHp / saveState.garonMaxHp) * 100)}%` }}
                />
              </div>
            </div>

            {/* EXP Bar */}
            <div className="mb-2">
              <div className="flex justify-between text-[10px] font-bold mb-0.5">
                <span className="text-[#8C5E3C]">경험치</span>
                <span className="font-num text-[#4A3B31]">
                  {garonDerived.exp} / {garonDerived.expToNext} EXP
                </span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-[#2C221E]/18 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#B45309] to-[#E6B84C] transition-all duration-300"
                  style={{
                    width: `${Math.min(100, Math.round((garonDerived.exp / Math.max(1, garonDerived.expToNext)) * 100))}%`,
                  }}
                />
              </div>
            </div>

            {/* Fief Metrics & Knight Order / Inventory Actions */}
            <div className="pt-2 border-t border-[#2C221E]/15 space-y-2 text-xs font-bold">
              <div className="flex items-center justify-between text-[#4A3B31] font-num text-[11px]">
                <span>성벽 Lv.{saveState.wallLv}</span>
                <span>방패 Lv.{saveState.shieldLv}</span>
                <span>식량 {saveState.foodPct}%</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.play('click');
                    setStatusOpen(true);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-[#2C221E] text-[#FDE68A] text-[11px] font-bold flex items-center justify-center gap-1 hover:brightness-120 transition whitespace-nowrap"
                >
                  <Shield className="w-3.5 h-3.5 shrink-0" />
                  <span>기사단 [C]{unspentPoints > 0 ? ` (+${unspentPoints})` : ''}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.play('click');
                    setInvOpen(true);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-white/75 border border-[#2C221E]/30 text-[#2C221E] text-[11px] font-bold flex items-center justify-center gap-1 hover:bg-white transition whitespace-nowrap"
                >
                  <Backpack className="w-3.5 h-3.5 shrink-0" /> 배낭 [I]
                </button>
              </div>
            </div>
          </div>

          {/* Current Story Objective + Party Roster */}
          <div className="parchment-panel rounded-xl px-4 py-2.5">
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-[11px] font-bold text-[#8C5E3C]">현재 출정 목표</span>
              <span className="font-num text-[11px] font-bold text-[#5B7A4A]">
                동료 {saveState.recruitedHeroes.length}/5
              </span>
            </div>
            <div className="font-title font-black text-sm text-[#2C221E] mb-0.5">{quest.title}</div>
            <div className="text-[11px] text-[#5C4738] mb-2">{quest.hint}</div>
            <button
              type="button"
              onClick={() => handleFastTravel('gate', true)}
              className="w-full py-2 px-3 rounded-lg bg-[#7F1D1D] hover:bg-[#991B1B] text-[#FEF2F2] font-title font-bold text-xs flex items-center justify-center gap-1.5 transition"
            >
              <Swords className="w-3.5 h-3.5" /> 남쪽 성문 출정 작전 열기
            </button>
          </div>
        </div>

        {/* TOP RIGHT: Utility Icons + Minimap + Fast Travel Strip */}
        <div className="pointer-events-auto absolute top-3 right-3 flex flex-col items-end gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              tabIndex={-1}
              aria-label={minimapOpen ? '지도 닫기' : '지도 열기'}
              aria-pressed={minimapOpen}
              title="그레이 쉘 지도 열기/닫기 [M]"
              onClick={(e) => {
                e.currentTarget.blur();
                soundEngine.play('click');
                setMinimapOpen((v) => !v);
              }}
              className={`h-9 px-2.5 rounded-lg flex items-center gap-1.5 text-xs font-bold hover:brightness-115 transition ${
                minimapOpen
                  ? 'bg-[#E6B84C] border-2 border-[#FDE68A] text-[#181412] shadow-lg'
                  : 'minimap-frame text-[#FDE68A]'
              }`}
            >
              <Compass className="w-4 h-4" />
              <span className="hidden sm:inline">지도 [M]</span>
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="시점 왼쪽 회전"
              title="3D 시점 왼쪽 회전 [Q]"
              onClick={(e) => {
                e.currentTarget.blur();
                engineRef.current?.rotateCamera(-0.3);
              }}
              className="w-9 h-9 minimap-frame rounded-lg flex items-center justify-center text-[#F5ECD7] hover:brightness-125 transition"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="시점 오른쪽 회전"
              title="3D 시점 오른쪽 회전 [R]"
              onClick={(e) => {
                e.currentTarget.blur();
                engineRef.current?.rotateCamera(0.3);
              }}
              className="w-9 h-9 minimap-frame rounded-lg flex items-center justify-center text-[#F5ECD7] hover:brightness-125 transition"
            >
              <RotateCw className="w-4 h-4" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label="모듈 에셋 스튜디오"
              title="원화·광원 에셋 스튜디오"
              onClick={(e) => {
                e.currentTarget.blur();
                soundEngine.play('click');
                setStudioOpen(true);
              }}
              className="w-9 h-9 minimap-frame rounded-lg flex items-center justify-center text-[#FDE68A] hover:brightness-125 transition"
            >
              <Palette className="w-4 h-4" />
            </button>
            <button
              type="button"
              tabIndex={-1}
              aria-label={muted ? '소리 켜기' : '음소거'}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="w-9 h-9 minimap-frame rounded-lg flex items-center justify-center text-[#F5ECD7] hover:brightness-125 transition"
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
              className="w-9 h-9 minimap-frame rounded-lg flex items-center justify-center text-[#F5ECD7] hover:brightness-125 transition"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>

          {minimapOpen && (
            <div
              className="flex minimap-frame rounded-xl overflow-hidden flex-col"
              style={{ width: minimapExpanded ? 360 : 252, height: minimapExpanded ? 248 : 168 }}
            >
              <div className="flex items-center justify-between px-2.5 py-1 bg-[#181310] border-b border-[#E6B84C]/35 text-[#F5ECD7] text-[11px] font-bold">
                <span className="font-title flex items-center gap-1">
                  <Compass className="w-3.5 h-3.5 text-[#E6B84C]" /> 그레이 쉘 지도
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label={minimapExpanded ? '미니맵 축소' : '미니맵 확대'}
                    onClick={() => setMinimapExpanded((v) => !v)}
                    className="p-0.5 text-[#FDE68A] hover:text-white"
                  >
                    {minimapExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    type="button"
                    aria-label="지도 닫기"
                    onClick={() => setMinimapOpen(false)}
                    className="p-0.5 text-[#D8CBB8] hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="relative flex-1 w-full h-full">
                <canvas
                  ref={miniCanvasRef}
                  onPointerDown={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const nx = (e.clientX - rect.left) / rect.width;
                    const ny = (e.clientY - rect.top) / rect.height;
                    engineRef.current?.handleMinimapClick(nx, ny);
                  }}
                  className="block w-full h-full cursor-crosshair"
                />
              </div>
            </div>
          )}

          {/* 1-Click Fast Travel Bar (prevents walking fatigue!) */}
          <div className="hidden sm:flex minimap-frame rounded-xl p-1.5 flex-wrap justify-end gap-1 max-w-[260px]">
            {(
              [
                { id: 'keep', label: '영주성' },
                { id: 'forge', label: '대장간' },
                { id: 'inn', label: '여관' },
                { id: 'potion', label: '물약' },
                { id: 'gate', label: '성문 출정' },
              ] as const
            ).map((dest) => (
              <button
                key={dest.id}
                type="button"
                onClick={() => handleFastTravel(dest.id, true)}
                className={`px-2 py-1 rounded-md text-[11px] font-bold transition whitespace-nowrap ${
                  dest.id === 'gate'
                    ? 'bg-[#991B1B] text-[#FEF2F2] hover:bg-[#B91C1C]'
                    : 'bg-[#2B2420] text-[#F5ECD7] hover:bg-[#3D322B]'
                }`}
              >
                {dest.label}
              </button>
            ))}
          </div>
        </div>

        {/* BOTTOM CENTER: Nearby NPC Interact Prompt + Clean Control Hint */}
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2">
          {nearbyNpc && !anyModalOpen && (
            <button
              type="button"
              onClick={() => {
                soundEngine.play('click');
                setActiveNpc(nearbyNpc);
              }}
              className="pointer-events-auto px-5 py-2.5 rounded-xl bg-[#E6B84C] hover:bg-[#F2C966] border-2 border-[#2C221E] text-[#181412] font-title font-black text-sm shadow-lg active:scale-95 transition whitespace-nowrap"
            >
              [E] {nearbyNpc.name} ({nearbyNpc.role})
            </button>
          )}
          <div className="hidden sm:block text-xs text-[#F5ECD7] text-outline whitespace-nowrap">
            WASD / 클릭 이동 · Q/R 또는 우클릭 3D 시점 회전 · E 대화 · M 지도 · C 기사단 · 우측 거점 즉시 이동
          </div>
        </div>

        {/* Toast feedback */}
        {toast && (
          <div
            role="status"
            className="absolute top-20 left-1/2 -translate-x-1/2 px-4 py-2 rounded-xl bg-[#2C221E] border border-[#E6B84C] text-[#F5ECD7] text-xs sm:text-sm font-title font-bold shadow-xl"
          >
            {toast}
          </div>
        )}
      </div>

      {/* NPC INTERACTION / EXPEDITION MODAL */}
      {activeNpc && (
        <div
          className="fixed inset-0 z-30 bg-black/65 flex items-center justify-center p-4 overflow-hidden"
          data-testid="npc-modal"
        >
          {/* Full-bleed Hardburg Keep Great Hall backdrop when meeting Butler Hans */}
          {activeNpc.id === 'hans' && (
            <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
              <img
                src={ARTWORK.keepGreatHall}
                alt=""
                className="w-full h-full object-cover scale-[1.06] opacity-75"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#14100E]/90 via-[#14100E]/55 to-[#14100E]/65" />
            </div>
          )}

          <div
            className={`relative z-10 parchment-panel rounded-2xl w-full p-5 max-h-[88vh] flex flex-col ${
              activeNpc.id === 'hans' ? 'max-w-3xl' : 'max-w-lg'
            }`}
          >
            <div className="flex items-start justify-between gap-2 mb-3">
              <div>
                <div className="text-[11px] font-bold text-[#8C5E3C]">{activeNpc.role}</div>
                <h2 className="font-title font-black text-xl text-[#2C221E]">{activeNpc.name}</h2>
              </div>
              <button
                type="button"
                aria-label="대화 닫기"
                onClick={() => setActiveNpc(null)}
                className="w-8 h-8 rounded-lg bg-[#2C221E]/10 hover:bg-[#2C221E]/20 flex items-center justify-center text-[#2C221E]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {activeNpc.id === 'hans' ? (
              <div className="grid grid-cols-1 sm:grid-cols-[220px_1fr] gap-4 overflow-y-auto pr-1">
                {/* Illustrated Standing Portrait of Butler Hans */}
                <div className="rounded-xl overflow-hidden border-2 border-[#2C221E] bg-[#1E1916] shadow-md flex flex-col">
                  <div className="relative h-64 sm:h-72 overflow-hidden">
                    <img
                      src={ARTWORK.hansPortrait}
                      alt="집사 한스 일러스트"
                      className="w-full h-full object-cover object-top scale-[1.07]"
                    />
                  </div>
                  <div className="px-3 py-2 bg-[#2C221E] text-[#FDE68A] text-center">
                    <div className="font-title font-black text-xs">하드버그 영주성 홀</div>
                    <div className="font-num text-[11px] text-[#D6C7AE]">
                      성벽 Lv.{saveState.wallLv} · 식량 {saveState.foodPct}% · {saveState.gold}G
                    </div>
                  </div>
                </div>

                {/* Hans Dialogue & Fief Investments */}
                <div className="flex flex-col gap-2.5">
                  <p className="text-sm leading-relaxed text-[#3A2D27] bg-[#2C221E]/6 border border-[#2C221E]/15 rounded-xl p-3.5">
                    {getTownNpcDialogue(activeNpc.id, saveState.highestClearedChapter, activeNpc.desc)}
                  </p>
                  <button
                    type="button"
                    onClick={() => handleTownAction({ type: 'wall' })}
                    className="w-full text-left px-4 py-3 rounded-xl bg-white/80 hover:bg-white border border-[#2C221E]/30 flex items-center justify-between transition"
                  >
                    <div>
                      <div className="font-title font-bold text-sm text-[#2C221E]">
                        성벽 보수 투자 (Lv.{saveState.wallLv} → {saveState.wallLv + 1})
                      </div>
                      <div className="text-xs text-[#5C4738]">전투 시작 시 아군 전체 방어막 강화</div>
                    </div>
                    <span className="font-num text-xs font-bold text-[#8C5E3C] shrink-0">{wallCost}G</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTownAction({ type: 'food' })}
                    className="w-full text-left px-4 py-3 rounded-xl bg-white/80 hover:bg-white border border-[#2C221E]/30 flex items-center justify-between transition"
                  >
                    <div>
                      <div className="font-title font-bold text-sm text-[#2C221E]">
                        겨울 식량 비축 (+25%)
                      </div>
                      <div className="text-xs text-[#5C4738]">80% 이상 달성 시 출정 파티 최대 체력 +20</div>
                    </div>
                    <span className="font-num text-xs font-bold text-[#8C5E3C] shrink-0">35G</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveNpc(null);
                      onWatchPrologue();
                    }}
                    className="w-full text-left px-4 py-2.5 rounded-xl bg-[#2C221E]/8 hover:bg-[#2C221E]/15 border border-[#2C221E]/25 flex items-center justify-between transition"
                  >
                    <div className="flex items-center gap-2">
                      <BookOpen className="w-4 h-4 text-[#8C5E3C] shrink-0" />
                      <span className="font-title font-bold text-xs text-[#2C221E]">
                        서막 연대기 다시 보기 (프롤로그)
                      </span>
                    </div>
                    <span className="text-[11px] font-bold text-[#8C5E3C]">감상</span>
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="flex items-start gap-3.5 bg-[#2C221E]/6 border border-[#2C221E]/15 rounded-xl p-3.5 mb-4">
                  {(() => {
                    const pid = resolveNpcPortraitId(activeNpc.id);
                    return pid ? (
                      <CharacterPortrait
                        id={pid}
                        alt={activeNpc.name}
                        className="w-16 h-20 rounded-xl border-2 border-[#2C221E] shrink-0 shadow-sm"
                      />
                    ) : null;
                  })()}
                  <p className="text-sm leading-relaxed text-[#3A2D27] flex-1">
                    {getTownNpcDialogue(activeNpc.id, saveState.highestClearedChapter, activeNpc.desc)}
                  </p>
                </div>

                <div className="flex flex-col gap-2 overflow-y-auto pr-1">

              {activeNpc.id === 'barat' && (
                <>
                  <button
                    type="button"
                    onClick={() => handleTownAction({ type: 'shield' })}
                    className="w-full text-left px-4 py-3 rounded-xl bg-white/70 hover:bg-white border border-[#2C221E]/30 flex items-center justify-between transition"
                  >
                    <div>
                      <div className="font-title font-bold text-sm text-[#2C221E]">
                        철산의 방패 강화 (Lv.{saveState.shieldLv} → {saveState.shieldLv + 1})
                      </div>
                      <div className="text-xs text-[#5C4738]">가론 방어력 +7 · 최대 체력 +25</div>
                    </div>
                    <span className="font-num text-xs font-bold text-[#8C5E3C]">{shieldCost}G</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTownAction({ type: 'mace' })}
                    className="w-full text-left px-4 py-3 rounded-xl bg-white/70 hover:bg-white border border-[#2C221E]/30 flex items-center justify-between transition"
                  >
                    <div>
                      <div className="font-title font-bold text-sm text-[#2C221E]">
                        전쟁 철퇴 연마 (Lv.{saveState.maceLv} → {saveState.maceLv + 1})
                      </div>
                      <div className="text-xs text-[#5C4738]">가론 공격력 +9</div>
                    </div>
                    <span className="font-num text-xs font-bold text-[#8C5E3C]">{maceCost}G</span>
                  </button>
                </>
              )}

              {activeNpc.id === 'martha' && (
                <>
                  <button
                    type="button"
                    onClick={() => handleTownAction({ type: 'rest' })}
                    className="w-full text-left px-4 py-3 rounded-xl bg-white/70 hover:bg-white border border-[#2C221E]/30 flex items-center justify-between transition"
                  >
                    <div>
                      <div className="font-title font-bold text-sm text-[#2C221E]">
                        따뜻한 스튜와 휴식 (체력 완전 회복)
                      </div>
                      <div className="text-xs text-[#5C4738]">가론의 체력을 최대치까지 회복합니다</div>
                    </div>
                    <span className="font-num text-xs font-bold text-[#8C5E3C]">15G</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      showToast('“카스텔 용병 길드에 로칸·엘레나·제드가 모였다더군요. 제2장에서 만날 수 있어요!”')
                    }
                    className="w-full text-left px-4 py-3 rounded-xl bg-white/70 hover:bg-white border border-[#2C221E]/30 flex items-center justify-between transition"
                  >
                    <span className="font-title font-bold text-sm text-[#2C221E]">북부 가도의 소문 듣기</span>
                    <span className="text-xs font-bold text-[#5B7A4A]">무료</span>
                  </button>
                </>
              )}

              {activeNpc.id === 'ella' &&
                saveState.items.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleTownAction({ type: 'buy_item', itemId: item.id })}
                    className="w-full text-left px-4 py-2.5 rounded-xl bg-white/70 hover:bg-white border border-[#2C221E]/30 flex items-center justify-between transition"
                  >
                    <div>
                      <div className="font-title font-bold text-sm text-[#2C221E]">
                        {item.name} <span className="font-num text-xs text-[#5B7A4A]">(보유 {item.count})</span>
                      </div>
                      <div className="text-xs text-[#5C4738]">{item.desc}</div>
                    </div>
                    <span className="font-num text-xs font-bold text-[#8C5E3C]">{item.price}G</span>
                  </button>
                ))}

              {activeNpc.id === 'edan' && (
                <div className="flex flex-col gap-2">
                  {/* Repeatable Northern Road Patrol for EXP / Gold Grinding */}
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.play('click');
                      setActiveNpc(null);
                      onLaunchChapter(PATROL_CHAPTER.id);
                    }}
                    className="w-full text-left p-3.5 rounded-xl bg-[#2C221E] hover:brightness-115 border-2 border-[#E6B84C] text-[#F5ECD7] transition"
                  >
                    <div className="flex items-center justify-between gap-2 mb-0.5">
                      <span className="font-title font-black text-sm text-[#FDE68A]">
                        {PATROL_CHAPTER.code} · {PATROL_CHAPTER.title}
                      </span>
                      <span className="font-num text-xs font-bold text-[#86EFAC] shrink-0">
                        EXP +{patrolRewards.rewardExp} · {patrolRewards.rewardGold}G
                      </span>
                    </div>
                    <div className="text-xs text-[#D6C7AE] mb-1">{PATROL_CHAPTER.summary}</div>
                    <div className="font-num text-[11px] font-bold text-[#E6B84C]">
                      반복 출정 가능 · 권장 Lv.{patrolRewards.recommendedLevel} · 심연 철광 +{patrolRewards.rewardIron}
                    </div>
                  </button>

                  <div className="text-xs font-bold text-[#5C4738] pt-1">
                    스토리 출정 작전 (이전 장을 클리어하면 다음 장이 해금됩니다)
                  </div>
                  {CHAPTERS.map((ch) => {
                    const unlocked = ch.id <= saveState.highestClearedChapter + 1;
                    const cleared = ch.id <= saveState.highestClearedChapter;
                    return (
                      <button
                        key={ch.id}
                        type="button"
                        disabled={!unlocked}
                        onClick={() => {
                          soundEngine.play('click');
                          setActiveNpc(null);
                          onLaunchChapter(ch.id);
                        }}
                        className={`w-full text-left p-3.5 rounded-xl border transition ${
                          unlocked
                            ? 'bg-white/80 hover:bg-white border-[#2C221E]/35'
                            : 'bg-[#2C221E]/10 border-[#2C221E]/15 opacity-55 cursor-not-allowed'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-0.5">
                          <span className="font-title font-black text-sm text-[#2C221E]">
                            {ch.code} · {ch.title}
                          </span>
                          <span className="font-num text-xs font-bold text-[#8C5E3C] shrink-0">
                            {cleared ? '클리어' : unlocked ? `보상 ${ch.rewardGold}G` : '잠금'}
                          </span>
                        </div>
                        <div className="text-xs text-[#5C4738]">{ch.summary}</div>
                        <div className="flex flex-wrap items-center gap-3 mt-1 font-num text-[11px] font-bold text-[#5B7A4A]">
                          <span>권장 Lv.{ch.recommendedLevel}</span>
                          <span>EXP +{cleared ? Math.round(ch.rewardExp * 0.75) : ch.rewardExp}</span>
                          {ch.unlocksHeroes && ch.unlocksHeroes.length > 0 && !cleared && (
                            <span className="text-[#8C5E3C]">
                              합류: {ch.unlocksHeroes.map((h) => HERO_TEMPLATES[h].name).join(', ')}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {activeNpc.isAlly && (
                <button
                  type="button"
                  onClick={() => setActiveNpc(null)}
                  className="w-full py-2.5 rounded-xl bg-[#2C221E] text-[#FDE68A] font-title font-bold text-sm"
                >
                  함께 전장으로 나설 준비가 되었다
                </button>
              )}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* INVENTORY MODAL */}
      {invOpen && (
        <div className="fixed inset-0 z-30 bg-black/60 flex items-center justify-center p-4">
          <div className="parchment-panel rounded-2xl max-w-md w-full p-5">
            <div className="flex items-center justify-between mb-3">
              <div>
                <div className="text-[11px] font-bold text-[#8C5E3C]">INVENTORY &amp; PARTY</div>
                <h2 className="font-title font-black text-xl text-[#2C221E]">가론의 배낭</h2>
              </div>
              <button
                type="button"
                aria-label="배낭 닫기"
                onClick={() => setInvOpen(false)}
                className="w-8 h-8 rounded-lg bg-[#2C221E]/10 hover:bg-[#2C221E]/20 flex items-center justify-center text-[#2C221E]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 mb-3 text-xs font-bold">
              <div className="p-2.5 rounded-xl bg-white/60 border border-[#2C221E]/20">
                철산의 방패 <span className="font-num text-[#8C5E3C]">Lv.{saveState.shieldLv}</span>
              </div>
              <div className="p-2.5 rounded-xl bg-white/60 border border-[#2C221E]/20">
                전쟁 철퇴 <span className="font-num text-[#8C5E3C]">Lv.{saveState.maceLv}</span>
              </div>
            </div>

            <div className="mb-3 pb-2 border-b border-[#2C221E]/15 text-xs text-[#4A3B31]">
              <span className="font-bold">합류 기사단: </span>
              {saveState.recruitedHeroes.map((id) => HERO_TEMPLATES[id].name).join(' · ')}
            </div>

            <div className="space-y-2 max-h-60 overflow-y-auto">
              {saveState.items.filter((i) => i.count > 0).length === 0 ? (
                <div className="text-xs text-center text-[#5C4738] py-4">배낭이 비어 있습니다.</div>
              ) : (
                saveState.items
                  .filter((i) => i.count > 0)
                  .map((item) => (
                    <div
                      key={item.id}
                      className="p-2.5 rounded-xl bg-white/70 border border-[#2C221E]/20 flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="text-xs font-bold text-[#2C221E]">
                          {item.name} ×{item.count}
                        </div>
                        <div className="text-[11px] text-[#5C4738]">{item.desc}</div>
                      </div>
                      {item.heal && (
                        <button
                          type="button"
                          onClick={() => handleTownAction({ type: 'use_item', itemId: item.id })}
                          className="px-3 py-1 rounded-lg bg-[#5B7A4A] text-[#F5ECD7] text-xs font-bold hover:brightness-110 whitespace-nowrap"
                        >
                          사용
                        </button>
                      )}
                    </div>
                  ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* KNIGHT ORDER STATUS & SKILL ROADMAP MODAL */}
      <HeroStatusModal
        open={statusOpen}
        saveState={saveState}
        onAllocateStat={handleAllocateStat}
        onClose={() => setStatusOpen(false)}
      />

      {/* COLLAPSIBLE ASSET STUDIO MODAL */}
      <AssetStudioModal
        open={studioOpen}
        customAssets={customAssets}
        lightingMode={lightingMode}
        onChangeLighting={onChangeLighting}
        onUploadAsset={onUploadAsset}
        onClearAsset={onClearAsset}
        onResetAll={onResetAllAssets}
        onExportManifest={handleExportManifest}
        onClose={() => setStudioOpen(false)}
      />
    </div>
  );
}
