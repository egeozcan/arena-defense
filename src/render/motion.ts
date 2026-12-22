import { createContext, useContext } from 'react';

/** True when the player asks for calm visuals, in the settings or through the system. */
export const CalmContext = createContext(false);

export function useCalm() {
  return useContext(CalmContext);
}

/** How much the scene may spend. Low suits weak graphics chips and long battery life. */
export type Quality = 'high' | 'low';
export const QualityContext = createContext<Quality>('high');

export function useQuality() {
  return useContext(QualityContext);
}
