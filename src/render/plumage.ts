import type { VehicleKind } from '../sim/data';

/** What a duck looks like without its clothes. */
export interface Plumage {
  body: string;
  /** Its wings and tail. */
  wing: string;
  breast: string;
  /** Drakes have a head of their own colour. */
  head?: string;
  bill?: string;
}

const YELLOW: Plumage = { body: '#ffc002', wing: '#ffa800', breast: '#ffd65a' },
  WHITE: Plumage = { body: '#f7f1e2', wing: '#e6dbc2', breast: '#fffaf0' };

/** No two of the crew hatched from the same nest, and each stands out from the paint of its cab. */
export const PLUMAGE: Record<VehicleKind, Plumage> = {
  harvester: YELLOW,
  sprayer: { body: '#9a6236', wing: '#7c4a26', breast: '#d6a56c', bill: '#ffa21c' },
  baler: WHITE,
  blower: YELLOW,
  excavator: WHITE,
  crane: { body: '#a08a70', wing: '#7d6a56', breast: '#c9b596', head: '#14805e', bill: '#ffb41c' },
  bulldozer: { body: '#7f93a8', wing: '#5f7389', breast: '#bccad6' },
  mixer: { body: '#ffa62e', wing: '#ee7f12', breast: '#ffd08a' },
};
