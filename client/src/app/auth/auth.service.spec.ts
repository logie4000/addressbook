import { TestBed } from '@angular/core/testing';
import { OAuthService } from 'angular-oauth2-oidc';
import { AuthService } from './auth.service';
import { RUNTIME_CONFIG } from './runtime-config';

describe('AuthService', () => {
  it('is disabled and does nothing without auth settings', async () => {
    TestBed.configureTestingModule({});
    const service = TestBed.inject(AuthService);

    expect(service.enabled).toBeFalse();
    expect(service.signedIn).toBeTrue();
    await expectAsync(service.restoreSession()).toBeResolved();
    expect(service.email).toBeUndefined();
  });

  describe('with auth settings', () => {
    let oauth: jasmine.SpyObj<OAuthService>;
    let service: AuthService;

    beforeEach(() => {
      oauth = jasmine.createSpyObj<OAuthService>('OAuthService',
        ['configure', 'setupAutomaticSilentRefresh', 'loadDiscoveryDocumentAndTryLogin',
         'loadDiscoveryDocumentAndLogin', 'hasValidAccessToken', 'hasValidIdToken',
         'getRefreshToken', 'refreshToken', 'getIdentityClaims', 'logOut']);
      oauth.loadDiscoveryDocumentAndTryLogin.and.resolveTo(true);
      oauth.getIdentityClaims.and.returnValue({ email: 'ann@example.com' });

      TestBed.configureTestingModule({
        providers: [
          { provide: OAuthService, useValue: oauth },
          { provide: RUNTIME_CONFIG, useValue: { auth: {
            region: 'us-east-1', userPoolId: 'us-east-1_ABC', clientId: 'client123',
            domain: 'addressbook-production-1.auth.us-east-1.amazoncognito.com',
          } } },
        ],
      });
      service = TestBed.inject(AuthService);
    });

    it('configures Cognito and picks up an existing session', async () => {
      oauth.hasValidAccessToken.and.returnValue(true);
      oauth.hasValidIdToken.and.returnValue(true);

      expect(service.signedIn).toBeFalse();
      await service.restoreSession('');

      const settings = oauth.configure.calls.mostRecent().args[0];
      expect(settings.issuer).toBe('https://cognito-idp.us-east-1.amazonaws.com/us-east-1_ABC');
      expect(settings.clientId).toBe('client123');
      expect(settings.responseType).toBe('code');
      expect(oauth.loadDiscoveryDocumentAndTryLogin).toHaveBeenCalled();
      expect(service.signedIn).toBeTrue();
      expect(service.email).toBe('ann@example.com');

      const leaveApp = spyOn(service as unknown as { leaveApp: (url: string) => void }, 'leaveApp');
      const fetchSpy = spyOn(window, 'fetch').and.resolveTo(new Response(''));
      oauth.getRefreshToken.and.returnValue('refresh-123');
      service.signOut();
      // The refresh token is revoked at Cognito...
      const [revokeUrl, init] = fetchSpy.calls.mostRecent().args;
      expect(revokeUrl).toBe('https://addressbook-production-1.auth.us-east-1.amazoncognito.com/oauth2/revoke');
      const body = init?.body as URLSearchParams;
      expect(body.get('token')).toBe('refresh-123');
      expect(body.get('client_id')).toBe('client123');
      // Tokens are cleared without the library's own redirect...
      expect(oauth.logOut.calls.mostRecent().args[0] as unknown).toBe(true);
      // ...and Cognito's /logout gets the client_id and logout_uri it needs.
      const url = new URL(leaveApp.calls.mostRecent().args[0]);
      expect(url.origin + url.pathname).toBe('https://addressbook-production-1.auth.us-east-1.amazoncognito.com/logout');
      expect(url.searchParams.get('client_id')).toBe('client123');
      expect(url.searchParams.get('logout_uri')).toBe(new URL('.', document.baseURI).href);
    });

    it('leaves a visitor signed out without sending them to sign in', async () => {
      oauth.hasValidAccessToken.and.returnValue(false);
      oauth.hasValidIdToken.and.returnValue(false);
      oauth.getRefreshToken.and.returnValue(null as unknown as string);

      await service.restoreSession('');

      expect(service.signedIn).toBeFalse();
      expect(oauth.loadDiscoveryDocumentAndLogin).not.toHaveBeenCalled();
      expect(oauth.refreshToken).not.toHaveBeenCalled();
    });

    it('renews an expired session with the refresh token', async () => {
      let refreshed = false;
      oauth.hasValidAccessToken.and.callFake(() => refreshed);
      oauth.hasValidIdToken.and.callFake(() => refreshed);
      oauth.getRefreshToken.and.returnValue('refresh-123');
      oauth.refreshToken.and.callFake(async () => { refreshed = true; return {} as never; });

      await service.restoreSession('');

      expect(oauth.refreshToken).toHaveBeenCalled();
      expect(service.signedIn).toBeTrue();
    });

    it('stays signed out when the refresh token has expired too', async () => {
      oauth.hasValidAccessToken.and.returnValue(false);
      oauth.hasValidIdToken.and.returnValue(false);
      oauth.getRefreshToken.and.returnValue('refresh-123');
      oauth.refreshToken.and.rejectWith(new Error('invalid_grant'));

      await expectAsync(service.restoreSession('')).toBeResolved();
      expect(service.signedIn).toBeFalse();
    });
  });

  describe('when Cognito returns an error', () => {
    let oauth: jasmine.SpyObj<OAuthService>;
    let service: AuthService;

    beforeEach(() => {
      oauth = jasmine.createSpyObj<OAuthService>('OAuthService',
        ['configure', 'setupAutomaticSilentRefresh', 'loadDiscoveryDocumentAndTryLogin',
         'loadDiscoveryDocument', 'initCodeFlow']);
      oauth.loadDiscoveryDocument.and.resolveTo({} as never);
      TestBed.configureTestingModule({
        providers: [
          { provide: OAuthService, useValue: oauth },
          { provide: RUNTIME_CONFIG, useValue: { auth: {
            region: 'us-east-1', userPoolId: 'us-east-1_ABC', clientId: 'client123', domain: 'example.com',
          } } },
        ],
      });
      service = TestBed.inject(AuthService);
      spyOn<any>(service, 'clearAddressBar');
      sessionStorage.removeItem('auth.linkRetried');
    });

    afterEach(() => sessionStorage.removeItem('auth.linkRetried'));

    it('shows why sign-in was refused instead of looping back to sign in', async () => {
      await service.restoreSession('?error_description=PreSignUp+failed+with+error+' +
        'This+Google+account+has+not+been+invited+to+the+address+book.+&error=invalid_request');

      expect(service.error).toBe('This Google account has not been invited to the address book.');
      expect(oauth.loadDiscoveryDocumentAndTryLogin).not.toHaveBeenCalled();
      expect(oauth.initCodeFlow).not.toHaveBeenCalled();
    });

    it('never shows error text from the address bar as-is', async () => {
      await service.restoreSession('?error=Your+account+is+locked.+Call+555-0100');

      expect(service.error).toBe('Something went wrong. Please try again.');
    });

    it('signs in again once after a Google account is first linked', async () => {
      const linked = '?error_description=Already+found+an+entry+for+username+google_123+&error=invalid_request';

      await service.restoreSession(linked);
      expect(oauth.initCodeFlow).toHaveBeenCalledTimes(1);
      expect(service.error).toBeUndefined();

      await service.restoreSession(linked);
      expect(oauth.initCodeFlow).toHaveBeenCalledTimes(1);
      expect(service.error).toContain('Please sign in again');
    });
  });
});
