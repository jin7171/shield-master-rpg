import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  HD2D_ARTWORK,
  HD2D_SHEETS,
  loadImageElement,
  type ActionSheetHeroId,
  type UniqueVillagerId,
} from './artwork';
import {
  advanceActorAnim,
  createActorAnimState,
  resolveCircleAndBoxCollision,
  resolveFixedNpcLook,
  resolveVillagerSteering,
  type ActorAnimState,
} from './hd2dAnimator';
import {
  createCutoutTexture,
  createNameplateTexture,
  createWatercolorSurfaceBundle,
  heroFramesToStripCutout,
  loadHeroActionSheet,
  loadShopNpcTurnarounds,
  loadUniqueVillagerDirectionalSheet,
  sliceHorizontalStripIntoFrames,
  type FixedNpcTurnaroundSet,
  type StripCutoutResult,
  type WatercolorSurfaceBundle,
} from './hd2dTextures';
import type { CustomAssets, HeroId, LightingMode } from './types';

export interface TownNpcDef {
  id: string;
  name: string;
  role: string;
  x: number;
  z: number;
  desc: string;
  isAlly?: boolean;
  actionHeroId?: ActionSheetHeroId;
  spriteKey: 'hans' | 'barat' | 'martha' | 'ella' | 'edan' | 'villager';
  tint?: [number, number, number];
}

export interface BuildingAnchor {
  id: 'keep' | 'forge' | 'inn' | 'potion' | 'gate';
  name: string;
  x: number;
  z: number;
  meetX: number;
  meetZ: number;
  npcId: string;
}

export interface TownCallbacks {
  onZoneChange: (zoneName: string) => void;
  onNearbyNpcChange: (npc: TownNpcDef | null) => void;
  onInteractNpc: (npc: TownNpcDef) => void;
  onToast: (msg: string) => void;
}

export const WORLD_MIN_X = -22.5;
export const WORLD_MAX_X = 22.5;
export const WORLD_MIN_Z = -12.5;
export const WORLD_MAX_Z = 14.5;

const CHAR_HEIGHT = 2.55; // Exact same 3D world height for Garon & every NPC

export const BUILDING_ANCHORS: BuildingAnchor[] = [
  { id: 'keep', name: '하드버그 영주성', x: 0, z: -13.5, meetX: 0.6, meetZ: -8.6, npcId: 'hans' },
  { id: 'forge', name: '바랏의 대장간', x: -15.0, z: -2.0, meetX: -9.8, meetZ: 0.8, npcId: 'barat' },
  { id: 'inn', name: '회색 화로 여관', x: 14.6, z: -6.2, meetX: 9.6, meetZ: -3.4, npcId: 'martha' },
  { id: 'potion', name: '엘라의 물약 상점', x: 14.8, z: 6.4, meetX: 9.6, meetZ: 8.6, npcId: 'ella' },
  { id: 'gate', name: '남쪽 성문 출정', x: 0, z: 16.5, meetX: 0.4, meetZ: 12.6, npcId: 'edan' },
];

export const BASE_NPCS: TownNpcDef[] = [
  {
    id: 'hans',
    name: '집사 한스',
    role: '영주성 내정',
    x: 2.3,
    z: -9.4,
    desc: '“도련님, 그레이 쉘의 방벽 보수와 겨울 식량 비축을 결정해 주십시오. 튼튼한 성벽과 든든한 보급이 곧 전장의 방패가 됩니다.”',
    spriteKey: 'hans',
  },
  {
    id: 'barat',
    name: '대장장이 바랏',
    role: '방패·철퇴 강화',
    x: -11.0,
    z: 0.4,
    desc: '“흐하하! 심연 철광과 금화만 가져오게. 도련님의 철산 방패를 오크 공성추도 튕겨낼 강철로 두드려 주지!”',
    spriteKey: 'barat',
  },
  {
    id: 'martha',
    name: '여관주인 마르타',
    role: '휴식 · 회복',
    x: 10.6,
    z: -3.6,
    desc: '“추운 북부 바람에 고생이 많으셔요. 따뜻한 화로 앞에서 스튜 한 그릇 드시고 푹 쉬시면 기력이 말끔히 회복됩니다.”',
    spriteKey: 'martha',
  },
  {
    id: 'ella',
    name: '약초상 엘라',
    role: '물약 · 방패 부적',
    x: 10.8,
    z: 8.4,
    desc: '“전투 중 위급할 때 마실 수 있는 회복 물약과 철갑 비약을 준비했어요. 든든히 챙겨서 출정하세요!”',
    spriteKey: 'ella',
  },
  {
    id: 'edan',
    name: '수비대장 에단',
    role: '남쪽 성문 출정',
    x: 2.8,
    z: 13.0,
    desc: '“도련님, 수비대와 출정 부대가 성문 앞에서 대기 중입니다. 출정할 작전 장(Chapter)을 선택해 주십시오!”',
    spriteKey: 'edan',
  },
];

const ALLY_TOWN_NPCS: Record<string, TownNpcDef> = {
  rokan: {
    id: 'ally_rokan',
    name: '로칸',
    role: '합류 동료 · 대검 전사',
    x: -4.4,
    z: -3.2,
    desc: '“하드버그의 방패 뒤라면 등 뒤를 걱정할 필요가 없지. 언제든 출정 명령만 내려, 가론!”',
    isAlly: true,
    actionHeroId: 'rokan',
    spriteKey: 'edan',
  },
  elena: {
    id: 'ally_elena',
    name: '엘레나',
    role: '합류 동료 · 마도사',
    x: 4.6,
    z: -3.0,
    desc: '“당신이 전선을 버텨주는 동안 내 마력으로 적진을 꿰뚫어 줄게. 준비는 끝났어.”',
    isAlly: true,
    actionHeroId: 'elena',
    spriteKey: 'ella',
  },
  zed: {
    id: 'ally_zed',
    name: '제드',
    role: '합류 동료 · 그림자 암살자',
    x: -4.8,
    z: 4.6,
    desc: '“성문 밖 정찰은 끝냈어. 적 지휘관들의 약점도 파악해 뒀으니 바로 출정하지.”',
    isAlly: true,
    actionHeroId: 'zed',
    spriteKey: 'villager',
  },
};

interface ColliderCircle {
  x: number;
  z: number;
  r: number;
}

interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface ActorVisual {
  root: THREE.Group;
  spriteMesh: THREE.Mesh;
  spriteMat: THREE.MeshStandardMaterial;
  shadowMesh: THREE.Mesh;
  nameplate?: THREE.Sprite;
  baseHeight: number;
  aspect: number;
  facing: 1 | -1;
}

interface NamedNpcEntry {
  def: TownNpcDef;
  visual: ActorVisual;
  idleStrip?: StripCutoutResult;
  turnaround?: FixedNpcTurnaroundSet;
  hitProxy: THREE.Mesh;
  normalTex: THREE.CanvasTexture;
  highlightTex: THREE.CanvasTexture;
  highlighted: boolean;
}

interface DirectionalSpriteSet {
  front: StripCutoutResult;
  back: StripCutoutResult;
  side: StripCutoutResult;
  runSide?: StripCutoutResult;
  idleSide?: StripCutoutResult;
}

interface VillagerEntry {
  villagerId: UniqueVillagerId;
  visual: ActorVisual;
  anim: ActorAnimState;
  sheet: DirectionalSpriteSet | null;
  x: number;
  z: number;
  targetX: number;
  targetZ: number;
  speed: number;
  waitTimer: number;
  walkPhase: number;
  waypoints: [number, number][];
  wpIdx: number;
}

interface BrazierEntry {
  flameA: THREE.Sprite;
  flameB: THREE.Sprite;
  light?: THREE.PointLight;
  baseIntensity: number;
  phase: number;
}

interface SmokePuff {
  mesh: THREE.Sprite;
  baseX: number;
  baseY: number;
  baseZ: number;
  age: number;
  maxAge: number;
}

interface FootstepDust {
  mesh: THREE.Sprite;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  maxAge: number;
}

function detectSoftwareGl(): boolean {
  try {
    const testCanvas = document.createElement('canvas');
    const gl = testCanvas.getContext('webgl2') || testCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererName = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
    const loseExt = gl.getExtension('WEBGL_lose_context');
    loseExt?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(rendererName);
  } catch {
    return true;
  }
}

function createPlaceholderActorTexture(primary: string, accent: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 192;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 192);
  ctx.fillStyle = primary;
  ctx.strokeStyle = '#241B16';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(36, 56, 56, 98, 12);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#E5C6A8';
  ctx.beginPath();
  ctx.arc(64, 38, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = accent;
  ctx.fillRect(42, 152, 16, 36);
  ctx.fillRect(70, 152, 16, 36);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class GrayShellHD2DEngine {
  private mountEl: HTMLDivElement;
  private callbacks: TownCallbacks;
  private tourMode: boolean;
  private lightingMode: LightingMode;
  private wallLv: number;
  private recruitedHeroes: HeroId[];
  private customAssets: CustomAssets;

  private isSoftwareGl: boolean;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private pmremEnvTarget: THREE.WebGLRenderTarget | null = null;
  private surfaces!: WatercolorSurfaceBundle;

  // Lighting handles
  private hemiLight!: THREE.HemisphereLight;
  private sunLight!: THREE.DirectionalLight;
  private rimLight!: THREE.DirectionalLight;
  private fog!: THREE.FogExp2;

  // Scene dynamic groups & shared architectural materials (upgraded seamlessly to Keep-matched watercolor stone/slate!)
  private buildingFacades: Partial<Record<BuildingAnchor['id'], THREE.Mesh>> = {};
  private groundCourtyardMat!: THREE.MeshStandardMaterial;
  private wallCurtainStoneMat!: THREE.MeshStandardMaterial;
  private towerStoneMat!: THREE.MeshStandardMaterial;
  private wellStoneMat!: THREE.MeshStandardMaterial;
  private merlonStoneMat!: THREE.MeshStandardMaterial;
  private sharedSlateMat!: THREE.MeshStandardMaterial;
  private snowTrimMat!: THREE.MeshStandardMaterial;
  private wallUpgradeGroup!: THREE.Group;
  private wellWaterMesh: THREE.Mesh | null = null;
  private npcGroup!: THREE.Group;
  private braziers: BrazierEntry[] = [];
  private smokePuffs: SmokePuff[] = [];
  private footstepDusts: FootstepDust[] = [];
  private stepDustCooldown = 0;
  private snowPoints!: THREE.Points;
  private snowPositions!: Float32Array;
  private snowSpeeds!: Float32Array;

  // Actors
  private garonVisual!: ActorVisual;
  private garonAnim: ActorAnimState = createActorAnimState('front');
  private garonSheet: DirectionalSpriteSet | null = null;
  private defaultGaronSheet: DirectionalSpriteSet | null = null;
  private namedNpcs: NamedNpcEntry[] = [];
  private villagers: VillagerEntry[] = [];
  private interactRing!: THREE.Mesh;
  private clickMarker!: THREE.Mesh;
  private clickMarkerTimer = 0;

  // Colliders
  private circleColliders: ColliderCircle[] = [];
  private boxColliders: ColliderBox[] = [];

  // Player & Camera state
  private playerX = 0;
  private playerZ = 5.4;
  private walkPhase = 0;
  private moveTarget: { x: number; z: number; talkNpcId?: string } | null = null;
  private keys: Record<string, boolean> = {};
  private inputLocked = false;
  private nearbyNpcId: string | null = null;
  private currentZone = '그레이 쉘 중앙 광장';

  private cameraYaw = 0;
  private targetCameraYaw = 0;
  private cameraZoom = 1.0;
  private targetCameraZoom = 1.0;
  private isDraggingCamera = false;
  private lastDragX = 0;
  private pointerDownPos = { x: 0, y: 0 };

  // Minimap
  private miniCanvas: HTMLCanvasElement | null = null;
  private miniExpanded = false;
  private lastMiniDraw = 0;

  // Texture registry for clean disposal
  private ownedTextures = new Set<THREE.Texture>();
  private cutoutCache = new Map<string, { texture: THREE.CanvasTexture; aspect: number }>();
  private shopTurnaroundCache = new Map<'barat' | 'martha' | 'ella', FixedNpcTurnaroundSet>();
  private villagerSheetCache = new Map<string, DirectionalSpriteSet>();
  private allyIdleCache = new Map<ActionSheetHeroId, StripCutoutResult>();

  // Pre-allocated math objects (zero per-frame GC)
  private readonly _raycaster = new THREE.Raycaster();
  private readonly _ndc = new THREE.Vector2();
  private readonly _groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly _hitPoint = new THREE.Vector3();
  private readonly _camPos = new THREE.Vector3();
  private readonly _camLook = new THREE.Vector3();
  private readonly _desiredCamPos = new THREE.Vector3();
  private readonly _desiredCamLook = new THREE.Vector3();

  // Loop & lifecycle
  private running = false;
  private disposed = false;
  private rafId = 0;
  private timerId = 0;
  private lastFrameMs = 0;
  private elapsed = 0;
  private resizeObserver: ResizeObserver | null = null;

  constructor(
    mountEl: HTMLDivElement,
    assets: CustomAssets,
    callbacks: TownCallbacks,
    options?: {
      tourMode?: boolean;
      lightingMode?: LightingMode;
      wallLv?: number;
      recruitedHeroes?: HeroId[];
    }
  ) {
    this.mountEl = mountEl;
    this.customAssets = assets;
    this.callbacks = callbacks;
    this.tourMode = Boolean(options?.tourMode);
    this.lightingMode = options?.lightingMode ?? 'day';
    this.wallLv = options?.wallLv ?? 1;
    this.recruitedHeroes = options?.recruitedHeroes ?? ['garon'];

    this.isSoftwareGl = detectSoftwareGl();

    this.initRendererAndScene();
    this.buildTerrainAndForest();
    this.buildCentralWell();
    this.buildLandmarkBuildings();
    this.buildSouthFortressWall();
    this.buildCourtyardPropsAndBraziers();
    this.buildSnowSystem();
    this.buildGaron();
    this.rebuildNamedNpcs();
    this.buildWanderingVillagers();
    this.applyLightingPreset(this.lightingMode);
    this.bindEvents();
    this.loadHd2dSpritesAsync();
  }

  private initRendererAndScene() {
    const w = Math.max(1, this.mountEl.clientWidth || window.innerWidth);
    const h = Math.max(1, this.mountEl.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const canvas = this.renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.dataset.testid = 'town-canvas';
    this.mountEl.innerHTML = '';
    this.mountEl.appendChild(canvas);

    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2(0xc7d4de, 0.0085);
    this.scene.fog = this.fog;
    this.scene.background = new THREE.Color(0xc7d4de);

    // Mandatory RoomEnvironment IBL on both GPU & software WebGL
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.pmremEnvTarget = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.pmremEnvTarget.texture;
    this.scene.environmentIntensity = 0.45;
    roomEnv.dispose();
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(40, w / h, 0.5, 260);
    this._camPos.set(0, 12.6, 20.4);
    this._camLook.set(0, 1.85, 2.2);
    this.camera.position.copy(this._camPos);
    this.camera.lookAt(this._camLook);

    // Lighting rig (identical intensities across GPU & software GL)
    this.hemiLight = new THREE.HemisphereLight(0xdbe8f4, 0x6f6253, 0.72);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff1dc, 1.45);
    this.sunLight.position.set(22, 34, 24);
    if (!this.isSoftwareGl) {
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(2048, 2048);
      this.sunLight.shadow.camera.near = 6;
      this.sunLight.shadow.camera.far = 95;
      const d = 28;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.bias = -0.0005;
      this.sunLight.shadow.normalBias = 0.03;
    }
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(0xa5c4e2, 0.42);
    this.rimLight.position.set(-20, 16, -24);
    this.scene.add(this.rimLight);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.surfaces = createWatercolorSurfaceBundle(maxAniso);

    // Shared architectural PBR materials (initialized with procedural fallback, upgraded in ~15ms to Keep-matched hand-drawn stone/slate!)
    this.wallCurtainStoneMat = new THREE.MeshStandardMaterial({
      map: this.surfaces.stoneMasonry,
      roughness: 0.9,
      metalness: 0.03,
    });
    this.towerStoneMat = new THREE.MeshStandardMaterial({
      map: this.surfaces.stoneMasonry,
      roughness: 0.9,
      metalness: 0.03,
    });
    this.wellStoneMat = new THREE.MeshStandardMaterial({
      map: this.surfaces.stoneMasonry,
      roughness: 0.88,
      metalness: 0.04,
    });
    this.merlonStoneMat = new THREE.MeshStandardMaterial({
      map: this.surfaces.stoneMasonry,
      roughness: 0.9,
      metalness: 0.03,
    });
    this.sharedSlateMat = new THREE.MeshStandardMaterial({
      map: this.surfaces.slateRoof,
      roughness: 0.85,
      metalness: 0.05,
    });
    this.snowTrimMat = new THREE.MeshStandardMaterial({
      color: 0xe6edf2,
      roughness: 0.86,
      metalness: 0.02,
    });

    // Interactive highlight ring on ground under closest NPC
    const ringGeo = new THREE.RingGeometry(1.05, 1.32, 32);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xe6b84c,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.interactRing = new THREE.Mesh(ringGeo, ringMat);
    this.interactRing.position.set(0, 0.05, 0);
    this.interactRing.visible = false;
    this.scene.add(this.interactRing);

    // Click-to-move feedback marker
    const clickGeo = new THREE.RingGeometry(0.32, 0.52, 24);
    clickGeo.rotateX(-Math.PI / 2);
    const clickMat = new THREE.MeshBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0.9,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    this.clickMarker = new THREE.Mesh(clickGeo, clickMat);
    this.clickMarker.position.set(0, 0.06, 0);
    this.clickMarker.visible = false;
    this.scene.add(this.clickMarker);

    this.npcGroup = new THREE.Group();
    this.scene.add(this.npcGroup);
  }

  private buildTerrainAndForest() {
    // 1. Extended outer northern mountain valley terrain (no floating edges!)
    const outerGeo = new THREE.PlaneGeometry(196, 196, 48, 48);
    outerGeo.rotateX(-Math.PI / 2);
    const pos = outerGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const nx = Math.abs(x) / 29;
      const nz = z < 0 ? Math.abs(z) / 23 : Math.abs(z) / 25;
      const boxDist = Math.max(nx, nz);
      if (boxDist > 1.05) {
        const t = Math.min(1, (boxDist - 1.05) / 1.45);
        // Open southern pass around x in [-9, 9], z > 18
        const southPassFactor =
          z > 16 ? Math.min(1, Math.max(0.12, (Math.abs(x) - 5.5) / 14)) : 1.0;
        const northBoost = z < -18 ? 1.45 : 1.0;
        const ridge =
          (Math.sin(x * 0.085) * 0.5 + 0.5) * 5.5 +
          (Math.cos(z * 0.095 + x * 0.04) * 0.5 + 0.5) * 4.5;
        const elev = (t * t * 18 + ridge * t) * southPassFactor * northBoost;
        pos.setY(i, elev - 0.04);
      } else {
        pos.setY(i, -0.04);
      }
    }
    outerGeo.computeVertexNormals();

    const outerMat = new THREE.MeshStandardMaterial({
      map: this.surfaces.outerSnowGround,
      roughness: 0.94,
      metalness: 0.0,
    });
    const outerMesh = new THREE.Mesh(outerGeo, outerMat);
    outerMesh.receiveShadow = true;
    this.scene.add(outerMesh);

    // 2. Central walkable cobblestone & packed-road village courtyard
    const courtGeo = new THREE.PlaneGeometry(56, 46);
    courtGeo.rotateX(-Math.PI / 2);
    this.groundCourtyardMat = new THREE.MeshStandardMaterial({
      map: this.surfaces.courtyardGround,
      roughness: 0.92,
      metalness: 0.02,
    });
    const courtMesh = new THREE.Mesh(courtGeo, this.groundCourtyardMat);
    courtMesh.position.y = 0.01;
    courtMesh.receiveShadow = true;
    this.scene.add(courtMesh);

    // 3. Distant dramatic Hardburg Iron Mountain Peaks on the northern horizon
    const peakMat = new THREE.MeshStandardMaterial({
      color: 0x6f7a85,
      roughness: 0.92,
      metalness: 0.04,
      flatShading: true,
    });
    const snowCapMat = new THREE.MeshStandardMaterial({
      color: 0xe6edf2,
      roughness: 0.86,
      metalness: 0.02,
      flatShading: true,
    });
    const peaks: [number, number, number, number][] = [
      [-48, -56, 22, 34],
      [-18, -64, 26, 42],
      [16, -62, 24, 39],
      [48, -54, 22, 32],
      [-64, -22, 18, 26],
      [64, -20, 18, 28],
    ];
    for (const [px, pz, rad, h] of peaks) {
      const mGroup = new THREE.Group();
      mGroup.position.set(px, 0, pz);
      const base = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 7), peakMat);
      base.position.y = h / 2 - 1;
      mGroup.add(base);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(rad * 0.44, h * 0.42, 7), snowCapMat);
      cap.position.y = h * 0.78 - 1;
      mGroup.add(cap);
      this.scene.add(mGroup);
    }

    // 4. Dense Instanced 3D Northern Pine Forest (4 composite parts per tree!)
    const treePositions: [number, number, number][] = [];
    let seed = 9103;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < 165; i++) {
      const ang = rnd() * Math.PI * 2;
      const radX = 25 + rnd() * 34;
      const radZ = 21 + rnd() * 28;
      const tx = Math.cos(ang) * radX;
      const tz = Math.sin(ang) * radZ;
      // Keep southern road pass clear
      if (tz > 14 && Math.abs(tx) < 8.5) continue;
      // Keep courtyard & keep front clear
      if (Math.abs(tx) < 23.5 && tz > -19 && tz < 18.5) continue;
      const s = 0.75 + rnd() * 0.8;
      treePositions.push([tx, tz, s]);
    }

    const count = treePositions.length;
    const trunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 1.4, 6);
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4b382a, roughness: 0.92 });
    const tier1Geo = new THREE.ConeGeometry(1.55, 2.5, 7);
    const tier2Geo = new THREE.ConeGeometry(1.22, 2.2, 7);
    const tier3Geo = new THREE.ConeGeometry(0.84, 1.8, 7);
    const pineMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 });
    const snowConeGeo = new THREE.ConeGeometry(0.62, 0.85, 7);
    const snowConeMat = new THREE.MeshStandardMaterial({ color: 0xe8eff4, roughness: 0.85 });

    const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, count);
    const tiers1 = new THREE.InstancedMesh(tier1Geo, pineMat, count);
    const tiers2 = new THREE.InstancedMesh(tier2Geo, pineMat, count);
    const tiers3 = new THREE.InstancedMesh(tier3Geo, pineMat, count);
    const snowCaps = new THREE.InstancedMesh(snowConeGeo, snowConeMat, count);

    const dummy = new THREE.Object3D();
    const color = new THREE.Color();
    const pineHues = [0x334b3c, 0x2b4034, 0x3d5546, 0x354d43, 0x455c4e];

    for (let i = 0; i < count; i++) {
      const [tx, tz, sc] = treePositions[i];
      // Approximate outer ground elevation so trees rest firmly on hillsides
      const nx = Math.abs(tx) / 29;
      const nz = tz < 0 ? Math.abs(tz) / 23 : Math.abs(tz) / 25;
      const boxDist = Math.max(nx, nz);
      let baseY = 0;
      if (boxDist > 1.05) {
        const t = Math.min(1, (boxDist - 1.05) / 1.45);
        const southPassFactor =
          tz > 16 ? Math.min(1, Math.max(0.12, (Math.abs(tx) - 5.5) / 14)) : 1.0;
        const northBoost = tz < -18 ? 1.45 : 1.0;
        const ridge =
          (Math.sin(tx * 0.085) * 0.5 + 0.5) * 5.5 +
          (Math.cos(tz * 0.095 + tx * 0.04) * 0.5 + 0.5) * 4.5;
        baseY = (t * t * 18 + ridge * t) * southPassFactor * northBoost - 0.35;
      }

      const rotY = rnd() * Math.PI * 2;
      color.setHex(pineHues[i % pineHues.length]);
      const rootedY = baseY - 0.55;

      dummy.position.set(tx, rootedY + 0.7 * sc, tz);
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.set(sc, sc, sc);
      dummy.updateMatrix();
      trunks.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tx, rootedY + 2.1 * sc, tz);
      dummy.updateMatrix();
      tiers1.setMatrixAt(i, dummy.matrix);
      tiers1.setColorAt(i, color);

      dummy.position.set(tx, rootedY + 3.45 * sc, tz);
      dummy.updateMatrix();
      tiers2.setMatrixAt(i, dummy.matrix);
      tiers2.setColorAt(i, color);

      dummy.position.set(tx, rootedY + 4.55 * sc, tz);
      dummy.updateMatrix();
      tiers3.setMatrixAt(i, dummy.matrix);
      tiers3.setColorAt(i, color);

      dummy.position.set(tx, rootedY + 5.15 * sc, tz);
      dummy.updateMatrix();
      snowCaps.setMatrixAt(i, dummy.matrix);
    }

    trunks.instanceMatrix.needsUpdate = true;
    tiers1.instanceMatrix.needsUpdate = true;
    tiers2.instanceMatrix.needsUpdate = true;
    tiers3.instanceMatrix.needsUpdate = true;
    snowCaps.instanceMatrix.needsUpdate = true;
    if (tiers1.instanceColor) tiers1.instanceColor.needsUpdate = true;
    if (tiers2.instanceColor) tiers2.instanceColor.needsUpdate = true;
    if (tiers3.instanceColor) tiers3.instanceColor.needsUpdate = true;

    if (!this.isSoftwareGl) {
      tiers1.castShadow = true;
      tiers2.castShadow = true;
    }
    this.scene.add(trunks, tiers1, tiers2, tiers3, snowCaps);
  }

  private buildCentralWell() {
    const well = new THREE.Group();
    well.position.set(0, 0, 0);

    const stoneMat = this.wellStoneMat;
    const timberMat = new THREE.MeshStandardMaterial({
      map: this.surfaces.darkTimber,
      roughness: 0.86,
      metalness: 0.04,
    });
    const roofMat = this.sharedSlateMat;
    const ironMat = new THREE.MeshStandardMaterial({
      color: 0x303338,
      roughness: 0.55,
      metalness: 0.72,
    });

    // 1. Stone stepped base plinth
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.38, 0.22, 14), stoneMat);
    plinth.position.y = 0.11;
    plinth.receiveShadow = true;
    plinth.castShadow = !this.isSoftwareGl;
    well.add(plinth);

    // 2. Open-top hollow cylindrical stone well body (no stone lid covering the water!)
    const drum = new THREE.Mesh(
      new THREE.CylinderGeometry(1.44, 1.52, 1.06, 18, 1, true),
      stoneMat
    );
    drum.position.y = 0.72;
    drum.castShadow = !this.isSoftwareGl;
    drum.receiveShadow = true;
    well.add(drum);

    // 2b. Dark damp recessed inner stone cylinder wall + deep shadow well floor
    const innerStoneMat = new THREE.MeshStandardMaterial({
      color: 0x333c42,
      roughness: 0.92,
      metalness: 0.04,
      side: THREE.BackSide,
    });
    const innerLiner = new THREE.Mesh(
      new THREE.CylinderGeometry(1.25, 1.25, 0.94, 18, 1, true),
      innerStoneMat
    );
    innerLiner.position.y = 0.74;
    well.add(innerLiner);

    // 3. Beveled stone coping rim framing the open water
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.36, 0.16, 10, 20), stoneMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 1.24;
    rim.castShadow = !this.isSoftwareGl;
    well.add(rim);

    // 4. Clear shimmering hand-painted northern spring well water (clearly visible inside the open stone rim!)
    const waterMat = new THREE.MeshStandardMaterial({
      map: this.surfaces.wellWater,
      emissive: new THREE.Color(0x1b4658),
      emissiveIntensity: 0.34,
      roughness: 0.16,
      metalness: 0.24,
    });
    const water = new THREE.Mesh(new THREE.CircleGeometry(1.25, 24), waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.y = 1.12;
    well.add(water);
    this.wellWaterMesh = water;

    // 5. Twin oak roof posts + diagonal braces
    const postGeo = new THREE.BoxGeometry(0.22, 2.35, 0.22);
    for (const sx of [-1.26, 1.26]) {
      const post = new THREE.Mesh(postGeo, timberMat);
      post.position.set(sx, 2.15, 0);
      post.castShadow = !this.isSoftwareGl;
      well.add(post);

      const brace = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.72, 0.14), timberMat);
      brace.position.set(sx * 0.84, 2.95, 0);
      brace.rotation.z = sx > 0 ? 0.65 : -0.65;
      well.add(brace);
    }

    // 6. Crossbeam + wooden windlass roller + iron handle + hanging rope & wooden bucket
    const beam = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.2, 0.22), timberMat);
    beam.position.set(0, 3.24, 0);
    well.add(beam);

    const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 2.3, 10), timberMat);
    roller.rotation.z = Math.PI / 2;
    roller.position.set(0, 2.22, 0);
    well.add(roller);

    const crank = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.48, 0.12), ironMat);
    crank.position.set(1.48, 2.08, 0.16);
    well.add(crank);

    const rope = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 0.85, 6),
      new THREE.MeshStandardMaterial({ color: 0xb99d73, roughness: 0.95 })
    );
    rope.position.set(0, 1.82, 0);
    well.add(rope);

    const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.19, 0.36, 10), timberMat);
    bucket.position.set(0, 1.48, 0);
    well.add(bucket);

    // 7. Pitched two-slope slate roof with snow cap ridge
    const slopeGeo = new THREE.BoxGeometry(3.4, 0.14, 1.95);
    const slopeFront = new THREE.Mesh(slopeGeo, roofMat);
    slopeFront.position.set(0, 3.58, 0.72);
    slopeFront.rotation.x = 0.56;
    slopeFront.castShadow = !this.isSoftwareGl;
    slopeFront.receiveShadow = true;
    well.add(slopeFront);

    const slopeBack = new THREE.Mesh(slopeGeo, roofMat);
    slopeBack.position.set(0, 3.58, -0.72);
    slopeBack.rotation.x = -0.56;
    slopeBack.castShadow = !this.isSoftwareGl;
    slopeBack.receiveShadow = true;
    well.add(slopeBack);

    const ridge = new THREE.Mesh(new THREE.BoxGeometry(3.52, 0.22, 0.26), timberMat);
    ridge.position.set(0, 4.12, 0);
    well.add(ridge);

    const snowRidge = new THREE.Mesh(
      new THREE.BoxGeometry(3.38, 0.11, 0.36),
      new THREE.MeshStandardMaterial({ color: 0xeef3f7, roughness: 0.85 })
    );
    snowRidge.position.set(0, 4.24, 0);
    well.add(snowRidge);

    this.scene.add(well);
    this.circleColliders.push({ x: 0, z: 0, r: 2.35 });
  }

  private buildLandmarkBuildings() {
    const stoneMat = this.towerStoneMat;
    const timberMat = new THREE.MeshStandardMaterial({
      map: this.surfaces.darkTimber,
      roughness: 0.88,
      metalness: 0.04,
    });
    const slateMat = this.sharedSlateMat;
    const plasterMat = new THREE.MeshStandardMaterial({
      map: this.surfaces.plasterWall,
      roughness: 0.9,
      metalness: 0.02,
    });

    const addBuilding = (cfg: {
      id: BuildingAnchor['id'];
      x: number;
      z: number;
      rotY: number;
      facadeW: number;
      facadeH: number;
      facadeZOffset: number;
      bodyW: number;
      bodyH: number;
      bodyD: number;
      upperPlaster?: boolean;
      hasPitchedRoof?: boolean;
      hasChimney?: boolean;
      isKeep?: boolean;
    }) => {
      const group = new THREE.Group();
      group.position.set(cfg.x, 0, cfg.z);
      group.rotation.y = cfg.rotY;

      // Grounded 3D architectural backing volume (provides solid 3D sides, rear & roof when camera rotates!)
      if (cfg.isKeep) {
        // Grand stone approach steps in front of Hardburg Keep
        for (let s = 0; s < 3; s++) {
          const step = new THREE.Mesh(
            new THREE.BoxGeometry(5.6 - s * 0.4, 0.24, 1.9 - s * 0.45),
            stoneMat
          );
          step.position.set(0, 0.12 + s * 0.16, 2.2 - s * 0.45);
          step.receiveShadow = true;
          group.add(step);
        }

        // Main rear stone fortress hall
        const keepBody = new THREE.Mesh(
          new THREE.BoxGeometry(cfg.bodyW, cfg.bodyH, cfg.bodyD),
          stoneMat
        );
        keepBody.position.set(0, cfg.bodyH / 2, -cfg.bodyD / 2 + 0.2);
        keepBody.castShadow = !this.isSoftwareGl;
        keepBody.receiveShadow = true;
        group.add(keepBody);

        // Twin flanking 3D rear watchtowers
        for (const sx of [-cfg.bodyW * 0.42, cfg.bodyW * 0.42]) {
          const tower = new THREE.Mesh(new THREE.BoxGeometry(3.4, cfg.bodyH + 2.2, 3.6), stoneMat);
          tower.position.set(sx, (cfg.bodyH + 2.2) / 2, -cfg.bodyD * 0.6);
          tower.castShadow = !this.isSoftwareGl;
          tower.receiveShadow = true;
          group.add(tower);
        }

        // Central gable tower roof
        const roof = new THREE.Mesh(new THREE.ConeGeometry(4.4, 3.2, 4), slateMat);
        roof.rotation.y = Math.PI / 4;
        roof.position.set(0, cfg.bodyH + 1.4, -cfg.bodyD * 0.45);
        roof.castShadow = !this.isSoftwareGl;
        group.add(roof);
      } else {
        // 1st floor stone base
        const baseH = cfg.upperPlaster ? cfg.bodyH * 0.48 : cfg.bodyH;
        const base = new THREE.Mesh(new THREE.BoxGeometry(cfg.bodyW, baseH, cfg.bodyD), stoneMat);
        base.position.set(0, baseH / 2, -cfg.bodyD / 2 - 0.15);
        base.castShadow = !this.isSoftwareGl;
        base.receiveShadow = true;
        group.add(base);

        // Optional 2nd floor half-timbered upper story (Inn)
        if (cfg.upperPlaster) {
          const upperH = cfg.bodyH * 0.52;
          const upper = new THREE.Mesh(
            new THREE.BoxGeometry(cfg.bodyW + 0.35, upperH, cfg.bodyD + 0.25),
            plasterMat
          );
          upper.position.set(0, baseH + upperH / 2, -cfg.bodyD / 2 - 0.15);
          upper.castShadow = !this.isSoftwareGl;
          upper.receiveShadow = true;
          group.add(upper);
        }

        // Pitched 3D slate roof
        if (cfg.hasPitchedRoof) {
          const roofH = 2.1;
          const roofGeo = new THREE.CylinderGeometry(0.15, cfg.bodyD * 0.85, cfg.bodyW + 0.7, 3);
          roofGeo.rotateZ(Math.PI / 2);
          const roof = new THREE.Mesh(roofGeo, slateMat);
          roof.scale.set(1, roofH / (cfg.bodyD * 0.85), 1);
          roof.position.set(0, cfg.bodyH + roofH * 0.42, -cfg.bodyD / 2 - 0.15);
          roof.castShadow = !this.isSoftwareGl;
          roof.receiveShadow = true;
          group.add(roof);
        }

        // Tall 3D stone chimney + rising smoke for Forge
        if (cfg.hasChimney) {
          const chimney = new THREE.Mesh(new THREE.BoxGeometry(1.45, 3.8, 1.45), stoneMat);
          chimney.position.set(-1.1, cfg.bodyH + 1.5, -cfg.bodyD * 0.55);
          chimney.castShadow = !this.isSoftwareGl;
          group.add(chimney);

          const timberBeam = new THREE.Mesh(new THREE.BoxGeometry(cfg.bodyW + 0.4, 0.22, 0.22), timberMat);
          timberBeam.position.set(0, cfg.bodyH + 0.05, -0.2);
          group.add(timberBeam);
        }
      }

      // Front HD-2D watercolor-ink illustrated cutout facade!
      const facadeMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        transparent: false,
        alphaTest: 0.42,
        side: THREE.DoubleSide,
        roughness: 0.88,
        metalness: 0.03,
        visible: false, // Becomes visible as soon as cutout texture finishes processing (~20ms)
      });
      const facade = new THREE.Mesh(new THREE.PlaneGeometry(cfg.facadeW, cfg.facadeH), facadeMat);
      facade.position.set(0, cfg.facadeH / 2 + 0.02, cfg.facadeZOffset);
      facade.castShadow = !this.isSoftwareGl;
      facade.receiveShadow = true;
      group.add(facade);
      this.buildingFacades[cfg.id] = facade;

      this.scene.add(group);
    };

    // 1. Hardburg Stone Keep (North)
    addBuilding({
      id: 'keep',
      x: 0,
      z: -13.5,
      rotY: 0,
      facadeW: 15.2,
      facadeH: 10.2,
      facadeZOffset: 0.65,
      bodyW: 13.0,
      bodyH: 6.8,
      bodyD: 5.2,
      isKeep: true,
    });
    this.boxColliders.push({ minX: -8.5, maxX: 8.5, minZ: -20, maxZ: -11.4 });

    // Northern Flanking Castle Curtain Walls & Corner Turrets (Keep-matched stone + snow-dusted merlons!)
    for (const side of [-1, 1]) {
      const nWall = new THREE.Mesh(new THREE.BoxGeometry(17.5, 3.6, 1.8), this.wallCurtainStoneMat);
      nWall.position.set(side * 15.6, 1.8, -14.6);
      nWall.castShadow = !this.isSoftwareGl;
      nWall.receiveShadow = true;
      this.scene.add(nWall);

      // Stone coping ledge + winter snow drift along top of curtain wall
      const coping = new THREE.Mesh(new THREE.BoxGeometry(17.6, 0.22, 1.98), this.merlonStoneMat);
      coping.position.set(side * 15.6, 3.65, -14.6);
      this.scene.add(coping);

      const wallSnow = new THREE.Mesh(new THREE.BoxGeometry(17.2, 0.1, 1.15), this.snowTrimMat);
      wallSnow.position.set(side * 15.6, 3.78, -14.7);
      this.scene.add(wallSnow);

      for (let m = 0; m < 7; m++) {
        const mx = side * (8.2 + m * 2.3);
        const merlon = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.78, 0.62), this.merlonStoneMat);
        merlon.position.set(mx, 4.05, -13.95);
        this.scene.add(merlon);

        const mSnow = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.12, 0.56), this.snowTrimMat);
        mSnow.position.set(mx, 4.48, -13.95);
        this.scene.add(mSnow);
      }

      const cornerTower = new THREE.Mesh(new THREE.BoxGeometry(3.5, 5.8, 3.5), this.towerStoneMat);
      cornerTower.position.set(side * 23.6, 2.9, -14.6);
      cornerTower.castShadow = !this.isSoftwareGl;
      this.scene.add(cornerTower);

      const cRoof = new THREE.Mesh(new THREE.ConeGeometry(2.85, 2.3, 4), slateMat);
      cRoof.rotation.y = Math.PI / 4;
      cRoof.position.set(side * 23.6, 6.95, -14.6);
      this.scene.add(cRoof);
    }

    // 2. Barat's Blacksmith Forge (West)
    addBuilding({
      id: 'forge',
      x: -15.0,
      z: -2.0,
      rotY: 0.28,
      facadeW: 10.6,
      facadeH: 7.6,
      facadeZOffset: 0.15,
      bodyW: 7.8,
      bodyH: 3.7,
      bodyD: 3.6,
      hasPitchedRoof: true,
      hasChimney: true,
    });
    this.boxColliders.push({ minX: -20.5, maxX: -11.2, minZ: -6.2, maxZ: 1.0 });

    // Warm Forge hearth PointLight
    const forgeLight = new THREE.PointLight(0xff8432, 8.5, 16, 1.8);
    forgeLight.position.set(-13.8, 2.2, -1.0);
    this.scene.add(forgeLight);

    // Animated rising chimney smoke puffs over Forge
    for (let i = 0; i < 6; i++) {
      const spMat = new THREE.SpriteMaterial({
        map: this.surfaces.snowParticle,
        color: 0xd8dce0,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(spMat);
      sp.scale.set(1.4, 1.4, 1);
      this.scene.add(sp);
      this.smokePuffs.push({
        mesh: sp,
        baseX: -15.6,
        baseY: 6.9,
        baseZ: -3.2,
        age: (i / 6) * 4.5,
        maxAge: 4.5,
      });
    }

    // 3. Gray Hearth Tavern Inn (North-East)
    addBuilding({
      id: 'inn',
      x: 14.6,
      z: -6.2,
      rotY: -0.26,
      facadeW: 11.4,
      facadeH: 8.4,
      facadeZOffset: 0.15,
      bodyW: 8.4,
      bodyH: 5.4,
      bodyD: 4.4,
      upperPlaster: true,
      hasPitchedRoof: true,
    });
    this.boxColliders.push({ minX: 10.4, maxX: 20.5, minZ: -11.0, maxZ: -3.5 });

    // 4. Ella's Herb & Potion Cottage (South-East)
    addBuilding({
      id: 'potion',
      x: 14.8,
      z: 6.4,
      rotY: -0.28,
      facadeW: 10.4,
      facadeH: 7.4,
      facadeZOffset: 0.15,
      bodyW: 7.6,
      bodyH: 3.8,
      bodyD: 3.8,
      hasPitchedRoof: true,
    });
    this.boxColliders.push({ minX: 10.6, maxX: 20.5, minZ: 2.6, maxZ: 9.2 });
  }

  private buildSouthFortressWall() {
    const wall = new THREE.Group();
    // Placed at z = 20.8 with wide flanking gatehouse towers so the central courtyard & Edan are NEVER blocked!
    wall.position.set(0, 0, 20.8);

    const timberMat = new THREE.MeshStandardMaterial({
      map: this.surfaces.darkTimber,
      roughness: 0.88,
    });
    const bannerMat = new THREE.MeshStandardMaterial({
      map: this.surfaces.bannerCrest,
      roughness: 0.78,
      side: THREE.DoubleSide,
    });

    // Left & Right heavy curtain walls using Keep-matched ashlar stone masonry
    for (const side of [-1, 1]) {
      const seg = new THREE.Mesh(new THREE.BoxGeometry(17.5, 3.4, 2.1), this.wallCurtainStoneMat);
      seg.position.set(side * 16.2, 1.7, 0);
      seg.castShadow = !this.isSoftwareGl;
      seg.receiveShadow = true;
      wall.add(seg);

      const coping = new THREE.Mesh(new THREE.BoxGeometry(17.6, 0.2, 2.25), this.merlonStoneMat);
      coping.position.set(side * 16.2, 3.45, 0);
      wall.add(coping);

      // Merlon battlements + snow caps along top of curtain wall
      for (let m = 0; m < 7; m++) {
        const mx = side * (9.2 + m * 2.25);
        const merlon = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.74, 0.6), this.merlonStoneMat);
        merlon.position.set(mx, 3.84, 0.7);
        merlon.castShadow = !this.isSoftwareGl;
        wall.add(merlon);

        const mSnow = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.11, 0.54), this.snowTrimMat);
        mSnow.position.set(mx, 4.24, 0.7);
        wall.add(mSnow);
      }

      // Flanking square gatehouse watchtower widened to x = +/- 7.2 for unobstructed foreground framing
      const tower = new THREE.Mesh(new THREE.BoxGeometry(3.2, 5.1, 3.2), this.towerStoneMat);
      tower.position.set(side * 7.2, 2.55, 0);
      tower.castShadow = !this.isSoftwareGl;
      tower.receiveShadow = true;
      wall.add(tower);

      // Tower pyramid slate roof
      const roof = new THREE.Mesh(new THREE.ConeGeometry(2.65, 2.0, 4), this.sharedSlateMat);
      roof.rotation.y = Math.PI / 4;
      roof.position.set(side * 7.2, 6.1, 0);
      roof.castShadow = !this.isSoftwareGl;
      wall.add(roof);

      // Hanging Hardburg mountain-crest banner facing courtyard (-Z)
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 2.3), bannerMat);
      banner.position.set(side * 7.2, 3.45, -1.68);
      banner.rotation.y = Math.PI;
      wall.add(banner);
    }

    // Gate piers & open iron-bound oak gate doors
    for (const side of [-1, 1]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(1.4, 3.8, 2.3), this.towerStoneMat);
      pier.position.set(side * 4.5, 1.9, 0);
      pier.castShadow = !this.isSoftwareGl;
      wall.add(pier);

      const pierSnow = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.12, 2.15), this.snowTrimMat);
      pierSnow.position.set(side * 4.5, 3.86, 0);
      wall.add(pierSnow);

      const door = new THREE.Mesh(new THREE.BoxGeometry(2.7, 3.1, 0.26), timberMat);
      door.position.set(side * 3.1, 1.55, 1.15);
      door.rotation.y = side * -0.58;
      door.castShadow = !this.isSoftwareGl;
      wall.add(door);
    }

    // Dynamic wall-upgrade scaffolding / reinforced buttress group
    this.wallUpgradeGroup = new THREE.Group();
    wall.add(this.wallUpgradeGroup);
    this.rebuildWallUpgrades();

    this.scene.add(wall);
    this.boxColliders.push({ minX: -25, maxX: -4.2, minZ: 18.6, maxZ: 22.8 });
    this.boxColliders.push({ minX: 4.2, maxX: 25, minZ: 18.6, maxZ: 22.8 });
  }

  private rebuildWallUpgrades() {
    while (this.wallUpgradeGroup.children.length > 0) {
      const child = this.wallUpgradeGroup.children[0];
      this.wallUpgradeGroup.remove(child);
    }

    const timberMat = new THREE.MeshStandardMaterial({
      map: this.surfaces.darkTimber,
      roughness: 0.88,
    });
    const stoneMat = this.towerStoneMat;
    const bannerMat = new THREE.MeshStandardMaterial({
      map: this.surfaces.bannerCrest,
      side: THREE.DoubleSide,
    });

    if (this.wallLv === 1) {
      // Lv.1 Wooden repair scaffolding along the right inner wall (reflects chapter 1 story!)
      for (const sx of [-11.5, -8.5, 8.5, 11.5]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.8, 6), timberMat);
        pole.position.set(sx, 1.9, -1.65);
        this.wallUpgradeGroup.add(pole);
      }
      for (const side of [-1, 1]) {
        const plank = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.14, 0.9), timberMat);
        plank.position.set(side * 10.0, 2.4, -1.5);
        this.wallUpgradeGroup.add(plank);
      }
    } else {
      // Lv.2+ Reinforced stone buttresses + extra Hardburg golden banners
      for (const sx of [-11.0, -8.0, 8.0, 11.0]) {
        const buttress = new THREE.Mesh(new THREE.BoxGeometry(1.1, 3.6, 1.1), stoneMat);
        buttress.position.set(sx, 1.8, -1.35);
        buttress.castShadow = !this.isSoftwareGl;
        this.wallUpgradeGroup.add(buttress);
      }
      for (const sx of [-9.5, 9.5]) {
        const banner = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 2.0), bannerMat);
        banner.position.set(sx, 3.1, -1.25);
        banner.rotation.y = Math.PI;
        this.wallUpgradeGroup.add(banner);
      }
    }
  }

  private buildCourtyardPropsAndBraziers() {
    const ironMat = new THREE.MeshStandardMaterial({
      color: 0x2c2f33,
      roughness: 0.55,
      metalness: 0.72,
    });
    const stoneMat = new THREE.MeshStandardMaterial({
      map: this.surfaces.stoneMasonry,
      roughness: 0.9,
    });
    const timberMat = new THREE.MeshStandardMaterial({
      map: this.surfaces.darkTimber,
      roughness: 0.88,
    });
    const emberMat = new THREE.MeshStandardMaterial({
      color: 0xff5a1a,
      emissive: 0xff6b20,
      emissiveIntensity: 1.9,
      roughness: 0.5,
    });

    // 5 Composite 3D Wrought-Iron Fire Braziers
    const brazierCoords: [number, number, boolean][] = [
      [-3.8, 2.1, true],
      [3.8, 2.1, false],
      [0, -4.4, false],
      [-4.1, 14.0, true],
      [4.1, 14.0, false],
    ];

    brazierCoords.forEach(([bx, bz, hasLight], idx) => {
      const g = new THREE.Group();
      g.position.set(bx, 0, bz);

      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.65, 0.14, 8), stoneMat);
      pad.position.y = 0.07;
      g.add(pad);

      for (let l = 0; l < 3; l++) {
        const ang = (l / 3) * Math.PI * 2;
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.15, 6), ironMat);
        leg.position.set(Math.cos(ang) * 0.28, 0.62, Math.sin(ang) * 0.28);
        leg.rotation.z = -Math.cos(ang) * 0.14;
        leg.rotation.x = Math.sin(ang) * 0.14;
        g.add(leg);
      }

      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.24, 0.34, 8), ironMat);
      bowl.position.y = 1.18;
      bowl.castShadow = !this.isSoftwareGl;
      g.add(bowl);

      const ember = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 6), emberMat);
      ember.scale.set(1, 0.45, 1);
      ember.position.y = 1.32;
      g.add(ember);

      const flameMatA = new THREE.SpriteMaterial({
        map: this.surfaces.flameSprite,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const flameA = new THREE.Sprite(flameMatA);
      flameA.position.set(0, 1.72, 0);
      flameA.scale.set(0.95, 1.25, 1);
      g.add(flameA);

      const flameMatB = new THREE.SpriteMaterial({
        map: this.surfaces.flameSprite,
        color: 0xffd27d,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const flameB = new THREE.Sprite(flameMatB);
      flameB.position.set(0.06, 1.65, 0.05);
      flameB.scale.set(0.68, 0.96, 1);
      g.add(flameB);

      let light: THREE.PointLight | undefined;
      if (hasLight) {
        light = new THREE.PointLight(0xff9238, 7.5, 18, 1.7);
        light.position.set(0, 2.2, 0);
        g.add(light);
      }

      this.scene.add(g);
      this.circleColliders.push({ x: bx, z: bz, r: 0.75 });
      this.braziers.push({ flameA, flameB, light, baseIntensity: 7.5, phase: idx * 1.4 });
    });

    // Multi-part 3D Wooden Supply Wagon (South-West courtyard)
    const wagon = new THREE.Group();
    wagon.position.set(-10.2, 0, 8.2);
    wagon.rotation.y = 0.42;

    const bed = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.24, 1.65), timberMat);
    bed.position.y = 0.85;
    bed.castShadow = !this.isSoftwareGl;
    wagon.add(bed);

    for (const sz of [-0.78, 0.78]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(2.86, 0.58, 0.1), timberMat);
      rail.position.set(0, 1.22, sz);
      wagon.add(rail);
    }

    const sackMat = new THREE.MeshStandardMaterial({ color: 0xc2b08d, roughness: 0.94 });
    for (const [sx, sy, sz] of [[-0.5, 1.22, -0.2], [0.45, 1.24, 0.15], [-0.1, 1.56, 0.0]]) {
      const sack = new THREE.Mesh(new THREE.DodecahedronGeometry(0.45, 1), sackMat);
      sack.scale.set(1.25, 0.72, 0.95);
      sack.position.set(sx, sy, sz);
      wagon.add(sack);
    }

    const wheelGeo = new THREE.TorusGeometry(0.56, 0.08, 6, 12);
    for (const wx of [-0.95, 0.95]) {
      for (const wz of [-0.9, 0.9]) {
        const wheel = new THREE.Mesh(wheelGeo, timberMat);
        wheel.position.set(wx, 0.56, wz);
        wheel.castShadow = !this.isSoftwareGl;
        wagon.add(wheel);
      }
    }
    this.scene.add(wagon);
    this.circleColliders.push({ x: -10.2, z: 8.2, r: 2.1 });

    // Clusters of 3D Oak Barrels & Supply Crates near landmarks
    const barrelGeo = new THREE.CylinderGeometry(0.32, 0.36, 0.84, 10);
    const crateGeo = new THREE.BoxGeometry(0.86, 0.82, 0.86);
    const props: Array<{ type: 'barrel' | 'crate'; x: number; z: number; rot?: number }> = [
      { type: 'barrel', x: -11.4, z: -4.2 },
      { type: 'barrel', x: -10.6, z: -4.5 },
      { type: 'crate', x: 9.8, z: -6.8, rot: 0.25 },
      { type: 'barrel', x: 9.2, z: -6.1 },
      { type: 'crate', x: 9.9, z: 4.1, rot: -0.3 },
      { type: 'barrel', x: 10.6, z: 4.5 },
      { type: 'crate', x: -6.5, z: 13.6, rot: 0.15 },
      { type: 'barrel', x: -5.7, z: 13.8 },
    ];
    for (const p of props) {
      const m = new THREE.Mesh(p.type === 'barrel' ? barrelGeo : crateGeo, timberMat);
      m.position.set(p.x, p.type === 'barrel' ? 0.42 : 0.41, p.z);
      if (p.rot) m.rotation.y = p.rot;
      m.castShadow = !this.isSoftwareGl;
      m.receiveShadow = true;
      this.scene.add(m);
    }
  }

  private buildSnowSystem() {
    const count = this.isSoftwareGl ? 140 : 280;
    this.snowPositions = new Float32Array(count * 3);
    this.snowSpeeds = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      this.snowPositions[i * 3] = (Math.random() - 0.5) * 62;
      this.snowPositions[i * 3 + 1] = Math.random() * 20 + 0.5;
      this.snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 52;
      this.snowSpeeds[i] = 1.2 + Math.random() * 1.4;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.snowPositions, 3));
    const mat = new THREE.PointsMaterial({
      map: this.surfaces.snowParticle,
      size: 0.34,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      color: 0xf4f8fc,
    });
    this.snowPoints = new THREE.Points(geo, mat);
    this.scene.add(this.snowPoints);
  }

  private createActorVisual(
    height: number,
    placeholderColor: string,
    placeholderAccent: string
  ): ActorVisual {
    const root = new THREE.Group();

    const shadowGeo = new THREE.PlaneGeometry(1.7, 1.1);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: this.surfaces.contactShadow,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    });
    const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    shadowMesh.position.y = 0.03;
    root.add(shadowMesh);

    const placeholderTex = createPlaceholderActorTexture(placeholderColor, placeholderAccent);
    this.ownedTextures.add(placeholderTex);
    const spriteMat = new THREE.MeshStandardMaterial({
      map: placeholderTex,
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.86,
      metalness: 0.04,
      envMapIntensity: 0.65,
    });
    const aspect = 0.72;
    // Normalized height x height plane so switching directional poses adjusts width via scale.x with zero geometry allocation!
    const spriteGeo = new THREE.PlaneGeometry(height, height);
    spriteGeo.translate(0, height / 2, 0); // Pivot at boots (y = 0)
    const spriteMesh = new THREE.Mesh(spriteGeo, spriteMat);
    spriteMesh.position.y = 0.02;
    spriteMesh.scale.set(aspect, 1, 1);
    spriteMesh.castShadow = !this.isSoftwareGl;
    spriteMesh.receiveShadow = true;
    root.add(spriteMesh);

    return {
      root,
      spriteMesh,
      spriteMat,
      shadowMesh,
      baseHeight: height,
      aspect,
      facing: 1,
    };
  }

  private applyCutoutToActor(visual: ActorVisual, tex: THREE.CanvasTexture, aspect: number) {
    visual.aspect = aspect;
    visual.spriteMat.map = tex;
    visual.spriteMat.needsUpdate = true;
    visual.spriteMesh.scale.set(visual.facing * aspect, 1, 1);
  }

  private applyDirectionalVisual(
    visual: ActorVisual,
    sheet: DirectionalSpriteSet | null,
    anim: ActorAnimState,
    elapsed: number,
    walkPhase: number,
    phaseOffset = 0
  ) {
    let flip: 1 | -1 = visual.facing;
    let activeAspect = visual.aspect;

    if (sheet) {
      let strip: StripCutoutResult;
      let frameIdx: number = anim.frameIndex;

      if (anim.dir === 'front') {
        strip = sheet.front;
        flip = 1;
      } else if (anim.dir === 'back') {
        strip = sheet.back;
        flip = 1;
      } else if (anim.dir === 'right') {
        if (anim.motion === 'idle' && sheet.idleSide && sheet.idleSide.frames.length > 0) {
          strip = sheet.idleSide;
          frameIdx = Math.floor((elapsed + phaseOffset) * 4.5) % strip.frames.length;
        } else {
          strip = anim.motion === 'run' && sheet.runSide ? sheet.runSide : sheet.side;
        }
        flip = 1;
      } else {
        if (anim.motion === 'idle' && sheet.idleSide && sheet.idleSide.frames.length > 0) {
          strip = sheet.idleSide;
          frameIdx = Math.floor((elapsed + phaseOffset) * 4.5) % strip.frames.length;
        } else {
          strip = anim.motion === 'run' && sheet.runSide ? sheet.runSide : sheet.side;
        }
        flip = -1;
      }

      const frameTex = strip.frames[frameIdx] ?? strip.frames[0];
      if (frameTex && visual.spriteMat.map !== frameTex) {
        visual.spriteMat.map = frameTex;
        visual.spriteMat.needsUpdate = true;
      }
      activeAspect = strip.aspect;
    }

    const isMoving = anim.motion !== 'idle';
    const isRunning = anim.motion === 'run';
    const isStrideFrame = isMoving && anim.frameIndex !== 1;

    // Gentle vertical step cadence without ANY pendulum left-right wobble or head-bob!
    const stepLift = isMoving
      ? (isStrideFrame ? (isRunning ? 0.055 : 0.032) : 0.008) +
        Math.abs(Math.sin(walkPhase)) * (isRunning ? 0.03 : 0.016)
      : 0;

    const breath = 1 + Math.sin(elapsed * 2.2 + phaseOffset) * 0.011;
    const squashY = isMoving ? 1 + (isStrideFrame ? 0.014 : -0.01) : breath;
    const squashX = isMoving ? 1 + (isStrideFrame ? -0.01 : 0.008) : 1.0;

    visual.spriteMesh.position.y = 0.02 + stepLift;
    visual.spriteMesh.rotation.z = 0; // Rock-steady torso & head: zero side-to-side paper wobble!
    visual.spriteMesh.scale.set(flip * activeAspect * squashX, squashY, 1);

    const shScale = (isRunning ? 1.06 : 1.0) - stepLift * 0.45;
    visual.shadowMesh.scale.set(shScale, 1, shScale);
  }

  private buildGaron() {
    this.garonVisual = this.createActorVisual(CHAR_HEIGHT, '#34485E', '#E6B84C');
    this.garonVisual.root.position.set(this.playerX, 0, this.playerZ);
    this.garonVisual.root.visible = !this.tourMode;
    this.scene.add(this.garonVisual.root);
  }

  private getActiveNpcDefs(): TownNpcDef[] {
    const list = [...BASE_NPCS];
    for (const hid of this.recruitedHeroes) {
      const ally = ALLY_TOWN_NPCS[hid];
      if (ally) list.push(ally);
    }
    return list;
  }

  private rebuildNamedNpcs() {
    // Clean old NPCs cleanly
    for (const entry of this.namedNpcs) {
      entry.visual.spriteMesh.geometry.dispose();
      entry.visual.spriteMat.dispose();
      entry.normalTex.dispose();
      entry.highlightTex.dispose();
      entry.hitProxy.geometry.dispose();
      (entry.hitProxy.material as THREE.Material).dispose();
    }
    this.namedNpcs = [];
    while (this.npcGroup.children.length > 0) {
      this.npcGroup.remove(this.npcGroup.children[0]);
    }

    const defs = this.getActiveNpcDefs();
    for (const def of defs) {
      const visual = this.createActorVisual(CHAR_HEIGHT, '#5A4A3E', '#C8A464');
      visual.root.position.set(def.x, 0, def.z);
      // Face inward toward plaza
      visual.facing = def.x > 0 ? -1 : 1;

      // Floating Korean parchment nameplate above NPC head (hidden on TitleScreen tour)
      const normalTex = createNameplateTexture(def.name, def.role, false);
      const highlightTex = createNameplateTexture(def.name, def.role, true);
      const npMat = new THREE.SpriteMaterial({
        map: normalTex,
        transparent: true,
        depthTest: false,
      });
      const nameplate = new THREE.Sprite(npMat);
      nameplate.position.set(0, CHAR_HEIGHT + 0.65, 0);
      nameplate.scale.set(2.85, 0.72, 1);
      nameplate.renderOrder = 20;
      nameplate.visible = !this.tourMode;
      visual.root.add(nameplate);
      visual.nameplate = nameplate;

      // Invisible clickable hit cylinder for easy mouse clicking
      const hitProxy = new THREE.Mesh(
        new THREE.CylinderGeometry(0.9, 0.9, CHAR_HEIGHT + 0.5, 8),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitProxy.position.set(0, (CHAR_HEIGHT + 0.5) / 2, 0);
      hitProxy.userData.npcId = def.id;
      visual.root.add(hitProxy);

      this.npcGroup.add(visual.root);

      const entry: NamedNpcEntry = {
        def,
        visual,
        hitProxy,
        normalTex,
        highlightTex,
        highlighted: false,
      };
      this.namedNpcs.push(entry);

      // Apply already-cached turnaround, ally idle loop, or cutout if loaded
      if (def.actionHeroId) {
        const allyStrip = this.allyIdleCache.get(def.actionHeroId);
        if (allyStrip && allyStrip.frames.length > 0) {
          entry.idleStrip = allyStrip;
          this.applyCutoutToActor(visual, allyStrip.frames[0], allyStrip.aspect);
          continue;
        }
      }
      if (def.spriteKey === 'barat' || def.spriteKey === 'martha' || def.spriteKey === 'ella') {
        const ta = this.shopTurnaroundCache.get(def.spriteKey);
        if (ta) {
          entry.turnaround = ta;
          this.applyCutoutToActor(visual, ta.side, ta.aspect);
          continue;
        }
      }
      const cacheKey = this.npcCacheKey(def);
      const cached = this.cutoutCache.get(cacheKey);
      if (cached) {
        this.applyCutoutToActor(visual, cached.texture, cached.aspect);
      }
    }
  }

  private npcCacheKey(def: TownNpcDef): string {
    return def.tint ? `${def.spriteKey}_${def.tint.join('_')}` : def.spriteKey;
  }

  private buildWanderingVillagers() {
    // 5 completely distinct Hans-quality northern villagers (3 female + 2 male) walking natural plaza loops
    const routes: Array<{
      villagerId: UniqueVillagerId;
      waypoints: [number, number][];
      heightScale: number;
      speed: number;
      primaryColor: string;
      accentColor: string;
    }> = [
      {
        villagerId: 'maiden',
        waypoints: [[-6.2, -5.8], [6.2, -5.8], [6.6, 4.4], [-6.2, 4.4]],
        heightScale: 0.96,
        speed: 1.5,
        primaryColor: '#5B6F82',
        accentColor: '#D9CBB5',
      },
      {
        villagerId: 'matron',
        waypoints: [[7.8, -1.6], [6.8, 6.2], [-3.8, 7.8], [-7.6, 2.2]],
        heightScale: 0.96,
        speed: 1.35,
        primaryColor: '#6D353C',
        accentColor: '#E8DEC8',
      },
      {
        villagerId: 'girl',
        waypoints: [[-8.4, -7.4], [-1.2, -7.8], [5.4, -8.2], [7.8, -3.5]],
        heightScale: 0.92,
        speed: 1.52,
        primaryColor: '#5A6B42',
        accentColor: '#E5DCC5',
      },
      {
        villagerId: 'guard',
        waypoints: [[-6.2, 10.6], [0.8, 10.2], [7.2, 10.4], [6.0, 5.4]],
        heightScale: 1.12, // Accounts for tall upright patrol spear above kettle helm
        speed: 1.38,
        primaryColor: '#36495E',
        accentColor: '#7A634B',
      },
      {
        villagerId: 'merchant',
        waypoints: [[4.8, -4.6], [8.8, 1.8], [5.4, 8.2], [5.6, 2.4]],
        heightScale: 0.98,
        speed: 1.4,
        primaryColor: '#9E733B',
        accentColor: '#6E5A42',
      },
    ];

    for (const r of routes) {
      const visual = this.createActorVisual(
        CHAR_HEIGHT * r.heightScale,
        r.primaryColor,
        r.accentColor
      );
      const [sx, sz] = r.waypoints[0];
      visual.root.position.set(sx, 0, sz);
      this.scene.add(visual.root);

      const next = r.waypoints[1];
      this.villagers.push({
        villagerId: r.villagerId,
        visual,
        anim: createActorAnimState('front'),
        sheet: null,
        x: sx,
        z: sz,
        targetX: next[0],
        targetZ: next[1],
        speed: r.speed,
        waitTimer: Math.random() * 1.4,
        walkPhase: Math.random() * Math.PI * 2,
        waypoints: r.waypoints,
        wpIdx: 1,
      });
    }
  }

  private async loadHd2dSpritesAsync() {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    // 0. Keep-matched hand-drawn watercolor stone masonry & mossy slate roof textures with aspect-matched UV tiling!
    const makeTiledTex = (img: HTMLImageElement, rx: number, ry: number): THREE.Texture => {
      const tex = new THREE.Texture(img);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(rx, ry);
      tex.anisotropy = Math.min(8, maxAniso);
      tex.needsUpdate = true;
      this.ownedTextures.add(tex);
      return tex;
    };

    const archJob = (async () => {
      try {
        const [stoneImg, slateImg] = await Promise.all([
          loadImageElement(HD2D_ARTWORK.stoneWall),
          loadImageElement(HD2D_ARTWORK.slateRoof),
        ]);
        if (this.disposed) return;

        // Aspect-matched repeats so every stone block matches Hardburg Keep's exact scale without stretching!
        this.wallCurtainStoneMat.map = makeTiledTex(stoneImg, 3.8, 0.85);
        this.wallCurtainStoneMat.needsUpdate = true;

        this.towerStoneMat.map = makeTiledTex(stoneImg, 1.0, 1.45);
        this.towerStoneMat.needsUpdate = true;

        this.wellStoneMat.map = makeTiledTex(stoneImg, 2.4, 0.45);
        this.wellStoneMat.needsUpdate = true;

        this.merlonStoneMat.map = makeTiledTex(stoneImg, 0.5, 0.35);
        this.merlonStoneMat.needsUpdate = true;

        this.sharedSlateMat.map = makeTiledTex(slateImg, 2.0, 1.25);
        this.sharedSlateMat.needsUpdate = true;
      } catch {
        // Keep procedural watercolor stone/slate fallback
      }
    })();

    // 1. Building cutout facades (Keep, Forge, Inn, Potion)
    const buildingKeys: Array<'keep' | 'forge' | 'inn' | 'potion'> = ['keep', 'forge', 'inn', 'potion'];
    const buildingJobs = buildingKeys.map(async (key) => {
      try {
        const customImg = this.customAssets[key];
        const img = customImg ?? (await loadImageElement(HD2D_ARTWORK[key]));
        if (this.disposed) return;
        const { texture, aspect } = createCutoutTexture(img, 820, maxAniso, {
          whiteThreshold: 222,
          chromaThreshold: 30,
        });
        this.ownedTextures.add(texture);
        const mesh = this.buildingFacades[key];
        if (mesh) {
          const mat = mesh.material as THREE.MeshStandardMaterial;
          const prevGeo = mesh.geometry as THREE.PlaneGeometry;
          const h = prevGeo.parameters.height;
          const w = h * aspect;
          mesh.geometry.dispose();
          mesh.geometry = new THREE.PlaneGeometry(w, h);
          mat.map = texture;
          mat.visible = true;
          mat.needsUpdate = true;
        }
      } catch {
        // 3D architectural body remains cleanly visible if image load fails
      }
    });

    // 2. Protagonist Garon 4-directional walk + sprint sheet (or custom uploaded skin in Asset Studio)
    const registerStrip = (strip: StripCutoutResult): StripCutoutResult => {
      for (const tex of strip.frames) {
        this.ownedTextures.add(tex);
      }
      return strip;
    };

    const garonJob = (async () => {
      try {
        if (this.customAssets.garon) {
          const customImg = this.customAssets.garon;
          const imgRatio =
            (customImg.naturalWidth || customImg.width || 1) /
            Math.max(1, customImg.naturalHeight || customImg.height || 1);
          if (imgRatio > 1.45) {
            // Custom 3-frame horizontal walk strip uploaded in Asset Studio!
            const strip = registerStrip(
              sliceHorizontalStripIntoFrames(customImg, 3, 1152, maxAniso)
            );
            this.garonSheet = { front: strip, back: strip, side: strip };
            this.applyDirectionalVisual(
              this.garonVisual,
              this.garonSheet,
              this.garonAnim,
              this.elapsed,
              this.walkPhase
            );
          } else {
            // Custom single standing portrait uploaded in Asset Studio
            this.garonSheet = null;
            const { texture, aspect } = createCutoutTexture(customImg, 512, maxAniso, {
              whiteThreshold: 218,
              chromaThreshold: 34,
            });
            this.ownedTextures.add(texture);
            this.applyCutoutToActor(this.garonVisual, texture, aspect);
          }
          return;
        }

        if (this.defaultGaronSheet) {
          this.garonSheet = this.defaultGaronSheet;
          this.applyDirectionalVisual(
            this.garonVisual,
            this.garonSheet,
            this.garonAnim,
            this.elapsed,
            this.walkPhase
          );
          return;
        }

        const [frontImg, backImg, garonAction] = await Promise.all([
          loadImageElement(HD2D_SHEETS.garon.front),
          loadImageElement(HD2D_SHEETS.garon.back),
          loadHeroActionSheet('garon'),
        ]);
        if (this.disposed) return;

        const sheet: DirectionalSpriteSet = {
          front: registerStrip(sliceHorizontalStripIntoFrames(frontImg, 3, 1152, maxAniso)),
          back: registerStrip(sliceHorizontalStripIntoFrames(backImg, 3, 1152, maxAniso)),
          side: registerStrip(
            heroFramesToStripCutout(garonAction.walk, maxAniso, { stripBottomShadow: true })
          ),
          runSide: registerStrip(
            heroFramesToStripCutout(garonAction.run, maxAniso, { stripBottomShadow: true })
          ),
          idleSide: registerStrip(
            heroFramesToStripCutout(garonAction.idle, maxAniso, { stripBottomShadow: true })
          ),
        };
        this.defaultGaronSheet = sheet;
        if (!this.customAssets.garon) {
          this.garonSheet = sheet;
          this.applyDirectionalVisual(
            this.garonVisual,
            this.garonSheet,
            this.garonAnim,
            this.elapsed,
            this.walkPhase
          );
        }
      } catch {
        // Fallback to single Garon standing cutout if directional sheets fail
        try {
          const fallbackImg = await loadImageElement(HD2D_ARTWORK.garon);
          if (this.disposed) return;
          const { texture, aspect } = createCutoutTexture(fallbackImg, 512, maxAniso, {
            whiteThreshold: 218,
            chromaThreshold: 34,
          });
          this.ownedTextures.add(texture);
          this.applyCutoutToActor(this.garonVisual, texture, aspect);
        } catch {
          // Keep placeholder
        }
      }
    })();

    // 3. Named NPCs, Shopkeeper 3-Angle Turnarounds, Recruited Allies & 5 Unique 4-Directional Villagers
    const npcSpriteKeys: Array<'hans' | 'barat' | 'martha' | 'ella' | 'edan' | 'villager'> = [
      'hans',
      'barat',
      'martha',
      'ella',
      'edan',
      'villager',
    ];
    const baseImgs = new Map<string, HTMLImageElement>();

    const neededAllies = new Set<ActionSheetHeroId>();
    for (const entry of this.namedNpcs) {
      if (entry.def.actionHeroId) neededAllies.add(entry.def.actionHeroId);
    }

    const uniqueVillagerIds = Array.from(new Set(this.villagers.map((v) => v.villagerId)));

    await Promise.all([
      archJob,
      ...buildingJobs,
      garonJob,
      ...npcSpriteKeys.map(async (k) => {
        try {
          const img = await loadImageElement(HD2D_ARTWORK[k]);
          baseImgs.set(k, img);
        } catch {
          // Ignore individual failures
        }
      }),
      ...Array.from(neededAllies).map(async (hid) => {
        if (this.allyIdleCache.has(hid)) return;
        try {
          const sheet = await loadHeroActionSheet(hid);
          if (this.disposed) return;
          const strip = registerStrip(
            heroFramesToStripCutout(sheet.idle, maxAniso, { stripBottomShadow: true })
          );
          this.allyIdleCache.set(hid, strip);
        } catch {
          // Fallback to base sprite
        }
      }),
      (async () => {
        if (this.shopTurnaroundCache.size >= 3) return;
        try {
          const turnarounds = await loadShopNpcTurnarounds(maxAniso);
          if (this.disposed) return;
          (['barat', 'martha', 'ella'] as const).forEach((key) => {
            const ta = turnarounds[key];
            this.ownedTextures.add(ta.front);
            this.ownedTextures.add(ta.side);
            this.ownedTextures.add(ta.back);
            this.shopTurnaroundCache.set(key, ta);
          });
        } catch {
          // Fallback to single cutout below
        }
      })(),
      ...uniqueVillagerIds.map(async (vid) => {
        const cacheKey = `unique_villager_${vid}`;
        if (this.villagerSheetCache.has(cacheKey)) return;
        try {
          const loaded = await loadUniqueVillagerDirectionalSheet(vid, maxAniso);
          if (this.disposed) return;
          const sheet: DirectionalSpriteSet = {
            front: registerStrip(loaded.front),
            back: registerStrip(loaded.back),
            side: registerStrip(loaded.side),
          };
          this.villagerSheetCache.set(cacheKey, sheet);
        } catch {
          // Fallback to single villager cutout below
        }
      }),
    ]);

    if (this.disposed) return;

    // Apply cutouts, 3-angle turnarounds (Barat/Martha/Ella), or live ally idle loops to Named NPCs
    for (const entry of this.namedNpcs) {
      if (entry.def.actionHeroId) {
        const allyStrip = this.allyIdleCache.get(entry.def.actionHeroId);
        if (allyStrip && allyStrip.frames.length > 0) {
          entry.idleStrip = allyStrip;
          this.applyCutoutToActor(entry.visual, allyStrip.frames[0], allyStrip.aspect);
          continue;
        }
      }
      if (
        entry.def.spriteKey === 'barat' ||
        entry.def.spriteKey === 'martha' ||
        entry.def.spriteKey === 'ella'
      ) {
        const ta = this.shopTurnaroundCache.get(entry.def.spriteKey);
        if (ta) {
          entry.turnaround = ta;
          this.applyCutoutToActor(entry.visual, ta.side, ta.aspect);
          continue;
        }
      }
      const img = baseImgs.get(entry.def.spriteKey);
      if (!img) continue;
      const cacheKey = this.npcCacheKey(entry.def);
      let cached = this.cutoutCache.get(cacheKey);
      if (!cached) {
        cached = createCutoutTexture(img, 512, maxAniso, {
          tint: entry.def.tint,
          whiteThreshold: 218,
          chromaThreshold: 34,
        });
        this.ownedTextures.add(cached.texture);
        this.cutoutCache.set(cacheKey, cached);
      }
      this.applyCutoutToActor(entry.visual, cached.texture, cached.aspect);
    }

    // Apply each villager's unique Hans-quality 4-directional walking sheet!
    const fallbackVillagerImg = baseImgs.get('villager');
    for (const v of this.villagers) {
      const sheet = this.villagerSheetCache.get(`unique_villager_${v.villagerId}`);
      if (sheet) {
        v.sheet = sheet;
        this.applyDirectionalVisual(v.visual, v.sheet, v.anim, this.elapsed, v.walkPhase);
      } else if (fallbackVillagerImg) {
        let cached = this.cutoutCache.get('villager');
        if (!cached) {
          cached = createCutoutTexture(fallbackVillagerImg, 448, maxAniso, {
            whiteThreshold: 218,
            chromaThreshold: 34,
          });
          this.ownedTextures.add(cached.texture);
          this.cutoutCache.set('villager', cached);
        }
        this.applyCutoutToActor(v.visual, cached.texture, cached.aspect);
      }
    }

    // Apply custom groundTile override if uploaded
    this.applyCustomGroundTile();
  }

  private applyCustomGroundTile() {
    if (this.customAssets.groundTile) {
      const tex = new THREE.Texture(this.customAssets.groundTile);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(8, 7);
      tex.needsUpdate = true;
      this.ownedTextures.add(tex);
      this.groundCourtyardMat.map = tex;
      this.groundCourtyardMat.needsUpdate = true;
    } else {
      this.groundCourtyardMat.map = this.surfaces.courtyardGround;
      this.groundCourtyardMat.needsUpdate = true;
    }
  }

  private applyLightingPreset(mode: LightingMode) {
    this.lightingMode = mode;
    if (mode === 'day') {
      // Balanced northern overcast-sun watercolor lighting (rich stone & ink contrast, never chalky)
      this.scene.background = new THREE.Color(0x9fb3c4);
      this.fog.color.setHex(0x9fb3c4);
      this.fog.density = 0.0074;
      this.hemiLight.color.setHex(0xb8cde0);
      this.hemiLight.groundColor.setHex(0x524539);
      this.hemiLight.intensity = 0.56;
      this.sunLight.color.setHex(0xffe9cd);
      this.sunLight.intensity = 1.08;
      this.sunLight.position.set(22, 32, 24);
      this.rimLight.color.setHex(0x88aacb);
      this.rimLight.intensity = 0.32;
      this.renderer.toneMappingExposure = 0.94;
    } else if (mode === 'sunset') {
      this.scene.background = new THREE.Color(0xae7559);
      this.fog.color.setHex(0xae7559);
      this.fog.density = 0.0082;
      this.hemiLight.color.setHex(0xf2b285);
      this.hemiLight.groundColor.setHex(0x493328);
      this.hemiLight.intensity = 0.58;
      this.sunLight.color.setHex(0xffb26c);
      this.sunLight.intensity = 1.38;
      this.sunLight.position.set(-28, 16, 18);
      this.rimLight.color.setHex(0x8294bc);
      this.rimLight.intensity = 0.42;
      this.renderer.toneMappingExposure = 0.98;
    } else {
      this.scene.background = new THREE.Color(0x192233);
      this.fog.color.setHex(0x192233);
      this.fog.density = 0.0105;
      this.hemiLight.color.setHex(0x4d6691);
      this.hemiLight.groundColor.setHex(0x1f1916);
      this.hemiLight.intensity = 0.52;
      this.sunLight.color.setHex(0x9ab4e4);
      this.sunLight.intensity = 0.78;
      this.sunLight.position.set(-18, 28, -20);
      this.rimLight.color.setHex(0x6480b0);
      this.rimLight.intensity = 0.3;
      this.renderer.toneMappingExposure = 0.96;
    }

    const brazierBoost = mode === 'night' ? 1.95 : mode === 'sunset' ? 1.35 : 0.95;
    for (const b of this.braziers) {
      b.baseIntensity = 7.5 * brazierBoost;
    }
  }

  // ---- Input & Event Bindings ----
  private onKeyDown = (e: KeyboardEvent) => {
    if (this.tourMode || this.inputLocked) return;
    this.keys[e.code] = true;

    if (e.code === 'KeyE' || e.code === 'Space') {
      const npc = this.getNearbyNpc();
      if (npc) {
        e.preventDefault();
        this.callbacks.onInteractNpc(npc);
      }
    } else if (e.code === 'KeyQ' || e.code === 'BracketLeft') {
      this.rotateCamera(-0.26);
    } else if (e.code === 'KeyR' || e.code === 'BracketRight') {
      this.rotateCamera(0.26);
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keys[e.code] = false;
  };

  private onPointerDown = (e: PointerEvent) => {
    if (this.tourMode || this.inputLocked) return;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    if (e.button === 2) {
      this.isDraggingCamera = true;
      this.lastDragX = e.clientX;
    }
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.isDraggingCamera) return;
    const dx = e.clientX - this.lastDragX;
    this.lastDragX = e.clientX;
    this.targetCameraYaw = THREE.MathUtils.clamp(this.targetCameraYaw - dx * 0.005, -0.68, 0.68);
  };

  private onPointerUp = (e: PointerEvent) => {
    if (e.button === 2) {
      this.isDraggingCamera = false;
      return;
    }
    if (this.tourMode || this.inputLocked || e.button !== 0) return;

    const moved = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    if (moved > 8) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    this._ndc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this._ndc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this._raycaster.setFromCamera(this._ndc, this.camera);

    // 1. Check direct click on an NPC hit cylinder
    const proxies = this.namedNpcs.map((n) => n.hitProxy);
    const hits = this._raycaster.intersectObjects(proxies, false);
    if (hits.length > 0) {
      const npcId = hits[0].object.userData.npcId as string | undefined;
      const found = this.namedNpcs.find((n) => n.def.id === npcId);
      if (found) {
        const dist = Math.hypot(found.def.x - this.playerX, found.def.z - this.playerZ);
        if (dist <= 3.6) {
          this.callbacks.onInteractNpc(found.def);
        } else {
          this.moveTarget = {
            x: THREE.MathUtils.clamp(found.def.x * 0.85, WORLD_MIN_X, WORLD_MAX_X),
            z: THREE.MathUtils.clamp(found.def.z + 1.4, WORLD_MIN_Z, WORLD_MAX_Z),
            talkNpcId: found.def.id,
          };
        }
        return;
      }
    }

    // 2. Otherwise walk smoothly to clicked point on ground plane
    if (this._raycaster.ray.intersectPlane(this._groundPlane, this._hitPoint)) {
      const tx = THREE.MathUtils.clamp(this._hitPoint.x, WORLD_MIN_X, WORLD_MAX_X);
      const tz = THREE.MathUtils.clamp(this._hitPoint.z, WORLD_MIN_Z, WORLD_MAX_Z);
      this.moveTarget = { x: tx, z: tz };
      this.clickMarker.position.set(tx, 0.06, tz);
      this.clickMarker.visible = true;
      this.clickMarkerTimer = 0.8;
    }
  };

  private onContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private onWheel = (e: WheelEvent) => {
    if (this.tourMode || this.inputLocked) return;
    this.targetCameraZoom = THREE.MathUtils.clamp(
      this.targetCameraZoom + Math.sign(e.deltaY) * 0.08,
      0.74,
      1.32
    );
  };

  private handleResize = () => {
    if (this.disposed) return;
    const w = Math.max(1, this.mountEl.clientWidth || window.innerWidth);
    const h = Math.max(1, this.mountEl.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private bindEvents() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', this.handleResize);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('contextmenu', this.onContextMenu);
    dom.addEventListener('wheel', this.onWheel, { passive: true });

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.handleResize());
      this.resizeObserver.observe(this.mountEl);
    }
  }

  // ---- Collision & Movement ----
  private resolvePosition(nextX: number, nextZ: number): [number, number] {
    return resolveCircleAndBoxCollision(
      nextX,
      nextZ,
      0.65,
      this.circleColliders,
      this.boxColliders,
      {
        minX: WORLD_MIN_X,
        maxX: WORLD_MAX_X,
        minZ: WORLD_MIN_Z,
        maxZ: WORLD_MAX_Z,
      }
    );
  }

  private getNearbyNpc(): TownNpcDef | null {
    let best: TownNpcDef | null = null;
    let bestDist = 3.5;
    for (const entry of this.namedNpcs) {
      const d = Math.hypot(entry.def.x - this.playerX, entry.def.z - this.playerZ);
      if (d < bestDist) {
        bestDist = d;
        best = entry.def;
      }
    }
    return best;
  }

  private computeZoneName(): string {
    if (this.playerZ < -6.8) return '하드버그 영주성 앞마당';
    if (this.playerZ > 10.2) return '남쪽 성문 수비대';
    if (this.playerX < -7.5) return '바랏의 대장간 구역';
    if (this.playerX > 7.5 && this.playerZ < 0.8) return '회색 화로 여관 거리';
    if (this.playerX > 7.5 && this.playerZ >= 0.8) return '엘라의 약초 상점가';
    return '그레이 쉘 중앙 광장';
  }

  // ---- Per-Frame Update ----
  private update(dt: number) {
    this.elapsed += dt;

    // 1. Update Garon player movement (when not in TitleScreen tour)
    if (!this.tourMode && !this.inputLocked) {
      let ix = 0;
      let iz = 0;
      if (this.keys['KeyW'] || this.keys['ArrowUp']) iz -= 1;
      if (this.keys['KeyS'] || this.keys['ArrowDown']) iz += 1;
      if (this.keys['KeyA'] || this.keys['ArrowLeft']) ix -= 1;
      if (this.keys['KeyD'] || this.keys['ArrowRight']) ix += 1;

      const sprintHeld = Boolean(this.keys['ShiftLeft'] || this.keys['ShiftRight']);
      let isRunning = sprintHeld;
      let moving = false;
      let moveWorldDx = 0;
      let moveWorldDz = 0;

      if (ix !== 0 || iz !== 0) {
        this.moveTarget = null;
        const len = Math.hypot(ix, iz);
        const nx = ix / len;
        const nz = iz / len;
        // Rotate movement vector by cameraYaw so W always walks forward into the screen!
        const cosY = Math.cos(this.cameraYaw);
        const sinY = Math.sin(this.cameraYaw);
        const worldDx = nx * cosY + nz * sinY;
        const worldDz = -nx * sinY + nz * cosY;
        const speed = isRunning ? 9.6 : 6.2;

        const [rx, rz] = this.resolvePosition(
          this.playerX + worldDx * speed * dt,
          this.playerZ + worldDz * speed * dt
        );
        this.playerX = rx;
        this.playerZ = rz;
        moveWorldDx = worldDx;
        moveWorldDz = worldDz;
        if (Math.abs(nx) > 0.08) this.garonVisual.facing = nx > 0 ? 1 : -1;
        moving = true;
      } else if (this.moveTarget) {
        const dx = this.moveTarget.x - this.playerX;
        const dz = this.moveTarget.z - this.playerZ;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.45) {
          const talkId = this.moveTarget.talkNpcId;
          this.moveTarget = null;
          if (talkId) {
            const found = this.namedNpcs.find((n) => n.def.id === talkId);
            if (found) this.callbacks.onInteractNpc(found.def);
          }
        } else {
          // Sprint automatically on long click-to-move clicks or when holding Shift
          if (dist > 7.5) isRunning = true;
          const speed = isRunning ? 9.6 : 6.2;
          const step = Math.min(dist, speed * dt);
          const dirX = dx / dist;
          const dirZ = dz / dist;
          const [rx, rz] = this.resolvePosition(
            this.playerX + dirX * step,
            this.playerZ + dirZ * step
          );
          this.playerX = rx;
          this.playerZ = rz;
          moveWorldDx = dirX;
          moveWorldDz = dirZ;
          if (Math.abs(dx) > 0.08) this.garonVisual.facing = dx > 0 ? 1 : -1;
          moving = true;
        }
      }

      this.garonAnim = advanceActorAnim(this.garonAnim, {
        worldDx: moveWorldDx,
        worldDz: moveWorldDz,
        cameraYaw: this.cameraYaw,
        isMoving: moving,
        isRunning: isRunning && moving,
        dt,
      });

      if (moving) {
        this.walkPhase += dt * (isRunning ? 15.5 : 10.6);
        this.stepDustCooldown -= dt;
        if (this.stepDustCooldown <= 0) {
          this.stepDustCooldown = isRunning ? 0.11 : 0.24;
          this.spawnFootstepDust(this.playerX, this.playerZ, isRunning);
          if (isRunning) {
            // Extra trailing winter snow puff during sprint
            this.spawnFootstepDust(
              this.playerX - moveWorldDx * 0.32,
              this.playerZ - moveWorldDz * 0.32,
              true
            );
          }
        }
      } else {
        this.walkPhase = 0;
        this.stepDustCooldown = 0;
      }

      this.garonVisual.root.position.set(this.playerX, 0, this.playerZ);
      this.applyDirectionalVisual(
        this.garonVisual,
        this.garonSheet,
        this.garonAnim,
        this.elapsed,
        this.walkPhase
      );

      // Update zone & nearby NPC highlight
      const zone = this.computeZoneName();
      if (zone !== this.currentZone) {
        this.currentZone = zone;
        this.callbacks.onZoneChange(zone);
      }

      const near = this.getNearbyNpc();
      const nearId = near ? near.id : null;
      if (nearId !== this.nearbyNpcId) {
        this.nearbyNpcId = nearId;
        this.callbacks.onNearbyNpcChange(near);
      }

      if (near) {
        this.interactRing.visible = true;
        this.interactRing.position.set(near.x, 0.05, near.z);
        const pulse = 1 + Math.sin(this.elapsed * 4.5) * 0.07;
        this.interactRing.scale.set(pulse, 1, pulse);
      } else {
        this.interactRing.visible = false;
      }

      for (const entry of this.namedNpcs) {
        const shouldHl = entry.def.id === nearId;
        if (entry.highlighted !== shouldHl && entry.visual.nameplate) {
          entry.highlighted = shouldHl;
          const mat = entry.visual.nameplate.material as THREE.SpriteMaterial;
          mat.map = shouldHl ? entry.highlightTex : entry.normalTex;
          mat.needsUpdate = true;
        }
      }
    } else if (!this.tourMode) {
      // Keep gentle idle breathing while dialogue or status modal is open
      this.applyDirectionalVisual(
        this.garonVisual,
        this.garonSheet,
        this.garonAnim,
        this.elapsed,
        0
      );
    }

    // 2. Smooth 3D Camera Follow / TitleScreen Cinematic Tour
    if (this.tourMode) {
      const ang = Math.sin(this.elapsed * 0.16) * 0.38;
      this.cameraYaw = ang;
      this._camPos.set(Math.sin(ang) * 18.5, 11.4 + Math.sin(this.elapsed * 0.22) * 0.8, Math.cos(ang) * 18.5);
      this._camLook.set(Math.sin(this.elapsed * 0.12) * 3.0, 2.2, -3.2);
      this.camera.position.copy(this._camPos);
      this.camera.lookAt(this._camLook);
    } else {
      this.cameraYaw = THREE.MathUtils.damp(this.cameraYaw, this.targetCameraYaw, 7, dt);
      this.cameraZoom = THREE.MathUtils.damp(this.cameraZoom, this.targetCameraZoom, 7, dt);

      const dist = 16.4 * this.cameraZoom;
      const height = 11.8 * this.cameraZoom;
      this._desiredCamPos.set(
        this.playerX + Math.sin(this.cameraYaw) * dist,
        height,
        this.playerZ + Math.cos(this.cameraYaw) * dist
      );
      this._desiredCamLook.set(this.playerX, 2.1, this.playerZ - 2.6);

      this._camPos.set(
        THREE.MathUtils.damp(this._camPos.x, this._desiredCamPos.x, 6.5, dt),
        THREE.MathUtils.damp(this._camPos.y, this._desiredCamPos.y, 6.5, dt),
        THREE.MathUtils.damp(this._camPos.z, this._desiredCamPos.z, 6.5, dt)
      );
      this._camLook.set(
        THREE.MathUtils.damp(this._camLook.x, this._desiredCamLook.x, 7.5, dt),
        THREE.MathUtils.damp(this._camLook.y, this._desiredCamLook.y, 7.5, dt),
        THREE.MathUtils.damp(this._camLook.z, this._desiredCamLook.z, 7.5, dt)
      );
      this.camera.position.copy(this._camPos);
      this.camera.lookAt(this._camLook);
    }

    // 3. Billboard HD-2D Actors cleanly toward camera yaw + uniform distance-compensated nameplates
    this.garonVisual.spriteMesh.rotation.y = this.cameraYaw;

    for (let i = 0; i < this.namedNpcs.length; i++) {
      const n = this.namedNpcs[i];
      n.visual.spriteMesh.rotation.y = this.cameraYaw;
      if (n.idleStrip && n.idleStrip.frames.length > 1) {
        const fIdx = Math.floor((this.elapsed + i * 0.7) * 4.5) % n.idleStrip.frames.length;
        const fTex = n.idleStrip.frames[fIdx];
        if (fTex && n.visual.spriteMat.map !== fTex) {
          n.visual.spriteMat.map = fTex;
          n.visual.spriteMat.needsUpdate = true;
        }
      }
      const breath = 1 + Math.sin(this.elapsed * 2.1 + i * 1.1) * 0.013;
      if (n.turnaround) {
        // Fixed shopkeepers (Barat, Martha, Ella) gaze naturally into the central plaza at idle
        // and smoothly rotate Front / 3/4 Side / Back toward Garon when he approaches!
        const look = resolveFixedNpcLook({
          npcX: n.def.x,
          npcZ: n.def.z,
          playerX: this.playerX,
          playerZ: this.playerZ,
          cameraYaw: this.cameraYaw,
          plazaX: 0,
          plazaZ: 0,
          engageRadius: 6.2,
          tourMode: this.tourMode,
          nativeSideSign: n.turnaround.nativeSideSign,
        });
        const targetTex =
          look.angle === 'front'
            ? n.turnaround.front
            : look.angle === 'back'
              ? n.turnaround.back
              : n.turnaround.side;
        if (n.visual.spriteMat.map !== targetTex) {
          n.visual.spriteMat.map = targetTex;
          n.visual.spriteMat.needsUpdate = true;
        }
        n.visual.spriteMesh.scale.set(look.flipX * n.turnaround.aspect, breath, 1);
      } else {
        // Gently turn toward Garon (camera-relative) when nearby, or face inward toward central well
        const dx = this.playerX - n.def.x;
        const dz = this.playerZ - n.def.z;
        const nearHero = !this.tourMode && Math.hypot(dx, dz) < 5.6;
        const tx = nearHero ? dx : -n.def.x;
        const tz = nearHero ? dz : -n.def.z;
        const camRight = tx * Math.cos(this.cameraYaw) - tz * Math.sin(this.cameraYaw);
        const facing = Math.abs(camRight) > 0.35 ? (camRight >= 0 ? 1 : -1) : n.visual.facing;
        n.visual.spriteMesh.scale.set(facing * n.visual.aspect, breath, 1);
      }

      // Keep floating NPC nameplates a crisp, uniform readable size regardless of 3D camera distance
      if (n.visual.nameplate && !this.tourMode) {
        const camDist = this.camera.position.distanceTo(n.visual.root.position);
        const w = THREE.MathUtils.clamp(camDist * 0.125, 1.55, 3.1);
        n.visual.nameplate.scale.set(w, w * 0.25, 1);
      }
    }

    // 4. Animate dynamic same-scale wandering Gray Shell villagers (obstacle-avoiding 4-directional walk!)
    const worldBounds = {
      minX: WORLD_MIN_X,
      maxX: WORLD_MAX_X,
      minZ: WORLD_MIN_Z,
      maxZ: WORLD_MAX_Z,
    };
    for (let i = 0; i < this.villagers.length; i++) {
      const v = this.villagers[i];
      v.visual.spriteMesh.rotation.y = this.cameraYaw;

      let vMoving = false;
      let vDx = 0;
      let vDz = 0;

      if (v.waitTimer > 0) {
        v.waitTimer -= dt;
      } else {
        const steer = resolveVillagerSteering({
          x: v.x,
          z: v.z,
          targetX: v.targetX,
          targetZ: v.targetZ,
          speed: v.speed,
          dt,
          actorRadius: 0.58,
          circles: this.circleColliders,
          boxes: this.boxColliders,
          bounds: worldBounds,
          preferredTurnSign: i % 2 === 0 ? 1 : -1,
        });
        if (steer.arrived) {
          v.wpIdx = (v.wpIdx + 1) % v.waypoints.length;
          v.targetX = v.waypoints[v.wpIdx][0];
          v.targetZ = v.waypoints[v.wpIdx][1];
          v.waitTimer = 1.6 + (i % 3) * 0.9;
        } else {
          v.x = steer.x;
          v.z = steer.z;
          vDx = steer.moveDx;
          vDz = steer.moveDz;
          v.walkPhase += dt * 7.6;
          if (Math.abs(vDx) > 0.05) v.visual.facing = vDx > 0 ? 1 : -1;
          v.visual.root.position.set(v.x, 0, v.z);
          vMoving = true;
        }
      }

      v.anim = advanceActorAnim(v.anim, {
        worldDx: vDx,
        worldDz: vDz,
        cameraYaw: this.cameraYaw,
        isMoving: vMoving,
        isRunning: false,
        dt,
      });
      this.applyDirectionalVisual(v.visual, v.sheet, v.anim, this.elapsed, v.walkPhase, i * 1.3);
    }

    // 4b. Gentle northern spring shimmer on central 3D well water
    if (this.wellWaterMesh) {
      this.wellWaterMesh.rotation.z = this.elapsed * 0.14;
      this.wellWaterMesh.position.y = 1.12 + Math.sin(this.elapsed * 2.2) * 0.015;
    }

    // 5. Click-to-move ring fade
    if (this.clickMarkerTimer > 0) {
      this.clickMarkerTimer -= dt;
      if (this.clickMarkerTimer <= 0) {
        this.clickMarker.visible = false;
      } else {
        const sc = 0.75 + (1 - this.clickMarkerTimer / 0.8) * 0.7;
        this.clickMarker.scale.set(sc, 1, sc);
        (this.clickMarker.material as THREE.MeshBasicMaterial).opacity =
          (this.clickMarkerTimer / 0.8) * 0.85;
      }
    }

    // 6. Flickering 3D fire braziers
    for (const b of this.braziers) {
      const f1 = Math.sin(this.elapsed * 9.5 + b.phase) * 0.12 + Math.cos(this.elapsed * 15.2 + b.phase) * 0.06;
      b.flameA.scale.set(0.92 + f1 * 0.6, 1.24 + f1 * 1.1, 1);
      b.flameB.scale.set(0.65 - f1 * 0.5, 0.92 + f1 * 0.9, 1);
      if (b.light) {
        b.light.intensity = b.baseIntensity * (1 + f1 * 0.9);
      }
    }

    // 7. Rising Forge chimney smoke
    for (const p of this.smokePuffs) {
      p.age += dt;
      if (p.age >= p.maxAge) p.age -= p.maxAge;
      const t = p.age / p.maxAge;
      p.mesh.position.set(
        p.baseX + Math.sin(t * 4 + p.baseZ) * 0.6 + t * 1.2,
        p.baseY + t * 4.2,
        p.baseZ - t * 0.8
      );
      const sc = 0.75 + t * 2.1;
      p.mesh.scale.set(sc, sc, 1);
      (p.mesh.material as THREE.SpriteMaterial).opacity = Math.sin(t * Math.PI) * 0.34;
    }

    // 7b. Update Garon winter footstep dust puffs
    for (let i = this.footstepDusts.length - 1; i >= 0; i--) {
      const d = this.footstepDusts[i];
      d.age += dt;
      if (d.age >= d.maxAge) {
        this.scene.remove(d.mesh);
        (d.mesh.material as THREE.Material).dispose();
        this.footstepDusts.splice(i, 1);
      } else {
        const t = d.age / d.maxAge;
        d.mesh.position.x += d.vx * dt;
        d.mesh.position.y += d.vy * dt;
        d.mesh.position.z += d.vz * dt;
        const sc = 0.35 + t * 0.55;
        d.mesh.scale.set(sc, sc, 1);
        (d.mesh.material as THREE.SpriteMaterial).opacity = (1 - t) * 0.42;
      }
    }

    // 8. Gentle 3D falling winter snow
    const posAttr = this.snowPoints.geometry.attributes.position as THREE.BufferAttribute;
    const count = this.snowSpeeds.length;
    for (let i = 0; i < count; i++) {
      let y = this.snowPositions[i * 3 + 1] - this.snowSpeeds[i] * dt;
      let x = this.snowPositions[i * 3] + Math.sin(this.elapsed * 0.7 + i) * 0.35 * dt;
      if (y < 0.2) {
        y = 20.5;
        x = (Math.random() - 0.5) * 62;
      }
      this.snowPositions[i * 3] = x;
      this.snowPositions[i * 3 + 1] = y;
    }
    posAttr.needsUpdate = true;

    // 9. Update 2D Minimap at 10Hz
    if (this.miniCanvas && !this.tourMode && this.elapsed - this.lastMiniDraw > 0.1) {
      this.lastMiniDraw = this.elapsed;
      this.renderMinimap();
    }
  }

  private spawnFootstepDust(x: number, z: number, sprint = false) {
    if (this.footstepDusts.length >= 22) return;
    const mat = new THREE.SpriteMaterial({
      map: this.surfaces.snowParticle,
      color: sprint ? 0xf2ece2 : 0xe6dfd3,
      transparent: true,
      opacity: sprint ? 0.52 : 0.4,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(mat);
    sp.position.set(x + (Math.random() - 0.5) * 0.45, 0.14, z + (Math.random() - 0.5) * 0.3);
    const initScale = sprint ? 0.46 : 0.34;
    sp.scale.set(initScale, initScale, 1);
    this.scene.add(sp);
    this.footstepDusts.push({
      mesh: sp,
      vx: (Math.random() - 0.5) * (sprint ? 0.7 : 0.45),
      vy: (sprint ? 0.5 : 0.35) + Math.random() * 0.25,
      vz: (Math.random() - 0.5) * (sprint ? 0.7 : 0.45),
      age: 0,
      maxAge: sprint ? 0.48 : 0.55,
    });
  }

  private renderMinimap() {
    const canvas = this.miniCanvas;
    if (!canvas) return;
    const w = this.miniExpanded ? 360 : 252;
    const h = this.miniExpanded ? 216 : 138;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const toMx = (wx: number) => ((wx + 25) / 50) * w;
    const toMy = (wz: number) => ((wz + 19) / 38) * h;

    // Parchment-dark northern map background
    ctx.fillStyle = '#241E1A';
    ctx.fillRect(0, 0, w, h);

    // Courtyard paths
    ctx.strokeStyle = '#6A5B4B';
    ctx.lineWidth = this.miniExpanded ? 10 : 7;
    ctx.beginPath();
    ctx.moveTo(toMx(0), toMy(-13));
    ctx.lineTo(toMx(0), toMy(16));
    ctx.moveTo(toMx(-14), toMy(-1.5));
    ctx.lineTo(toMx(14), toMy(-5.5));
    ctx.moveTo(toMx(0), toMy(0));
    ctx.lineTo(toMx(14), toMy(6.4));
    ctx.stroke();

    // Central cobblestone plaza circle
    ctx.fillStyle = '#857B6E';
    ctx.beginPath();
    ctx.arc(toMx(0), toMy(0), this.miniExpanded ? 24 : 16, 0, Math.PI * 2);
    ctx.fill();

    // South wall line
    ctx.strokeStyle = '#9E968A';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(toMx(-23), toMy(16.5));
    ctx.lineTo(toMx(-4), toMy(16.5));
    ctx.moveTo(toMx(4), toMy(16.5));
    ctx.lineTo(toMx(23), toMy(16.5));
    ctx.stroke();

    // Landmarks
    for (const b of BUILDING_ANCHORS) {
      const bx = toMx(b.x);
      const by = toMy(b.z);
      ctx.fillStyle = b.id === 'gate' ? '#991B1B' : '#B48B54';
      ctx.strokeStyle = '#181310';
      ctx.lineWidth = 1.5;
      ctx.fillRect(bx - 7, by - 5, 14, 10);
      ctx.strokeRect(bx - 7, by - 5, 14, 10);

      if (this.miniExpanded) {
        ctx.fillStyle = '#F5ECD7';
        ctx.font = '700 10px "Pretendard", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(b.name, bx, by - 8);
      }
    }

    // Wandering villagers (small subtle dots)
    ctx.fillStyle = '#B8A992';
    for (const v of this.villagers) {
      ctx.beginPath();
      ctx.arc(toMx(v.x), toMy(v.z), 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Named NPCs (gold pins)
    for (const n of this.namedNpcs) {
      ctx.fillStyle = n.def.isAlly ? '#60A5FA' : '#E6B84C';
      ctx.beginPath();
      ctx.arc(toMx(n.def.x), toMy(n.def.z), 3.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Protagonist Garon marker (bright emerald/gold chevron)
    const px = toMx(this.playerX);
    const py = toMy(this.playerZ);
    ctx.fillStyle = '#FDE68A';
    ctx.strokeStyle = '#181412';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(px, py, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // ---- Mandatory Software-WebGL Paced Frame Loop ----
  private afterDraw(fn: () => void) {
    if (!this.isSoftwareGl) {
      this.rafId = requestAnimationFrame(fn);
      return;
    }
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = typeof gl.fenceSync === 'function'
      ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
      : null;
    if (!sync) {
      this.timerId = window.setTimeout(fn, 80);
      return;
    }
    gl.flush();
    const poll = () => {
      if (this.disposed || !this.running) {
        gl.deleteSync(sync);
        return;
      }
      if (gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED) {
        this.timerId = window.setTimeout(poll, 5);
        return;
      }
      gl.deleteSync(sync);
      this.timerId = window.setTimeout(fn, 80);
    };
    this.timerId = window.setTimeout(poll, 5);
  }

  private tick = () => {
    if (!this.running || this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameMs) / 1000));
    this.lastFrameMs = now;

    this.update(dt);
    this.renderer.render(this.scene, this.camera);
    this.afterDraw(this.tick);
  };

  // ---- Public API ----
  public start() {
    if (this.running || this.disposed) return;
    this.running = true;
    this.lastFrameMs = performance.now();
    this.tick();
  }

  public setInputLocked(locked: boolean) {
    this.inputLocked = locked;
    if (locked) {
      this.keys = {};
      this.moveTarget = null;
      this.garonAnim = advanceActorAnim(this.garonAnim, {
        worldDx: 0,
        worldDz: 0,
        cameraYaw: this.cameraYaw,
        isMoving: false,
        isRunning: false,
        dt: 0,
      });
    }
  }

  public setLightingMode(mode: LightingMode) {
    this.applyLightingPreset(mode);
  }

  public rotateCamera(deltaYaw: number) {
    this.targetCameraYaw = THREE.MathUtils.clamp(this.targetCameraYaw + deltaYaw, -0.68, 0.68);
  }

  public resetCamera() {
    this.targetCameraYaw = 0;
    this.targetCameraZoom = 1.0;
  }

  public syncProgression(wallLv: number, recruitedHeroes: HeroId[]) {
    if (wallLv !== this.wallLv) {
      this.wallLv = wallLv;
      this.rebuildWallUpgrades();
    }
    const prevKey = this.recruitedHeroes.join(',');
    const nextKey = recruitedHeroes.join(',');
    if (prevKey !== nextKey) {
      this.recruitedHeroes = [...recruitedHeroes];
      this.rebuildNamedNpcs();
      void this.loadHd2dSpritesAsync();
    }
  }

  public updateAssets(assets: CustomAssets) {
    this.customAssets = assets;
    this.garonSheet = null;
    this.applyCustomGroundTile();
    void this.loadHd2dSpritesAsync();
  }

  public setMinimapCanvas(canvas: HTMLCanvasElement | null) {
    this.miniCanvas = canvas;
    if (canvas) this.renderMinimap();
  }

  public setMinimapExpanded(expanded: boolean) {
    this.miniExpanded = expanded;
    this.renderMinimap();
  }

  public handleMinimapClick(nx: number, ny: number) {
    if (this.tourMode || this.inputLocked) return;
    const wx = THREE.MathUtils.clamp(nx * 50 - 25, WORLD_MIN_X, WORLD_MAX_X);
    const wz = THREE.MathUtils.clamp(ny * 38 - 19, WORLD_MIN_Z, WORLD_MAX_Z);
    this.moveTarget = { x: wx, z: wz };
    this.clickMarker.position.set(wx, 0.06, wz);
    this.clickMarker.visible = true;
    this.clickMarkerTimer = 0.8;
  }

  public fastTravelTo(anchorId: BuildingAnchor['id'], openDialog = true) {
    const anchor = BUILDING_ANCHORS.find((b) => b.id === anchorId);
    if (!anchor) return;
    this.moveTarget = null;
    this.playerX = anchor.meetX;
    this.playerZ = anchor.meetZ;
    this.garonVisual.root.position.set(this.playerX, 0, this.playerZ);

    const npc = this.namedNpcs.find((n) => n.def.id === anchor.npcId);
    if (npc) {
      this.callbacks.onNearbyNpcChange(npc.def);
      if (openDialog) {
        this.callbacks.onInteractNpc(npc.def);
      }
    }
    this.renderMinimap();
  }

  public exportManifest() {
    return {
      engine: 'GrayShellHD2DEngine-ThreeJS',
      worldBounds: { minX: WORLD_MIN_X, maxX: WORLD_MAX_X, minZ: WORLD_MIN_Z, maxZ: WORLD_MAX_Z },
      actorHeightUnits: CHAR_HEIGHT,
      landmarks: BUILDING_ANCHORS,
      npcs: this.getActiveNpcDefs().map(({ id, name, role, x, z }) => ({ id, name, role, x, z })),
      wallLv: this.wallLv,
      lightingMode: this.lightingMode,
    };
  }

  public destroy() {
    if (this.disposed) return;
    this.disposed = true;
    this.running = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    if (this.timerId) window.clearTimeout(this.timerId);

    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    dom.removeEventListener('contextmenu', this.onContextMenu);
    dom.removeEventListener('wheel', this.onWheel);
    this.resizeObserver?.disconnect();

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Sprite) {
        if ('geometry' in obj && obj.geometry) {
          obj.geometry.dispose();
        }
        const mat = obj.material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else if (mat) mat.dispose();
      }
    });

    this.ownedTextures.forEach((t) => t.dispose());
    this.ownedTextures.clear();
    this.cutoutCache.clear();
    this.shopTurnaroundCache.clear();
    this.villagerSheetCache.clear();
    this.allyIdleCache.clear();
    this.garonSheet = null;
    this.defaultGaronSheet = null;
    this.surfaces.dispose();
    this.pmremEnvTarget?.dispose();
    this.renderer.dispose();
    if (dom.parentElement) dom.parentElement.removeChild(dom);
  }
}
