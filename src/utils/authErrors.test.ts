import assert from 'node:assert/strict';
import test from 'node:test';
import {
  describeGoogleSignInError,
  getFirebaseAuthErrorCode,
  shouldFallbackToRedirect,
} from './authErrors.ts';

test('getFirebaseAuthErrorCode extracts code safely', () => {
  assert.equal(getFirebaseAuthErrorCode({ code: 'auth/popup-blocked' }), 'auth/popup-blocked');
  assert.equal(getFirebaseAuthErrorCode(new Error('boom')), '');
  assert.equal(getFirebaseAuthErrorCode(null), '');
});

test('shouldFallbackToRedirect only triggers in top-level window for popup failures', () => {
  assert.equal(shouldFallbackToRedirect('auth/popup-blocked', false), true);
  assert.equal(shouldFallbackToRedirect('auth/operation-not-supported-in-this-environment', false), true);
  assert.equal(shouldFallbackToRedirect('auth/popup-blocked', true), false);
  assert.equal(shouldFallbackToRedirect('auth/unauthorized-domain', false), false);
  assert.equal(shouldFallbackToRedirect('auth/popup-closed-by-user', false), false);
});

test('describeGoogleSignInError treats closed/cancelled popups silently', () => {
  assert.equal(
    describeGoogleSignInError({ code: 'auth/popup-closed-by-user' }, { hostname: 'example.com', isInIframe: false }).silent,
    true
  );
  assert.equal(
    describeGoogleSignInError({ code: 'auth/cancelled-popup-request' }, { hostname: 'example.com', isInIframe: true }).silent,
    true
  );
});

test('describeGoogleSignInError surfaces exact domain for unauthorized-domain', () => {
  const res = describeGoogleSignInError(
    { code: 'auth/unauthorized-domain' },
    { hostname: 'localhost', isInIframe: false }
  );
  assert.equal(res.silent, false);
  assert.equal(res.canTryRedirect, false);
  assert.equal(res.suggestOpenNewTab, false);
  assert.match(res.message, /localhost/);
  assert.match(res.message, /Authorized domains/i);
});

test('describeGoogleSignInError offers open-in-new-tab inside iframe and redirect in top-level tab', () => {
  const iframeErr = describeGoogleSignInError(
    { code: 'auth/popup-blocked' },
    { hostname: 'app.run.app', isInIframe: true }
  );
  assert.equal(iframeErr.suggestOpenNewTab, true);
  assert.equal(iframeErr.canTryRedirect, false);

  const topErr = describeGoogleSignInError(
    { code: 'auth/popup-blocked' },
    { hostname: 'app.run.app', isInIframe: false }
  );
  assert.equal(topErr.suggestOpenNewTab, false);
  assert.equal(topErr.canTryRedirect, true);
});
