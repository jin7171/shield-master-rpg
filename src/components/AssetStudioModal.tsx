import { X } from 'lucide-react';
import type { CustomAssets, LightingMode } from '../game/types';

interface AssetStudioModalProps {
  open: boolean;
  customAssets: CustomAssets;
  lightingMode: LightingMode;
  onChangeLighting: (mode: LightingMode) => void;
  onUploadAsset: (key: keyof CustomAssets, file: File) => void;
  onClearAsset: (key: keyof CustomAssets) => void;
  onResetAll: () => void;
  onExportManifest: () => void;
  onClose: () => void;
}

const SLOTS: { key: keyof CustomAssets; title: string; hint: string }[] = [
  { key: 'fullBg', title: '2K 원화 통이미지 배경', hint: '그레이 쉘 2K 원화 전체 적용' },
  { key: 'groundTile', title: '심리스 바닥 타일 PNG', hint: '설원·석조 포석 반복 텍스처' },
  { key: 'keep', title: '영주성 모듈 PNG', hint: 'Y-정렬 적용' },
  { key: 'forge', title: '대장간 모듈 PNG', hint: 'Y-정렬 적용' },
  { key: 'inn', title: '여관 모듈 PNG', hint: 'Y-정렬 적용' },
  { key: 'potion', title: '물약 상점 모듈 PNG', hint: 'Y-정렬 적용' },
  { key: 'gate', title: '남쪽 성문 모듈 PNG', hint: 'Y-정렬 적용' },
  { key: 'garon', title: '가론 캐릭터 PNG', hint: '단일 전신 또는 3프레임 가로 걷기 시트 자동 인식' },
  { key: 'bossSprite', title: '전투 보스 PNG', hint: '2.5D 전투 화면 보스 교체 테스트' },
];

export function AssetStudioModal({
  open,
  customAssets,
  lightingMode,
  onChangeLighting,
  onUploadAsset,
  onClearAsset,
  onResetAll,
  onExportManifest,
  onClose,
}: AssetStudioModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/65 flex items-center justify-center p-4">
      <div className="parchment-panel rounded-2xl max-w-2xl w-full p-5 max-h-[88vh] flex flex-col">
        <div className="flex items-start justify-between gap-2 mb-3">
          <div>
            <div className="text-[11px] font-bold tracking-wider text-[#8C5E3C]">
              원화 · 광원 테스트 도구
            </div>
            <h2 className="font-title font-black text-xl text-[#2C221E]">
              모듈형 2.5D 에셋 스튜디오
            </h2>
          </div>
          <button
            type="button"
            aria-label="닫기"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-[#2C221E]/10 hover:bg-[#2C221E]/20 flex items-center justify-center text-[#2C221E]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Lighting Preset Selector */}
        <div className="flex items-center justify-between gap-2 mb-3 pb-3 border-b border-[#2C221E]/18">
          <span className="text-xs font-bold text-[#4A3B31]">그레이 쉘 광원 프리셋</span>
          <div className="flex gap-1.5">
            {(
              [
                { id: 'day', label: '북부 낮' },
                { id: 'sunset', label: '황혼 노을' },
                { id: 'night', label: '눈보라 밤' },
              ] as const
            ).map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => onChangeLighting(preset.id)}
                className={`px-3 py-1 rounded-lg text-xs font-bold border transition whitespace-nowrap ${
                  lightingMode === preset.id
                    ? 'bg-[#2C221E] text-[#FDE68A] border-[#E6B84C]'
                    : 'bg-white/60 text-[#2C221E] border-[#2C221E]/25 hover:bg-white'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 overflow-y-auto pr-1 flex-1 mb-4">
          {SLOTS.map((slot) => {
            const loaded = Boolean(customAssets[slot.key]);
            return (
              <div
                key={slot.key}
                className="rounded-xl p-2.5 bg-white/60 border border-dashed border-[#2C221E]/40 flex flex-col justify-between gap-1.5"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold text-[#2C221E] truncate">{slot.title}</span>
                  <span className="text-[10px] font-bold text-[#5B7A4A] shrink-0">
                    {loaded ? '적용됨' : '기본'}
                  </span>
                </div>
                <div className="text-[11px] text-[#5C4738]">{slot.hint}</div>
                <div className="flex items-center justify-between pt-1">
                  <label className="text-[11px] font-bold text-[#8C5E3C] underline cursor-pointer">
                    이미지 선택
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) onUploadAsset(slot.key, file);
                      }}
                    />
                  </label>
                  {loaded && (
                    <button
                      type="button"
                      onClick={() => onClearAsset(slot.key)}
                      className="text-[11px] font-bold text-[#991B1B] hover:underline"
                    >
                      해제
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#2C221E]/18">
          <button
            type="button"
            onClick={onResetAll}
            className="px-3.5 py-2 rounded-xl bg-[#2C221E]/10 hover:bg-[#2C221E]/20 text-[#2C221E] text-xs font-bold transition"
          >
            기본 렌더링 복원
          </button>
          <button
            type="button"
            onClick={onExportManifest}
            className="px-4 py-2 rounded-xl bg-[#2C221E] text-[#FDE68A] text-xs font-bold hover:brightness-115 transition"
          >
            Unity manifest.json 내보내기
          </button>
        </div>
      </div>
    </div>
  );
}
