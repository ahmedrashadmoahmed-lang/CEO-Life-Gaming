import { Capacitor } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { StatusBar, Style } from '@capacitor/status-bar';
import { SplashScreen } from '@capacitor/splash-screen';

const isNative = Capacitor.isNativePlatform();

async function initNativeShell() {
  if (!isNative) return;
  try {
    await StatusBar.setStyle({ style: Style.Dark });
    await StatusBar.setBackgroundColor({ color: '#161310' });
  } catch (_) {}
  try {
    await SplashScreen.hide();
  } catch (_) {}
  try {
    App.addListener('backButton', ({ canGoBack }) => {
      if (typeof window.__handleAppBack === 'function') {
        const handled = window.__handleAppBack();
        if (handled) return;
      }
      if (canGoBack) {
        window.history.back();
      } else {
        App.minimizeApp();
      }
    });
    App.addListener('appStateChange', ({ isActive }) => {
      if (!isActive && typeof window.persistSave === 'function') {
        window.persistSave(true);
      }
    });
  } catch (_) {}
}

const NativeBridge = {
  isNative,
  platform: Capacitor.getPlatform(),
  init: initNativeShell,
  async hapticLight() {
    if (window.__hapticsMuted) return;
    if (isNative) {
      try { await Haptics.impact({ style: ImpactStyle.Light }); return; } catch (_) {}
    }
    if (navigator.vibrate && navigator.userActivation && navigator.userActivation.hasBeenActive) { try { navigator.vibrate(10); } catch (_) {} }
  },
  async hapticMedium() {
    if (window.__hapticsMuted) return;
    if (isNative) {
      try { await Haptics.impact({ style: ImpactStyle.Medium }); return; } catch (_) {}
    }
    if (navigator.vibrate && navigator.userActivation && navigator.userActivation.hasBeenActive) { try { navigator.vibrate(20); } catch (_) {} }
  },
  async hapticSuccess() {
    if (window.__hapticsMuted) return;
    if (isNative) {
      try { await Haptics.notification({ type: NotificationType.Success }); return; } catch (_) {}
    }
    if (navigator.vibrate && navigator.userActivation && navigator.userActivation.hasBeenActive) { try { navigator.vibrate([14, 40, 22]); } catch (_) {} }
  },
  async hapticWarn() {
    if (window.__hapticsMuted) return;
    if (isNative) {
      try { await Haptics.notification({ type: NotificationType.Warning }); return; } catch (_) {}
    }
    if (navigator.vibrate && navigator.userActivation && navigator.userActivation.hasBeenActive) { try { navigator.vibrate([28, 50, 28]); } catch (_) {} }
  }
};

window.NativeBridge = NativeBridge;
initNativeShell();
