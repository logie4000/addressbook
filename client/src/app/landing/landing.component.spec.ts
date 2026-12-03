import { TestBed } from '@angular/core/testing';
import { LandingComponent } from './landing.component';
import { AuthService } from '../auth/auth.service';

describe('LandingComponent', () => {
  it('explains the app and starts sign-in from its button, with no sign-up', () => {
    const auth = jasmine.createSpyObj<AuthService>('AuthService', ['startSignIn']);
    TestBed.configureTestingModule({
      imports: [LandingComponent],
      providers: [{ provide: AuthService, useValue: auth }],
    });
    const fixture = TestBed.createComponent(LandingComponent);
    fixture.detectChanges();
    const page: HTMLElement = fixture.nativeElement;

    expect(page.querySelector('h1')).not.toBeNull();
    expect(page.textContent).toContain('by invitation only');
    expect(page.textContent).not.toMatch(/sign up|create an account|register/i);

    const button = page.querySelector('button.sign-in') as HTMLButtonElement;
    expect(button.textContent).toContain('Sign in');
    button.click();
    expect(auth.startSignIn).toHaveBeenCalled();
  });
});
