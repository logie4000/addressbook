import { Injectable, Injector, inject } from '@angular/core';
import { OAuthService } from 'angular-oauth2-oidc';
import { RUNTIME_CONFIG } from './runtime-config';

/**
 * Signs the user in through Cognito's hosted sign-in page using the
 * authorization code flow with PKCE. Once signed in, the OAuth library
 * attaches the access token to every request under /api, and API Gateway
 * rejects requests without a valid one.
 *
 * Visitors who aren't signed in see the landing page; sign-in starts only
 * when they press its Sign in button.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly config = inject(RUNTIME_CONFIG);
  private readonly injector = inject(Injector);

  /** Why the last sign-in attempt was refused, shown instead of the app. */
  error?: string;

  private hasSession = false;

  /** Cognito's sign-out page, which sends the browser back to the app. */
  private logoutUrl?: string;

  /** Cognito's endpoint for revoking a refresh token, and the app's client id. */
  private revoke?: { url: string; clientId: string };

  /** Whether the app can be used: always, when sign-in is turned off. */
  get signedIn(): boolean {
    return !this.enabled || this.hasSession;
  }

  get enabled(): boolean {
    return !!this.config.auth;
  }

  // Only looked up when sign-in is configured, so the rest of the app (and
  // its tests) don't need the OAuth providers.
  private get oauth(): OAuthService {
    return this.injector.get(OAuthService);
  }

  /**
   * Completes a sign-in redirect, or picks up the session from an earlier
   * visit, without sending anyone to the sign-in page. `search` is the
   * page's query string, where Cognito puts the result of a sign-in.
   */
  async restoreSession(search = window.location.search): Promise<void> {
    const auth = this.config.auth;
    if (!auth) {
      return;
    }

    const appUrl = new URL('.', document.baseURI).href;

    this.oauth.configure({
      issuer: `https://cognito-idp.${auth.region}.amazonaws.com/${auth.userPoolId}`,
      clientId: auth.clientId,
      responseType: 'code',
      scope: 'openid email profile',
      redirectUri: appUrl,
      // Cognito serves its endpoints from a different host than the issuer.
      strictDiscoveryDocumentValidation: false,
      // Renew tokens with the refresh token rather than a hidden iframe.
      useSilentRefresh: false,
    });
    this.oauth.setupAutomaticSilentRefresh();
    // Cognito's /logout needs client_id and logout_uri. The OAuth library
    // would instead use the discovery document's end_session_endpoint with
    // OIDC-style parameters, which Cognito answers with "Client does not
    // exist", so signOut() goes here itself.
    this.logoutUrl = `https://${auth.domain}/logout?client_id=${encodeURIComponent(auth.clientId)}&logout_uri=${encodeURIComponent(appUrl)}`;
    this.revoke = { url: `https://${auth.domain}/oauth2/revoke`, clientId: auth.clientId };

    const params = new URLSearchParams(search);
    const problem = params.get('error_description') || params.get('error');
    if (problem) {
      this.clearAddressBar(appUrl);
      // The first Google sign-in for an invited person links Google to their
      // account, and Cognito then asks for one more try. It goes straight
      // through, since they're already signed in to Google.
      if (/already found an entry for username/i.test(problem) && this.firstRetry()) {
        await this.startSignIn();
        return;
      }
      this.error = signInErrorMessage(problem);
      return;
    }

    await this.oauth.loadDiscoveryDocumentAndTryLogin();
    if (!this.validTokens() && this.oauth.getRefreshToken()) {
      try {
        await this.oauth.refreshToken();
      } catch {
        // The refresh token has expired too: they'll sign in again.
      }
    }
    this.hasSession = this.validTokens();
  }

  private validTokens(): boolean {
    return this.oauth.hasValidAccessToken() && this.oauth.hasValidIdToken();
  }

  /** Sends the user to the sign-in page again, e.g. after an error. */
  async startSignIn(): Promise<void> {
    await this.oauth.loadDiscoveryDocument();
    this.oauth.initCodeFlow();
  }

  private clearAddressBar(appUrl: string): void {
    history.replaceState(null, '', appUrl);
  }

  // Retries the linking step only once per browser tab, so a persistent
  // error can't send the page round in circles.
  private firstRetry(): boolean {
    const key = 'auth.linkRetried';
    try {
      if (sessionStorage.getItem(key)) {
        return false;
      }
      sessionStorage.setItem(key, '1');
    } catch {
      // Storage unavailable: retry anyway.
    }
    return true;
  }

  get email(): string | undefined {
    return this.enabled ? this.oauth.getIdentityClaims()?.['email'] : undefined;
  }

  /**
   * Revokes the refresh token (so a copy of it stops working), forgets the
   * tokens, then signs out of Cognito's session too.
   */
  signOut(): void {
    const refreshToken = this.oauth.getRefreshToken();
    if (refreshToken && this.revoke) {
      // keepalive lets the request finish while the page navigates away.
      fetch(this.revoke.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ token: refreshToken, client_id: this.revoke.clientId }),
        keepalive: true,
      }).catch(() => {
        // Signing out goes ahead; the token still expires on its own.
      });
    }
    this.oauth.logOut(true);
    if (this.logoutUrl) {
      this.leaveApp(this.logoutUrl);
    }
  }

  // Kept separate so tests can stop the page from navigating away.
  protected leaveApp(url: string): void {
    window.location.assign(url);
  }
}

/**
 * The message shown when sign-in was refused. Only known causes are named:
 * the error text comes from the address bar, so showing it as-is would let a
 * crafted link put any words on this page.
 */
export function signInErrorMessage(problem: string): string {
  if (/has not been invited/i.test(problem)) {
    return 'This Google account has not been invited to the address book.';
  }
  if (/already found an entry for username/i.test(problem)) {
    return 'Your Google account is now linked to your address book account. Please sign in again.';
  }
  return 'Something went wrong. Please try again.';
}
