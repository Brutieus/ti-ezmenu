// Samsung Tizen 4.0+ (Chromium M56) & Browser TV Platform Adapter
// Strictly ES2015 compatible; uses runtime feature detection for tizen.* and webapis.*

declare global {
  interface Window {
    tizen?: any;
    webapis?: any;
  }
}

export type TvActionKey =
  | 'UP'
  | 'DOWN'
  | 'LEFT'
  | 'RIGHT'
  | 'ENTER'
  | 'BACK'
  | 'PLAY_PAUSE'
  | 'IME_DONE'
  | 'IME_CANCEL'
  | 'OTHER';

export function isTizenPlatform(): boolean {
  return typeof window !== 'undefined' && typeof window.tizen !== 'undefined';
}

export function getPlatformName(): string {
  return isTizenPlatform() ? 'tizen' : 'web';
}

export function registerSamsungRemoteKeys(): void {
  if (!isTizenPlatform() || !window.tizen?.tvinputdevice) return;
  try {
    // Register supported media keys dynamically; NEVER register 'Exit' (Samsung Return-key policy!)
    const supported = window.tizen.tvinputdevice.getSupportedKeys() || [];
    const wanted = ['MediaPlayPause', 'MediaPlay', 'MediaPause', 'MediaFastForward', 'MediaRewind'];
    for (let i = 0; i < supported.length; i++) {
      const name = supported[i]?.name;
      if (wanted.indexOf(name) !== -1) {
        try {
          window.tizen.tvinputdevice.registerKey(name);
        } catch {
          // ignore unsupported key
        }
      }
    }
  } catch {
    // ignore
  }
}

export function normalizeKeyEvent(e: KeyboardEvent): TvActionKey {
  const code = e.keyCode || e.which;
  // Samsung IME Done (65376) and Cancel (65385) documented keyCodes
  if (code === 65376) return 'IME_DONE';
  if (code === 65385) return 'IME_CANCEL';

  // Samsung Return key = 10009; Browser Escape / Backspace outside inputs
  if (code === 10009 || e.key === 'Escape') return 'BACK';

  if (code === 38 || e.key === 'ArrowUp') return 'UP';
  if (code === 40 || e.key === 'ArrowDown') return 'DOWN';
  if (code === 37 || e.key === 'ArrowLeft') return 'LEFT';
  if (code === 39 || e.key === 'ArrowRight') return 'RIGHT';
  if (code === 13 || e.key === 'Enter') return 'ENTER';

  // Media Play/Pause codes on Tizen (415 Play, 19 Pause, 10252 MediaPlayPause) or Spacebar
  if (code === 415 || code === 19 || code === 10252) return 'PLAY_PAUSE';

  return 'OTHER';
}

export function setTvScreensaver(preventSleep: boolean): void {
  if (typeof window === 'undefined' || !window.webapis?.appcommon) return;
  try {
    const state = preventSleep
      ? window.webapis.appcommon.AppCommonScreenSaverState.SCREEN_SAVER_OFF
      : window.webapis.appcommon.AppCommonScreenSaverState.SCREEN_SAVER_ON;
    window.webapis.appcommon.setScreenSaver(
      state,
      function () {},
      function () {}
    );
  } catch {
    // ignore on desktop browser
  }
}

export function exitTizenApp(): void {
  if (isTizenPlatform() && window.tizen?.application) {
    try {
      window.tizen.application.getCurrentApplication().exit();
    } catch {
      // ignore
    }
  }
}

export function watchNetworkConnectivity(onChange: (online: boolean) => void): void {
  window.addEventListener('online', function () {
    onChange(true);
  });
  window.addEventListener('offline', function () {
    onChange(false);
  });

  if (window.webapis?.network) {
    try {
      window.webapis.network.addNetworkStateChangeListener(function (value: number) {
        const disconnected =
          window.webapis.network.NetworkState?.GATEWAY_DISCONNECTED ?? 5;
        if (value === disconnected) {
          onChange(false);
        } else {
          onChange(true);
        }
      });
    } catch {
      // ignore if privilege/API unavailable
    }
  }
}
