import {
  ARTWORK,
  HD2D_ARTWORK,
  type ActionSheetHeroId,
  type ActionSheetMonsterId,
} from './artwork';
import { selectBattleClipFrame, type BattleAnimClip } from './hd2dAnimator';
import {
  loadHeroActionSheet,
  loadMonsterActionSheet,
  loadStaticSpriteCutout,
  type HeroActionSheetData,
  type HeroSpriteFrame,
} from './hd2dTextures';
import type { ArenaTheme, BattleActor, BattleEvent, BattleState, CustomAssets } from './types';

function isActionSheetHero(id: string): id is ActionSheetHeroId {
  return id === 'garon' || id === 'rokan' || id === 'elena' || id === 'zed';
}

function isActionSheetMonster(id?: string): id is ActionSheetMonsterId {
  return (
    id === 'wolf' ||
    id === 'barkas' ||
    id === 'ogre' ||
    id === 'grog' ||
    id === 'orc' ||
    id === 'goblin' ||
    id === 'cassel' ||
    id === 'knight'
  );
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  gravity: number;
}

interface FloatingNumber {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
}

interface ActiveVfx {
  x: number;
  y: number;
  kind: NonNullable<BattleEvent['vfx']>;
  life: number;
  maxLife: number;
}

interface SpriteExplosionVfx {
  x: number;
  y: number;
  frame: HeroSpriteFrame;
  life: number;
  maxLife: number;
}

interface AuraProjectileVfx {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  frame: HeroSpriteFrame;
  life: number;
  maxLife: number;
}

interface DashAnim {
  sourceUid: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  t: number;
  duration: number;
  actionClip: 'attack' | 'skill';
  actionFps: number;
}

interface ActorBattleAnim {
  clip: BattleAnimClip;
  elapsed: number;
  duration: number;
  fps: number;
}

const PARTICLE_POOL_SIZE = 180;

export class BattleStageRenderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private arenaCache: HTMLCanvasElement;
  private arenaCtx: CanvasRenderingContext2D;
  private arenaImage: HTMLImageElement | null = null;
  private state: BattleState;
  private arena: ArenaTheme;
  private customAssets: CustomAssets;
  private selectedTargetUid: string | null = null;
  private onSelectEnemy: (uid: string) => void;

  private viewW = 1280;
  private viewH = 720;
  private rafId = 0;
  private lastTime = 0;
  private time = 0;

  // Camera & Juice
  private camZoom = 1;
  private targetCamZoom = 1;
  private camFocusX = 0.5;
  private camFocusY = 0.55;
  private trauma = 0;
  private hitstop = 0;

  // Pooled particles (zero GC inside RAF)
  private particles: Particle[];
  private particleCursor = 0;
  private floaters: FloatingNumber[] = [];
  private vfxList: ActiveVfx[] = [];
  private spriteExplosions: SpriteExplosionVfx[] = [];
  private auraProjectiles: AuraProjectileVfx[] = [];
  private dashAnim: DashAnim | null = null;
  private hitFlashMap = new Map<string, number>();
  private koFadeMap = new Map<string, number>();
  private heroSheets = new Map<string, HeroActionSheetData>();
  private monsterSheets = new Map<string, HeroActionSheetData>();
  private edanCutout: HeroSpriteFrame | null = null;
  private edanLoading = false;
  private actorAnims = new Map<string, ActorBattleAnim>();
  private destroyed = false;
  private ambientMotes = Array.from({ length: 65 }, () => ({
    x: Math.random(),
    y: Math.random(),
    vx: -0.02 - Math.random() * 0.03,
    vy: 0.03 + Math.random() * 0.04,
    r: 1.5 + Math.random() * 2.2,
  }));

  constructor(
    canvas: HTMLCanvasElement,
    initialState: BattleState,
    arena: ArenaTheme,
    customAssets: CustomAssets,
    onSelectEnemy: (uid: string) => void
  ) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.arenaCache = document.createElement('canvas');
    this.arenaCtx = this.arenaCache.getContext('2d')!;
    this.state = initialState;
    this.arena = arena;
    this.customAssets = customAssets;
    this.onSelectEnemy = onSelectEnemy;

    this.particles = Array.from({ length: PARTICLE_POOL_SIZE }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 1,
      size: 4,
      color: '#FDE68A',
      gravity: 0,
    }));

    this.resize();
    const bgImg = new Image();
    bgImg.onload = () => {
      this.arenaImage = bgImg;
      this.drawArenaBackdrop(this.arenaCtx);
    };
    bgImg.src = ARTWORK.southGateArena;

    this.ensureActionSheetsLoaded(initialState.actors);

    window.addEventListener('resize', this.onResize);
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
  }

  private ensureActionSheetsLoaded(actors: BattleActor[]): void {
    for (const actor of actors) {
      if (actor.side === 'ally') {
        if (actor.templateId === 'edan' && !this.edanCutout && !this.edanLoading) {
          this.edanLoading = true;
          loadStaticSpriteCutout(HD2D_ARTWORK.edan)
            .then((frame) => {
              if (!this.destroyed) this.edanCutout = frame;
            })
            .catch(() => {
              this.edanLoading = false;
            });
          continue;
        }
        if (!isActionSheetHero(actor.templateId)) continue;
        if (this.heroSheets.has(actor.templateId)) continue;
        const heroId = actor.templateId;
        loadHeroActionSheet(heroId)
          .then((sheet) => {
            if (this.destroyed) return;
            this.heroSheets.set(heroId, sheet);
          })
          .catch(() => {
            // Keep procedural fallback if sheet fails to decode
          });
      } else if (actor.side === 'enemy') {
        if (!isActionSheetMonster(actor.archetype)) continue;
        if (this.monsterSheets.has(actor.archetype)) continue;
        const monsterId = actor.archetype;
        loadMonsterActionSheet(monsterId)
          .then((sheet) => {
            if (this.destroyed) return;
            this.monsterSheets.set(monsterId, sheet);
          })
          .catch(() => {
            // Keep procedural fallback if sheet fails to decode
          });
      }
    }
  }

  public syncState(nextState: BattleState, selectedTargetUid: string | null): void {
    this.state = nextState;
    this.selectedTargetUid = selectedTargetUid;
    this.ensureActionSheetsLoaded(nextState.actors);
    for (const actor of nextState.actors) {
      if (!actor.alive) {
        if (!this.koFadeMap.has(actor.uid)) {
          this.koFadeMap.set(actor.uid, 1);
        }
        const cur = this.actorAnims.get(actor.uid);
        if (!cur || cur.clip !== 'ko') {
          this.actorAnims.set(actor.uid, { clip: 'ko', elapsed: 0, duration: 999, fps: 6.5 });
        }
      }
    }
  }

  public triggerEvents(events: BattleEvent[]): void {
    // Inspect events in batch to determine whether a dashing source is performing a skill or basic attack
    const dashSkillBySource = new Map<string, boolean>();
    for (const ev of events) {
      if (ev.kind === 'damage' && ev.sourceUid) {
        const isSkill = Boolean(ev.heavy || (ev.vfx && ev.vfx !== 'slash'));
        if (isSkill) dashSkillBySource.set(ev.sourceUid, true);
      }
    }

    for (const ev of events) {
      if (ev.kind === 'dash' && ev.sourceUid && ev.targetUid) {
        const src = this.state.actors.find((a) => a.uid === ev.sourceUid);
        const dst = this.state.actors.find((a) => a.uid === ev.targetUid);
        if (src && dst) {
          const sp = this.getActorPosition(src);
          const dp = this.getActorPosition(dst);
          const offset = src.side === 'ally' ? 105 : -118;
          const isSkill = dashSkillBySource.get(src.uid) ?? false;
          this.dashAnim = {
            sourceUid: src.uid,
            fromX: sp.x,
            fromY: sp.y,
            toX: dp.x + offset,
            toY: dp.y + 4,
            t: 0,
            duration: isSkill ? 0.72 : 0.62,
            actionClip: isSkill ? 'skill' : 'attack',
            actionFps: isSkill ? 11.5 : 12.5,
          };
          this.targetCamZoom = 1.07;
          this.camFocusX = (dp.x / this.viewW) * 0.55 + 0.22;
          this.camFocusY = 0.56;
        }
      }

      if (ev.kind === 'damage' && ev.targetUid) {
        const src = ev.sourceUid ? this.state.actors.find((a) => a.uid === ev.sourceUid) : undefined;
        const target = this.state.actors.find((a) => a.uid === ev.targetUid);

        // Trigger ranged/non-dash attack or skill clips for both allies and monsters!
        if (src && (!this.dashAnim || this.dashAnim.sourceUid !== src.uid)) {
          const isSkill = Boolean(ev.heavy || (ev.vfx && ev.vfx !== 'slash'));
          this.actorAnims.set(src.uid, {
            clip: isSkill ? 'skill' : 'attack',
            elapsed: 0,
            duration: isSkill ? 0.78 : 0.62,
            fps: isSkill ? 9.5 : 10.5,
          });
        }

        if (target) {
          const p = this.getActorPosition(target);
          this.hitFlashMap.set(target.uid, 0.16);

          // Trigger crisp hit recoil animation for BOTH heroes and monsters!
          if (target.alive) {
            this.actorAnims.set(target.uid, {
              clip: 'hit',
              elapsed: 0,
              duration: 0.44,
              fps: 8,
            });
          }

          // Launch Sword Master Cassel's flying golden Aura Blade wave on heavy attacks!
          if (
            src &&
            src.archetype === 'cassel' &&
            ev.heavy &&
            this.monsterSheets.get('cassel')?.auraProjectile
          ) {
            const sp = this.getActorPosition(src);
            this.auraProjectiles.push({
              fromX: sp.x + 80,
              fromY: sp.y - 68,
              toX: p.x,
              toY: p.y - 54,
              frame: this.monsterSheets.get('cassel')!.auraProjectile!,
              life: 0.42,
              maxLife: 0.42,
            });
          }

          // Spawn Rokan's hand-painted ground explosion sprite directly on target during crimson skills!
          if (
            (ev.vfx === 'crimson' || ev.vfx === 'combo_crimson') &&
            this.heroSheets.get('rokan')?.groundExplosion
          ) {
            this.spriteExplosions.push({
              x: p.x,
              y: p.y + 10,
              frame: this.heroSheets.get('rokan')!.groundExplosion!,
              life: 0.56,
              maxLife: 0.56,
            });
          }

          if (ev.heavy) {
            this.hitstop = Math.max(this.hitstop, 0.055);
            this.trauma = Math.min(1, this.trauma + 0.58);
            this.targetCamZoom = 1.09;
          } else {
            this.trauma = Math.min(1, this.trauma + 0.28);
          }

          if (ev.vfx) {
            this.vfxList.push({ x: p.x, y: p.y - 52, kind: ev.vfx, life: 0.46, maxLife: 0.46 });
          }

          const burstColor =
            ev.vfx === 'crimson' || ev.vfx === 'combo_crimson'
              ? '#EF4444'
              : ev.vfx === 'lightning' || ev.vfx === 'combo_storm'
                ? '#38BDF8'
                : ev.vfx === 'shadow' || ev.vfx === 'combo_shadow'
                  ? '#C084FC'
                  : ev.vfx === 'pulse'
                    ? '#FBBF24'
                    : '#FDE68A';

          this.spawnBurst(p.x, p.y - 52, ev.heavy ? 24 : 12, burstColor);
          this.floaters.push({
            x: p.x + (Math.random() - 0.5) * 24,
            y: p.y - 98,
            vy: -68,
            text: ev.label ?? `${ev.value ?? 0}${ev.crit ? '!' : ''}`,
            color: ev.crit ? '#FDE047' : target.side === 'enemy' ? '#FFFBEB' : '#FCA5A5',
            scale: ev.heavy || ev.crit ? 1.35 : 1.05,
            life: 1.05,
            maxLife: 1.05,
          });
        }
      }

      if (ev.kind === 'absorb' && ev.targetUid) {
        const target = this.state.actors.find((a) => a.uid === ev.targetUid);
        if (target) {
          const p = this.getActorPosition(target);
          if (target.side === 'ally') {
            this.actorAnims.set(target.uid, {
              clip: 'guard',
              elapsed: 0,
              duration: 0.58,
              fps: 9,
            });
          }
          this.hitstop = Math.max(this.hitstop, 0.065);
          this.trauma = Math.min(1, this.trauma + 0.42);
          this.vfxList.push({ x: p.x, y: p.y - 48, kind: 'abyss', life: 0.62, maxLife: 0.62 });
          this.spawnBurst(p.x, p.y - 48, 22, '#E6B84C');
          this.floaters.push({
            x: p.x,
            y: p.y - 104,
            vy: -56,
            text: ev.label ?? `심연 흡수 +${ev.value ?? 0}`,
            color: '#FDE68A',
            scale: 1.22,
            life: 1.2,
            maxLife: 1.2,
          });
        }
      }

      if (ev.kind === 'heal' && ev.targetUid) {
        const target = this.state.actors.find((a) => a.uid === ev.targetUid);
        if (target) {
          const p = this.getActorPosition(target);
          this.spawnBurst(p.x, p.y - 45, 14, '#4ADE80');
          this.floaters.push({
            x: p.x,
            y: p.y - 92,
            vy: -50,
            text: `+${ev.value ?? 0}`,
            color: '#86EFAC',
            scale: 1.15,
            life: 1.0,
            maxLife: 1.0,
          });
        }
      }

      if (ev.kind === 'buff' && ev.targetUid) {
        const target = this.state.actors.find((a) => a.uid === ev.targetUid);
        const src = ev.sourceUid ? this.state.actors.find((a) => a.uid === ev.sourceUid) : target;
        if (src && src.side === 'ally') {
          const isAbyssSkill = ev.vfx === 'abyss' || ev.vfx === 'embrace';
          this.actorAnims.set(src.uid, {
            clip: isAbyssSkill ? 'skill' : 'guard',
            elapsed: 0,
            duration: isAbyssSkill ? 0.72 : 0.56,
            fps: isAbyssSkill ? 9.5 : 8.5,
          });
        }
        if (target) {
          const p = this.getActorPosition(target);
          this.vfxList.push({ x: p.x, y: p.y - 45, kind: ev.vfx ?? 'shield', life: 0.56, maxLife: 0.56 });
          this.spawnBurst(p.x, p.y - 45, 16, '#E6B84C');
          if (ev.label) {
            this.floaters.push({
              x: p.x,
              y: p.y - 98,
              vy: -42,
              text: ev.label,
              color: '#FDE68A',
              scale: 1.05,
              life: 1.15,
              maxLife: 1.15,
            });
          }
        }
      }

      if (ev.kind === 'telegraph' && ev.sourceUid) {
        const src = this.state.actors.find((a) => a.uid === ev.sourceUid);
        if (src) {
          const p = this.getActorPosition(src);
          this.actorAnims.set(src.uid, {
            clip: 'skill',
            elapsed: 0,
            duration: 0.65,
            fps: 5.5,
          });
          this.trauma = Math.min(1, this.trauma + 0.35);
          this.spawnBurst(p.x, p.y - 75, 22, '#EF4444');
          this.floaters.push({
            x: p.x,
            y: p.y - 135,
            vy: -36,
            text: ev.label ?? '강공격 예고!',
            color: '#FCA5A5',
            scale: 1.2,
            life: 1.35,
            maxLife: 1.35,
          });
        }
      }
    }
  }

  public start(): void {
    if (this.rafId) return;
    this.lastTime = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this.update(dt);
      this.render();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  public destroy(): void {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    this.rafId = 0;
    window.removeEventListener('resize', this.onResize);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
  }

  private onResize = () => this.resize();

  public resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    this.viewW = Math.max(320, Math.round(rect.width || window.innerWidth));
    this.viewH = Math.max(320, Math.round(rect.height || window.innerHeight));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.viewW * dpr);
    this.canvas.height = Math.round(this.viewH * dpr);

    this.arenaCache.width = this.viewW;
    this.arenaCache.height = this.viewH;
    this.drawArenaBackdrop(this.arenaCtx);
  }

  private onPointerDown = (e: PointerEvent) => {
    const rect = this.canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;

    for (const actor of this.state.actors) {
      if (actor.side !== 'enemy' || !actor.alive) continue;
      const pos = this.getActorPosition(actor);
      const radius = actor.isBoss ? 92 : 58;
      if (Math.hypot(px - pos.x, py - (pos.y - 54)) <= radius) {
        this.onSelectEnemy(actor.uid);
        return;
      }
    }
  };

  private getActorPosition(actor: BattleActor): { x: number; y: number } {
    const w = this.viewW;
    const h = this.viewH;

    if (actor.side === 'enemy') {
      if (actor.isBoss) {
        return { x: w * 0.27, y: h * 0.76 };
      }
      return { x: w * 0.37, y: h * (0.72 + (actor.slotIndex % 2) * 0.11) };
    }

    // 2-row formation squarely on the dirt plaza in front of Gray Shell South Gate
    // Generous horizontal & vertical stagger keeps full-height hero sprites cleanly separated!
    const rightMarginScale = w >= 1024 ? 1 : 0.92;
    const frontX = w * 0.56 * rightMarginScale + (actor.slotIndex % 3) * 32;
    const backX = w * 0.71 * rightMarginScale + (actor.slotIndex % 3) * 30;
    const ySlots = [0.70, 0.805, 0.885];
    const baseY = h * (ySlots[actor.slotIndex % 3] ?? 0.75);
    return {
      x: actor.row === 'front' ? frontX : backX,
      y: actor.row === 'front' ? baseY : baseY - 10,
    };
  }

  private spawnBurst(x: number, y: number, count: number, color: string): void {
    for (let i = 0; i < count; i++) {
      const p = this.particles[this.particleCursor];
      this.particleCursor = (this.particleCursor + 1) % PARTICLE_POOL_SIZE;
      const angle = Math.random() * Math.PI * 2;
      const spd = 75 + Math.random() * 210;
      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * spd;
      p.vy = Math.sin(angle) * spd - 45;
      p.life = 0.32 + Math.random() * 0.32;
      p.maxLife = p.life;
      p.size = 3 + Math.random() * 4.5;
      p.color = color;
      p.gravity = 320;
    }
  }

  private update(dt: number): void {
    this.time += dt;
    this.trauma = Math.max(0, this.trauma - dt * 2.4);

    if (this.hitstop > 0) {
      this.hitstop = Math.max(0, this.hitstop - dt);
      return;
    }

    this.camZoom += (this.targetCamZoom - this.camZoom) * Math.min(1, dt * 7);
    if (!this.dashAnim) {
      this.targetCamZoom += (1 - this.targetCamZoom) * Math.min(1, dt * 4);
      this.camFocusX += (0.5 - this.camFocusX) * Math.min(1, dt * 4);
    }

    if (this.dashAnim) {
      this.dashAnim.t += dt;
      if (this.dashAnim.t >= this.dashAnim.duration) {
        this.dashAnim = null;
        this.targetCamZoom = 1;
      }
    }

    for (const [uid, t] of this.hitFlashMap.entries()) {
      const nt = t - dt;
      if (nt <= 0) this.hitFlashMap.delete(uid);
      else this.hitFlashMap.set(uid, nt);
    }

    for (const [uid, alpha] of this.koFadeMap.entries()) {
      // Gentle slow fade (0.65/s) lets monster KO collapse animation play out visibly before dissolving!
      if (alpha > 0) this.koFadeMap.set(uid, Math.max(0, alpha - dt * 0.65));
    }

    for (const [uid, anim] of this.actorAnims.entries()) {
      anim.elapsed += dt;
      if (anim.clip !== 'ko' && anim.elapsed >= anim.duration) {
        this.actorAnims.delete(uid);
      }
    }

    for (const p of this.particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    for (let i = this.vfxList.length - 1; i >= 0; i--) {
      this.vfxList[i].life -= dt;
      if (this.vfxList[i].life <= 0) this.vfxList.splice(i, 1);
    }

    for (let i = this.spriteExplosions.length - 1; i >= 0; i--) {
      this.spriteExplosions[i].life -= dt;
      if (this.spriteExplosions[i].life <= 0) this.spriteExplosions.splice(i, 1);
    }

    for (let i = this.auraProjectiles.length - 1; i >= 0; i--) {
      this.auraProjectiles[i].life -= dt;
      if (this.auraProjectiles[i].life <= 0) this.auraProjectiles.splice(i, 1);
    }

    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.life -= dt;
      f.y += f.vy * dt;
      f.vy *= 0.94;
      if (f.life <= 0) this.floaters.splice(i, 1);
    }

    for (const m of this.ambientMotes) {
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (m.x < 0) m.x += 1;
      if (m.y > 1) m.y -= 1;
    }
  }

  private drawArenaBackdrop(ctx: CanvasRenderingContext2D): void {
    const w = this.viewW;
    const h = this.viewH;

    // Render hand-drawn South Gate watercolor battleground when loaded (cropping 3.8% bottom-right corner mark)
    if (this.arenaImage && this.arenaImage.complete && this.arenaImage.naturalWidth > 0) {
      const img = this.arenaImage;
      const srcW = Math.round(img.naturalWidth * 0.962);
      const srcH = Math.round(img.naturalHeight * 0.962);
      const scale = Math.max(w / srcW, h / srcH);
      const drawW = srcW * scale;
      const drawH = srcH * scale;
      const dx = (w - drawW) * 0.5;
      const dy = (h - drawH) * 0.55;

      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, srcW, srcH, dx, dy, drawW, drawH);

      // Subtle atmospheric color-grading matched to each chapter's time of day
      if (this.arena === 'gray_shell_gate') {
        ctx.fillStyle = 'rgba(15, 25, 46, 0.44)';
        ctx.fillRect(0, 0, w, h);
      } else if (this.arena === 'wailing_valley') {
        ctx.fillStyle = 'rgba(20, 44, 42, 0.28)';
        ctx.fillRect(0, 0, w, h);
      } else if (this.arena === 'skull_cliff') {
        ctx.fillStyle = 'rgba(86, 26, 22, 0.28)';
        ctx.fillRect(0, 0, w, h);
      } else if (this.arena === 'northern_plain') {
        ctx.fillStyle = 'rgba(92, 56, 20, 0.20)';
        ctx.fillRect(0, 0, w, h);
      } else {
        ctx.fillStyle = 'rgba(205, 224, 238, 0.08)';
        ctx.fillRect(0, 0, w, h);
      }

      // Soft bottom & top framing scrim so JRPG command menus & party cards remain crisp
      const scrim = ctx.createLinearGradient(0, 0, 0, h);
      scrim.addColorStop(0, 'rgba(18, 14, 12, 0.34)');
      scrim.addColorStop(0.2, 'rgba(18, 14, 12, 0)');
      scrim.addColorStop(0.75, 'rgba(18, 14, 12, 0.05)');
      scrim.addColorStop(1, 'rgba(18, 14, 12, 0.42)');
      ctx.fillStyle = scrim;
      ctx.fillRect(0, 0, w, h);
      return;
    }

    const horizon = h * 0.44;

    // Sky gradient matched to chapter arena theme
    const sky = ctx.createLinearGradient(0, 0, 0, horizon + 40);
    if (this.arena === 'gray_shell_gate') {
      sky.addColorStop(0, '#0F172A');
      sky.addColorStop(0.6, '#1E293B');
      sky.addColorStop(1, '#334155');
    } else if (this.arena === 'skull_cliff' || this.arena === 'northern_plain') {
      sky.addColorStop(0, '#2C1B1E');
      sky.addColorStop(0.55, '#6B3426');
      sky.addColorStop(1, '#C57B48');
    } else if (this.arena === 'wailing_valley') {
      sky.addColorStop(0, '#1D2B2A');
      sky.addColorStop(0.55, '#3E524E');
      sky.addColorStop(1, '#849689');
    } else {
      sky.addColorStop(0, '#445869');
      sky.addColorStop(0.6, '#7C93A3');
      sky.addColorStop(1, '#CBD8E0');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, horizon + 40);

    // Distant mountain range / castle silhouette
    ctx.fillStyle =
      this.arena === 'gray_shell_gate'
        ? '#1E242B'
        : this.arena === 'skull_cliff'
          ? '#3F2323'
          : '#4E5B65';
    ctx.beginPath();
    ctx.moveTo(0, horizon + 20);
    ctx.lineTo(w * 0.14, horizon - 110);
    ctx.lineTo(w * 0.3, horizon - 30);
    ctx.lineTo(w * 0.48, horizon - 135);
    ctx.lineTo(w * 0.68, horizon - 45);
    ctx.lineTo(w * 0.85, horizon - 115);
    ctx.lineTo(w, horizon - 20);
    ctx.lineTo(w, horizon + 30);
    ctx.closePath();
    ctx.fill();

    // Gray Shell battlements on the right horizon for Chapter 4
    if (this.arena === 'gray_shell_gate') {
      ctx.fillStyle = '#3B4249';
      ctx.fillRect(w * 0.64, horizon - 110, w * 0.36, 130);
      ctx.strokeStyle = '#181412';
      ctx.lineWidth = 2;
      for (let bx = w * 0.64; bx < w; bx += 42) {
        ctx.fillStyle = '#4B5563';
        ctx.fillRect(bx, horizon - 128, 24, 22);
      }
    }

    // 2.5D Ground Plane with subtle perspective lines
    const ground = ctx.createLinearGradient(0, horizon, 0, h);
    if (this.arena === 'snow_road') {
      ground.addColorStop(0, '#B9C4CB');
      ground.addColorStop(0.55, '#A79B88');
      ground.addColorStop(1, '#7D705F');
    } else if (this.arena === 'gray_shell_gate') {
      ground.addColorStop(0, '#333A42');
      ground.addColorStop(0.5, '#474C52');
      ground.addColorStop(1, '#262A2F');
    } else if (this.arena === 'skull_cliff') {
      ground.addColorStop(0, '#5E443B');
      ground.addColorStop(0.55, '#4A3630');
      ground.addColorStop(1, '#2D201D');
    } else if (this.arena === 'wailing_valley') {
      ground.addColorStop(0, '#5B6756');
      ground.addColorStop(0.55, '#6C6450');
      ground.addColorStop(1, '#443E32');
    } else {
      ground.addColorStop(0, '#9B8968');
      ground.addColorStop(0.55, '#7E6E52');
      ground.addColorStop(1, '#4E4334');
    }
    ctx.fillStyle = ground;
    ctx.fillRect(0, horizon, w, h - horizon);

    // Subtle stone/battlefield horizon mist
    const mist = ctx.createLinearGradient(0, horizon - 28, 0, horizon + 62);
    mist.addColorStop(0, 'rgba(245, 236, 215, 0)');
    mist.addColorStop(0.5, 'rgba(245, 236, 215, 0.2)');
    mist.addColorStop(1, 'rgba(245, 236, 215, 0)');
    ctx.fillStyle = mist;
    ctx.fillRect(0, horizon - 28, w, 90);

    // Subtle tactical row lane markings on ally side
    ctx.save();
    ctx.strokeStyle = 'rgba(230, 184, 76, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.moveTo(w * 0.51, h * 0.49);
    ctx.lineTo(w * 0.48, h * 0.86);
    ctx.stroke();
    ctx.restore();
  }

  private drawHeroSprite(ctx: CanvasRenderingContext2D, actor: BattleActor, x: number, y: number): void {
    const bob = Math.sin(this.time * 3.2 + actor.slotIndex) * 2.2;
    const isHit = this.hitFlashMap.has(actor.uid);

    ctx.save();
    ctx.translate(x, y);

    // Ground shadow
    ctx.fillStyle = 'rgba(12, 10, 8, 0.45)';
    ctx.beginPath();
    ctx.ellipse(0, 6, 30, 10, 0, 0, Math.PI * 2);
    ctx.fill();

    // Active turn gold ring
    if (this.state.activeActorUid === actor.uid) {
      ctx.strokeStyle = '#E6B84C';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, 6, 38 + Math.sin(this.time * 6) * 3, 13, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Iron Mountain Abyss / Embrace Void Dome!
    if (actor.abyssStance || actor.embraceStance) {
      const r = 56 + Math.sin(this.time * 5) * 4;
      const dome = ctx.createRadialGradient(0, -34, 8, 0, -34, r);
      dome.addColorStop(0, actor.embraceStance ? 'rgba(253, 224, 71, 0.18)' : 'rgba(230, 184, 76, 0.12)');
      dome.addColorStop(0.75, actor.embraceStance ? 'rgba(230, 184, 76, 0.42)' : 'rgba(30, 41, 59, 0.55)');
      dome.addColorStop(1, 'rgba(230, 184, 76, 0.85)');
      ctx.fillStyle = dome;
      ctx.beginPath();
      ctx.arc(0, -34, r, 0, Math.PI * 2);
      ctx.fill();
    } else if (actor.shieldBarrier > 0) {
      ctx.strokeStyle = 'rgba(147, 197, 253, 0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -34, 46, Math.PI * 0.65, Math.PI * 1.45);
      ctx.stroke();
    }

    // Real 5-row watercolor action sprite sheets for Garon, Rokan, Elena, and Zed!
    const heroSheet =
      actor.templateId === 'garon' && this.customAssets.garon
        ? undefined
        : this.heroSheets.get(actor.templateId);

    if (heroSheet && heroSheet.idle.length > 0) {
      let clip: BattleAnimClip = 'idle';
      let clipElapsed = this.time + actor.slotIndex * 0.37;
      let clipFps = 5.5;

      const activeDash = this.dashAnim && this.dashAnim.sourceUid === actor.uid ? this.dashAnim : null;
      const anim = this.actorAnims.get(actor.uid);

      if (!actor.alive) {
        clip = 'ko';
        clipElapsed = anim?.clip === 'ko' ? anim.elapsed : 99;
        clipFps = 7;
      } else if (activeDash) {
        const progress = activeDash.t / activeDash.duration;
        if (progress < 0.24) {
          clip = 'run';
          clipElapsed = activeDash.t;
          clipFps = 11.5;
        } else if (progress <= 0.76) {
          clip = activeDash.actionClip;
          clipElapsed = activeDash.t - activeDash.duration * 0.24;
          clipFps = activeDash.actionFps;
        } else {
          clip = 'run';
          clipElapsed = activeDash.t;
          clipFps = 11.5;
        }
      } else if (anim) {
        clip = anim.clip;
        clipElapsed = anim.elapsed;
        clipFps = anim.fps;
      } else if (actor.guarding || actor.abyssStance || actor.embraceStance) {
        clip = heroSheet.guard.length > 0 ? 'guard' : 'idle';
        clipElapsed = 99; // Hold braced final guard frame cleanly
        clipFps = 8;
      }

      const frames =
        clip === 'run'
          ? heroSheet.run
          : clip === 'guard'
            ? heroSheet.guard
            : clip === 'attack'
              ? heroSheet.attack
              : clip === 'skill'
                ? heroSheet.skill
                : clip === 'hit'
                  ? heroSheet.hit
                  : clip === 'ko'
                    ? heroSheet.ko
                    : heroSheet.idle;

      const safeFrames = frames.length > 0 ? frames : heroSheet.idle;
      const frameIdx = selectBattleClipFrame(clip, clipElapsed, safeFrames.length, clipFps);
      const frame = safeFrames[frameIdx] ?? heroSheet.idle[0];

      // Pin consistent pixel-to-world ratio using idle[0] height so kneeling KO, jumps, and wide beams stay 100% proportional!
      const targetIdleH = Math.round(Math.max(120, Math.min(164, this.viewH * 0.215)));
      const refPixelH = Math.max(1, heroSheet.idle[0].height);
      const pxScale = targetIdleH / refPixelH;
      const drawW = frame.width * pxScale;
      const drawH = frame.height * pxScale;

      if (clip === 'idle') {
        ctx.translate(0, bob * 0.55);
      }

      // Mirror right-facing sheet to face LEFT toward enemies while pinning head/torso anchor at x = 0!
      // Fast 60fps additive hit-flash avoids Chromium's expensive ctx.filter rasterizer stall!
      ctx.scale(-1, 1);
      const drawX = -drawW * frame.anchorXRatio;
      const drawY = -drawH + 12;
      ctx.drawImage(frame.canvas, drawX, drawY, drawW, drawH);
      if (isHit) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.55;
        ctx.drawImage(frame.canvas, drawX, drawY, drawW, drawH);
        ctx.restore();
      }
      ctx.restore();
      return;
    }

    // Hand-drawn watercolor cutout for Captain Edan in Chapter 4-5 battles
    if (actor.templateId === 'edan' && this.edanCutout) {
      const targetH = Math.round(Math.max(138, Math.min(186, this.viewH * 0.24)));
      const drawW = this.edanCutout.aspect * targetH;
      const drawX = -drawW * 0.5;
      const drawY = -targetH + 14;
      ctx.translate(0, bob * 0.55);
      ctx.scale(-1, 1);
      ctx.drawImage(this.edanCutout.canvas, drawX, drawY, drawW, targetH);
      if (isHit) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.55;
        ctx.drawImage(this.edanCutout.canvas, drawX, drawY, drawW, targetH);
        ctx.restore();
      }
      ctx.restore();
      return;
    }

    ctx.translate(0, bob);

    // Optional custom Garon PNG
    if (actor.templateId === 'garon' && this.customAssets.garon) {
      const img = this.customAssets.garon;
      const th = 116;
      const tw = (img.width / Math.max(1, img.height)) * th;
      ctx.scale(-1, 1); // Face left toward boss
      ctx.drawImage(img, -tw / 2, -th + 10, tw, th);
      ctx.restore();
      return;
    }

    // Face LEFT toward enemies
    ctx.scale(-1, 1);
    ctx.strokeStyle = '#1B1614';
    ctx.lineWidth = 2.4;

    // Cloak
    ctx.fillStyle = actor.templateId === 'rokan' ? '#7F1D1D' : actor.templateId === 'elena' ? '#1E3A5F' : actor.templateId === 'zed' ? '#27233A' : '#334155';
    ctx.beginPath();
    ctx.moveTo(-10, -52);
    ctx.quadraticCurveTo(-34, -22, -28, 4);
    ctx.lineTo(-4, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Boots / Legs
    ctx.fillStyle = '#334155';
    ctx.fillRect(-10, -16, 8, 22);
    ctx.strokeRect(-10, -16, 8, 22);
    ctx.fillRect(3, -16, 8, 22);
    ctx.strokeRect(3, -16, 8, 22);

    // Torso armor
    ctx.fillStyle = actor.primaryColor;
    ctx.beginPath();
    ctx.roundRect(-15, -56, 30, 42, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = actor.accentColor;
    ctx.fillRect(-14, -30, 28, 6);

    // Head
    ctx.fillStyle = '#F3D4B0';
    ctx.beginPath();
    ctx.arc(0, -69, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = actor.hairColor ?? '#231C18';
    ctx.beginPath();
    ctx.arc(-1, -72, 12.5, Math.PI * 0.9, Math.PI * 2.15);
    ctx.fill();

    // Signature Weapons
    if (actor.weaponType === 'shield_mace') {
      // War Mace
      ctx.fillStyle = '#6B4423';
      ctx.fillRect(-23, -44, 5, 28);
      ctx.fillStyle = '#94A3B8';
      ctx.beginPath();
      ctx.arc(-21, -46, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Giant Iron Mountain Shield facing enemy!
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.moveTo(8, -58);
      ctx.lineTo(31, -50);
      ctx.lineTo(31, -4);
      ctx.lineTo(19, 8);
      ctx.lineTo(8, -4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#E6B84C';
      ctx.beginPath();
      ctx.moveTo(13, -20);
      ctx.lineTo(19.5, -36);
      ctx.lineTo(26, -20);
      ctx.closePath();
      ctx.fill();
    } else if (actor.weaponType === 'greatsword') {
      ctx.fillStyle = '#DC2626';
      ctx.beginPath();
      ctx.moveTo(14, -18);
      ctx.lineTo(38, -76);
      ctx.lineTo(44, -72);
      ctx.lineTo(21, -14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (actor.weaponType === 'staff') {
      ctx.strokeStyle = '#78350F';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(18, 6);
      ctx.lineTo(22, -74);
      ctx.stroke();
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.arc(22, -78, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (actor.weaponType === 'daggers') {
      ctx.fillStyle = '#C084FC';
      ctx.beginPath();
      ctx.moveTo(16, -34);
      ctx.lineTo(38, -44);
      ctx.lineTo(20, -28);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (actor.weaponType === 'tower_shield') {
      ctx.fillStyle = '#64748B';
      ctx.fillRect(10, -56, 20, 62);
      ctx.strokeRect(10, -56, 20, 62);
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(17, -46, 6, 40);
    }

    ctx.restore();
  }

  private drawEnemySprite(ctx: CanvasRenderingContext2D, actor: BattleActor, x: number, y: number): void {
    const bob = Math.sin(this.time * 2.5 + actor.slotIndex * 1.4) * 3;
    const isHit = this.hitFlashMap.has(actor.uid);
    const isSelected = this.selectedTargetUid === actor.uid;

    ctx.save();
    ctx.translate(x, y);

    // Shadow
    const s = actor.scale;
    ctx.fillStyle = 'rgba(10, 8, 7, 0.5)';
    ctx.beginPath();
    ctx.ellipse(0, 8, 52 * s, 16 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // Target reticle when selected
    if (isSelected && actor.alive) {
      ctx.strokeStyle = '#E6B84C';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, 8, 62 * s + Math.sin(this.time * 6) * 4, 20 * s, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Telegraphing danger aura!
    if (actor.telegraphing && actor.alive) {
      const aura = ctx.createRadialGradient(0, -65 * s, 10, 0, -65 * s, 96 * s);
      aura.addColorStop(0, 'rgba(239, 68, 68, 0.36)');
      aura.addColorStop(0.65, 'rgba(220, 38, 38, 0.16)');
      aura.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, -65 * s, 96 * s, 0, Math.PI * 2);
      ctx.fill();
    }

    // Real 5-row watercolor action sprite sheets for ALL monsters (Wolf, Barkas, Ogre, Grog, Orc, Goblin, Cassel, Knight)!
    const monsterSheet =
      actor.isBoss && this.customAssets.bossSprite
        ? undefined
        : actor.archetype
          ? this.monsterSheets.get(actor.archetype)
          : undefined;

    if (monsterSheet && monsterSheet.idle.length > 0) {
      // Subtle crimson aura for Red-Eyed Barkas boss
      if (actor.archetype === 'barkas' && actor.alive) {
        const aura = ctx.createRadialGradient(0, -68, 12, 0, -68, 118);
        aura.addColorStop(0, 'rgba(220, 38, 38, 0.26)');
        aura.addColorStop(0.65, 'rgba(153, 27, 27, 0.12)');
        aura.addColorStop(1, 'rgba(153, 27, 27, 0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(0, -68, 118, 0, Math.PI * 2);
        ctx.fill();
      }

      let clip: BattleAnimClip = 'idle';
      let clipElapsed = this.time + actor.slotIndex * 0.53;
      let clipFps = 5.2;

      const activeDash = this.dashAnim && this.dashAnim.sourceUid === actor.uid ? this.dashAnim : null;
      const anim = this.actorAnims.get(actor.uid);

      if (!actor.alive) {
        clip = 'ko';
        clipElapsed = anim?.clip === 'ko' ? anim.elapsed : 99;
        clipFps = 6.5;
      } else if (activeDash) {
        const progress = activeDash.t / activeDash.duration;
        if (progress < 0.24) {
          clip = 'run';
          clipElapsed = activeDash.t;
          clipFps = 10.5;
        } else if (progress <= 0.76) {
          clip = activeDash.actionClip;
          clipElapsed = activeDash.t - activeDash.duration * 0.24;
          clipFps = activeDash.actionFps;
        } else {
          clip = 'run';
          clipElapsed = activeDash.t;
          clipFps = 10.5;
        }
      } else if (anim) {
        clip = anim.clip;
        clipElapsed = anim.elapsed;
        clipFps = anim.fps;
      }

      const frames =
        clip === 'run'
          ? monsterSheet.run
          : clip === 'attack'
            ? monsterSheet.attack
            : clip === 'skill'
              ? monsterSheet.skill
              : clip === 'hit'
                ? monsterSheet.hit
                : clip === 'ko'
                  ? monsterSheet.ko
                  : monsterSheet.idle;

      const safeFrames = frames.length > 0 ? frames : monsterSheet.idle;
      const frameIdx = selectBattleClipFrame(clip, clipElapsed, safeFrames.length, clipFps);
      const frame = safeFrames[frameIdx] ?? monsterSheet.idle[0];

      // Proportional target idle height tailored to each archetype's real anatomy & boss presence
      const baseRatio =
        actor.archetype === 'goblin'
          ? 0.148
          : actor.archetype === 'wolf'
            ? 0.155
            : actor.archetype === 'barkas'
              ? 0.175
              : actor.archetype === 'ogre' || actor.archetype === 'grog'
                ? 0.195
                : actor.archetype === 'cassel'
                  ? 0.195
                  : 0.18;
      const targetIdleH = Math.round(
        Math.max(105, Math.min(285, this.viewH * baseRatio * s))
      );
      const refPixelH = Math.max(1, monsterSheet.idle[0].height);
      const pxScale = targetIdleH / refPixelH;
      const drawW = frame.width * pxScale;
      const drawH = frame.height * pxScale;

      if (clip === 'idle') {
        ctx.translate(0, bob * 0.55);
      }

      // Monster sheets already face RIGHT toward the hero party!
      const drawX = -drawW * frame.anchorXRatio;
      const drawY = -drawH + 14;
      ctx.drawImage(frame.canvas, drawX, drawY, drawW, drawH);
      if (isHit) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.55;
        ctx.drawImage(frame.canvas, drawX, drawY, drawW, drawH);
        ctx.restore();
      }
      ctx.restore();

      // Floating overhead enemy HP bar for non-boss minions
      if (actor.alive && !actor.isBoss) {
        const barW = 74;
        const pct = Math.max(0, actor.hp / actor.maxHp);
        ctx.fillStyle = 'rgba(18, 14, 12, 0.85)';
        ctx.fillRect(x - barW / 2, y + 16, barW, 8);
        ctx.fillStyle = '#DC2626';
        ctx.fillRect(x - barW / 2 + 1, y + 17, (barW - 2) * pct, 6);
      }
      return;
    }

    ctx.translate(0, bob);

    // Optional custom Boss PNG override
    if (actor.isBoss && this.customAssets.bossSprite) {
      const img = this.customAssets.bossSprite;
      const th = 220 * (s / 1.5);
      const tw = (img.width / Math.max(1, img.height)) * th;
      ctx.drawImage(img, -tw / 2, -th + 12, tw, th);
      ctx.restore();
      return;
    }

    ctx.scale(s, s);
    ctx.strokeStyle = '#181412';
    ctx.lineWidth = 2.6;

    if (actor.archetype === 'wolf' || actor.archetype === 'barkas') {
      // Quadruped massive frost wolf / Red-Eyed Barkas
      ctx.fillStyle = actor.primaryColor;
      ctx.beginPath();
      ctx.ellipse(-8, -42, 54, 28, -0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Legs
      ctx.fillRect(-44, -26, 12, 32);
      ctx.strokeRect(-44, -26, 12, 32);
      ctx.fillRect(-20, -24, 12, 30);
      ctx.strokeRect(-20, -24, 12, 30);
      ctx.fillRect(16, -24, 13, 30);
      ctx.strokeRect(16, -24, 13, 30);

      // Spiked mane & head facing RIGHT
      ctx.fillStyle = actor.archetype === 'barkas' ? '#450A0A' : '#475569';
      ctx.beginPath();
      ctx.moveTo(14, -74);
      ctx.lineTo(44, -68);
      ctx.lineTo(68, -44);
      ctx.lineTo(42, -32);
      ctx.lineTo(14, -36);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Glowing eye & fangs
      ctx.fillStyle = actor.accentColor;
      ctx.beginPath();
      ctx.arc(46, -55, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFBEB';
      ctx.beginPath();
      ctx.moveTo(52, -41);
      ctx.lineTo(56, -32);
      ctx.lineTo(60, -41);
      ctx.closePath();
      ctx.fill();
    } else if (actor.archetype === 'ogre' || actor.archetype === 'grog' || actor.archetype === 'orc') {
      // Towering Ogre / Orc Warchief Grog
      ctx.fillStyle = actor.primaryColor;
      ctx.beginPath();
      ctx.roundRect(-34, -98, 68, 72, 18);
      ctx.fill();
      ctx.stroke();

      // Legs
      ctx.fillStyle = '#3F2E23';
      ctx.fillRect(-26, -30, 20, 36);
      ctx.strokeRect(-26, -30, 20, 36);
      ctx.fillRect(6, -30, 20, 36);
      ctx.strokeRect(6, -30, 20, 36);

      // Armored Pauldrons
      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.arc(-32, -84, 18, 0, Math.PI * 2);
      ctx.arc(32, -84, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Head & Tusks
      ctx.fillStyle = actor.primaryColor;
      ctx.beginPath();
      ctx.arc(2, -112, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = actor.accentColor;
      ctx.beginPath();
      ctx.arc(10, -115, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FEF3C7';
      ctx.beginPath();
      ctx.moveTo(14, -100);
      ctx.lineTo(22, -112);
      ctx.lineTo(20, -98);
      ctx.closePath();
      ctx.fill();

      // Giant Club or War Axe
      ctx.fillStyle = actor.archetype === 'ogre' ? '#78350F' : '#64748B';
      ctx.beginPath();
      ctx.moveTo(34, -56);
      ctx.lineTo(74, -126);
      ctx.lineTo(90, -114);
      ctx.lineTo(44, -46);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (actor.archetype === 'cassel' || actor.archetype === 'knight') {
      // Sword Master Cassel (Golden Aura Blade!) / Northern Knight
      ctx.fillStyle = actor.primaryColor;
      ctx.beginPath();
      ctx.moveTo(-24, -82);
      ctx.lineTo(-42, 4);
      ctx.lineTo(14, 4);
      ctx.lineTo(18, -82);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#64748B';
      ctx.beginPath();
      ctx.roundRect(-18, -86, 36, 56, 8);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#F3D4B0';
      ctx.beginPath();
      ctx.arc(0, -102, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Golden Aura Greatsword
      if (actor.archetype === 'cassel') {
        ctx.save();
        ctx.shadowColor = '#FDE047';
        ctx.shadowBlur = 18;
        ctx.fillStyle = '#FEF08A';
        ctx.beginPath();
        ctx.moveTo(18, -54);
        ctx.lineTo(86, -128);
        ctx.lineTo(92, -120);
        ctx.lineTo(26, -46);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      } else {
        ctx.fillStyle = '#CBD5E1';
        ctx.fillRect(16, -98, 6, 86);
        ctx.strokeRect(16, -98, 6, 86);
      }
    } else {
      // Goblin Thrower
      ctx.fillStyle = actor.primaryColor;
      ctx.beginPath();
      ctx.roundRect(-16, -54, 32, 42, 10);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(2, -66, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = actor.accentColor;
      ctx.beginPath();
      ctx.arc(8, -68, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // Floating overhead enemy HP bar for non-boss minions (boss has top-left plaque too)
    if (actor.alive && !actor.isBoss) {
      const barW = 74;
      const pct = Math.max(0, actor.hp / actor.maxHp);
      ctx.fillStyle = 'rgba(18, 14, 12, 0.85)';
      ctx.fillRect(x - barW / 2, y + 16, barW, 8);
      ctx.fillStyle = '#DC2626';
      ctx.fillRect(x - barW / 2 + 1, y + 17, (barW - 2) * pct, 6);
    }
  }

  private drawVfx(ctx: CanvasRenderingContext2D, v: ActiveVfx): void {
    const p = 1 - v.life / v.maxLife;
    ctx.save();
    ctx.translate(v.x, v.y);
    ctx.globalAlpha = Math.max(0, 1 - p);

    if (v.kind === 'pulse' || v.kind === 'abyss' || v.kind === 'embrace' || v.kind === 'static') {
      ctx.strokeStyle = v.kind === 'static' ? '#94A3B8' : '#E6B84C';
      ctx.lineWidth = 6 * (1 - p) + 2;
      ctx.beginPath();
      ctx.arc(0, 0, 26 + p * 125, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 12 + p * 80, 0, Math.PI * 2);
      ctx.stroke();
    } else if (v.kind === 'lightning' || v.kind === 'combo_storm') {
      ctx.strokeStyle = '#7DD3FC';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(0, -240);
      ctx.lineTo(-22, -130);
      ctx.lineTo(18, -70);
      ctx.lineTo(-10, 20);
      ctx.stroke();
    } else {
      // Dramatic slash arc
      ctx.strokeStyle =
        v.kind === 'crimson' || v.kind === 'combo_crimson' || v.kind === 'enemy_heavy'
          ? '#EF4444'
          : v.kind === 'shadow' || v.kind === 'combo_shadow'
            ? '#C084FC'
            : '#FDE68A';
      ctx.lineWidth = 8 * (1 - p) + 2;
      ctx.beginPath();
      ctx.arc(0, 0, 56 + p * 34, -Math.PI * 0.75, Math.PI * 0.25);
      ctx.stroke();
    }

    ctx.restore();
  }

  private render(): void {
    const ctx = this.ctx;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = this.viewW;
    const h = this.viewH;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // Camera zoom & trauma shake
    const shake = this.trauma * this.trauma * 16;
    const sx = (Math.random() - 0.5) * shake;
    const sy = (Math.random() - 0.5) * shake;
    const fx = w * this.camFocusX;
    const fy = h * this.camFocusY;
    ctx.translate(fx + sx, fy + sy);
    ctx.scale(this.camZoom, this.camZoom);
    ctx.translate(-fx, -fy);

    ctx.drawImage(this.arenaCache, 0, 0);

    // Y-sort all battle actors
    const renderActors = this.state.actors.map((actor) => {
      let pos = this.getActorPosition(actor);
      if (this.dashAnim && this.dashAnim.sourceUid === actor.uid) {
        const progress = Math.min(1, this.dashAnim.t / this.dashAnim.duration);
        let ease: number;
        let hopY = 0;
        if (progress < 0.24) {
          // Sprint smoothly in toward enemy
          ease = progress / 0.24;
          hopY = Math.sin(ease * Math.PI) * 10;
        } else if (progress <= 0.76) {
          // Stay planted at target while executing full multi-frame attack/skill animation!
          ease = 1;
          hopY = 0;
        } else {
          // Crisp retreat hop back to formation
          const ret = (progress - 0.76) / 0.24;
          ease = Math.max(0, 1 - ret);
          hopY = Math.sin(ret * Math.PI) * 24;
        }
        pos = {
          x: this.dashAnim.fromX + (this.dashAnim.toX - this.dashAnim.fromX) * ease,
          y: this.dashAnim.fromY + (this.dashAnim.toY - this.dashAnim.fromY) * ease - hopY,
        };
      }
      return { actor, pos };
    });

    renderActors.sort((a, b) => a.pos.y - b.pos.y);

    for (const { actor, pos } of renderActors) {
      const hasKoSprite =
        actor.side === 'ally' &&
        !actor.alive &&
        this.heroSheets.has(actor.templateId) &&
        !(actor.templateId === 'garon' && this.customAssets.garon);
      const fade = actor.alive ? 1 : hasKoSprite ? 0.88 : (this.koFadeMap.get(actor.uid) ?? 0);
      if (fade <= 0.01) continue;
      ctx.save();
      ctx.globalAlpha = fade;
      if (actor.side === 'ally') {
        this.drawHeroSprite(ctx, actor, pos.x, pos.y);
      } else {
        this.drawEnemySprite(ctx, actor, pos.x, pos.y);
      }
      ctx.restore();
    }

    // Active VFX + Rokan's hand-painted ground explosion + Cassel's flying golden Aura Blade wave!
    for (const ex of this.spriteExplosions) {
      const p = 1 - ex.life / ex.maxLife;
      const scale = 0.72 + p * 0.42;
      const targetH = Math.round(Math.max(135, Math.min(190, this.viewH * 0.24))) * scale;
      const drawW = ex.frame.aspect * targetH;
      ctx.save();
      ctx.globalAlpha = p < 0.7 ? 1 : Math.max(0, (1 - p) / 0.3);
      ctx.drawImage(ex.frame.canvas, ex.x - drawW * 0.5, ex.y - targetH + 14, drawW, targetH);
      ctx.restore();
    }
    for (const proj of this.auraProjectiles) {
      const p = 1 - proj.life / proj.maxLife;
      const px = proj.fromX + (proj.toX - proj.fromX) * p;
      const py = proj.fromY + (proj.toY - proj.fromY) * p;
      const targetH = Math.round(Math.max(96, Math.min(148, this.viewH * 0.17)));
      const drawW = proj.frame.aspect * targetH;
      ctx.save();
      ctx.globalAlpha = p < 0.8 ? 1 : Math.max(0, (1 - p) / 0.2);
      ctx.drawImage(proj.frame.canvas, px - drawW * 0.5, py - targetH * 0.5, drawW, targetH);
      ctx.restore();
    }
    for (const v of this.vfxList) this.drawVfx(ctx, v);

    // Pooled particles
    for (const p of this.particles) {
      if (!p.active) continue;
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Ambient snow / embers
    ctx.fillStyle =
      this.arena === 'skull_cliff' ? 'rgba(251, 146, 60, 0.55)' : 'rgba(241, 245, 249, 0.5)';
    for (const m of this.ambientMotes) {
      ctx.beginPath();
      ctx.arc(m.x * w, m.y * h, m.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Floating Damage / Absorb / Heal Numbers
    ctx.textAlign = 'center';
    for (const f of this.floaters) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, (f.life / f.maxLife) * 1.4);
      ctx.font = `900 ${Math.round(24 * f.scale)}px "JetBrains Mono", "Noto Serif KR", monospace`;
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#181412';
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
      ctx.restore();
    }

    ctx.restore();
  }
}
