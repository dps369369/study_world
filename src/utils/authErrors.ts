export interface GoogleSignInErrorResult {
  code: string;
  message: string;
  silent: boolean;
  canTryRedirect: boolean;
  suggestOpenNewTab: boolean;
}

export interface GoogleSignInContext {
  hostname: string;
  isInIframe: boolean;
}

export function getFirebaseAuthErrorCode(err: unknown): string {
  if (typeof err === 'object' && err !== null && 'code' in err) {
    const raw = (err as { code: unknown }).code;
    if (typeof raw === 'string') return raw;
  }
  return '';
}

export function isRunningInIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function shouldFallbackToRedirect(code: string, isInIframe: boolean): boolean {
  if (isInIframe) return false;
  return code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment';
}

export function describeGoogleSignInError(
  err: unknown,
  context: GoogleSignInContext
): GoogleSignInErrorResult {
  const code = getFirebaseAuthErrorCode(err);
  const { hostname, isInIframe } = context;

  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return {
      code,
      message: '',
      silent: true,
      canTryRedirect: false,
      suggestOpenNewTab: false,
    };
  }

  switch (code) {
    case 'auth/popup-blocked':
      return {
        code,
        message: isInIframe
          ? 'Your browser blocked the Google Sign-In popup inside this preview. Allow popups for this site or open the app in a new tab to sign in.'
          : 'Your browser blocked the Google Sign-In popup. Allow popups for this site or continue with redirect sign-in below.',
        silent: false,
        canTryRedirect: !isInIframe,
        suggestOpenNewTab: isInIframe,
      };
    case 'auth/unauthorized-domain':
      return {
        code,
        message: `This domain (${hostname || 'unknown'}) is not authorized for Google Sign-In yet. Add it in Firebase Console → Authentication → Settings → Authorized domains.`,
        silent: false,
        canTryRedirect: false,
        suggestOpenNewTab: false,
      };
    case 'auth/operation-not-supported-in-this-environment':
      return {
        code,
        message: isInIframe
          ? 'Google Sign-In popups are not supported inside this embedded window. Open the app in a new tab (or Chrome/Safari) to sign in.'
          : 'This browser view does not support sign-in popups. Try redirect sign-in below or open the app in Chrome or Safari.',
        silent: false,
        canTryRedirect: !isInIframe,
        suggestOpenNewTab: isInIframe,
      };
    case 'auth/operation-not-allowed':
      return {
        code,
        message:
          'Google Sign-In is currently disabled in Firebase Authentication. Enable the Google provider in the Firebase Console.',
        silent: false,
        canTryRedirect: false,
        suggestOpenNewTab: false,
      };
    case 'auth/network-request-failed':
      return {
        code,
        message:
          'Could not reach Google Sign-In. Check your internet connection or disable any ad/tracker blocker and try again.',
        silent: false,
        canTryRedirect: false,
        suggestOpenNewTab: false,
      };
    case 'auth/web-storage-unsupported':
      return {
        code,
        message:
          'Browser storage or cookies appear to be disabled. Enable cookies/storage (or exit strict private mode) and try again.',
        silent: false,
        canTryRedirect: false,
        suggestOpenNewTab: false,
      };
    case 'auth/too-many-requests':
      return {
        code,
        message: 'Too many sign-in attempts right now. Please wait a moment and try again.',
        silent: false,
        canTryRedirect: false,
        suggestOpenNewTab: false,
      };
    case 'auth/user-disabled':
      return {
        code,
        message: 'This Google account has been disabled for this app.',
        silent: false,
        canTryRedirect: false,
        suggestOpenNewTab: false,
      };
    case 'auth/internal-error':
      return {
        code,
        message: isInIframe
          ? 'Google Sign-In hit a browser error inside this preview. Allow third-party cookies/popups or open the app in a new tab.'
          : 'Google Sign-In encountered a temporary error. Please try again or use redirect sign-in below.',
        silent: false,
        canTryRedirect: !isInIframe,
        suggestOpenNewTab: isInIframe,
      };
    default:
      return {
        code,
        message: code
          ? `Google Sign-In failed (${code}). Please try again.`
          : 'Google Sign-In failed. Please try again.',
        silent: false,
        canTryRedirect: !isInIframe,
        suggestOpenNewTab: isInIframe,
      };
  }
}
