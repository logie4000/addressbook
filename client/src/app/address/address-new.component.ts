import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { IconComponent } from '../shared/icon/icon.component';
import { HouseholdForm } from '../shared/household/household-form';
import { HouseholdFieldsComponent } from '../shared/household/household-fields.component';
import { AddressFieldsComponent } from '../shared/address-fields/address-fields.component';
import { addressFields, addressForm } from '../shared/address-fields/address-form';
import { PersonService } from '../models/person.service';
import { DataChangesService } from '../shared/service/data-changes.service';
import { describeError } from '../shared/model.component';

/**
 * The form for adding a new address: the household (head, spouse, children)
 * and where they live. Saved in one request, POST /people with the address
 * nested in it, the same shape the edit form sends.
 */
@Component({
  selector: 'app-address-new',
  imports: [ReactiveFormsModule, IconComponent, HouseholdFieldsComponent, AddressFieldsComponent],
  templateUrl: './address-new.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
})
export class AddressNewComponent {
  household = new HouseholdForm();
  form = addressForm();

  saving = signal(false);
  saveError = signal('');

  private people = inject(PersonService);
  private changes = inject(DataChangesService);
  private router = inject(Router);

  get invalid(): boolean {
    return this.form.invalid || this.household.invalid;
  }

  get showRequired(): boolean {
    return (this.form.touched || this.household.form.touched) && this.invalid;
  }

  saveAddress(): void {
    if (this.invalid) {
      this.form.markAllAsTouched();
      this.household.markAllAsTouched();
      return;
    }
    if (this.saving()) {
      return;
    }

    this.saving.set(true);
    this.saveError.set('');
    this.people
      .create({
        person: {
          ...this.household.toPersonParams(),
          address_attributes: addressFields(this.form),
        },
      })
      .subscribe({
        next: (created) => {
          this.saving.set(false);
          this.changes.notify();
          // Show the new address's details in place of the form.
          const addressId = (created as { address_id?: string }).address_id;
          this.router.navigateByUrl(addressId ? `/addresses/${addressId}` : '/addresses', {
            replaceUrl: true,
          });
        },
        error: (err) => {
          this.saving.set(false);
          this.saveError.set(describeError(err, 'saved'));
        },
      });
  }

  cancel(): void {
    this.router.navigateByUrl('/addresses');
  }
}
