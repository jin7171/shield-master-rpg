import { HERO_TEMPLATES } from './data';
import type { CustomAssets, HeroId, LightingMode } from './types';

export const WORLD_W = 3400;
export const WORLD_H = 2200;

export interface TownNpcDef {
  id: 'hans' | 'barat' | 'martha' | 'ella' | 'edan' | 'rokan' | 'elena' | 'zed';
  name: string;
  role: string;
  x: number;
  y: number;
  robe: string;
  trim: string;
  hair: string;
  desc: string;
  isAlly?: boolean;
}

export interface BuildingAnchor {
  id: 'keep' | 'forge' | 'inn' | 'potion' | 'gate';
  label: string;
  shortLabel: string;
  x: number;
  y: number;
  w: number;
  h: number;
  pivotY: number;
  npcId: TownNpcDef['id'];
  gotoX: number;
  gotoY: number;
}

interface Collider {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Villager {
  x: number;
  y: number;
  homeX: number;
  homeY: number;
  tx: number;
  ty: number;
  speed: number;
  wait: number;
  facing: number;
  phase: number;
  scale: number;
  coat: string;
  pants: string;
  hair: string;
}

export interface TownCallbacks {
  onZoneChange: (zone: string) => void;
  onNearbyNpcChange: (npc: TownNpcDef | null) => void;
  onInteractNpc: (npc: TownNpcDef) => void;
  onToast: (msg: string) => void;
}

const WIDE_ANCHORS: BuildingAnchor[] = [
  { id: 'keep', label: '영주성', shortLabel: '영주성', x: 1700, y: 395, w: 540, h: 460, pivotY: 0.88, npcId: 'hans', gotoX: 1700, gotoY: 465 },
  { id: 'forge', label: '대장간', shortLabel: '대장간', x: 575, y: 1165, w: 460, h: 360, pivotY: 0.86, npcId: 'barat', gotoX: 605, gotoY: 1225 },
  { id: 'inn', label: '여관', shortLabel: '여관', x: 2750, y: 668, w: 460, h: 380, pivotY: 0.86, npcId: 'martha', gotoX: 2740, gotoY: 725 },
  { id: 'potion', label: '물약 상점', shortLabel: '물약', x: 2745, y: 1647, w: 420, h: 340, pivotY: 0.86, npcId: 'ella', gotoX: 2740, gotoY: 1705 },
  { id: 'gate', label: '남쪽 성문', shortLabel: '성문(출정)', x: 1700, y: 2080, w: 560, h: 320, pivotY: 0.9, npcId: 'edan', gotoX: 1700, gotoY: 1905 },
];

const PHOTO_ANCHORS: BuildingAnchor[] = [
  { id: 'keep', label: '영주성', shortLabel: '영주성', x: 1680, y: 950, w: 540, h: 460, pivotY: 0.88, npcId: 'hans', gotoX: 1690, gotoY: 1055 },
  { id: 'forge', label: '대장간', shortLabel: '대장간', x: 760, y: 1135, w: 460, h: 360, pivotY: 0.86, npcId: 'barat', gotoX: 920, gotoY: 1225 },
  { id: 'inn', label: '여관', shortLabel: '여관', x: 2490, y: 1040, w: 460, h: 380, pivotY: 0.86, npcId: 'martha', gotoX: 2375, gotoY: 1140 },
  { id: 'potion', label: '물약 상점', shortLabel: '물약', x: 2740, y: 1725, w: 420, h: 340, pivotY: 0.86, npcId: 'ella', gotoX: 2560, gotoY: 1720 },
  { id: 'gate', label: '남쪽 성문', shortLabel: '성문(출정)', x: 1210, y: 1850, w: 560, h: 320, pivotY: 0.9, npcId: 'edan', gotoX: 1320, gotoY: 1735 },
];

const WIDE_COLLIDERS: Collider[] = [
  { x: 1470, y: 120, w: 460, h: 265 },
  { x: 375, y: 970, w: 390, h: 185 },
  { x: 2545, y: 455, w: 405, h: 205 },
  { x: 2560, y: 1445, w: 370, h: 195 },
  { x: 1645, y: 1085, w: 110, h: 80 },
  { x: 0, y: 1965, w: 1585, h: 235 },
  { x: 1815, y: 1965, w: 1585, h: 235 },
];

const PHOTO_COLLIDERS: Collider[] = [
  // Hardburg Keep & northern rocky cliffs
  { x: 0, y: 0, w: 2050, h: 860 },
  // Blacksmith forge & west pine forest
  { x: 0, y: 740, w: 840, h: 480 },
  // Gray Hearth Inn & upper-right fence
  { x: 2150, y: 260, w: 1250, h: 740 },
  // Potion shop & lower-right fence
  { x: 2660, y: 1180, w: 740, h: 720 },
  // Central cobblestone well
  { x: 1945, y: 1250, w: 175, h: 145 },
  // South stone fortress wall (left of gate)
  { x: 0, y: 1460, w: 1060, h: 740 },
  // South stone fortress wall & gatehouse bottom edge
  { x: 1040, y: 1880, w: 2360, h: 320 },
];

const WIDE_TORCHES = [
  { x: 1615, y: 405 }, { x: 1785, y: 405 },
  { x: 520, y: 1085 }, { x: 745, y: 1165 },
  { x: 1595, y: 1135 }, { x: 1805, y: 1135 }, { x: 1700, y: 1215 },
  { x: 2585, y: 665 }, { x: 2885, y: 665 },
  { x: 2610, y: 1650 },
  { x: 1540, y: 1955 }, { x: 1860, y: 1955 },
];

const PHOTO_TORCHES = [
  { x: 1625, y: 1040 }, { x: 1855, y: 960 },
  { x: 618, y: 1075 },
  { x: 1855, y: 1360 }, { x: 2184, y: 1338 }, { x: 2120, y: 1464 },
  { x: 2390, y: 890 }, { x: 2640, y: 965 },
  { x: 955, y: 1945 }, { x: 1370, y: 1990 },
];

export const BASE_NPCS: TownNpcDef[] = [
  {
    id: 'hans',
    name: '집사 한스',
    role: '하드버그 영주성 내정관',
    x: 1700,
    y: 430,
    robe: '#374151',
    trim: '#E6B84C',
    hair: '#D1D5DB',
    desc: '“주군, 북부의 겨울은 자비가 없습니다. 성벽을 보수하고 곡물 창고를 채워야 그레이 쉘이 살아남습니다.”',
  },
  {
    id: 'barat',
    name: '대장장이 바랏',
    role: '그레이 쉘 대장간',
    x: 590,
    y: 1185,
    robe: '#7C2D12',
    trim: '#D97706',
    hair: '#9CA3AF',
    desc: '“흥, 철산의 방패에 흠집이 좀 늘었군. 금화만 가져오면 더 단단하게 벼려주지.”',
  },
  {
    id: 'martha',
    name: '여관주인 마르타',
    role: '잿빛 화로 여관',
    x: 2740,
    y: 685,
    robe: '#854D0E',
    trim: '#FDE68A',
    hair: '#78350F',
    desc: '“어서 오세요, 영주님! 따뜻한 스튜와 장작불이 준비되어 있습니다. 카스텔 용병들의 소문도 들려옵니다.”',
  },
  {
    id: 'ella',
    name: '약초상 엘라',
    role: '북부 물약 상점',
    x: 2740,
    y: 1665,
    robe: '#3F6212',
    trim: '#A3E635',
    hair: '#4B5563',
    desc: '“설산 약초를 달여 만든 치유 물약과 심연의 영약이에요. 출정 전에 배낭을 든든히 챙겨 두세요.”',
  },
  {
    id: 'edan',
    name: '수비대장 에단',
    role: '남쪽 성문 · 출정 지휘관',
    x: 1645,
    y: 1935,
    robe: '#475569',
    trim: '#CBD5E1',
    hair: '#1F2937',
    desc: '“영주님, 남쪽 가도 너머에 적의 움직임이 포착되었습니다. 출정할 작전을 명해 주십시오!”',
  },
];

const ALLY_PLAZA_NPCS: Record<'rokan' | 'elena' | 'zed', TownNpcDef> = {
  rokan: {
    id: 'rokan',
    name: '로칸',
    role: '철산 기사단장 · 도살자',
    x: 1525,
    y: 1195,
    robe: '#7F1D1D',
    trim: '#DC2626',
    hair: '#3A2318',
    desc: '“몸이 근질거리는군, 주군. 언제든 남쪽 성문으로 출정하시죠. [철산 × 도살 연무]로 놈들을 갈아버립시다!”',
    isAlly: true,
  },
  elena: {
    id: 'elena',
    name: '엘레나',
    role: '철산 마법단장',
    x: 1865,
    y: 1185,
    robe: '#1E3A5F',
    trim: '#38BDF8',
    hair: '#E2E8F0',
    desc: '“그레이 쉘의 대지 마력이 예전보다 훨씬 안정되었어요. 영주님의 [철산의 정적]과 제 낙뢰를 합치면 어떤 군세도 뚫을 수 있습니다.”',
    isAlly: true,
  },
  zed: {
    id: 'zed',
    name: '제드',
    role: '그림자 기사단장',
    x: 1825,
    y: 980,
    robe: '#27233A',
    trim: '#A855F7',
    hair: '#18181B',
    desc: '“북부 영주 연합의 보급로 정찰을 마쳤습니다. 적의 빈틈은 제 [그림자 속박]으로 열어두겠습니다.”',
    isAlly: true,
  },
};

function rr(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  c.beginPath();
  if (typeof c.roundRect === 'function') {
    c.roundRect(x, y, w, h, r);
  } else {
    const rad = Math.min(r, w / 2, h / 2);
    c.moveTo(x + rad, y);
    c.lineTo(x + w - rad, y);
    c.quadraticCurveTo(x + w, y, x + w, y + rad);
    c.lineTo(x + w, y + h - rad);
    c.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    c.lineTo(x + rad, y + h);
    c.quadraticCurveTo(x, y + h, x, y + h - rad);
    c.lineTo(x, y + rad);
    c.quadraticCurveTo(x, y, x + rad, y);
    c.closePath();
  }
}

export class GrayShellTownEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private miniCanvas: HTMLCanvasElement | null = null;
  private miniCtx: CanvasRenderingContext2D | null = null;

  private mapCache: HTMLCanvasElement;
  private mctx: CanvasRenderingContext2D;
  private minimapBgCache: HTMLCanvasElement;
  private minimapBgCtx: CanvasRenderingContext2D;
  private lightCanvas: HTMLCanvasElement;
  private lctx: CanvasRenderingContext2D;
  private paperCanvas: HTMLCanvasElement;

  private viewW = 1280;
  private viewH = 720;
  private miniW = 252;
  private miniH = 140;
  private minimapAccum = 1;
  private rafId = 0;
  private lastTime = 0;
  private globalTime = 0;

  private cam = { x: 1700, y: 1180 };
  private player = {
    x: 1700,
    y: 1245,
    vx: 0,
    vy: 0,
    speed: 270,
    runMult: 1.55,
    facing: 1,
    walkPhase: 0,
    target: null as { x: number; y: number; npc: TownNpcDef | null } | null,
  };

  private keys = new Set<string>();
  private clickRing: { x: number; y: number; life: number } | null = null;
  private nearbyNpc: TownNpcDef | null = null;
  private lastZone = '';

  private buildingAnchors: BuildingAnchor[] = WIDE_ANCHORS.map((a) => ({ ...a }));
  private colliders: Collider[] = WIDE_COLLIDERS.map((c) => ({ ...c }));
  private torches = WIDE_TORCHES.map((t) => ({ ...t }));
  private npcs: TownNpcDef[] = BASE_NPCS.map((n) => ({ ...n }));
  private trees: { x: number; y: number; s: number }[] = [];
  private wanderers: Villager[] = [];
  private snowMotes = Array.from({ length: 130 }, () => ({
    x: Math.random() * WORLD_W,
    y: Math.random() * WORLD_H,
    vx: -18 - Math.random() * 20,
    vy: 24 + Math.random() * 26,
    r: 1.4 + Math.random() * 2.1,
  }));
  private smokeMotes = Array.from({ length: 16 }, (_, idx) => ({
    t: idx / 16,
    drift: (Math.random() - 0.5) * 26,
  }));

  private lightingMode: LightingMode = 'day';
  private wallLv = 1;
  private recruitedHeroes: HeroId[] = ['garon'];
  private customAssets: CustomAssets;
  private tourMode = false;
  private inputLocked = false;
  private minimapExpanded = false;
  private callbacks: TownCallbacks;

  constructor(
    canvas: HTMLCanvasElement,
    customAssets: CustomAssets,
    callbacks: TownCallbacks,
    options?: { tourMode?: boolean; lightingMode?: LightingMode; wallLv?: number; recruitedHeroes?: HeroId[] }
  ) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.customAssets = customAssets;
    this.callbacks = callbacks;
    this.tourMode = Boolean(options?.tourMode);
    this.lightingMode = options?.lightingMode ?? 'day';
    this.wallLv = options?.wallLv ?? 1;
    this.recruitedHeroes = options?.recruitedHeroes ?? ['garon'];

    this.mapCache = document.createElement('canvas');
    this.mapCache.width = WORLD_W;
    this.mapCache.height = WORLD_H;
    this.mctx = this.mapCache.getContext('2d')!;

    this.minimapBgCache = document.createElement('canvas');
    this.minimapBgCache.width = 420;
    this.minimapBgCache.height = Math.round((420 * WORLD_H) / WORLD_W);
    this.minimapBgCtx = this.minimapBgCache.getContext('2d')!;

    this.lightCanvas = document.createElement('canvas');
    this.lctx = this.lightCanvas.getContext('2d')!;

    this.paperCanvas = document.createElement('canvas');
    this.paperCanvas.width = 256;
    this.paperCanvas.height = 256;
    this.buildPaperTexture();

    this.initTrees();
    this.applyLayoutMode(Boolean(this.customAssets.fullBg));
    this.rebuildMapCache();
    this.resize();
    this.bindEvents();
  }

  public setMinimapCanvas(el: HTMLCanvasElement | null): void {
    this.miniCanvas = el;
    this.miniCtx = el ? el.getContext('2d') : null;
    this.measureMinimap();
  }

  public setMinimapExpanded(expanded: boolean): void {
    this.minimapExpanded = expanded;
    this.minimapAccum = 1;
    window.setTimeout(() => this.measureMinimap(), 240);
  }

  private measureMinimap(): void {
    if (!this.miniCanvas) return;
    const rect = this.miniCanvas.getBoundingClientRect();
    this.miniW = Math.max(120, Math.round(rect.width || (this.minimapExpanded ? 360 : 252)));
    this.miniH = Math.max(90, Math.round(rect.height || (this.minimapExpanded ? 220 : 142)));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.miniCanvas.width = Math.round(this.miniW * dpr);
    this.miniCanvas.height = Math.round(this.miniH * dpr);
    this.minimapAccum = 1;
  }

  public setTourMode(enabled: boolean): void {
    this.tourMode = enabled;
    if (!enabled) {
      this.cam.x = this.player.x;
      this.cam.y = this.player.y;
      this.keys.clear();
    }
  }

  public setInputLocked(locked: boolean): void {
    this.inputLocked = locked;
    if (locked) this.keys.clear();
  }

  public setLightingMode(mode: LightingMode): void {
    this.lightingMode = mode;
  }

  public syncProgression(wallLv: number, recruitedHeroes: HeroId[]): void {
    const wallChanged = this.wallLv !== wallLv;
    this.wallLv = wallLv;
    this.recruitedHeroes = [...recruitedHeroes];
    this.syncRecruitedNpcs();
    if (wallChanged) {
      this.rebuildMapCache();
    }
  }

  public updateAssets(assets: CustomAssets): void {
    const hadFullBg = Boolean(this.customAssets.fullBg);
    this.customAssets = assets;
    const hasFullBg = Boolean(assets.fullBg);
    if (hadFullBg !== hasFullBg) {
      this.applyLayoutMode(hasFullBg);
    }
    this.rebuildMapCache();
  }

  public getAnchors(): BuildingAnchor[] {
    return this.buildingAnchors;
  }

  public fastTravelTo(anchorId: BuildingAnchor['id'], openDialog = false): void {
    const anchor = this.buildingAnchors.find((a) => a.id === anchorId);
    if (!anchor) return;
    this.player.x = anchor.gotoX;
    this.player.y = anchor.gotoY;
    this.player.target = null;
    this.cam.x = Math.max(this.viewW / 2, Math.min(WORLD_W - this.viewW / 2, this.player.x));
    this.cam.y = Math.max(this.viewH / 2, Math.min(WORLD_H - this.viewH / 2, this.player.y));
    this.clickRing = { x: anchor.gotoX, y: anchor.gotoY, life: 0.6 };

    const npc = this.npcs.find((n) => n.id === anchor.npcId);
    if (npc) {
      this.nearbyNpc = npc;
      this.callbacks.onNearbyNpcChange(npc);
      if (openDialog) {
        this.callbacks.onInteractNpc(npc);
      } else {
        this.callbacks.onToast(`${anchor.label}(으)로 빠른 이동했습니다.`);
      }
    }
  }

  public handleMinimapClick(normX: number, normY: number): void {
    if (this.inputLocked || this.tourMode) return;
    const wx = normX * WORLD_W;
    const wy = normY * WORLD_H;

    for (const b of this.buildingAnchors) {
      if (Math.hypot(wx - b.x, wy - b.y) < 300) {
        const npc = this.npcs.find((n) => n.id === b.npcId) ?? null;
        this.player.target = { x: b.gotoX, y: b.gotoY, npc };
        this.clickRing = { x: b.gotoX, y: b.gotoY, life: 0.55 };
        this.callbacks.onToast(`${b.label} 방향으로 자동 이동합니다.`);
        return;
      }
    }

    if (!this.isBlocked(wx, wy, 12)) {
      this.player.target = { x: wx, y: wy, npc: null };
      this.clickRing = { x: wx, y: wy, life: 0.5 };
    }
  }

  public exportManifest(): object {
    return {
      townId: 'gray_shell',
      worldSize: { w: WORLD_W, h: WORLD_H },
      lightingPreset: this.lightingMode,
      wallLv: this.wallLv,
      entities: this.buildingAnchors.map((b) => ({
        id: b.id,
        x: b.x,
        y: b.y,
        width: b.w,
        height: b.h,
        pivotY: b.pivotY,
        npcId: b.npcId,
        hasCustomSprite: Boolean(this.customAssets[b.id]),
      })),
    };
  }

  public start(): void {
    if (this.rafId) return;
    this.lastTime = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this.update(dt);
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public destroy(): void {
    cancelAnimationFrame(this.rafId);
    this.rafId = 0;
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
  }

  private onResize = () => this.resize();

  private onBlur = () => {
    this.keys.clear();
  };

  private onVisibility = () => {
    if (document.hidden) this.keys.clear();
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (this.tourMode || this.inputLocked) return;
    this.keys.add(e.code);
    if (e.code === 'KeyE' && this.nearbyNpc) {
      e.preventDefault();
      this.callbacks.onInteractNpc(this.nearbyNpc);
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private onPointerDown = (e: PointerEvent) => {
    if (this.tourMode || this.inputLocked) return;
    const rect = this.canvas.getBoundingClientRect();
    const wx = e.clientX - rect.left - this.viewW / 2 + this.cam.x;
    const wy = e.clientY - rect.top - this.viewH / 2 + this.cam.y;

    for (const npc of this.npcs) {
      if (Math.hypot(wx - npc.x, wy - (npc.y - 25)) < 48) {
        if (Math.hypot(this.player.x - npc.x, this.player.y - npc.y) < 125) {
          this.callbacks.onInteractNpc(npc);
        } else {
          this.player.target = { x: npc.x, y: npc.y + 34, npc };
          this.clickRing = { x: npc.x, y: npc.y + 34, life: 0.55 };
        }
        return;
      }
    }

    if (!this.isBlocked(wx, wy, 12)) {
      this.player.target = { x: wx, y: wy, npc: null };
      this.clickRing = { x: wx, y: wy, life: 0.5 };
    }
  };

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
  }

  public resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    this.viewW = Math.max(320, Math.round(rect.width || window.innerWidth));
    this.viewH = Math.max(320, Math.round(rect.height || window.innerHeight));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.viewW * dpr);
    this.canvas.height = Math.round(this.viewH * dpr);
    this.measureMinimap();
  }

  private buildPaperTexture(): void {
    const pctx = this.paperCanvas.getContext('2d')!;
    pctx.clearRect(0, 0, 256, 256);
    for (let i = 0; i < 2000; i++) {
      const x = Math.random() * 256;
      const y = Math.random() * 256;
      pctx.fillStyle = Math.random() > 0.5 ? 'rgba(44, 34, 30, 0.032)' : 'rgba(255, 250, 240, 0.042)';
      pctx.fillRect(x, y, 2 + Math.random() * 2, 1 + Math.random() * 2);
    }
  }

  private syncRecruitedNpcs(): void {
    const isPhoto = Boolean(this.customAssets.fullBg);
    const list: TownNpcDef[] = BASE_NPCS.map((n) => ({ ...n }));
    if (isPhoto) {
      const photoPos: Record<string, [number, number]> = {
        hans: [1680, 960],
        barat: [790, 1175],
        martha: [2485, 1060],
        ella: [2720, 1735],
        edan: [1220, 1810],
      };
      for (const npc of list) {
        const p = photoPos[npc.id];
        if (p) {
          npc.x = p[0];
          npc.y = p[1];
        }
      }
    }

    const allyPhotoPos: Record<'rokan' | 'elena' | 'zed', [number, number]> = {
      rokan: [1765, 1455],
      elena: [2260, 1425],
      zed: [1955, 1140],
    };

    for (const allyId of ['rokan', 'elena', 'zed'] as const) {
      if (this.recruitedHeroes.includes(allyId)) {
        const allyNpc = { ...ALLY_PLAZA_NPCS[allyId] };
        if (isPhoto) {
          allyNpc.x = allyPhotoPos[allyId][0];
          allyNpc.y = allyPhotoPos[allyId][1];
        }
        list.push(allyNpc);
      }
    }
    this.npcs = list;
  }

  private applyLayoutMode(isPhotoMode: boolean): void {
    this.buildingAnchors = (isPhotoMode ? PHOTO_ANCHORS : WIDE_ANCHORS).map((a) => ({ ...a }));
    this.colliders = (isPhotoMode ? PHOTO_COLLIDERS : WIDE_COLLIDERS).map((c) => ({ ...c }));
    this.torches = (isPhotoMode ? PHOTO_TORCHES : WIDE_TORCHES).map((t) => ({ ...t }));
    this.syncRecruitedNpcs();
    this.player.x = isPhotoMode ? 1740 : 1700;
    this.player.y = isPhotoMode ? 1390 : 1245;
    this.player.target = null;
    this.cam.x = this.player.x;
    this.cam.y = this.player.y;
    this.initWanderers();
  }

  private isBlocked(x: number, y: number, r = 18): boolean {
    if (x < 120 || x > WORLD_W - 120 || y < 320 || y > WORLD_H - 90) return true;
    for (const c of this.colliders) {
      if (x + r > c.x && x - r < c.x + c.w && y + r > c.y && y - r < c.y + c.h) {
        return true;
      }
    }
    return false;
  }

  private initTrees(): void {
    const candidates = [
      [160, 420], [270, 520], [180, 690], [320, 790], [170, 960],
      [160, 1340], [260, 1480], [190, 1690], [330, 1810], [520, 1780],
      [820, 410], [1040, 380], [1250, 350], [2160, 360], [2390, 390],
      [3120, 440], [3240, 620], [3180, 860], [3220, 1080], [3140, 1280],
      [3210, 1520], [3150, 1760], [2280, 1830], [1160, 1820], [920, 1640],
    ];
    this.trees = candidates.map(([tx, ty]) => ({
      x: tx,
      y: ty,
      s: 0.85 + ((tx * 13 + ty * 7) % 35) / 100,
    }));
  }

  private pickWanderTarget(v: Villager): void {
    for (let tries = 0; tries < 20; tries++) {
      const tx = Math.max(180, Math.min(WORLD_W - 180, v.homeX + (Math.random() - 0.5) * 680));
      const ty = Math.max(460, Math.min(WORLD_H - 280, v.homeY + (Math.random() - 0.5) * 500));
      if (!this.isBlocked(tx, ty, 24)) {
        v.tx = tx;
        v.ty = ty;
        return;
      }
    }
    v.tx = v.x;
    v.ty = v.y;
  }

  private initWanderers(): void {
    const palette = [
      { coat: '#6B4F3B', pants: '#3B3028', hair: '#2C221E' },
      { coat: '#4A5D4E', pants: '#2F3630', hair: '#5C3A21' },
      { coat: '#7A5440', pants: '#3E2E26', hair: '#8B7355' },
      { coat: '#52606D', pants: '#2D3748', hair: '#1F2937' },
      { coat: '#8C6239', pants: '#4A3525', hair: '#4A2E1B' },
      { coat: '#6D4C41', pants: '#3E2723', hair: '#A1887F' },
      { coat: '#4E5D6C', pants: '#2C353D', hair: '#374151' },
      { coat: '#7D6B5D', pants: '#453A32', hair: '#261C15' },
      { coat: '#5B6E58', pants: '#323E30', hair: '#6B4423' },
      { coat: '#8A5A44', pants: '#4A2F24', hair: '#1E1B18' },
      { coat: '#62564B', pants: '#352F29', hair: '#9CA3AF' },
    ];
    this.wanderers = [];
    // Illustrated town panorama already contains hand-painted artisans, guards, and villagers
    if (this.customAssets.fullBg) return;
    for (let i = 0; i < 11; i++) {
      let sx = 1700;
      let sy = 1295;
      if (i > 0) {
        for (let t = 0; t < 35; t++) {
          const rx = 280 + Math.random() * (WORLD_W - 560);
          const ry = 480 + Math.random() * (WORLD_H - 760);
          if (!this.isBlocked(rx, ry, 28)) {
            sx = rx;
            sy = ry;
            break;
          }
        }
      }
      const p = palette[i % palette.length];
      const v: Villager = {
        x: sx,
        y: sy,
        homeX: sx,
        homeY: sy,
        tx: sx,
        ty: sy,
        speed: 55 + Math.random() * 32,
        wait: Math.random() * 2.2,
        facing: Math.random() > 0.5 ? 1 : -1,
        phase: Math.random() * Math.PI * 2,
        scale: 0.9 + Math.random() * 0.14,
        ...p,
      };
      this.pickWanderTarget(v);
      this.wanderers.push(v);
    }
  }

  private drawStoneMasonry(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, bw = 28, bh = 16): void {
    c.save();
    c.strokeStyle = 'rgba(44, 34, 30, 0.34)';
    c.lineWidth = 1.2;
    for (let row = 0; row * bh < h; row++) {
      const ry = y + row * bh;
      const offset = (row % 2) * (bw * 0.5);
      for (let bx = x - offset; bx < x + w; bx += bw) {
        const rx = Math.max(x, bx);
        const rw = Math.min(x + w, bx + bw) - rx;
        const rh = Math.min(bh, y + h - ry);
        if (rw > 4 && rh > 4) {
          const shade = (row * 17 + Math.floor(bx)) % 3;
          if (shade === 0) {
            c.fillStyle = 'rgba(255, 255, 255, 0.08)';
            c.fillRect(rx, ry, rw, rh);
          } else if (shade === 1) {
            c.fillStyle = 'rgba(44, 34, 30, 0.08)';
            c.fillRect(rx, ry, rw, rh);
          }
          c.strokeRect(rx, ry, rw, rh);
        }
      }
    }
    c.restore();
  }

  private drawPineTree(c: CanvasRenderingContext2D, x: number, y: number, s = 1): void {
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    c.fillStyle = 'rgba(28, 22, 18, 0.25)';
    c.beginPath();
    c.ellipse(0, 8, 34, 12, 0, 0, Math.PI * 2);
    c.fill();

    c.fillStyle = '#5C4033';
    c.strokeStyle = '#2C221E';
    c.lineWidth = 2;
    c.fillRect(-7, -18, 14, 24);
    c.strokeRect(-7, -18, 14, 24);

    const tiers = [
      { y: -14, w: 42, h: 42, col: '#3F5A45' },
      { y: -42, w: 34, h: 38, col: '#4A6950' },
      { y: -68, w: 24, h: 34, col: '#55785B' },
    ];
    for (const t of tiers) {
      c.fillStyle = t.col;
      c.beginPath();
      c.moveTo(0, t.y - t.h);
      c.lineTo(t.w, t.y);
      c.lineTo(-t.w, t.y);
      c.closePath();
      c.fill();
      c.stroke();

      c.fillStyle = 'rgba(232, 240, 246, 0.72)';
      c.beginPath();
      c.moveTo(0, t.y - t.h);
      c.lineTo(t.w * 0.45, t.y - t.h * 0.48);
      c.lineTo(-t.w * 0.45, t.y - t.h * 0.48);
      c.closePath();
      c.fill();
    }
    c.restore();
  }

  public rebuildMapCache(): void {
    const mctx = this.mctx;
    if (this.customAssets.fullBg) {
      const img = this.customAssets.fullBg;
      const cropW = Math.round((img.naturalWidth || img.width) * 0.962);
      const cropH = Math.round((img.naturalHeight || img.height) * 0.962);
      mctx.clearRect(0, 0, WORLD_W, WORLD_H);
      mctx.drawImage(img, 0, 0, cropW, cropH, 0, 0, WORLD_W, WORLD_H);
      this.minimapBgCtx.clearRect(0, 0, this.minimapBgCache.width, this.minimapBgCache.height);
      this.minimapBgCtx.drawImage(this.mapCache, 0, 0, this.minimapBgCache.width, this.minimapBgCache.height);
      return;
    }

    if (this.customAssets.groundTile) {
      const pat = mctx.createPattern(this.customAssets.groundTile, 'repeat');
      mctx.fillStyle = pat || '#C4B69F';
      mctx.fillRect(0, 0, WORLD_W, WORLD_H);
    } else {
      const bg = mctx.createLinearGradient(0, 0, 0, WORLD_H);
      bg.addColorStop(0, '#8E9CA6');
      bg.addColorStop(0.16, '#B8C1C3');
      bg.addColorStop(0.45, '#C4B59D');
      bg.addColorStop(0.78, '#B8A68B');
      bg.addColorStop(1, '#A6957C');
      mctx.fillStyle = bg;
      mctx.fillRect(0, 0, WORLD_W, WORLD_H);
    }

    const snowPatches = [
      [240, 320, 260, 95], [980, 340, 280, 90], [2420, 310, 300, 100],
      [3060, 420, 250, 115], [280, 1650, 280, 125], [3120, 1780, 260, 115],
      [1160, 1740, 240, 85], [2240, 1790, 240, 90], [420, 740, 190, 70],
      [2860, 1120, 210, 85], [1420, 540, 180, 60],
    ];
    for (const [sx, sy, rx, ry] of snowPatches) {
      const g = mctx.createRadialGradient(sx, sy, 12, sx, sy, rx);
      g.addColorStop(0, 'rgba(236, 243, 248, 0.82)');
      g.addColorStop(0.6, 'rgba(226, 236, 244, 0.42)');
      g.addColorStop(1, 'rgba(232, 240, 246, 0)');
      mctx.fillStyle = g;
      mctx.beginPath();
      mctx.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2);
      mctx.fill();
    }

    const mossPatches = [
      [660, 740, 190, 80], [1280, 780, 170, 70], [2210, 820, 210, 85],
      [1140, 1460, 200, 90], [2260, 1420, 190, 80], [640, 1540, 180, 75],
      [1940, 620, 160, 65], [960, 1260, 175, 70],
    ];
    for (const [mx, my, rx, ry] of mossPatches) {
      const g = mctx.createRadialGradient(mx, my, 8, mx, my, rx);
      g.addColorStop(0, 'rgba(91, 122, 74, 0.36)');
      g.addColorStop(1, 'rgba(91, 122, 74, 0)');
      mctx.fillStyle = g;
      mctx.beginPath();
      mctx.ellipse(mx, my, rx, ry, 0, 0, Math.PI * 2);
      mctx.fill();
    }

    // Northern mountain range & waterfall
    mctx.save();
    mctx.fillStyle = '#97A5AE';
    mctx.beginPath();
    mctx.moveTo(0, 240);
    mctx.lineTo(420, 60);
    mctx.lineTo(780, 160);
    mctx.lineTo(1320, 35);
    mctx.lineTo(1860, 145);
    mctx.lineTo(2560, 28);
    mctx.lineTo(3040, 130);
    mctx.lineTo(WORLD_W, 55);
    mctx.lineTo(WORLD_W, 0);
    mctx.lineTo(0, 0);
    mctx.closePath();
    mctx.fill();

    mctx.fillStyle = '#6A7780';
    mctx.strokeStyle = '#2C221E';
    mctx.lineWidth = 3;
    mctx.beginPath();
    mctx.moveTo(0, 290);
    mctx.lineTo(240, 85);
    mctx.lineTo(520, 215);
    mctx.lineTo(860, 65);
    mctx.lineTo(1220, 195);
    mctx.lineTo(1560, 50);
    mctx.lineTo(1920, 175);
    mctx.lineTo(2340, 60);
    mctx.lineTo(2760, 185);
    mctx.lineTo(3120, 75);
    mctx.lineTo(WORLD_W, 250);
    mctx.lineTo(WORLD_W, 0);
    mctx.lineTo(0, 0);
    mctx.closePath();
    mctx.fill();
    mctx.stroke();

    for (const [px, py] of [[240, 85], [860, 65], [1560, 50], [2340, 60], [3120, 75]]) {
      mctx.fillStyle = 'rgba(238, 245, 250, 0.84)';
      mctx.beginPath();
      mctx.moveTo(px, py);
      mctx.lineTo(px + 98, py + 76);
      mctx.lineTo(px + 25, py + 58);
      mctx.lineTo(px - 22, py + 78);
      mctx.lineTo(px - 90, py + 70);
      mctx.closePath();
      mctx.fill();
    }

    const wf = mctx.createLinearGradient(290, 150, 290, 440);
    wf.addColorStop(0, '#E4F6FC');
    wf.addColorStop(0.6, '#8FC3D6');
    wf.addColorStop(1, '#5D93A8');
    mctx.fillStyle = wf;
    mctx.beginPath();
    mctx.moveTo(270, 155);
    mctx.quadraticCurveTo(302, 285, 285, 435);
    mctx.lineTo(332, 435);
    mctx.quadraticCurveTo(340, 278, 314, 155);
    mctx.closePath();
    mctx.fill();
    mctx.restore();

    // Flagstone roads & central plaza
    mctx.save();
    mctx.strokeStyle = '#C9BBA2';
    mctx.lineCap = 'round';
    mctx.lineWidth = 158;
    mctx.beginPath();
    mctx.moveTo(1700, 410);
    mctx.lineTo(1700, 2080);
    mctx.moveTo(590, 1170);
    mctx.lineTo(2740, 1170);
    mctx.moveTo(1700, 1140);
    mctx.lineTo(2740, 690);
    mctx.moveTo(1700, 1140);
    mctx.lineTo(2740, 1660);
    mctx.stroke();

    mctx.fillStyle = '#C6BBAE';
    mctx.strokeStyle = '#6B5F53';
    mctx.lineWidth = 4;
    mctx.beginPath();
    mctx.ellipse(1700, 1150, 410, 265, 0, 0, Math.PI * 2);
    mctx.fill();
    mctx.stroke();

    mctx.strokeStyle = 'rgba(44, 34, 30, 0.3)';
    mctx.lineWidth = 1.4;
    for (let r = 68; r <= 375; r += 42) {
      const steps = Math.floor(r * 0.17);
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * Math.PI * 2 + (r % 3) * 0.08;
        const px = 1700 + Math.cos(a) * r;
        const py = 1150 + Math.sin(a) * r * 0.64;
        const shade = (i * 7 + r) % 4;
        mctx.fillStyle =
          shade === 0 ? 'rgba(248, 243, 232, 0.24)' :
          shade === 1 ? 'rgba(130, 122, 112, 0.18)' :
          shade === 2 ? 'rgba(91, 122, 74, 0.14)' : 'rgba(210, 198, 180, 0.16)';
        rr(mctx, px - 17, py - 11, 34, 21, 5);
        mctx.fill();
        mctx.stroke();
      }
    }
    mctx.restore();

    // Hardburg Keep
    if (!this.customAssets.keep) {
      mctx.save();
      mctx.fillStyle = '#8F9590';
      mctx.strokeStyle = '#2C221E';
      mctx.lineWidth = 3;
      mctx.fillRect(1575, 22, 250, 150);
      this.drawStoneMasonry(mctx, 1575, 22, 250, 150, 28, 16);
      mctx.strokeRect(1575, 22, 250, 150);

      mctx.fillStyle = '#A1A69F';
      rr(mctx, 1485, 130, 430, 240, 6);
      mctx.fill();
      this.drawStoneMasonry(mctx, 1485, 130, 430, 240, 32, 18);
      mctx.strokeRect(1485, 130, 430, 240);

      for (const tx of [1465, 1845]) {
        mctx.fillStyle = '#909690';
        mctx.fillRect(tx, 95, 90, 285);
        this.drawStoneMasonry(mctx, tx, 95, 90, 285, 24, 16);
        mctx.strokeRect(tx, 95, 90, 285);
        for (let cx = tx; cx < tx + 85; cx += 28) {
          mctx.fillStyle = '#B2B7B0';
          mctx.fillRect(cx, 78, 20, 18);
          mctx.strokeRect(cx, 78, 20, 18);
        }
      }

      mctx.fillStyle = '#5C3D28';
      mctx.beginPath();
      mctx.arc(1700, 300, 44, Math.PI, 0);
      mctx.lineTo(1744, 370);
      mctx.lineTo(1656, 370);
      mctx.closePath();
      mctx.fill();
      mctx.stroke();

      mctx.fillStyle = '#BDB8AC';
      for (let s = 0; s < 6; s++) {
        mctx.fillRect(1646 - s * 4, 370 + s * 10, 108 + s * 8, 10);
        mctx.strokeRect(1646 - s * 4, 370 + s * 10, 108 + s * 8, 10);
      }

      for (const bx of [1585, 1815]) {
        mctx.fillStyle = '#475569';
        mctx.beginPath();
        mctx.moveTo(bx - 20, 175);
        mctx.lineTo(bx + 20, 175);
        mctx.lineTo(bx + 20, 242);
        mctx.lineTo(bx, 262);
        mctx.lineTo(bx - 20, 242);
        mctx.closePath();
        mctx.fill();
        mctx.stroke();
        mctx.fillStyle = '#E6B84C';
        mctx.beginPath();
        mctx.moveTo(bx - 11, 226);
        mctx.lineTo(bx - 4, 206);
        mctx.lineTo(bx + 1, 215);
        mctx.lineTo(bx + 6, 201);
        mctx.lineTo(bx + 12, 226);
        mctx.closePath();
        mctx.fill();
      }
      mctx.restore();
    }

    // Forge
    if (!this.customAssets.forge) {
      mctx.save();
      mctx.fillStyle = 'rgba(28, 22, 18, 0.28)';
      mctx.beginPath();
      mctx.ellipse(575, 1155, 220, 44, 0, 0, Math.PI * 2);
      mctx.fill();

      mctx.fillStyle = '#808582';
      mctx.strokeStyle = '#2C221E';
      mctx.lineWidth = 3;
      mctx.fillRect(425, 900, 78, 240);
      this.drawStoneMasonry(mctx, 425, 900, 78, 240, 22, 14);
      mctx.strokeRect(425, 900, 78, 240);

      const fireGrad = mctx.createRadialGradient(464, 1122, 4, 464, 1122, 32);
      fireGrad.addColorStop(0, '#FFFBEB');
      fireGrad.addColorStop(0.5, '#FFB02E');
      fireGrad.addColorStop(1, '#D9480F');
      mctx.fillStyle = fireGrad;
      mctx.beginPath();
      mctx.arc(464, 1110, 27, Math.PI, 0);
      mctx.lineTo(491, 1140);
      mctx.lineTo(437, 1140);
      mctx.closePath();
      mctx.fill();
      mctx.stroke();

      mctx.fillStyle = '#6B482E';
      mctx.beginPath();
      mctx.moveTo(375, 1018);
      mctx.lineTo(765, 992);
      mctx.lineTo(788, 1068);
      mctx.lineTo(356, 1078);
      mctx.closePath();
      mctx.fill();
      mctx.stroke();

      mctx.fillStyle = '#374151';
      rr(mctx, 558, 1118, 46, 26, 4);
      mctx.fill();
      mctx.stroke();
      mctx.restore();
    }

    // Inn
    if (!this.customAssets.inn) {
      mctx.save();
      mctx.fillStyle = 'rgba(28, 22, 18, 0.28)';
      mctx.beginPath();
      mctx.ellipse(2750, 665, 228, 46, 0, 0, Math.PI * 2);
      mctx.fill();

      mctx.fillStyle = '#8F938D';
      mctx.strokeStyle = '#2C221E';
      mctx.lineWidth = 3;
      mctx.fillRect(2560, 600, 380, 60);
      this.drawStoneMasonry(mctx, 2560, 600, 380, 60, 26, 15);
      mctx.strokeRect(2560, 600, 380, 60);

      mctx.fillStyle = '#F2E7CE';
      mctx.fillRect(2555, 515, 390, 88);
      mctx.strokeRect(2555, 515, 390, 88);

      mctx.fillStyle = '#55656E';
      mctx.beginPath();
      mctx.moveTo(2525, 532);
      mctx.lineTo(2750, 412);
      mctx.lineTo(2975, 532);
      mctx.closePath();
      mctx.fill();
      mctx.stroke();

      mctx.fillStyle = '#F7BE48';
      for (const wx of [2602, 2672, 2816, 2882]) {
        mctx.fillRect(wx, 540, 38, 42);
        mctx.strokeRect(wx, 540, 38, 42);
      }
      mctx.fillStyle = '#6B4423';
      rr(mctx, 2728, 592, 46, 68, 6);
      mctx.fill();
      mctx.stroke();
      mctx.restore();
    }

    // Potion Shop
    if (!this.customAssets.potion) {
      mctx.save();
      mctx.fillStyle = 'rgba(28, 22, 18, 0.28)';
      mctx.beginPath();
      mctx.ellipse(2745, 1645, 206, 42, 0, 0, Math.PI * 2);
      mctx.fill();

      mctx.fillStyle = '#EDE3CC';
      mctx.strokeStyle = '#2C221E';
      mctx.lineWidth = 3;
      mctx.fillRect(2575, 1515, 340, 125);
      mctx.strokeRect(2575, 1515, 340, 125);

      mctx.fillStyle = '#536863';
      mctx.beginPath();
      mctx.moveTo(2545, 1530);
      mctx.lineTo(2745, 1416);
      mctx.lineTo(2945, 1530);
      mctx.closePath();
      mctx.fill();
      mctx.stroke();

      ['#EF4444', '#3B82F6', '#22C55E', '#A855F7'].forEach((col, idx) => {
        mctx.fillStyle = col;
        mctx.beginPath();
        mctx.arc(2626 + idx * 27, 1612, 8.5, 0, Math.PI * 2);
        mctx.fill();
        mctx.stroke();
      });
      mctx.restore();
    }

    // Southern Outer Wall & Gate (visually strengthens with wallLv!)
    mctx.save();
    mctx.fillStyle = this.wallLv >= 3 ? '#7B848C' : '#979B94';
    mctx.strokeStyle = '#2C221E';
    mctx.lineWidth = 3;
    mctx.fillRect(0, 1985, 1585, 135);
    this.drawStoneMasonry(mctx, 0, 1985, 1585, 135, 32, 18);
    mctx.strokeRect(0, 1985, 1585, 135);

    mctx.fillRect(1815, 1985, WORLD_W - 1815, 135);
    this.drawStoneMasonry(mctx, 1815, 1985, WORLD_W - 1815, 135, 32, 18);
    mctx.strokeRect(1815, 1985, WORLD_W - 1815, 135);

    if (!this.customAssets.gate) {
      for (const tx of [1492, 1816]) {
        mctx.fillStyle = this.wallLv >= 2 ? '#7E878E' : '#8D928D';
        rr(mctx, tx, 1922, 92, 188, 4);
        mctx.fill();
        this.drawStoneMasonry(mctx, tx, 1922, 92, 188, 24, 15);
        mctx.strokeRect(tx, 1922, 92, 188);
        for (let cx = tx; cx < tx + 84; cx += 28) {
          mctx.fillStyle = '#B2B6AF';
          mctx.fillRect(cx, 1906, 20, 16);
          mctx.strokeRect(cx, 1906, 20, 16);
        }
        // Hardburg gold banners appear on Gate Towers at wallLv >= 2
        if (this.wallLv >= 2) {
          mctx.fillStyle = '#334155';
          mctx.fillRect(tx + 30, 1955, 32, 62);
          mctx.strokeRect(tx + 30, 1955, 32, 62);
          mctx.fillStyle = '#E6B84C';
          mctx.beginPath();
          mctx.moveTo(tx + 36, 1995);
          mctx.lineTo(tx + 46, 1972);
          mctx.lineTo(tx + 56, 1995);
          mctx.closePath();
          mctx.fill();
        }
      }
      mctx.fillStyle = '#4A3324';
      mctx.beginPath();
      mctx.arc(1700, 2045, 80, Math.PI, 0);
      mctx.lineTo(1780, 2110);
      mctx.lineTo(1620, 2110);
      mctx.closePath();
      mctx.fill();
      mctx.stroke();
    }
    mctx.restore();

    for (const t of this.trees) {
      this.drawPineTree(mctx, t.x, t.y, t.s);
    }

    const paperPat = mctx.createPattern(this.paperCanvas, 'repeat');
    if (paperPat) {
      mctx.fillStyle = paperPat;
      mctx.fillRect(0, 0, WORLD_W, WORLD_H);
    }

    this.minimapBgCtx.clearRect(0, 0, this.minimapBgCache.width, this.minimapBgCache.height);
    this.minimapBgCtx.drawImage(
      this.mapCache,
      0,
      0,
      this.minimapBgCache.width,
      this.minimapBgCache.height
    );
  }

  private getZoneName(x: number, y: number): string {
    if (this.customAssets.fullBg) {
      if (y < 1120 && x > 1300 && x < 2050) return '하드버그 영주성 앞 계단';
      if (x < 1150 && y > 960 && y < 1460) return '서쪽 대장간 지구';
      if (x > 2180 && y < 1300) return '잿빛 화로 여관';
      if (x > 2280 && y > 1480) return '북부 물약 상점';
      if (y > 1620 && x < 1620) return '남쪽 성문 수비대';
      return '그레이 쉘 중앙 광장';
    }
    if (y < 600 && x > 1250 && x < 2150) return '하드버그 영주성';
    if (x < 1050 && y > 820 && y < 1500) return '서쪽 대장간 지구';
    if (x > 2250 && y < 1050) return '잿빛 화로 여관';
    if (x > 2250 && y > 1300) return '북부 물약 상점';
    if (y > 1750 && x > 1300 && x < 2100) return '남쪽 성문 수비대';
    return '그레이 쉘 중앙 광장';
  }

  private update(dt: number): void {
    this.globalTime += dt;
    this.minimapAccum += dt;

    if (this.clickRing) {
      this.clickRing.life -= dt;
      if (this.clickRing.life <= 0) this.clickRing = null;
    }

    if (this.tourMode) {
      if (this.customAssets.fullBg) {
        // Showcase the illustrated Hardburg Keep, Inn, and central cobblestone plaza
        this.cam.x = 1880 + Math.sin(this.globalTime * 0.16) * 210;
        this.cam.y = 1040 + Math.cos(this.globalTime * 0.12) * 145;
      } else {
        this.cam.x = 1520 + Math.sin(this.globalTime * 0.2) * 180;
        this.cam.y = 465 + Math.cos(this.globalTime * 0.15) * 95;
      }
    } else {
      this.player.vx = 0;
      this.player.vy = 0;

      if (!this.inputLocked) {
        let ix = 0;
        let iy = 0;
        if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iy -= 1;
        if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iy += 1;
        if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
        if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;

        const running = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
        const spd = this.player.speed * (running ? this.player.runMult : 1);

        if (ix !== 0 || iy !== 0) {
          this.player.target = null;
          const len = Math.hypot(ix, iy);
          this.player.vx = (ix / len) * spd;
          this.player.vy = (iy / len) * spd;
        } else if (this.player.target) {
          const dx = this.player.target.x - this.player.x;
          const dy = this.player.target.y - this.player.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 14) {
            const autoNpc = this.player.target.npc;
            this.player.target = null;
            if (autoNpc) this.callbacks.onInteractNpc(autoNpc);
          } else {
            this.player.vx = (dx / dist) * spd;
            this.player.vy = (dy / dist) * spd;
          }
        }

        if (this.player.vx !== 0 || this.player.vy !== 0) {
          const nx = this.player.x + this.player.vx * dt;
          const ny = this.player.y + this.player.vy * dt;
          if (!this.isBlocked(nx, this.player.y)) this.player.x = nx;
          if (!this.isBlocked(this.player.x, ny)) this.player.y = ny;
          if (Math.abs(this.player.vx) > 4) this.player.facing = this.player.vx > 0 ? 1 : -1;
          this.player.walkPhase += Math.hypot(this.player.vx, this.player.vy) * dt * 0.04;
        }
      }

      const halfW = this.viewW / 2;
      const halfH = this.viewH / 2;
      const targetCamX = Math.max(halfW, Math.min(WORLD_W - halfW, this.player.x));
      const targetCamY = Math.max(halfH, Math.min(WORLD_H - halfH, this.player.y));
      this.cam.x += (targetCamX - this.cam.x) * Math.min(1, dt * 7);
      this.cam.y += (targetCamY - this.cam.y) * Math.min(1, dt * 7);

      let nearest: TownNpcDef | null = null;
      let minDist = 122;
      for (const npc of this.npcs) {
        const d = Math.hypot(this.player.x - npc.x, this.player.y - npc.y);
        if (d < minDist) {
          minDist = d;
          nearest = npc;
        }
      }
      if ((nearest?.id ?? null) !== (this.nearbyNpc?.id ?? null)) {
        this.nearbyNpc = nearest;
        this.callbacks.onNearbyNpcChange(nearest);
      }

      const z = this.getZoneName(this.player.x, this.player.y);
      if (z !== this.lastZone) {
        this.lastZone = z;
        this.callbacks.onZoneChange(z);
      }
    }

    for (const v of this.wanderers) {
      if (v.wait > 0) {
        v.wait -= dt;
        if (v.wait <= 0) this.pickWanderTarget(v);
      } else {
        const dx = v.tx - v.x;
        const dy = v.ty - v.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 10) {
          v.wait = 1.6 + Math.random() * 2.6;
        } else {
          const step = v.speed * dt;
          const nx = v.x + (dx / dist) * step;
          const ny = v.y + (dy / dist) * step;
          if (!this.isBlocked(nx, ny, 16)) {
            v.x = nx;
            v.y = ny;
            v.facing = dx >= 0 ? 1 : -1;
            v.phase += step * 0.14;
          } else {
            v.wait = 0.8;
          }
        }
      }
    }

    const windMult = this.lightingMode === 'night' ? 2.1 : 1;
    for (const m of this.snowMotes) {
      m.x += m.vx * windMult * dt;
      m.y += m.vy * windMult * dt;
      if (m.x < 0) m.x += WORLD_W;
      if (m.y > WORLD_H) m.y -= WORLD_H;
    }

    for (const sm of this.smokeMotes) {
      sm.t = (sm.t + dt * 0.28) % 1;
    }
  }

  private drawCentralWell(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    ctx.translate(1700, 1125);
    ctx.fillStyle = 'rgba(28, 22, 18, 0.3)';
    ctx.beginPath();
    ctx.ellipse(0, 14, 52, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#9EA29C';
    ctx.strokeStyle = '#2C221E';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(0, 8, 40, 18, 0, 0, Math.PI);
    ctx.lineTo(-40, -14);
    ctx.ellipse(0, -14, 40, 16, 0, Math.PI, 0, true);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#3B6E8C';
    ctx.beginPath();
    ctx.ellipse(0, -14, 30, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#6B4423';
    ctx.fillRect(-34, -68, 8, 56);
    ctx.fillRect(26, -68, 8, 56);
    ctx.strokeRect(-34, -68, 8, 56);
    ctx.strokeRect(26, -68, 8, 56);
    ctx.fillStyle = '#7C5438';
    ctx.beginPath();
    ctx.moveTo(-48, -62);
    ctx.lineTo(0, -90);
    ctx.lineTo(48, -62);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawGaron(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    const moving = Math.hypot(this.player.vx, this.player.vy) > 8;
    const bob = moving ? Math.abs(Math.sin(this.player.walkPhase)) * -5.5 : Math.sin(this.globalTime * 2.8) * 1.4;
    const legSwing = moving ? Math.sin(this.player.walkPhase) * 7 : 0;

    ctx.translate(this.player.x, this.player.y);
    ctx.fillStyle = 'rgba(24, 18, 15, 0.38)';
    ctx.beginPath();
    ctx.ellipse(0, 8, 24, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    if (this.customAssets.garon) {
      ctx.scale(this.player.facing, 1);
      ctx.translate(0, bob);
      const img = this.customAssets.garon;
      const targetH = 104;
      const targetW = (img.width / Math.max(1, img.height)) * targetH;
      ctx.drawImage(img, -targetW / 2, -targetH + 10, targetW, targetH);
      ctx.restore();
      return;
    }

    ctx.scale(this.player.facing, 1);
    ctx.translate(0, bob);
    ctx.strokeStyle = '#2C221E';
    ctx.lineWidth = 2.2;

    ctx.fillStyle = '#3B4249';
    ctx.beginPath();
    ctx.moveTo(-8, -46);
    ctx.quadraticCurveTo(-28, -20, -24, 4);
    ctx.lineTo(-6, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#4A5568';
    rr(ctx, -10 + legSwing * 0.4, -14, 8, 20, 3);
    ctx.fill();
    ctx.stroke();
    rr(ctx, 2 - legSwing * 0.4, -14, 8, 20, 3);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#6B4423';
    ctx.fillRect(-19, -34, 4, 22);
    ctx.fillStyle = '#64748B';
    ctx.beginPath();
    ctx.arc(-17, -11, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#52606D';
    rr(ctx, -14, -48, 28, 36, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#8C5E3C';
    ctx.fillRect(-13, -24, 26, 6);

    ctx.fillStyle = '#F3D4B0';
    ctx.beginPath();
    ctx.arc(0, -60, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#2C221E';
    ctx.beginPath();
    ctx.arc(-1, -63, 11, Math.PI * 0.9, Math.PI * 2.1);
    ctx.fill();

    // Giant Iron Mountain Shield
    ctx.fillStyle = '#5A6675';
    ctx.beginPath();
    ctx.moveTo(6, -46);
    ctx.lineTo(25, -40);
    ctx.lineTo(25, -1);
    ctx.lineTo(15, 8);
    ctx.lineTo(6, -1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#E6B84C';
    ctx.beginPath();
    ctx.moveTo(10, -16);
    ctx.lineTo(15.5, -29);
    ctx.lineTo(21, -16);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawNpc(ctx: CanvasRenderingContext2D, npc: TownNpcDef): void {
    const isPaintedArtNpc = Boolean(this.customAssets.fullBg && !npc.isAlly);

    if (isPaintedArtNpc) {
      if (!this.tourMode) {
        const isNearby = this.nearbyNpc?.id === npc.id;
        const pulse = Math.sin(this.globalTime * 4.5 + npc.x) * 2.5;
        ctx.save();
        ctx.translate(npc.x, npc.y);
        ctx.strokeStyle = isNearby ? '#FDE047' : 'rgba(230, 184, 76, 0.72)';
        ctx.lineWidth = isNearby ? 3 : 2;
        ctx.beginPath();
        ctx.ellipse(0, 6, (isNearby ? 34 : 26) + pulse, isNearby ? 13 : 10, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = isNearby ? 'rgba(253, 224, 71, 0.22)' : 'rgba(230, 184, 76, 0.12)';
        ctx.fill();
        ctx.restore();

        ctx.save();
        ctx.font = '700 12px "Noto Serif KR", serif';
        ctx.textAlign = 'center';
        const label = npc.id === 'edan' ? `${npc.name} · 출정` : npc.name;
        const tw = ctx.measureText(label).width + 18;
        ctx.fillStyle = npc.id === 'edan' ? 'rgba(127, 29, 29, 0.9)' : 'rgba(28, 22, 18, 0.86)';
        rr(ctx, npc.x - tw / 2, npc.y - 54, tw, 22, 6);
        ctx.fill();
        ctx.strokeStyle = isNearby ? '#FDE047' : 'rgba(230, 184, 76, 0.65)';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.fillStyle = npc.id === 'edan' ? '#FEF2F2' : '#FDE68A';
        ctx.fillText(label, npc.x, npc.y - 39);
        ctx.restore();
      }
      return;
    }

    ctx.save();
    const bob = Math.sin(this.globalTime * 2.4 + npc.x) * 1.4;
    ctx.translate(npc.x, npc.y);

    ctx.fillStyle = 'rgba(24, 18, 15, 0.34)';
    ctx.beginPath();
    ctx.ellipse(0, 7, 19, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    if (!this.tourMode && this.nearbyNpc?.id === npc.id) {
      ctx.strokeStyle = '#E6B84C';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(0, 7, 26 + Math.sin(this.globalTime * 6) * 2, 10, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.translate(0, bob);
    ctx.strokeStyle = '#2C221E';
    ctx.lineWidth = 2;

    ctx.fillStyle = npc.robe;
    rr(ctx, -12, -44, 24, 44, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = npc.trim;
    ctx.fillRect(-11, -24, 22, 5);

    ctx.fillStyle = '#F3D4B0';
    ctx.beginPath();
    ctx.arc(0, -54, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = npc.hair;
    ctx.beginPath();
    ctx.arc(0, -57, 10, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (!this.tourMode) {
      ctx.save();
      ctx.font = '700 12px "Noto Serif KR", serif';
      ctx.textAlign = 'center';
      const label = npc.id === 'edan' ? `${npc.name} · 출정` : npc.name;
      const tw = ctx.measureText(label).width + 16;
      ctx.fillStyle = npc.isAlly ? 'rgba(42, 30, 22, 0.86)' : 'rgba(28, 22, 18, 0.82)';
      rr(ctx, npc.x - tw / 2, npc.y - 84, tw, 20, 5);
      ctx.fill();
      ctx.strokeStyle =
        this.nearbyNpc?.id === npc.id
          ? '#E6B84C'
          : npc.isAlly
            ? HERO_TEMPLATES[npc.id as HeroId]?.accentColor ?? '#E6B84C'
            : 'rgba(245, 236, 215, 0.35)';
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.fillStyle = npc.id === 'edan' ? '#FDE68A' : '#F5ECD7';
      ctx.fillText(label, npc.x, npc.y - 70);
      ctx.restore();
    }
  }

  private drawVillager(ctx: CanvasRenderingContext2D, v: Villager): void {
    ctx.save();
    const moving = v.wait <= 0;
    const bob = moving ? Math.abs(Math.sin(v.phase)) * -3.2 : 0;
    ctx.translate(v.x, v.y);
    ctx.scale(v.scale, v.scale);

    ctx.fillStyle = 'rgba(24, 18, 15, 0.28)';
    ctx.beginPath();
    ctx.ellipse(0, 6, 14, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.scale(v.facing, 1);
    ctx.translate(0, bob);
    ctx.strokeStyle = '#2C221E';
    ctx.lineWidth = 1.8;

    ctx.fillStyle = v.pants;
    ctx.fillRect(-6, -12, 5, 14);
    ctx.fillRect(1, -12, 5, 14);

    ctx.fillStyle = v.coat;
    rr(ctx, -10, -36, 20, 26, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#F3D4B0';
    ctx.beginPath();
    ctx.arc(0, -45, 8.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = v.hair;
    ctx.beginPath();
    ctx.arc(0, -47, 8.5, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private renderURPLighting(ox: number, oy: number): void {
    if (this.lightingMode === 'day') return;
    const lw = Math.max(1, Math.round(this.viewW * 0.5));
    const lh = Math.max(1, Math.round(this.viewH * 0.5));
    if (this.lightCanvas.width !== lw || this.lightCanvas.height !== lh) {
      this.lightCanvas.width = lw;
      this.lightCanvas.height = lh;
    }

    const lctx = this.lctx;
    lctx.save();
    lctx.globalCompositeOperation = 'source-over';
    lctx.clearRect(0, 0, lw, lh);
    lctx.fillStyle =
      this.lightingMode === 'night' ? 'rgba(18, 28, 46, 0.7)' : 'rgba(84, 42, 24, 0.34)';
    lctx.fillRect(0, 0, lw, lh);

    lctx.globalCompositeOperation = 'destination-out';
    const punchLight = (wx: number, wy: number, radius: number, strength = 1) => {
      const sx = (wx + ox) * 0.5;
      const sy = (wy + oy) * 0.5;
      const sr = radius * 0.5;
      if (sx < -sr || sx > lw + sr || sy < -sr || sy > lh + sr) return;
      const g = lctx.createRadialGradient(sx, sy, sr * 0.08, sx, sy, sr);
      g.addColorStop(0, `rgba(0,0,0,${strength})`);
      g.addColorStop(0.55, `rgba(0,0,0,${strength * 0.55})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.beginPath();
      lctx.arc(sx, sy, sr, 0, Math.PI * 2);
      lctx.fill();
    };

    for (const t of this.torches) {
      const flick = 0.92 + Math.sin(this.globalTime * 8.5 + t.x) * 0.08;
      punchLight(t.x, t.y, 240 * flick, 0.95);
    }
    punchLight(2750, 565, 220, 0.75);
    if (!this.tourMode) punchLight(this.player.x, this.player.y - 25, 195, 0.8);
    lctx.restore();

    this.ctx.save();
    this.ctx.drawImage(this.lightCanvas, 0, 0, this.viewW, this.viewH);
    this.ctx.globalCompositeOperation = 'screen';
    for (const t of this.torches) {
      const sx = t.x + ox;
      const sy = t.y + oy;
      if (sx < -180 || sx > this.viewW + 180 || sy < -180 || sy > this.viewH + 180) continue;
      const r = 155 * (0.9 + Math.sin(this.globalTime * 9 + t.x) * 0.1);
      const warm = this.ctx.createRadialGradient(sx, sy, 6, sx, sy, r);
      warm.addColorStop(0, this.lightingMode === 'night' ? 'rgba(255, 196, 86, 0.42)' : 'rgba(255, 178, 72, 0.25)');
      warm.addColorStop(1, 'rgba(255, 140, 40, 0)');
      this.ctx.fillStyle = warm;
      this.ctx.beginPath();
      this.ctx.arc(sx, sy, r, 0, Math.PI * 2);
      this.ctx.fill();
    }
    this.ctx.restore();
  }

  private renderMinimap(): void {
    if (!this.miniCanvas || !this.miniCtx || this.tourMode) return;
    if (this.minimapAccum < 0.1) return;
    this.minimapAccum = 0;

    const mw = this.miniW;
    const mh = this.miniH;
    const dpr = Math.min(2, window.devicePixelRatio || 1);

    const mctx = this.miniCtx;
    mctx.save();
    mctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    mctx.clearRect(0, 0, mw, mh);

    const sx = mw / WORLD_W;
    const sy = mh / WORLD_H;

    mctx.globalAlpha = 0.88;
    mctx.drawImage(this.minimapBgCache, 0, 0, mw, mh);
    mctx.globalAlpha = 1;

    if (this.player.target) {
      mctx.strokeStyle = '#FDE68A';
      mctx.lineWidth = 1.4;
      mctx.setLineDash([3, 3]);
      mctx.beginPath();
      mctx.moveTo(this.player.x * sx, this.player.y * sy);
      mctx.lineTo(this.player.target.x * sx, this.player.target.y * sy);
      mctx.stroke();
      mctx.setLineDash([]);
    }

    mctx.font = this.minimapExpanded ? '700 11px "Noto Serif KR", serif' : '700 9.5px "Noto Serif KR", serif';
    mctx.textAlign = 'center';
    for (const b of this.buildingAnchors) {
      const bx = b.x * sx;
      const by = Math.max(14, Math.min(mh - 10, b.y * sy));
      const tw = mctx.measureText(b.shortLabel).width + 10;
      mctx.fillStyle = b.id === 'gate' ? 'rgba(127, 29, 29, 0.88)' : 'rgba(28, 22, 18, 0.82)';
      rr(mctx, bx - tw / 2, by - 9, tw, 15, 4);
      mctx.fill();
      mctx.strokeStyle = 'rgba(230, 184, 76, 0.8)';
      mctx.lineWidth = 1;
      mctx.stroke();
      mctx.fillStyle = '#FDE68A';
      mctx.fillText(b.shortLabel, bx, by + 2);
    }

    mctx.strokeStyle = 'rgba(253, 230, 138, 0.85)';
    mctx.lineWidth = 1.2;
    mctx.strokeRect((this.cam.x - this.viewW / 2) * sx, (this.cam.y - this.viewH / 2) * sy, this.viewW * sx, this.viewH * sy);

    mctx.fillStyle = '#EF4444';
    mctx.strokeStyle = '#FFFBEB';
    mctx.lineWidth = 1.8;
    mctx.beginPath();
    mctx.arc(this.player.x * sx, this.player.y * sy, 4, 0, Math.PI * 2);
    mctx.fill();
    mctx.stroke();
    mctx.restore();
  }

  private render(): void {
    const ctx = this.ctx;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, this.viewW, this.viewH);

    const ox = Math.round(this.viewW / 2 - this.cam.x);
    const oy = Math.round(this.viewH / 2 - this.cam.y);
    ctx.translate(ox, oy);

    // Blit only the visible viewport region of the 3400x2200 map cache for crisp 60fps performance
    const srcX = Math.max(0, Math.floor(this.cam.x - this.viewW / 2 - 4));
    const srcY = Math.max(0, Math.floor(this.cam.y - this.viewH / 2 - 4));
    const srcW = Math.min(WORLD_W - srcX, Math.ceil(this.viewW + 8));
    const srcH = Math.min(WORLD_H - srcY, Math.ceil(this.viewH + 8));
    if (srcW > 0 && srcH > 0) {
      ctx.drawImage(this.mapCache, srcX, srcY, srcW, srcH, srcX, srcY, srcW, srcH);
    }

    if (this.clickRing) {
      const alpha = Math.max(0, this.clickRing.life / 0.55);
      ctx.strokeStyle = `rgba(230, 184, 76, ${alpha})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(
        this.clickRing.x,
        this.clickRing.y,
        18 + (1 - alpha) * 18,
        8 + (1 - alpha) * 8,
        0,
        0,
        Math.PI * 2
      );
      ctx.stroke();
    }

    const drawList: { y: number; draw: () => void }[] = [
      { y: this.player.y, draw: () => this.drawGaron(ctx) },
    ];
    if (!this.customAssets.fullBg) {
      drawList.push({ y: 1125, draw: () => this.drawCentralWell(ctx) });
      for (const b of this.buildingAnchors) {
        const img = this.customAssets[b.id];
        if (img) {
          drawList.push({
            y: b.y,
            draw: () => {
              ctx.save();
              ctx.fillStyle = 'rgba(24, 20, 18, 0.28)';
              ctx.beginPath();
              ctx.ellipse(b.x, b.y + 4, b.w * 0.44, 34, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.drawImage(img, b.x - b.w / 2, b.y - b.h * b.pivotY, b.w, b.h);
              ctx.restore();
            },
          });
        }
      }
    }
    for (const v of this.wanderers) {
      drawList.push({ y: v.y, draw: () => this.drawVillager(ctx, v) });
    }
    for (const npc of this.npcs) {
      drawList.push({ y: npc.y, draw: () => this.drawNpc(ctx, npc) });
    }
    drawList.sort((a, b) => a.y - b.y);
    for (const item of drawList) item.draw();

    // Chimney smoke & torch glows
    const chimneyX = this.customAssets.fullBg ? 548 : 464;
    const chimneyY = this.customAssets.fullBg ? 708 : 895;
    for (const sm of this.smokeMotes) {
      const sx = chimneyX + sm.t * 95 + Math.sin(this.globalTime * 1.8 + sm.t * 6) * 14 + sm.drift;
      const sy = chimneyY - sm.t * 175;
      const sr = 12 + sm.t * 34;
      const alpha = Math.sin(sm.t * Math.PI) * 0.3;
      ctx.fillStyle = `rgba(232, 236, 240, ${alpha})`;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const t of this.torches) {
      const flick = Math.sin(this.globalTime * 11 + t.x) * 3;
      const g = ctx.createRadialGradient(t.x, t.y, 2, t.x, t.y, 44 + flick);
      g.addColorStop(0, 'rgba(255, 224, 130, 0.85)');
      g.addColorStop(0.4, 'rgba(255, 145, 45, 0.35)');
      g.addColorStop(1, 'rgba(255, 120, 30, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(t.x, t.y, 44 + flick, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = this.lightingMode === 'night' ? 'rgba(235, 245, 255, 0.85)' : 'rgba(245, 248, 250, 0.56)';
    for (const m of this.snowMotes) {
      if (
        m.x >= this.cam.x - this.viewW / 2 - 20 &&
        m.x <= this.cam.x + this.viewW / 2 + 20 &&
        m.y >= this.cam.y - this.viewH / 2 - 20 &&
        m.y <= this.cam.y + this.viewH / 2 + 20
      ) {
        ctx.beginPath();
        ctx.arc(m.x, m.y, this.lightingMode === 'night' ? m.r * 1.35 : m.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.renderURPLighting(ox, oy);
    ctx.restore();

    this.renderMinimap();
  }
}
