import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/**
 * A spinner with a short message, shown while data is on its way. The API
 * can take several seconds to wake up (Lambda cold start), so an empty list
 * would otherwise look like an empty address book.
 */
@Component({
  selector: 'app-loading',
  template: `<div class="loading" role="status" aria-live="polite">
    <span class="spinner" aria-hidden="true"></span>
    <span class="label">{{ label() }}</span>
  </div>`,
  styleUrl: './loading.component.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LoadingComponent {
  label = input('Loading…');
}
