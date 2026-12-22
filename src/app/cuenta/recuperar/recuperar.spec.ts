import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { environment } from '../../../environments/environment';
import { ENLACE_ENVIADO, ERROR_ENVIO, RecuperarPage } from './recuperar';

/** Recuperá tu contraseña (CU-03, SG-4). */
describe('RecuperarPage', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let el: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'recuperar', component: RecuperarPage }]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create('/recuperar');
    el = harness.routeNativeElement as HTMLElement;
  });

  async function enviar(email: string): Promise<void> {
    const page = harness.routeDebugElement!.componentInstance as RecuperarPage;
    page.form.setValue({ email });
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await harness.fixture.whenStable();
  }

  it('muestra el título, el texto y la vuelta al ingreso', () => {
    expect(el.querySelector('h1')?.textContent).toContain('Recuperá tu contraseña');
    expect(el.textContent).toContain('te mandamos un enlace para crear una contraseña nueva.');
    expect(el.querySelector('.volver a')?.getAttribute('href')).toBe('/ingresar');
  });

  it('SG-4: pide el enlace y muestra el mismo aviso exista o no la cuenta', async () => {
    await enviar('ana@ejemplo.com');
    const req = http.expectOne(`${environment.apiUrl}/auth/recuperar`);
    expect(req.request.body).toEqual({ email: 'ana@ejemplo.com' });
    req.flush(null, { status: 204, statusText: 'No Content' });
    harness.detectChanges();

    expect(el.textContent).toContain(ENLACE_ENVIADO);
    expect(el.querySelector('form')).toBeNull();
  });

  it('no envía un correo inválido', async () => {
    await enviar('no-es-correo');
    harness.detectChanges();
    http.expectNone(`${environment.apiUrl}/auth/recuperar`);
    expect(el.textContent).toContain('Escribí un correo válido.');
  });

  it('avisa si el servidor no responde', async () => {
    await enviar('ana@ejemplo.com');
    http
      .expectOne(`${environment.apiUrl}/auth/recuperar`)
      .flush(null, { status: 503, statusText: 'Unavailable' });
    harness.detectChanges();
    expect(el.textContent).toContain(ERROR_ENVIO);
  });
});
