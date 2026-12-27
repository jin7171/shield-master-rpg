import { useCallback, useEffect, useState } from 'react';
import { BattleView } from './components/BattleView';
import { StoryOverlay, type StoryPhase } from './components/StoryOverlay';
import { TitleScreen } from './components/TitleScreen';
import { TownHub } from './components/TownHub';
import { soundEngine } from './game/audio';
import { applyBattleVictory } from './game/battleEngine';
import { getChapterById } from './game/data';
import { clearSaveState, cloneInitialSave, loadSaveState, persistSaveState } from './game/storage';
import type {
  BattleState,
  CustomAssets,
  GameScreen,
  HeroId,
  HeroLevelUpReport,
  LightingMode,
  SaveState,
} from './game/types';

const EMPTY_ASSETS: CustomAssets = {
  fullBg: null,
  groundTile: null,
  keep: null,
  forge: null,
  inn: null,
  potion: null,
  gate: null,
  garon: null,
  bossSprite: null,
};

export default function App() {
  const initialLoad = loadSaveState();
  const autostart =
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('autostart') === '1';

  const [screen, setScreen] = useState<GameScreen>(autostart ? 'town' : 'title');
  const [saveState, setSaveState] = useState<SaveState>(initialLoad.save);
  const [hasSavedGame, setHasSavedGame] = useState<boolean>(initialLoad.hasSavedGame);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);

  const [activeChapterId, setActiveChapterId] = useState<number>(1);
  const [storyPhase, setStoryPhase] = useState<StoryPhase>('pre');
  const [storyReturnScreen, setStoryReturnScreen] = useState<'title' | 'town'>('town');
  const [battleKey, setBattleKey] = useState(0);
  const [victorySummary, setVictorySummary] = useState<{
    battle: BattleState;
    newlyRecruited: HeroId[];
    firstClear: boolean;
    levelReports: HeroLevelUpReport[];
    rewardGold: number;
    rewardIron: number;
  } | null>(null);

  const [lightingMode, setLightingMode] = useState<LightingMode>('day');
  const [customAssets, setCustomAssets] = useState<CustomAssets>(EMPTY_ASSETS);

  // Sync document.body.dataset.state cleanly
  useEffect(() => {
    if (paused) {
      document.body.dataset.state = 'paused';
    } else if (screen === 'title') {
      document.body.dataset.state = 'title';
    } else if (screen === 'story' && storyPhase === 'post' && victorySummary) {
      document.body.dataset.state = 'gameover';
    } else {
      document.body.dataset.state = 'playing';
    }
  }, [paused, screen, storyPhase, victorySummary]);

  // Global Pause shortcut [P] / [Escape] when playing
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (screen === 'title') return;
      if (e.code === 'KeyP') {
        e.preventDefault();
        setPaused((v) => !v);
      } else if (e.code === 'Escape' && screen === 'battle') {
        e.preventDefault();
        setPaused((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [screen]);

  const updateSave = useCallback((next: SaveState) => {
    setSaveState(next);
    setHasSavedGame(true);
    persistSaveState(next);
  }, []);

  const handleStartNew = useCallback(() => {
    soundEngine.play('click');
    clearSaveState();
    const fresh = cloneInitialSave();
    setSaveState(fresh);
    setHasSavedGame(true);
    persistSaveState(fresh);
    setLightingMode('day');
    setPaused(false);
    setVictorySummary(null);
    setActiveChapterId(-1);
    setStoryPhase('prologue');
    setStoryReturnScreen('town');
    setScreen('story');
  }, []);

  const handleWatchPrologue = useCallback((returnTo: 'title' | 'town') => {
    soundEngine.play('click');
    setPaused(false);
    setVictorySummary(null);
    setActiveChapterId(-1);
    setStoryPhase('prologue');
    setStoryReturnScreen(returnTo);
    setScreen('story');
  }, []);

  const handleContinue = useCallback(() => {
    soundEngine.play('click');
    setPaused(false);
    setScreen('town');
  }, []);

  const handleLaunchChapter = useCallback((chapterId: number) => {
    const ch = getChapterById(chapterId);
    setActiveChapterId(chapterId);
    setLightingMode(ch.lighting);
    setVictorySummary(null);
    if (ch.preStory.length === 0) {
      setBattleKey((k) => k + 1);
      setScreen('battle');
    } else {
      setStoryPhase('pre');
      setScreen('story');
    }
  }, []);

  const handleStoryComplete = useCallback(() => {
    if (storyPhase === 'prologue') {
      if (storyReturnScreen === 'town' && !saveState.prologueSeen) {
        updateSave({ ...saveState, prologueSeen: true });
      }
      setScreen(storyReturnScreen);
    } else if (storyPhase === 'pre') {
      setBattleKey((k) => k + 1);
      setScreen('battle');
    } else {
      setVictorySummary(null);
      setScreen('town');
    }
  }, [storyPhase, storyReturnScreen, saveState, updateSave]);

  const handleBattleVictory = useCallback(
    (finalBattle: BattleState) => {
      const reward = applyBattleVictory(saveState, finalBattle);
      updateSave(reward.next);
      setVictorySummary({
        battle: finalBattle,
        newlyRecruited: reward.newlyRecruited,
        firstClear: reward.firstClear,
        levelReports: reward.levelReports,
        rewardGold: reward.rewardGold,
        rewardIron: reward.rewardIron,
      });
      setStoryPhase('post');
      setScreen('story');
    },
    [saveState, updateSave]
  );

  const handleToggleMute = useCallback(() => {
    const nextMuted = soundEngine.toggleMute();
    setMuted(nextMuted);
  }, []);

  const handleUploadAsset = useCallback((key: keyof CustomAssets, file: File) => {
    if (!file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        setCustomAssets((prev) => ({ ...prev, [key]: img }));
      };
      img.src = String(ev.target?.result ?? '');
    };
    reader.readAsDataURL(file);
  }, []);

  const handleClearAsset = useCallback((key: keyof CustomAssets) => {
    setCustomAssets((prev) => ({ ...prev, [key]: null }));
  }, []);

  const handleResetAllAssets = useCallback(() => {
    setCustomAssets({ ...EMPTY_ASSETS });
  }, []);

  const activeChapter = getChapterById(activeChapterId);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#181412]">
      {screen === 'title' && (
        <TitleScreen
          hasSavedGame={hasSavedGame}
          highestClearedChapter={saveState.highestClearedChapter}
          customAssets={customAssets}
          onStartNew={handleStartNew}
          onContinue={handleContinue}
          onWatchPrologue={() => handleWatchPrologue('title')}
        />
      )}

      {screen === 'town' && (
        <TownHub
          saveState={saveState}
          lightingMode={lightingMode}
          customAssets={customAssets}
          paused={paused}
          muted={muted}
          onUpdateSave={updateSave}
          onChangeLighting={setLightingMode}
          onUploadAsset={handleUploadAsset}
          onClearAsset={handleClearAsset}
          onResetAllAssets={handleResetAllAssets}
          onToggleMute={handleToggleMute}
          onTogglePause={() => setPaused((v) => !v)}
          onLaunchChapter={handleLaunchChapter}
          onWatchPrologue={() => handleWatchPrologue('town')}
        />
      )}

      {screen === 'story' && (
        <StoryOverlay
          key={`${activeChapterId}_${storyPhase}`}
          chapter={activeChapter}
          phase={storyPhase}
          victorySummary={storyPhase === 'post' ? victorySummary : null}
          onComplete={handleStoryComplete}
        />
      )}

      {screen === 'battle' && (
        <BattleView
          key={`${activeChapterId}_${battleKey}`}
          chapterId={activeChapterId}
          saveState={saveState}
          customAssets={customAssets}
          paused={paused}
          muted={muted}
          onToggleMute={handleToggleMute}
          onTogglePause={() => setPaused((v) => !v)}
          onVictory={handleBattleVictory}
          onRetreat={() => {
            soundEngine.play('click');
            setPaused(false);
            setScreen('town');
          }}
          onRetry={() => {
            soundEngine.play('click');
            setBattleKey((k) => k + 1);
            document.body.dataset.state = 'playing';
          }}
        />
      )}

      {/* Global Pause Modal */}
      {paused && screen !== 'title' && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
          data-testid="pause-modal"
        >
          <div className="parchment-panel rounded-2xl max-w-sm w-full p-6 text-center">
            <div className="text-xs font-bold tracking-widest text-[#8C5E3C] mb-1">PAUSED</div>
            <h2 className="font-title font-black text-2xl text-[#2C221E] mb-4">일시정지</h2>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  soundEngine.play('click');
                  setPaused(false);
                }}
                className="w-full py-2.5 rounded-xl bg-[#2C221E] text-[#FDE68A] font-title font-bold text-sm hover:brightness-115 transition"
              >
                계속하기
              </button>
              {screen === 'battle' && (
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.play('click');
                    setPaused(false);
                    setScreen('town');
                  }}
                  className="w-full py-2.5 rounded-xl bg-white/75 border border-[#2C221E]/35 text-[#2C221E] font-title font-bold text-sm hover:bg-white transition"
                >
                  그레이 쉘로 귀환
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  soundEngine.play('click');
                  setPaused(false);
                  setScreen('title');
                }}
                className="w-full py-2.5 rounded-xl bg-white/60 border border-[#2C221E]/25 text-[#4A3B31] font-title font-bold text-sm hover:bg-white transition"
              >
                타이틀 화면으로
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
