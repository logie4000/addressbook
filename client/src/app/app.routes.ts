import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { AddressIndexComponent } from './address/address-index.component';
import { AddressComponent } from './address/address.component';
import { AddressNewComponent } from './address/address-new.component';
import { PersonIndexComponent } from './person/person-index.component';
import { PersonComponent } from './person/person.component';
import { LandingComponent } from './landing/landing.component';
import { AuthService } from './auth/auth.service';

/** The app's own pages need a signed-in user; others see the landing page. */
const signedIn: CanActivateFn = () =>
  inject(AuthService).signedIn || inject(Router).createUrlTree(['/']);

/** The landing page is for visitors; signed-in users go on to their addresses. */
const signedOut: CanActivateFn = () =>
  !inject(AuthService).signedIn || inject(Router).createUrlTree(['/addresses']);

export const routes: Routes = [
  { path: '', pathMatch: 'full', component: LandingComponent, canActivate: [signedOut] },
  {
    path: 'addresses',
    component: AddressIndexComponent,
    canActivate: [signedIn],
    // An address's details, or the new address form, open in a panel beside the cards.
    children: [
      { path: 'new', component: AddressNewComponent },
      { path: ':id', component: AddressComponent },
    ],
  },
  {
    path: 'people',
    component: PersonIndexComponent,
    canActivate: [signedIn],
    // A person's details open in a panel beside the list.
    children: [{ path: ':id', component: PersonComponent }],
  },
];
