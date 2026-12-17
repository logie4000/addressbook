import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { AddressForm } from './address-form';

/** The street, city, last sent and notes fields, inside an edit form. */
@Component({
  selector: 'app-address-fields',
  imports: [ReactiveFormsModule],
  templateUrl: './address-fields.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class AddressFieldsComponent {
  form = input.required<AddressForm>();
}
