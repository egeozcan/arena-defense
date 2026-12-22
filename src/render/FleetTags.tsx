import { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import {
  CanvasTexture,
  DynamicDrawUsage,
  Float32BufferAttribute,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  Mesh,
  ShaderMaterial,
  Vector2,
  Vector3,
  type OrthographicCamera,
} from 'three';
import type { OwnedVehicle } from '../sim/data';
import type { SimView } from '../ui/sim-client';
import { fleetNames, placeTag, type Tag } from './fleet-names';
import { LETTERING, letteringReady } from './fonts';
import { useCalm } from './motion';
import type { FleetOutline } from './VehicleOutlines';

const LIMIT = 24;
const [ROOM, ROW] = [160, 32]; // CSS pixels of the sheet per name.
/** Seconds two vehicles have to overlap before their names come up, and apart before they go. */
const COMES = 0.35,
  GOES = 1.2;

const vertexShader = /* glsl */ `
  attribute vec4 aPlace; // Middle of the plate in CSS pixels, half its size.
  attribute vec4 aLook; // Way to the vehicle in pixels, row of the sheet, opacity.
  uniform vec2 uScreen;
  uniform float uRatio;
  varying vec2 vP;
  varying vec2 vHalf;
  varying vec4 vLook;
  void main() {
    vHalf = aPlace.zw;
    vLook = aLook;
    vP = position.xy * (aPlace.zw + 12.0);
    // On whole pixels the lettering stays sharp.
    vec2 middle = floor(aPlace.xy * uRatio + 0.5) / uRatio;
    gl_Position = vec4((middle + vP) / uScreen * 2.0, 0.0, 1.0);
  }`;
const fragmentShader = /* glsl */ `
  uniform sampler2D uSheet;
  uniform float uRows;
  uniform float uRatio;
  varying vec2 vP;
  varying vec2 vHalf;
  varying vec4 vLook;
  float inside(float d) { return clamp(0.5 - d * uRatio, 0.0, 1.0); }
  float plate(vec2 p) {
    vec2 q = abs(p) - vHalf + 6.0;
    float box = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 6.0;
    // A nib on the side of the vehicle it belongs to.
    vec2 way = normalize(vLook.xy + vec2(0.0, 1e-4));
    float edge = min(vHalf.x / max(abs(way.x), 1e-3), vHalf.y / max(abs(way.y), 1e-3));
    vec2 n = p - way * (edge - 5.0);
    float along = dot(n, way), across = abs(dot(n, vec2(-way.y, way.x)));
    float nib = max(max(across - (13.0 - along) * 0.62, along - 12.0), -along);
    return min(box, nib);
  }
  void main() {
    float d = plate(vP);
    float a = inside(d);
    if (a < 0.01) discard;
    vec3 color = mix(vec3(1.0, 0.965, 0.863), vec3(0.078, 0.114, 0.216), inside(d + 1.75));
    vec2 at = vec2(vP.x / ${ROOM}.0 + 0.5, (vLook.z + 0.5 - vP.y / ${ROW}.0) / uRows);
    color = mix(color, vec3(1.0, 0.965, 0.863), texture2D(uSheet, vec2(at.x, 1.0 - at.y)).a);
    gl_FragColor = vec4(color, a * vLook.w);
  }`;

const makeTags = () => {
  const geometry = new InstancedBufferGeometry();
  geometry.setAttribute(
    'position',
    new Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const [place, look] = ['aPlace', 'aLook'].map((name) => {
    const value = new InstancedBufferAttribute(new Float32Array(LIMIT * 4), 4);
    value.setUsage(DynamicDrawUsage);
    geometry.setAttribute(name, value);
    return value;
  });
  const sheet = new CanvasTexture(document.createElement('canvas'));
  sheet.minFilter = sheet.magFilter = LinearFilter;
  sheet.generateMipmaps = false;
  const mesh = new Mesh(
    geometry,
    new ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms: {
        uScreen: { value: new Vector2(1600, 900) },
        uRatio: { value: 1 },
        uRows: { value: 1 },
        uSheet: { value: sheet },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  mesh.frustumCulled = false;
  mesh.visible = false;
  // Over the fight, under the comic words.
  mesh.renderOrder = 9;
  mesh.raycast = () => {};
  return { mesh, place, look, sheet };
};

const [cab, right, up] = [new Vector3(), new Vector3(), new Vector3()];

/** Names, as in the fleet rail, for vehicles whose outlines run into each other. One draw call. */
export function FleetTags({
  fleet,
  sim,
  outline,
  held,
}: {
  fleet: readonly Pick<OwnedVehicle, 'id' | 'kind'>[];
  sim: SimView | null;
  outline: FleetOutline;
  /** The vehicle on the pointer, which needs no name. */
  held?: number;
}) {
  const calm = useCalm();
  const tags = useMemo(makeTags, []);
  const known = useRef(
    new Map<
      number,
      Tag & { x: number; y: number; shown: number; since: number; crossed: boolean }
    >(),
  );
  const crossed = useRef(new Set<number>());
  const planned = useRef(0);
  const drawn = useRef({ key: '', widths: [] as number[], size: 14, lettered: false });
  const names = [...fleetNames(fleet)];
  const list = useRef(names);
  list.current = names;
  useEffect(() => {
    let gone = false;
    void letteringReady.then(() => {
      if (!gone) drawn.current = { ...drawn.current, key: '', lettered: true };
    });
    return () => {
      gone = true;
      tags.mesh.geometry.dispose();
      tags.mesh.material.dispose();
      tags.sheet.dispose();
    };
  }, [tags]);

  function letter(ratio: number) {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const size = Math.max(13, Math.round(rem * 0.875));
    const key = `${ratio} ${size} ${list.current.map(([, name]) => name).join()}`;
    if (key === drawn.current.key) return;
    const canvas = tags.sheet.image as HTMLCanvasElement;
    canvas.width = ROOM * ratio;
    canvas.height = ROW * ratio * Math.max(1, list.current.length);
    const c = canvas.getContext('2d')!;
    c.scale(ratio, ratio);
    c.font = `400 ${size}px ${LETTERING}`;
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    c.fillStyle = '#fff';
    const widths = list.current.map(([, name], row) => {
      c.fillText(name, ROOM / 2, Math.round(ROW * (row + 0.5) + size * 0.35));
      return c.measureText(name).width;
    });
    drawn.current = { ...drawn.current, key, widths, size };
    // A sheet of another size needs a texture of its own.
    tags.sheet.dispose();
    tags.sheet.needsUpdate = true;
  }

  useFrame(({ camera, size, gl, clock }, delta) => {
    const ratio = gl.getPixelRatio();
    const { mesh, place, look } = tags;
    const zoom = (camera as OrthographicCamera).zoom;
    outline.map.crossed(crossed.current, held);
    let any = false;
    for (const [id] of list.current) {
      let tag = known.current.get(id);
      const now = crossed.current.has(id);
      if (!tag) {
        if (!now) continue;
        known.current.set(
          id,
          (tag = {
            id,
            u: 0,
            v: 0,
            aside: 0,
            lift: 0,
            x: 0,
            y: 0,
            shown: 0,
            since: 0,
            crossed: false,
          }),
        );
      }
      tag.since = now === tag.crossed ? 0 : tag.since + delta;
      if (tag.since > (now ? COMES : GOES)) {
        tag.crossed = now;
        tag.since = 0;
      }
      tag.shown = Math.min(1, Math.max(0, tag.shown + (tag.crossed ? delta : -delta) * 6));
      any ||= tag.shown > 0 || tag.crossed;
    }
    mesh.visible = any;
    if (!any) return;
    letter(ratio);
    right.setFromMatrixColumn(camera.matrixWorld, 0);
    up.setFromMatrixColumn(camera.matrixWorld, 1);
    const { widths, size: letters } = drawn.current;
    const tall = letters + 9;
    const plan = clock.elapsedTime - planned.current > 0.4;
    if (plan) planned.current = clock.elapsedTime;
    const taken: { u: number; v: number; wide: number; tall: number }[] = [];
    const crowded = (left: number, rightmost: number, bottom: number, top: number) => {
      let many = 0;
      for (const b of sim?.balloons ?? []) {
        const u = b.x * right.x + b.y * right.y + b.z * right.z,
          v = b.x * up.x + b.y * up.y + b.z * up.z;
        if (u > left && u < rightmost && v > bottom - 0.4 && v < top + 0.4) many++;
      }
      return many;
    };
    let count = 0;
    list.current.forEach(([id], row) => {
      const tag = known.current.get(id),
        model = outline.models.get(id);
      if (!tag || !model || tag.shown <= 0 || count >= LIMIT) return;
      cab.setFromMatrixPosition(model.matrixWorld);
      cab.y += 1;
      const corner = outline.group.matrixWorld.elements;
      [tag.u, tag.v] = [
        (cab.x - corner[12]) * right.x + cab.y * right.y + (cab.z - corner[14]) * right.z,
        (cab.x - corner[12]) * up.x + cab.y * up.y + (cab.z - corner[14]) * up.z,
      ];
      const wide = widths[row] + 18;
      if (plan || !(tag.aside || tag.lift))
        placeTag(tag, wide / zoom, tall / zoom, outline.map, taken, crowded);
      taken.push({
        u: tag.u + tag.aside,
        v: tag.v + tag.lift,
        wide: (wide + 6) / zoom,
        tall: (tall + 6) / zoom,
      });
      // A name that finds a better place glides there.
      const glide = calm || !(tag.x || tag.y) ? 1 : 1 - Math.exp(-Math.min(delta, 0.1) * 9);
      tag.x += (tag.aside - tag.x) * glide;
      tag.y += (tag.lift - tag.y) * glide;
      // From the middle of the screen, upward.
      cab.project(camera);
      const i = count++;
      place.setXYZW(
        i,
        (cab.x * size.width) / 2 + tag.x * zoom,
        (cab.y * size.height) / 2 + tag.y * zoom,
        wide / 2,
        tall / 2,
      );
      look.setXYZW(i, -tag.x * zoom, -tag.y * zoom, row, calm ? 1 : tag.shown);
    });
    mesh.geometry.instanceCount = count;
    mesh.visible = count > 0;
    place.needsUpdate = look.needsUpdate = true;
    const { uniforms } = mesh.material;
    uniforms.uScreen.value.set(size.width, size.height);
    uniforms.uRatio.value = ratio;
    uniforms.uRows.value = list.current.length;
  });
  return <primitive object={tags.mesh} />;
}
