import { useEffect, useRef } from 'react';
import { BookOpen } from 'lucide-react';
import { GrayShellHD2DEngine } from '../game/town3DEngine';
import type { CustomAssets } from '../game/types';

interface TitleScreenProps {
  hasSavedGame: boolean;
  highestClearedChapter: number;
  customAssets: CustomAssets;
  onStartNew: () => void;
  onContinue: () => void;
  onWatchPrologue: () => void;
}

export function TitleScreen({
  hasSavedGame,
  highestClearedChapter,
  customAssets,
  onStartNew,
  onContinue,
  onWatchPrologue,
}: TitleScreenProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GrayShellHD2DEngine | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;
    const engine = new GrayShellHD2DEngine(
      container,
      customAssets,
      {
        onZoneChange: () => {},
        onNearbyNpcChange: () => {},
        onInteractNpc: () => {},
        onToast: () => {},
      },
      { tourMode: true, lightingMode: 'sunset', wallLv: Math.max(1, highestClearedChapter) }
    );
    engineRef.current = engine;
    engine.start();
    return () => {
      engine.destroy();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [highestClearedChapter]);

  useEffect(() => {
    engineRef.current?.updateAssets(customAssets);
  }, [customAssets]);

  // Enter / Space start handshake on Title Screen
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        if (hasSavedGame) onContinue();
        else onStartNew();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hasSavedGame, onContinue, onStartNew]);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#181412] select-none" data-testid="title-screen">
      {/* Live 3D HD-2D Gray Shell Sunset Diorama Tour Backdrop */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Measured contrast scrim creating calm negative space on the left/center */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(95deg, rgba(16, 13, 11, 0.88) 0%, rgba(16, 13, 11, 0.68) 44%, rgba(16, 13, 11, 0.2) 100%)',
        }}
      />

      {/* Asymmetric Left-Third Composition: Bespoke Hardburg Crest Lockup & Primary CTA */}
      <div className="absolute inset-0 z-10 flex flex-col justify-between p-8 sm:p-14">
        <div className="text-xs font-medium tracking-[0.22em] text-[#D6C7AE]">
          하드버그 가문 연대기 · 1~2부
        </div>

        <div className="max-w-lg">
          {/* Bespoke Inline SVG Hardburg Shield & Iron Mountain Crest */}
          <svg
            viewBox="0 0 88 96"
            className="w-16 h-18 sm:w-20 sm:h-22 mb-5 drop-shadow-[0_6px_14px_rgba(0,0,0,0.65)]"
            aria-hidden="true"
          >
            <path
              d="M44 4 L80 16 L80 54 C80 74 62 86 44 92 C26 86 8 74 8 54 L8 16 Z"
              fill="#2B333B"
              stroke="#E6B84C"
              strokeWidth="3.5"
            />
            <path
              d="M44 12 L72 22 L72 52 C72 68 58 78 44 83 C30 78 16 68 16 52 L16 22 Z"
              fill="#1E242B"
              stroke="#8C5E3C"
              strokeWidth="1.5"
            />
            {/* Iron Mountain Triple Peaks */}
            <path
              d="M22 62 L35 36 L44 49 L55 30 L66 62 Z"
              fill="#E6B84C"
              stroke="#181412"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <path d="M44 18 L44 82" stroke="#E6B84C" strokeOpacity="0.35" strokeWidth="1.5" />
          </svg>

          <h1 className="font-title font-black text-5xl sm:text-6xl text-[#F5ECD7] tracking-tight leading-none text-outline mb-3">
            실드 마스터
          </h1>
          <p className="font-title text-base sm:text-lg text-[#E6B84C] mb-8">
            “우리가 서 있는 한, 누구도 지나갈 수 없다.”
          </p>

          <div className="flex flex-wrap items-center gap-3">
            {hasSavedGame ? (
              <>
                <button
                  type="button"
                  data-start="true"
                  onClick={onContinue}
                  className="px-7 py-3.5 rounded-xl bg-[#E6B84C] hover:bg-[#F2C966] text-[#181412] font-title font-black text-base shadow-[0_6px_20px_rgba(0,0,0,0.45)] active:scale-[0.98] transition whitespace-nowrap"
                >
                  이어하기 (클리어 {highestClearedChapter}/5장)
                </button>
                <button
                  type="button"
                  onClick={onStartNew}
                  className="px-5 py-3.5 rounded-xl bg-[#241E1B]/90 hover:bg-[#332A25] border border-[#E6B84C]/55 text-[#F5ECD7] font-title font-bold text-sm active:scale-[0.98] transition whitespace-nowrap"
                >
                  새 여정 시작
                </button>
              </>
            ) : (
              <button
                type="button"
                data-start="true"
                onClick={onStartNew}
                className="px-8 py-3.5 rounded-xl bg-[#E6B84C] hover:bg-[#F2C966] text-[#181412] font-title font-black text-base shadow-[0_6px_20px_rgba(0,0,0,0.45)] active:scale-[0.98] transition whitespace-nowrap"
              >
                그레이 쉘로 출정하기
              </button>
            )}
            <button
              type="button"
              data-testid="watch-prologue-btn"
              onClick={onWatchPrologue}
              className="px-4 py-3.5 rounded-xl bg-[#1A1513]/85 hover:bg-[#2C221E] border border-[#E6B84C]/40 text-[#E5D7BF] hover:text-[#FDE68A] font-title font-bold text-sm flex items-center gap-1.5 active:scale-[0.98] transition whitespace-nowrap"
            >
              <BookOpen className="w-4 h-4 text-[#E6B84C]" />
              프롤로그 보기
            </button>
          </div>
        </div>

        {/* Single flat borderless bottom control hint */}
        <div className="text-xs text-[#C7B69B] tracking-wide">
          Enter / Space 시작 · WASD / 클릭 이동 · E 대화 · 1–5 전투 커맨드 · Esc 일시정지
        </div>
      </div>
    </div>
  );
}
