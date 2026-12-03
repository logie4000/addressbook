import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AuthService } from '../auth/auth.service';
import { IconComponent } from '../shared/icon/icon.component';

/**
 * The public front page at /, for visitors who aren't signed in. Signed-in
 * users go straight on to their addresses (see the routes). The address
 * book is invitation-only, so it offers sign-in but never sign-up.
 */
@Component({
  selector: 'app-landing',
  imports: [IconComponent],
  templateUrl: './landing.component.html',
  styleUrl: './landing.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LandingComponent {
  readonly auth = inject(AuthService);
}
