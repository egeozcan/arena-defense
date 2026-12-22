import { useEffect, useState } from 'react';

const read = () => {
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  return { rem, tall: window.innerHeight / rem };
};
/** The size of 1rem in pixels, and the height of the window in rem. */
export function useRem() {
  const [size, setSize] = useState(read);
  useEffect(() => {
    const update = () => setSize(read());
    window.addEventListener('resize', update);
    return () => window.removeEventListener('resize', update);
  }, []);
  return size;
}
