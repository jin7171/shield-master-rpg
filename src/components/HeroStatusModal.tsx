import { useEffect, useState } from 'react';
import { Lock, Plus, Sparkles, X } from 'lucide-react';
import { soundEngine } from '../game/audio';
import {
  computeHeroDerivedStats,
  getHeroSkillsWithStatus,
  STAT_BONUS_PER_POINT,
} from '../game/battleEngine';
import { HERO_TEMPLATES } from '../game/data';
import type { HeroId, SaveState, StatKey } from '../game/types';
import { CharacterPortrait } from './CharacterPortrait';

interface HeroStatusModalProps {
  open: boolean;
  saveState: SaveState;
  onAllocateStat: (heroId: HeroId, stat: StatKey) => void;
  onClose: () => void;
}

const STAT_ORDER: StatKey[] = ['hp', 'str', 'vit', 'agi', 'wil'];

export function HeroStatusModal({
  open,
  saveState,
  onAllocateStat,
  onClose,
}: HeroStatusModalProps) {
  const [selectedHero, setSelectedHero] = useState<HeroId>('garon');

  useEffect(() => {
    if (!saveState.recruitedHeroes.includes(selectedHero)) {
      setSelectedHero(saveState.recruitedHeroes[0] ?? 'garon');
    }
  }, [saveState.recruitedHeroes, selectedHero]);

  if (!open) return null;

  const tmpl = HERO_TEMPLATES[selectedHero];
  const progress = saveState.heroes[selectedHero];
  const derived = computeHeroDerivedStats(selectedHero, saveState);
  const skills = getHeroSkillsWithStatus(
    selectedHero,
    derived.level,
    saveState.highestClearedChapter
  );
  const expPct = Math.min(100, Math.round((derived.exp / Math.max(1, derived.expToNext)) * 100));

  return (
    <div
      className="fixed inset-0 z-30 bg-black/65 flex items-center justify-center p-4"
      data-testid="hero-status-modal"
    >
      <div className="parchment-panel rounded-2xl max-w-2xl w-full p-5 max-h-[88vh] flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between gap-2 mb-3">
          <div>
            <div className="text-[11px] font-bold text-[#8C5E3C]">KNIGHT ORDER STATUS</div>
            <h2 className="font-title font-black text-xl text-[#2C221E]">철산 기사단 성장 · 스킬</h2>
          </div>
          <button
            type="button"
            aria-label="기사단 상태창 닫기"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-[#2C221E]/10 hover:bg-[#2C221E]/20 flex items-center justify-center text-[#2C221E]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Hero Selector Tabs */}
        <div className="flex flex-wrap gap-1.5 mb-3 pb-2.5 border-b border-[#2C221E]/15">
          {saveState.recruitedHeroes.map((hid) => {
            const heroTmpl = HERO_TEMPLATES[hid];
            const prog = saveState.heroes[hid];
            const isSelected = hid === selectedHero;
            return (
              <button
                key={hid}
                type="button"
                onClick={() => {
                  soundEngine.play('click');
                  setSelectedHero(hid);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-title font-bold transition whitespace-nowrap flex items-center gap-1.5 ${
                  isSelected
                    ? 'bg-[#2C221E] text-[#FDE68A]'
                    : 'bg-white/70 hover:bg-white text-[#2C221E] border border-[#2C221E]/25'
                }`}
              >
                <span>{heroTmpl.name.split(' ')[0]}</span>
                <span className="font-num text-[11px] opacity-85">Lv.{prog.level}</span>
                {prog.statPoints > 0 && (
                  <span className="font-num text-[11px] text-[#B45309] font-black">
                    (+{prog.statPoints})
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto pr-1 space-y-4">
          {/* Hero Summary Banner */}
          <div className="rounded-xl bg-[#2C221E]/8 border border-[#2C221E]/20 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-3">
                <CharacterPortrait
                  id={selectedHero}
                  alt={tmpl.name}
                  className="w-16 h-16 rounded-xl border-2 border-[#2C221E] shrink-0 shadow-md"
                />
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-title font-black text-base text-[#2C221E]">
                      {tmpl.name}
                    </span>
                    <span className="font-num text-xs font-black text-[#8C5E3C]">
                      Lv.{derived.level}
                    </span>
                    <span className="text-[11px] font-bold text-[#5C4738]">
                      · {tmpl.row === 'front' ? '전열' : '후열'}
                    </span>
                  </div>
                  <div className="text-xs text-[#5C4738]">{tmpl.title}</div>
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] font-bold text-[#5C4738]">잔여 능력치 포인트</div>
                <div
                  className="font-num font-black text-lg text-[#991B1B]"
                  data-testid="unspent-stat-points"
                >
                  {progress.statPoints} pt
                </div>
              </div>
            </div>

            {/* EXP Progress Bar */}
            <div>
              <div className="flex justify-between text-[11px] font-bold text-[#4A3B31] mb-1">
                <span>경험치 (레벨업 시 자동 성장 + 포인트 2 지급)</span>
                <span className="font-num">
                  {derived.exp} / {derived.expToNext} EXP
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-[#2C221E]/20 border border-[#2C221E]/40 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#B45309] to-[#E6B84C] transition-all duration-300"
                  style={{ width: `${expPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* 2-Column Body: Stats + Allocation | Skill Roadmap */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Left Column: Derived Stats & Stat Allocation */}
            <div className="space-y-3">
              <div>
                <div className="text-xs font-bold text-[#8C5E3C] mb-1.5">현재 전투 능력치</div>
                <div className="grid grid-cols-2 gap-1.5 text-xs">
                  <div className="p-2 rounded-lg bg-white/75 border border-[#2C221E]/20 flex justify-between">
                    <span className="text-[#5C4738]">최대 체력</span>
                    <span className="font-num font-bold text-[#2C221E]" data-testid="derived-hp">
                      {derived.maxHp}
                    </span>
                  </div>
                  <div className="p-2 rounded-lg bg-white/75 border border-[#2C221E]/20 flex justify-between">
                    <span className="text-[#5C4738]">공격력</span>
                    <span className="font-num font-bold text-[#2C221E]" data-testid="derived-atk">
                      {derived.atk}
                    </span>
                  </div>
                  <div className="p-2 rounded-lg bg-white/75 border border-[#2C221E]/20 flex justify-between">
                    <span className="text-[#5C4738]">방어력</span>
                    <span className="font-num font-bold text-[#2C221E]" data-testid="derived-def">
                      {derived.def}
                    </span>
                  </div>
                  <div className="p-2 rounded-lg bg-white/75 border border-[#2C221E]/20 flex justify-between">
                    <span className="text-[#5C4738]">속도</span>
                    <span className="font-num font-bold text-[#2C221E]" data-testid="derived-spd">
                      {derived.spd}
                    </span>
                  </div>
                  <div className="col-span-2 p-2 rounded-lg bg-white/75 border border-[#2C221E]/20 flex justify-between">
                    <span className="text-[#5C4738]">정신 (심연 흡수·치유 효율)</span>
                    <span className="font-num font-bold text-[#5B7A4A]" data-testid="derived-wil">
                      {derived.wil} (+{derived.abyssBonusPct}%)
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <div className="text-xs font-bold text-[#8C5E3C] mb-1.5">능력치 포인트 분배</div>
                <div className="space-y-1.5">
                  {STAT_ORDER.map((statKey) => {
                    const meta = STAT_BONUS_PER_POINT[statKey];
                    const invested = progress.bonusStats[statKey];
                    return (
                      <div
                        key={statKey}
                        className="px-3 py-2 rounded-lg bg-white/75 border border-[#2C221E]/20 flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="text-xs font-bold text-[#2C221E]">
                            {meta.label}{' '}
                            <span className="font-num text-[#8C5E3C]">
                              {invested > 0 ? `+${invested}` : ''}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#5C4738]">{meta.effect}</div>
                        </div>
                        <button
                          type="button"
                          disabled={progress.statPoints <= 0}
                          aria-label={`${tmpl.name} ${meta.label} +1 강화`}
                          onClick={() => onAllocateStat(selectedHero, statKey)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#2C221E] hover:brightness-120 disabled:opacity-35 disabled:cursor-not-allowed text-[#FDE68A] font-num text-xs font-bold flex items-center gap-0.5 transition shrink-0"
                        >
                          <Plus className="w-3.5 h-3.5" /> 1
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Right Column: Level-Gated Skill Roadmap */}
            <div>
              <div className="text-xs font-bold text-[#8C5E3C] mb-1.5">스킬 해금 로드맵</div>
              <div className="space-y-2">
                {skills.map(({ skill, unlocked, unlockLabel }) => (
                  <div
                    key={skill.id}
                    className={`p-3 rounded-xl border ${
                      unlocked
                        ? 'bg-white/80 border-[#2C221E]/30'
                        : 'bg-[#2C221E]/8 border-[#2C221E]/18 opacity-75'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="font-title font-black text-sm text-[#2C221E] flex items-center gap-1.5">
                        {unlocked ? (
                          <Sparkles className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
                        ) : (
                          <Lock className="w-3.5 h-3.5 text-[#6B5444] shrink-0" />
                        )}
                        {skill.name}
                      </span>
                      <span
                        className={`font-num text-[11px] font-bold shrink-0 ${
                          unlocked ? 'text-[#5B7A4A]' : 'text-[#8C5E3C]'
                        }`}
                      >
                        {unlocked ? `SP ${skill.spCost} · 해금됨` : unlockLabel}
                      </span>
                    </div>
                    <div className="text-[11px] font-bold text-[#5C4738] mb-0.5">
                      {skill.shortEffect}
                    </div>
                    <div className="text-[11px] leading-relaxed text-[#4A3B31]">{skill.desc}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
