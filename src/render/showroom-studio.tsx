import type { ReactNode } from 'react';
import * as THREE from 'three';
import { createRoot, extend, flushSync, invalidate, type RootState } from '@react-three/fiber';
import { letteringReady } from './fonts';
import { REHEARSAL } from './showroom-rehearsal';
import { buildRoom, type Room } from './showroom-room';
import { ShowroomScene, type SceneProps } from './showroom-scene';
import { runBetweenFrames, Slicer, type Steps } from './slicer';
import { vehicleReflections } from './vehicle-finishes';

export type View = Omit<SceneProps, 'room' | 'visit' | 'rehearsal'>;

type Drawable = THREE.Object3D & { isMesh?: true; isPoints?: true; isSprite?: true };

/** The type lacks what tells whether a shader is compiled. */
type Program = THREE.WebGLProgram & { isReady(): boolean };

/** For the scene while nobody looks. */
const OFFSTAGE: View = { kind: 'harvester', working: false, still: true, drop: false, shift: 0 };

/**
 * The garage's canvas with its renderer and scene. There is at most one. It is built once, in small
 * steps, and then moves in and out of the page: a second WebGL context costs little while nothing
 * is drawn, but making a new one after every round means to compile and copy everything again.
 */
export class Studio {
  /** Builds the garage. Run it in slices, or `enter` does the rest. */
  readonly work: Slicer;
  /** Freed, or its graphics context was lost. */
  closed = false;
  readonly rich: boolean;
  private canvas = document.createElement('canvas');
  private root = createRoot(this.canvas);
  private room: Room | null = null;
  private owned = new Set<{ dispose(): void }>();
  private programs: Program[] = [];
  private pinned = new Set<Program>();
  private shadows = new Set<string>();
  private host: HTMLElement | null = null;
  private observer: ResizeObserver | null = null;
  private onRenew: (() => void) | null = null;
  private visit = 0;
  private hurry = false;
  private still = false;

  constructor(rich = true) {
    this.rich = rich;
    this.work = new Slicer(this.build());
    this.canvas.style.display = 'block';
    // The room's pictures exist on the graphics card only, so a lost context means a new garage.
    this.canvas.addEventListener('webglcontextrestored', this.renew);
  }

  get onScreen() {
    return !!this.host;
  }

  /** Puts the garage into `host`, ready or not. Calls `onRenew` if a new one has to be opened. */
  enter(host: HTMLElement, onRenew: () => void) {
    this.hurry = true;
    try {
      this.work.finish();
    } catch (error) {
      this.close();
      throw error;
    }
    this.host = host;
    this.onRenew = onRenew;
    this.visit++;
    host.append(this.canvas);
    this.observer = new ResizeObserver(() => this.configure());
    this.observer.observe(host);
  }

  show(view: View) {
    if (this.closed) return;
    this.still = view.still && !view.working;
    this.configure();
    // At once, so that the next frame already shows it.
    flushSync(() => this.render(view));
  }

  leave(host: HTMLElement) {
    if (this.host !== host) return;
    this.host = null;
    this.onRenew = null;
    this.observer?.disconnect();
    this.canvas.remove();
    if (this.closed) return;
    this.configure();
    this.pin();
  }

  /** Frees everything. */
  close() {
    if (this.closed) return;
    this.closed = true;
    this.canvas.removeEventListener('webglcontextrestored', this.renew);
    this.work.stop();
    this.root.unmount();
    for (const thing of this.owned) thing.dispose();
    this.owned.clear();
  }

  private renew = () => {
    const again = this.onRenew;
    this.close();
    again?.();
  };

  private configure() {
    // Off screen the canvas gives back its picture buffers, a good part of its memory.
    const area = this.host?.getBoundingClientRect();
    this.root
      .configure({
        shadows: this.rich ? 'percentage' : false,
        dpr: this.rich ? [1, 1.5] : 1,
        // Keeps the paint's colour in bright light, where the usual curve turns it pale.
        gl: { antialias: true, toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 0.92 },
        frameloop: !this.host ? 'never' : this.still ? 'demand' : 'always',
        size: {
          width: area?.width || 1,
          height: area?.height || 1,
          top: area?.top ?? 0,
          left: area?.left ?? 0,
        },
      })
      .catch(() => {});
    const { ready } = this.root;
    if (ready.status === 'rejected') throw ready.reason;
  }

  private render(view: View, rehearsal?: ReactNode) {
    return this.root.render(
      <ShowroomScene {...view} room={this.room!} visit={this.visit} rehearsal={rehearsal} />,
    );
  }

  /** Remembers something to be freed with the studio. */
  private own<T extends { dispose(): void }>(thing: T): T {
    this.owned.add(thing);
    return thing;
  }

  /** Three drops a shader with the last material that uses it, and compiles it again for the next. */
  private pin() {
    for (const program of this.programs) {
      if (this.pinned.has(program)) continue;
      this.pinned.add(program);
      program.usedTimes++;
    }
  }

  private *build(): Steps {
    // The signs use the interface typeface. It has normally been there for long.
    let lettered = false;
    void letteringReady.then(() => (lettered = true));
    yield letteringReady;

    extend(THREE as never);
    this.configure();
    const store = this.root.render(null);
    const { gl } = store.getState();
    this.programs = gl.info.programs as Program[];
    yield;
    const inTime = lettered;
    const room = (this.room = yield* buildRoom(gl, (thing) => this.own(thing), this.rich));
    if (!inTime) void letteringReady.then(() => this.letter(room));

    // What is left warms up the graphics card. In a hurry the first real frame does that.
    const known = new Set<THREE.Object3D>();
    const offstage: View = { ...OFFSTAGE, quality: this.rich ? 'high' : 'low' };
    for (const [i, piece] of [<group key="room" />, ...REHEARSAL].entries()) {
      if (this.hurry) return;
      flushSync(() => this.render(offstage, piece));
      yield;
      const drawn: Drawable[] = [];
      store.getState().scene.traverseVisible((object: Drawable) => {
        if (known.has(object) || !(object.isMesh || object.isPoints || object.isSprite)) return;
        known.add(object);
        drawn.push(object);
        // As `VehicleModel` does. The room has its reflections already.
        const { material } = object as THREE.Mesh;
        if (i > 0 && material instanceof THREE.MeshStandardMaterial)
          material.envMap = vehicleReflections();
      });
      yield* this.compile(drawn, store.getState());
      yield* this.drawOneByOne(drawn, store.getState());
      // Without this it all piles up and the first real frame has to wait for it.
      yield caughtUp(gl);
    }
  }

  private *compile(objects: Drawable[], state: RootState): Steps {
    const { gl, scene, camera } = state;
    for (const object of objects) {
      if (this.hurry) return;
      gl.compile(object, camera, scene);
      yield* this.settle(gl);
      if (this.rich && object.isMesh && object.castShadow) {
        this.compileShadow(object as THREE.Mesh, state);
        yield* this.settle(gl);
      }
    }
  }

  /**
   * Shadows are drawn with a material of three's own, which cannot be compiled ahead. One with the
   * same settings can, and three then uses the same shader for its own.
   */
  private compileShadow(caster: THREE.Mesh, { gl, scene, camera }: RootState) {
    const { map = null } = caster.material as THREE.MeshStandardMaterial;
    const instanced = caster instanceof THREE.InstancedMesh;
    const variant = `${!!map} ${instanced}`;
    if (this.shadows.has(variant)) return;
    this.shadows.add(variant);
    const material = this.own(new THREE.MeshDepthMaterial({ side: THREE.BackSide, map }));
    const { geometry } = caster;
    const { fog } = scene;
    scene.fog = null;
    gl.setRenderTarget(this.own(new THREE.WebGLRenderTarget(1, 1)));
    gl.compile(
      instanced
        ? this.own(new THREE.InstancedMesh(geometry, material, 1))
        : new THREE.Mesh(geometry, material),
      camera,
      scene,
    );
    gl.setRenderTarget(null);
    scene.fog = fog;
  }

  /** Waits for new shaders, one at a time so that the arena gets its turn on the graphics card. */
  private *settle(gl: THREE.WebGLRenderer): Steps {
    const fresh = this.programs.filter((program) => !this.pinned.has(program));
    if (!fresh.length) {
      yield;
      return;
    }
    this.pin();
    yield caughtUp(gl, fresh);
    for (const program of fresh) {
      // Three asks for these before the first use, and the page waits for the answer.
      program.getUniforms();
      program.getAttributes();
      yield;
    }
  }

  /** Draws every object once, on its own: that copies its buffers and textures to the card. */
  private *drawOneByOne(objects: Drawable[], { gl, scene, camera }: RootState): Steps {
    const before = objects.map(({ layers, frustumCulled }) => ({
      mask: layers.mask,
      frustumCulled,
    }));
    for (const object of objects) object.layers.mask = 0;
    gl.shadowMap.autoUpdate = false;
    try {
      for (const [i, object] of objects.entries()) {
        if (this.hurry) return;
        object.layers.mask = before[i].mask;
        object.frustumCulled = false;
        // The first time also makes the shadow map, which the others look for.
        gl.shadowMap.needsUpdate = i === 0 || object.castShadow;
        gl.render(scene, camera);
        object.layers.mask = 0;
        yield;
      }
    } finally {
      gl.shadowMap.autoUpdate = true;
      objects.forEach((object, i) => {
        object.layers.mask = before[i].mask;
        object.frustumCulled = before[i].frustumCulled;
      });
    }
  }

  /** Paints the signs again after the typeface has arrived. */
  private async letter(room: Room) {
    if (this.closed) return;
    await runBetweenFrames(new Slicer(room.letter()));
    invalidate();
  }
}

/**
 * Resolves when the graphics card has done all it was told, and has these shaders ready. Any call
 * that needs an answer blocks the page until then.
 */
function caughtUp(gl: THREE.WebGLRenderer, programs: Program[] = []) {
  const context = gl.getContext() as WebGL2RenderingContext;
  const fence = context.fenceSync(context.SYNC_GPU_COMMANDS_COMPLETE, 0);
  context.flush();
  return new Promise<void>((resolve) => {
    const look = () => {
      const ready =
        !fence ||
        context.isContextLost() ||
        (context.getSyncParameter(fence, context.SYNC_STATUS) === context.SIGNALED &&
          programs.every((program) => program.isReady()));
      if (!ready) return void setTimeout(look, 10);
      context.deleteSync(fence);
      resolve();
    };
    setTimeout(look, 4);
  });
}

let studio: Studio | null = null;

/** The one studio, new if there is none. */
export function openStudio(rich = true) {
  if (studio && !studio.closed && !studio.onScreen && studio.rich !== rich) {
    studio.close();
    studio = null;
  }
  if (!studio || studio.closed) studio = new Studio(rich);
  return studio;
}

/** Frees the studio, unless it is being looked at. */
export function closeStudio() {
  if (!studio || studio.onScreen) return;
  studio.close();
  studio = null;
}
