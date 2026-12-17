import { FormControl, FormGroup, Validators } from '@angular/forms';
import { Address } from '../../models/address';

/** The street, city, last sent and notes part of an address form. */
export type AddressForm = ReturnType<typeof addressForm>;

/** A blank address form, or one filled from an address the API returned. */
export function addressForm(address?: Partial<Address>) {
  return new FormGroup({
    street1: new FormControl(address?.street1 ?? '', { nonNullable: true, validators: Validators.required }),
    street2: new FormControl(address?.street2 ?? '', { nonNullable: true }),
    city: new FormControl(address?.city ?? '', { nonNullable: true, validators: Validators.required }),
    state: new FormControl(address?.state ?? '', { nonNullable: true }),
    zip: new FormControl(address?.zip ?? '', { nonNullable: true }),
    lastSent: new FormControl(address?.lastSent ?? '', { nonNullable: true }),
    comments: new FormControl(address?.comments ?? '', { nonNullable: true }),
  });
}

/** The form's values with surrounding spaces trimmed, ready to send. */
export function addressFields(form: AddressForm): Record<string, string> {
  return Object.fromEntries(
    Object.entries(form.getRawValue()).map(([key, value]) => [key, value.trim()]),
  );
}
