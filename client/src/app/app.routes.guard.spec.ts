import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { routes } from './app.routes';
import { AuthService } from './auth/auth.service';
import { LandingComponent } from './landing/landing.component';

describe('Landing page routes', () => {
  async function start(signedIn: boolean) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes), provideHttpClient(withXhr()), provideHttpClientTesting(),
        { provide: AuthService, useValue: { signedIn, startSignIn: () => undefined } },
      ],
    });
    return RouterTestingHarness.create();
  }

  it('shows visitors the landing page at /', async () => {
    const harness = await start(false);
    const page = await harness.navigateByUrl('/', LandingComponent);
    expect(page).toBeInstanceOf(LandingComponent);
  });

  it('sends visitors from the app pages back to the landing page', async () => {
    const harness = await start(false);
    await harness.navigateByUrl('/addresses/1');
    expect(TestBed.inject(Router).url).toBe('/');
    await harness.navigateByUrl('/people');
    expect(TestBed.inject(Router).url).toBe('/');
  });

  it('takes signed-in users from / to their addresses', async () => {
    const harness = await start(true);
    await harness.navigateByUrl('/');
    expect(TestBed.inject(Router).url).toBe('/addresses');
  });
});
