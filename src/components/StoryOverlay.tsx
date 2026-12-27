import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight, SkipForward, Sparkles } from 'lucide-react';
import { CUTSCENE_BACKDROPS } from '../game/artwork';
import { soundEngine } from '../game/audio';
import { HERO_TEMPLATES } from '../game/data';
import type {
  BattleState,
  ChapterDef,
  CutsceneBgId,
  HeroId,
  HeroLevelUpReport,
  PortraitId,
} from '../game/types';
import { CharacterPortrait } from './CharacterPortrait';

export type StoryPhase = 'prologue' | 'pre' | 'post';

interface StoryOverlayProps {
  chapter: ChapterDef;
  phase: StoryPhase;
  victorySummary?: {
    battle: BattleState;
    newlyRecruited: HeroId[];
    firstClear: boolean;
    levelReports: HeroLevelUpReport[];
    rewardGold: number;
    rewardIron: number;
  } | null;
  onComplete: () => void;
}

/** Soft radial-gradient bokeh snowflakes (avoids sharp 2px static-noise dots) */
const BOKEH_SNOWFLAKES = Array.from({ length: 10 }, (_, i) => ({
  id: i,
  left: `${(i * 11 + 6) % 92}%`,
  size: 8 + (i % 4) * 2.5,
  duration: `${10 + (i % 4) * 2.6}s`,
  delay: `${-((i * 2.1) % 10)}s`,
  opacity: 0.34 + (i % 3) * 0.12,
}));

function getFallbackBackdrop(chapter: ChapterDef): CutsceneBgId {
  if (chapter.id === -1) return 'prologue_graves';
  if (chapter.id === 1 || chapter.id === 4) return 'south_gate';
  if (chapter.id === 2) return 'wailing_valley';
  if (chapter.id === 3) return 'skull_cliff';
  if (chapter.id === 5) return 'cassel_clash';
  return 'keep_hall';
}

function inferPortraitFromSpeaker(speaker: string): PortraitId {
  if (speaker.includes('가론')) return 'garon';
  if (speaker.includes('한스')) return 'hans';
  if (speaker.includes('바라트')) return 'barat';
  if (speaker.includes('마르타')) return 'martha';
  if (speaker.includes('엘라')) return 'ella';
  if (speaker.includes('로칸')) return 'rokan';
  if (speaker.includes('엘레나')) return 'elena';
  if (speaker.includes('제드')) return 'zed';
  if (speaker.includes('에단')) return 'edan';
  if (speaker.includes('바르카스')) return 'barkas';
  if (speaker.includes('그로그')) return 'grog';
  if (speaker.includes('카셀')) return 'cassel';
  return 'narrator';
}

interface BackdropLayerProps {
  backdropIds: CutsceneBgId[];
  activeBackdropId: CutsceneBgId;
  isSnowScene: boolean;
}

/**
 * Permanently mounts all unique CG backdrops for the current chapter and crossfades
 * strictly via GPU opacity transition — eliminating 1-frame snap-back flashes,
 * DOM remounts, and opacity jumps completely.
 */
const StoryBackdropLayer = memo(function StoryBackdropLayer({
  backdropIds,
  activeBackdropId,
  isSnowScene,
}: BackdropLayerProps) {
  const subtleSnow = activeBackdropId === 'prologue_graves';

  return (
    <>
      <div className="pointer-events-none absolute inset-0 overflow-hidden bg-[#120F0E]" aria-hidden="true">
        {backdropIds.map((id) => {
          const active = id === activeBackdropId;
          return (
            <img
              key={id}
              src={CUTSCENE_BACKDROPS[id]}
              alt=""
              decoding="sync"
              className="cutscene-cg-img absolute inset-0 w-full h-full object-cover transition-opacity duration-500 ease-out"
              style={{
                opacity: active ? 0.88 : 0,
                zIndex: active ? 2 : 1,
              }}
            />
          );
        })}

        {/* Smooth cinematic top/bottom contrast scrims */}
        <div
          className="absolute inset-0 z-[3]"
          style={{
            background:
              'linear-gradient(180deg, rgba(14, 11, 10, 0.72) 0%, rgba(14, 11, 10, 0.08) 30%, rgba(14, 11, 10, 0.18) 58%, rgba(14, 11, 10, 0.88) 100%)',
          }}
        />
      </div>

      {/* Gentle soft bokeh snowfall (zero sharp static-like white dots) */}
      {isSnowScene && (
        <div
          className={`pointer-events-none absolute inset-0 overflow-hidden z-[4] transition-opacity duration-500 ${
            subtleSnow ? 'opacity-50' : 'opacity-75'
          }`}
          aria-hidden="true"
        >
          {BOKEH_SNOWFLAKES.map((flake) => (
            <span
              key={flake.id}
              className="absolute -top-6 rounded-full"
              style={{
                left: flake.left,
                width: `${flake.size}px`,
                height: `${flake.size}px`,
                background:
                  'radial-gradient(circle, rgba(255, 253, 246, 0.6) 0%, rgba(245, 247, 250, 0.18) 48%, rgba(245, 247, 250, 0) 76%)',
                willChange: 'transform, opacity',
                animation: `snow-fall ${flake.duration} linear ${flake.delay} infinite`,
              }}
            />
          ))}
        </div>
      )}
    </>
  );
});

interface PortraitStageProps {
  left: { id: PortraitId; name: string } | null;
  right: { id: PortraitId; name: string } | null;
  activeSide: 'left' | 'right' | 'center' | null;
  hidden: boolean;
}

const StoryPortraitStage = memo(function StoryPortraitStage({
  left,
  right,
  activeSide,
  hidden,
}: PortraitStageProps) {
  if (hidden || (!left && !right)) return null;

  return (
    <div className="flex items-end justify-between px-3 sm:px-6 -mb-1 pointer-events-none">
      {/* Left Speaker Portrait */}
      <div className="w-28 sm:w-40 flex justify-start">
        {left && (
          <div
            className={`transition-all duration-300 origin-bottom ${
              activeSide === 'left'
                ? 'opacity-100 scale-100 z-20'
                : 'opacity-55 scale-[0.9] brightness-75 z-10'
            }`}
          >
            <CharacterPortrait
              id={left.id}
              alt={left.name}
              className={`w-28 h-36 sm:w-36 sm:h-44 rounded-t-2xl border-2 border-b-0 shadow-[0_8px_28px_rgba(0,0,0,0.68)] ${
                activeSide === 'left' ? 'border-[#E6B84C]' : 'border-[#2C221E]'
              }`}
            />
          </div>
        )}
      </div>

      {/* Right Speaker Portrait */}
      <div className="w-28 sm:w-40 flex justify-end">
        {right && (
          <div
            className={`transition-all duration-300 origin-bottom ${
              activeSide === 'right'
                ? 'opacity-100 scale-100 z-20'
                : 'opacity-55 scale-[0.9] brightness-75 z-10'
            }`}
          >
            <CharacterPortrait
              id={right.id}
              alt={right.name}
              className={`w-28 h-36 sm:w-36 sm:h-44 rounded-t-2xl border-2 border-b-0 shadow-[0_8px_28px_rgba(0,0,0,0.68)] ${
                activeSide === 'right' ? 'border-[#E6B84C]' : 'border-[#2C221E]'
              }`}
            />
          </div>
        )}
      </div>
    </div>
  );
});

export function StoryOverlay({ chapter, phase, victorySummary, onComplete }: StoryOverlayProps) {
  const lines = phase === 'post' ? chapter.postStory : chapter.preStory;
  const [lineIndex, setLineIndex] = useState(0);
  const [showingSummary, setShowingSummary] = useState(phase === 'post' && Boolean(victorySummary));
  const [revealedChars, setRevealedChars] = useState(0);
  const [shakeActive, setShakeActive] = useState(false);
  const typingTimerRef = useRef<number | null>(null);

  const currentLine = lines[lineIndex];
  const fullText = currentLine?.text ?? '';
  const isTyping = !showingSummary && revealedChars < fullText.length;

  // Collect all unique backdrops in this cutscene so every CG stays mounted for zero-flicker crossfades
  const chapterBackdropIds = useMemo<CutsceneBgId[]>(() => {
    const ids = new Set<CutsceneBgId>();
    ids.add(getFallbackBackdrop(chapter));
    for (const line of lines) {
      if (line.backdrop) ids.add(line.backdrop);
    }
    return [...ids];
  }, [chapter, lines]);

  // Trigger CSS shake cleanly without remounting the stage DOM or backdrop <img>
  useEffect(() => {
    if (showingSummary || currentLine?.effect !== 'shake') {
      setShakeActive(false);
      return;
    }
    setShakeActive(false);
    const raf = window.requestAnimationFrame(() => setShakeActive(true));
    return () => window.cancelAnimationFrame(raf);
  }, [lineIndex, showingSummary, currentLine]);

  const stopTypingTimer = useCallback(() => {
    if (typingTimerRef.current !== null) {
      window.clearInterval(typingTimerRef.current);
      typingTimerRef.current = null;
    }
  }, []);

  // Typewriter reveal per dialogue line
  useEffect(() => {
    stopTypingTimer();
    if (showingSummary || !currentLine) return;
    setRevealedChars(0);
    const total = currentLine.text.length;
    if (total === 0) return;
    let count = 0;
    typingTimerRef.current = window.setInterval(() => {
      count += 2;
      if (count >= total) {
        setRevealedChars(total);
        stopTypingTimer();
      } else {
        setRevealedChars(count);
      }
    }, 24);
    return stopTypingTimer;
  }, [lineIndex, showingSummary, currentLine, stopTypingTimer]);

  const handleAdvance = useCallback(() => {
    soundEngine.play('click');
    if (isTyping) {
      stopTypingTimer();
      setRevealedChars(fullText.length);
      return;
    }
    if (lineIndex + 1 < lines.length) {
      setLineIndex((i) => i + 1);
    } else {
      onComplete();
    }
  }, [isTyping, stopTypingTimer, fullText.length, lineIndex, lines.length, onComplete]);

  // Space / Enter keyboard advance during cutscenes
  useEffect(() => {
    if (showingSummary) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        handleAdvance();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showingSummary, handleAdvance]);

  // Compute active backdrop, scene subtitle, and paired left/right portrait stage
  const stageState = useMemo(() => {
    let backdrop: CutsceneBgId = getFallbackBackdrop(chapter);
    let subtitle = '';
    let left: { id: PortraitId; name: string } | null = null;
    let right: { id: PortraitId; name: string } | null = null;

    for (let i = 0; i <= lineIndex && i < lines.length; i++) {
      const l = lines[i];
      if (l.backdrop && l.backdrop !== backdrop) {
        backdrop = l.backdrop;
        left = null;
        right = null;
      }
      if (l.subtitle) {
        subtitle = l.subtitle;
      }
      const pId = l.portrait ?? inferPortraitFromSpeaker(l.speaker);
      if (pId !== 'narrator') {
        const side = l.side ?? (pId === 'garon' ? 'left' : 'right');
        if (side === 'left') {
          left = { id: pId, name: l.speaker };
          if (right?.id === pId) right = null;
        } else {
          right = { id: pId, name: l.speaker };
          if (left?.id === pId) left = null;
        }
      }
    }

    const activePortrait = currentLine
      ? (currentLine.portrait ?? inferPortraitFromSpeaker(currentLine.speaker))
      : 'narrator';
    const activeSide =
      activePortrait === 'narrator'
        ? null
        : (currentLine?.side ?? (activePortrait === 'garon' ? 'left' : 'right'));

    return {
      backdrop,
      subtitle,
      left,
      right,
      activePortrait,
      activeSide,
    };
  }, [chapter, lines, lineIndex, currentLine]);

  // Post-battle Victory Mastery & RPG Level-Up Report Modal
  if (showingSummary && victorySummary) {
    return (
      <div
        className="fixed inset-0 z-40 bg-[#141110]/92 flex items-center justify-center p-4"
        data-testid="victory-modal"
      >
        <div className="parchment-panel rounded-2xl max-w-lg w-full p-6 max-h-[90vh] flex flex-col">
          <div className="text-xs font-bold tracking-widest text-[#5B7A4A] mb-1">
            {chapter.code} 승리
          </div>
          <h2 className="font-title font-black text-2xl text-[#2C221E] mb-1">{chapter.title}</h2>
          <p className="text-xs sm:text-sm text-[#5C4738] mb-4">{chapter.location} 전선을 지켜냈습니다.</p>

          <div className="overflow-y-auto pr-1 space-y-4 mb-5">
            {/* 3 Tabular Mastery Metrics */}
            <div className="grid grid-cols-3 gap-2">
              <div className="p-3 rounded-xl bg-[#2C221E]/8 border border-[#2C221E]/18">
                <div className="text-[11px] text-[#6B5444]">소요 턴</div>
                <div className="font-num font-bold text-lg text-[#2C221E]">
                  {victorySummary.battle.turnNumber}턴
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#2C221E]/8 border border-[#2C221E]/18">
                <div className="text-[11px] text-[#6B5444]">심연 흡수 피해</div>
                <div className="font-num font-bold text-lg text-[#8C5E3C]">
                  {victorySummary.battle.damageAbsorbed}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#2C221E]/8 border border-[#2C221E]/18">
                <div className="text-[11px] text-[#6B5444]">전리품</div>
                <div className="font-num font-bold text-sm sm:text-base text-[#5B7A4A]">
                  +{victorySummary.rewardGold}G · 철광 {victorySummary.rewardIron}
                </div>
              </div>
            </div>

            {/* Per-Hero EXP & Level-Up Progression Report */}
            {victorySummary.levelReports.length > 0 && (
              <div className="rounded-xl bg-white/75 border border-[#2C221E]/22 p-3.5 space-y-2.5">
                <div className="text-xs font-bold text-[#8C5E3C]">기사단 경험치 · 성장 결과</div>
                {victorySummary.levelReports.map((rep) => {
                  const leveledUp = rep.newLevel > rep.prevLevel;
                  const pct = Math.min(100, Math.round((rep.expAfter / Math.max(1, rep.expToNext)) * 100));
                  return (
                    <div
                      key={rep.heroId}
                      className="pb-2.5 last:pb-0 border-b last:border-b-0 border-[#2C221E]/12"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs mb-1">
                        <div className="flex items-center gap-1.5">
                          <span className="font-title font-black text-[#2C221E]">{rep.name}</span>
                          <span className="font-num font-bold text-[#5C4738]">
                            {leveledUp ? `Lv.${rep.prevLevel} → Lv.${rep.newLevel}` : `Lv.${rep.newLevel}`}
                          </span>
                          {!rep.participated && (
                            <span className="text-[10px] text-[#6B5444]">(대기 60%)</span>
                          )}
                        </div>
                        <span className="font-num font-bold text-[#5B7A4A]">+{rep.expGained} EXP</span>
                      </div>

                      <div className="w-full h-1.5 rounded-full bg-[#2C221E]/18 overflow-hidden mb-1">
                        <div
                          className="h-full bg-gradient-to-r from-[#B45309] to-[#E6B84C]"
                          style={{ width: `${pct}%` }}
                        />
                      </div>

                      {leveledUp && (
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-[#991B1B]">
                          <span>LEVEL UP! 능력치 포인트 +{rep.statPointsGained}</span>
                        </div>
                      )}

                      {rep.unlockedSkillNames.length > 0 && (
                        <div className="mt-1 px-2.5 py-1 rounded-lg bg-[#2C221E] text-[#FDE68A] text-[11px] font-bold flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 shrink-0" />
                          <span>신규 스킬 해금: {rep.unlockedSkillNames.join(', ')}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {victorySummary.newlyRecruited.length > 0 && (
              <div className="p-3.5 rounded-xl bg-[#2C221E] text-[#F5ECD7]">
                <div className="text-[11px] font-bold text-[#E6B84C] mb-1">신규 동료 그레이 쉘 합류</div>
                <div className="font-title font-bold text-sm">
                  {victorySummary.newlyRecruited
                    .map((id) => `${HERO_TEMPLATES[id].name} (${HERO_TEMPLATES[id].title})`)
                    .join(' · ')}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            data-start="true"
            onClick={() => {
              soundEngine.play('click');
              if (lines.length > 0) setShowingSummary(false);
              else onComplete();
            }}
            className="w-full py-3 px-4 rounded-xl bg-[#2C221E] hover:brightness-115 text-[#FDE68A] font-title font-black text-sm transition"
          >
            {lines.length > 0 ? '전투 후 이야기 보기' : '그레이 쉘로 귀환'}
          </button>
        </div>
      </div>
    );
  }

  const isSnowScene =
    currentLine?.effect === 'snow' ||
    stageState.backdrop === 'prologue_graves' ||
    stageState.backdrop === 'cassel_clash' ||
    stageState.backdrop === 'town_panorama';
  const isFlash = currentLine?.effect === 'flash';
  const isNarrator = stageState.activePortrait === 'narrator';
  const displayedText = fullText.slice(0, revealedChars);

  const finalButtonLabel =
    phase === 'prologue'
      ? '그레이 쉘로 입장'
      : phase === 'pre'
        ? '전투 개시'
        : chapter.id === 5
          ? '연대기 완료 · 귀환'
          : '그레이 쉘로 귀환';

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col justify-between overflow-hidden bg-[#120F0E] select-none"
      data-testid="story-overlay"
    >
      {/* Stable Stage Container (never remounted on shake!) */}
      <div
        onAnimationEnd={(e) => {
          if (e.target === e.currentTarget) setShakeActive(false);
        }}
        className={`relative flex-1 flex flex-col justify-between overflow-hidden ${
          shakeActive ? 'animate-cutscene-shake' : ''
        }`}
      >
        {/* Permanently-Mounted Crisp Watercolor CG Crossfade & Soft Bokeh Snow */}
        <StoryBackdropLayer
          backdropIds={chapterBackdropIds}
          activeBackdropId={stageState.backdrop}
          isSnowScene={isSnowScene}
        />

        {/* Subtle Warm Golden Aura Bloom (no harsh full-screen white strobe) */}
        {isFlash && (
          <div
            key={`flash-${lineIndex}`}
            className="pointer-events-none absolute inset-0 z-30 animate-cutscene-flash"
            style={{
              background:
                'radial-gradient(ellipse at 50% 42%, rgba(255, 224, 140, 0.7) 0%, rgba(255, 210, 110, 0) 70%)',
            }}
            aria-hidden="true"
          />
        )}

        {/* Top Cinema Header Bar */}
        <header className="relative z-10 flex items-center justify-between gap-4 px-5 sm:px-10 pt-5 sm:pt-7">
          <div className="flex flex-col">
            <span className="text-[11px] sm:text-xs font-bold tracking-[0.18em] text-[#E6B84C] text-outline">
              {chapter.code} · {chapter.title}
            </span>
            {stageState.subtitle && (
              <span className="font-title font-bold text-sm sm:text-base text-[#F5ECD7] text-outline mt-0.5">
                {stageState.subtitle}
              </span>
            )}
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden sm:inline text-xs font-medium text-[#D6C7AE] text-outline">
              {chapter.location}
            </span>
            <button
              type="button"
              onClick={() => {
                soundEngine.play('click');
                onComplete();
              }}
              className="px-3 py-1.5 rounded-lg bg-[#1A1513]/80 hover:bg-[#2C221E] border border-[#E6B84C]/45 text-[#E5D7BF] hover:text-[#FDE68A] text-xs font-bold flex items-center gap-1.5 transition"
            >
              <SkipForward className="w-3.5 h-3.5" />
              건너뛰기
            </button>
          </div>
        </header>

        {/* Bottom Dialogue & Dual-Portrait Showcase Stage */}
        <section className="relative z-10 w-full max-w-4xl mx-auto px-4 sm:px-8 pb-5 sm:pb-8">
          <StoryPortraitStage
            left={stageState.left}
            right={stageState.right}
            activeSide={stageState.activeSide}
            hidden={isNarrator}
          />

          {/* Dialogue / Narration Panel */}
          <div
            role="button"
            tabIndex={0}
            aria-label="대사 진행"
            onClick={handleAdvance}
            onKeyDown={(e) => {
              if (e.code === 'Enter' || e.code === 'Space') {
                e.preventDefault();
                handleAdvance();
              }
            }}
            className={`relative z-20 rounded-2xl p-5 sm:p-6 cursor-pointer transition ${
              isNarrator ? 'iron-panel text-[#F5ECD7]' : 'parchment-panel text-[#2C221E]'
            }`}
          >
            {currentLine && (
              <>
                <div
                  className={`flex items-center justify-between gap-2 pb-2.5 mb-3 border-b ${
                    isNarrator ? 'border-[#E6B84C]/28' : 'border-[#2C221E]/18'
                  }`}
                >
                  <div className="flex items-baseline gap-2.5">
                    <span
                      className={`font-title font-black text-base sm:text-lg leading-tight ${
                        isNarrator ? 'text-[#E6B84C]' : 'text-[#2C221E]'
                      }`}
                    >
                      {currentLine.speaker}
                    </span>
                    <span
                      className={`text-xs font-bold ${
                        isNarrator ? 'text-[#D6C7AE]' : 'text-[#8C5E3C]'
                      }`}
                    >
                      {currentLine.role}
                    </span>
                  </div>
                  <span
                    className={`font-num text-xs ${
                      isNarrator ? 'text-[#B9A78E]' : 'text-[#6B5444]'
                    }`}
                  >
                    {lineIndex + 1} / {lines.length}
                  </span>
                </div>

                <p
                  className={`text-sm sm:text-base md:text-[17px] leading-relaxed min-h-[76px] sm:min-h-[82px] mb-4 ${
                    isNarrator ? 'text-[#F5ECD7] italic' : 'text-[#2C221E]'
                  }`}
                >
                  {displayedText}
                  {isTyping && (
                    <span className="inline-block w-1.5 h-4 ml-1 align-middle bg-[#B45309]/70" />
                  )}
                </p>
              </>
            )}

            <div className="flex items-center justify-between gap-3">
              <span
                className={`text-[11px] font-medium ${
                  isNarrator ? 'text-[#B9A78E]' : 'text-[#6B5444]'
                }`}
              >
                클릭 또는 Space / Enter로 진행
              </span>

              <button
                type="button"
                data-testid="story-next-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  handleAdvance();
                }}
                className={`px-5 py-2 rounded-xl font-title font-black text-sm flex items-center gap-1.5 transition whitespace-nowrap ${
                  isNarrator
                    ? 'bg-[#E6B84C] hover:bg-[#F2C966] text-[#181412]'
                    : 'bg-[#2C221E] hover:brightness-115 text-[#FDE68A]'
                }`}
              >
                <span>
                  {isTyping
                    ? '모두 보기'
                    : lineIndex + 1 < lines.length
                      ? '다음'
                      : finalButtonLabel}
                </span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
