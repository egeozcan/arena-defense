/** Hardware cues used to pick sensible defaults for older tablets and mobile GPUs. */
export interface DeviceProfile {
  userAgent: string;
  platform: string;
  maxTouchPoints: number;
  hardwareConcurrency?: number;
  deviceMemory?: number;
}

export function currentDevice(): DeviceProfile | null {
  if (typeof navigator === 'undefined') return null;
  const nav = navigator as Navigator & { deviceMemory?: number };
  return {
    userAgent: nav.userAgent ?? '',
    platform: nav.platform ?? '',
    maxTouchPoints: nav.maxTouchPoints ?? 0,
    hardwareConcurrency: nav.hardwareConcurrency,
    deviceMemory: nav.deviceMemory,
  };
}

/** True on iPadOS, including Safari's desktop-mode user agent introduced in iPadOS 13. */
export function isIPad(device: DeviceProfile | null = currentDevice()): boolean {
  if (!device) return false;
  if (/iPad/i.test(device.userAgent)) return true;
  return (
    device.maxTouchPoints > 1 &&
    (device.platform === 'MacIntel' || /Macintosh/i.test(device.userAgent))
  );
}

/** True on phones and tablets where GPU fill-rate and tab memory are tightly budgeted. */
export function isMobileOrTablet(device: DeviceProfile | null = currentDevice()): boolean {
  if (!device) return false;
  return isIPad(device) || /iPhone|iPod|Android|Mobile|Tablet/i.test(device.userAgent);
}

/**
 * Older (non-M-series) iPads ship with 4-6 CPU cores (A12-A17) or have Safari clamp
 * `hardwareConcurrency` to 4; M-series iPads expose 8+ cores.
 */
export function isNonMSeriesIPad(device: DeviceProfile | null = currentDevice()): boolean {
  if (!device || !isIPad(device)) return false;
  const cores = device.hardwareConcurrency;
  if (cores === undefined || cores <= 6) return true;
  if (device.deviceMemory !== undefined && device.deviceMemory <= 4) return true;
  return false;
}

/** True when the browser runs on a device that benefits from the low graphics preset by default. */
export function prefersLowGraphics(device: DeviceProfile | null = currentDevice()): boolean {
  if (!device) return false;
  if (isIPad(device)) return isNonMSeriesIPad(device);
  if (isMobileOrTablet(device)) return true;
  if (device.deviceMemory !== undefined && device.deviceMemory <= 4) return true;
  return false;
}

/**
 * True when keeping a second background WebGL context (~80 MB) risks tab reloads or frame hitches.
 * Includes all iPads and mobile browsers, where WebKit enforces strict per-tab VRAM limits.
 */
export function isConstrainedMemory(device: DeviceProfile | null = currentDevice()): boolean {
  if (!device) return false;
  if (isMobileOrTablet(device)) return true;
  return device.deviceMemory !== undefined && device.deviceMemory <= 4;
}
