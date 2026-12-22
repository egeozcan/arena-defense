import type { PathName, VehicleKind } from '../generate-upgrade-svgs.js';
import { PATH_COLORS, VEHICLE_COLORS } from '../generate-upgrade-svgs.js';

function pips(tier: number) {
  return Array.from(
    { length: tier },
    (_, i) => `<circle cx="${32 + (i - (tier - 1) / 2) * 8}" cy="58" r="2.4"/>`,
  ).join('');
}

export function wrapSvg(kind: VehicleKind, path: PathName, tier: number, content: string): string {
  const pColor = PATH_COLORS[path];
  const vColor = VEHICLE_COLORS[kind];

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" fill="none">
  <defs>
    <linearGradient id="bgGrad" x1="0" y1="0" x2="0" y2="64" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#fffaf0"/>
      <stop offset="100%" stop-color="#e3d6b8"/>
    </linearGradient>
    <linearGradient id="pathGrad" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="${pColor.light}"/>
      <stop offset="40%" stop-color="${pColor.main}"/>
      <stop offset="100%" stop-color="${pColor.dark}"/>
    </linearGradient>
    <linearGradient id="vehGrad" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="${vColor.light}"/>
      <stop offset="50%" stop-color="${vColor.main}"/>
      <stop offset="100%" stop-color="${vColor.dark}"/>
    </linearGradient>
    <linearGradient id="metalGrad" x1="0" y1="0" x2="0" y2="64" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="#cfdade"/>
      <stop offset="40%" stop-color="#8ba0ab"/>
      <stop offset="100%" stop-color="#495d67"/>
    </linearGradient>
    <linearGradient id="glowGrad" x1="32" y1="20" x2="32" y2="52" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stop-color="${pColor.glow}" stop-opacity="0.35"/>
      <stop offset="100%" stop-color="${pColor.glow}" stop-opacity="0"/>
    </linearGradient>
    <filter id="glow" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="1.5" result="blur"/>
      <feComposite in="SourceGraphic" in2="blur" operator="over"/>
    </filter>
  </defs>

  <!-- Enamel tile: the same moulded material as the rest of the interface -->
  <rect width="64" height="64" rx="13" fill="url(#bgGrad)"/>
  <rect y="52" width="64" height="12" fill="${pColor.main}" clip-path="inset(0 round 0 0 13px 13px)"/>
  <rect x="1.5" y="1.5" width="61" height="61" rx="11.5" stroke="#ffffff" stroke-width="2" opacity="0.7"/>

  <!-- One pip per tier -->
  <g class="tier-pips" fill="#ffffff">${pips(tier)}</g>

  <!-- Artwork Centerpiece -->
  <g class="artwork-centerpiece" transform="translate(3.500 -1) scale(0.890)">
${content}
  </g>
</svg>`;
}
