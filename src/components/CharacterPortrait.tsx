import { ARTWORK, HD2D_ARTWORK, PORTRAIT_SHEETS } from '../game/artwork';
import type { PortraitId } from '../game/types';

interface CharacterPortraitProps {
  id: PortraitId;
  alt?: string;
  className?: string;
  /** Mirror portrait horizontally (useful for right-side speakers facing inward) */
  mirror?: boolean;
}

const ALLY_GRID_POS: Partial<Record<PortraitId, string>> = {
  rokan: '2.5% 2.5%',
  elena: '97.5% 2.5%',
  zed: '2.5% 97.5%',
  edan: '97.5% 97.5%',
};

const BOSS_GRID_POS: Partial<Record<PortraitId, string>> = {
  barkas: '4.4% 20%',
  grog: '50% 18%',
  cassel: '95.6% 18%',
};

/**
 * Renders a crisp hand-drawn watercolor character portrait for cutscenes,
 * town NPC modals, and the Knight Order Status window.
 */
export function CharacterPortrait({
  id,
  alt = '',
  className = '',
  mirror = false,
}: CharacterPortraitProps) {
  if (id === 'narrator') return null;

  const mirrorCls = mirror ? '-scale-x-100' : '';

  if (id === 'garon') {
    return (
      <div className={`overflow-hidden bg-[#1D2228] ${className}`}>
        <img
          src={ARTWORK.garonPortrait}
          alt={alt || '가론 하드버그'}
          referrerPolicy="no-referrer"
          className={`w-full h-full object-cover object-[50%_14%] scale-[1.68] origin-[50%_16%] ${mirrorCls}`}
        />
      </div>
    );
  }

  if (id === 'hans') {
    return (
      <div className={`overflow-hidden bg-[#1E1916] ${className}`}>
        <img
          src={ARTWORK.hansPortrait}
          alt={alt || '집사 한스'}
          referrerPolicy="no-referrer"
          className={`w-full h-full object-cover object-top scale-[1.12] ${mirrorCls}`}
        />
      </div>
    );
  }

  const allyPos = ALLY_GRID_POS[id];
  if (allyPos) {
    return (
      <div
        role="img"
        aria-label={alt || id}
        className={`overflow-hidden bg-[#E7DFCE] ${className}`}
      >
        <div
          className={`w-full h-full bg-no-repeat ${mirrorCls}`}
          style={{
            backgroundImage: `url(${PORTRAIT_SHEETS.allies})`,
            backgroundSize: '214% 214%',
            backgroundPosition: allyPos,
          }}
        />
      </div>
    );
  }

  const bossPos = BOSS_GRID_POS[id];
  if (bossPos) {
    return (
      <div
        role="img"
        aria-label={alt || id}
        className={`overflow-hidden bg-[#181515] ${className}`}
      >
        <div
          className={`w-full h-full bg-no-repeat ${mirrorCls}`}
          style={{
            backgroundImage: `url(${PORTRAIT_SHEETS.bosses})`,
            backgroundSize: '348% auto',
            backgroundPosition: bossPos,
          }}
        />
      </div>
    );
  }

  if (id === 'barat' || id === 'martha' || id === 'ella') {
    return (
      <div className={`overflow-hidden bg-[#EDE3CF] ${className}`}>
        <img
          src={HD2D_ARTWORK[id]}
          alt={alt || id}
          referrerPolicy="no-referrer"
          className={`w-full h-full object-cover object-[50%_10%] scale-[1.18] origin-[50%_12%] ${mirrorCls}`}
        />
      </div>
    );
  }

  return null;
}
