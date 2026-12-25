import { ShaderChunk } from 'three';

const TAPS = 9;
const taps = Array.from(
  { length: TAPS },
  (_, i) =>
    `texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( ${i}, ${TAPS}, phi ) * radius, shadowCoord.z ) )`,
).join(' +\n');

/**
 * Three.js feels for the edge of a shadow in five places and turns them by chance from pixel to
 * pixel, which leaves every edge speckled. Nine places lie close enough together to need no
 * chance, unless the edge is very wide.
 */
ShaderChunk.shadowmap_pars_fragment = ShaderChunk.shadowmap_pars_fragment
  .replace(
    'float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;',
    '$& phi *= smoothstep( 2.5, 5.0, shadowRadius );',
  )
  .replace(
    /shadow = \(\s*texture\( shadowMap, vec3\([^;]*?\) \* 0\.2;/,
    `shadow = ( ${taps} ) / ${TAPS}.0;`,
  );
