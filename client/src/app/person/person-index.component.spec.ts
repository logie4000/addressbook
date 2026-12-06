import { provideRouter } from '@angular/router';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PersonIndexComponent } from './person-index.component';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

describe('PersonIndexComponent', () => {
  let component: PersonIndexComponent;
  let fixture: ComponentFixture<PersonIndexComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [provideHttpClient(withXhr()), provideHttpClientTesting(), provideRouter([])],
      imports: [PersonIndexComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(PersonIndexComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('shows a spinner, not "No people yet", until the list arrives', async () => {
    const page: HTMLElement = fixture.nativeElement;
    expect(page.querySelector('app-loading [role="status"]')?.textContent).toContain('Loading people');
    expect(page.textContent).not.toContain('No people yet');

    TestBed.inject(HttpTestingController)
      .expectOne((r) => r.url.endsWith('/people'))
      .flush([]);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(page.querySelector('app-loading')).toBeNull();
    expect(page.textContent).toContain('No people yet');
  });

  it('says the list could not be loaded instead of showing it empty', async () => {
    const page: HTMLElement = fixture.nativeElement;
    TestBed.inject(HttpTestingController)
      .expectOne((r) => r.url.endsWith('/people'))
      .flush('down', { status: 503, statusText: 'Service Unavailable' });
    await fixture.whenStable();
    fixture.detectChanges();

    expect(page.querySelector('.load-error')?.textContent).toContain("People couldn't be loaded");
    expect(page.textContent).not.toContain('No people yet');
  });
});
