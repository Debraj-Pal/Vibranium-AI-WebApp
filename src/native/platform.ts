/**
 * Platform & PWA Capabilities Detection Helper
 * Web-first architecture with Progressive Web App (PWA) and standard browser device API support.
 */
export const NativePlatform = {
  /** Check if running inside installed standalone PWA */
  isStandalonePWA: (): boolean => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as any).standalone === true ||
      document.referrer.includes('android-app://')
    );
  },

  /** Check if running in a native container or standalone app */
  isNative: (): boolean => {
    return NativePlatform.isStandalonePWA();
  },

  /** Get specific platform name: 'android' | 'ios' | 'web' */
  getPlatform: (): string => {
    if (typeof window === 'undefined') return 'web';
    const ua = navigator.userAgent.toLowerCase();
    if (/android/.test(ua)) return 'android';
    if (/iphone|ipad|ipod/.test(ua)) return 'ios';
    return 'web';
  },

  /** Check if running on Android device / browser */
  isAndroid: (): boolean => {
    if (typeof window === 'undefined') return false;
    return /android/i.test(navigator.userAgent);
  },

  /** Check if running on iOS device */
  isIOS: (): boolean => {
    if (typeof window === 'undefined') return false;
    return /iphone|ipad|ipod/i.test(navigator.userAgent);
  },

  /** Check if running as Web App */
  isWeb: (): boolean => true,

  /** Safe Haptic feedback trigger abstraction via navigator.vibrate */
  hapticImpact: async (style: 'LIGHT' | 'MEDIUM' | 'HEAVY' = 'LIGHT') => {
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      try {
        navigator.vibrate(style === 'LIGHT' ? 10 : style === 'MEDIUM' ? 25 : 50);
      } catch (e) {
        // Safe silent fail
      }
    }
  },

  /** Native web share bridge abstraction */
  shareText: async (title: string, text: string, url?: string): Promise<boolean> => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ title, text, url: url || window.location.href });
        return true;
      } catch (err) {
        return false;
      }
    }
    return false;
  }
};
