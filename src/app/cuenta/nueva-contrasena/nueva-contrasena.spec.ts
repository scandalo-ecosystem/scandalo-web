import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { environment } from '../../../environments/environment';
import { ERROR_GUARDAR, NuevaContrasenaPage, tokenDelEnlace } from './nueva-contrasena';

const API = `${environment.apiUrl}/auth/nueva-contrasena`;
const ENLACE = '/nueva-contrasena#access_token=tok&refresh_token=r&type=recovery';

/** Creá una contraseña nueva (CU-03, SG-4). */
describe('NuevaContrasenaPage', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let el: HTMLElement;

  async function abrir(url: string): Promise<void> {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'nueva-contrasena', component: NuevaContrasenaPage },
          { path: 'ingresar', children: [] },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create(url);
    el = harness.routeNativeElement as HTMLElement;
  }

  async function guardar(contrasena: string): Promise<void> {
    const page = harness.routeDebugElement!.componentInstance as NuevaContrasenaPage;
    page.form.setValue({ contrasena });
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  it('lee el token solo de un enlace de recuperación sin error', () => {
    expect(tokenDelEnlace('access_token=t&type=recovery')).toBe('t');
    expect(tokenDelEnlace('access_token=t&type=signup')).toBeNull();
    expect(tokenDelEnlace('error=access_denied&error_code=otp_expired')).toBeNull();
    expect(tokenDelEnlace(null)).toBeNull();
  });

  it('SG-4: guarda la contraseña y vuelve al ingreso con el aviso', async () => {
    await abrir(ENLACE);
    expect(el.querySelector('h1')?.textContent).toContain('Creá una contraseña nueva');
    expect(el.textContent).toContain('Al menos 8 caracteres, con letras y números.');

    await guardar('Cocina2027');
    const req = http.expectOne(API);
    expect(req.request.body).toEqual({ tokenAcceso: 'tok', contrasena: 'Cocina2027' });
    req.flush(null, { status: 204, statusText: 'No Content' });
    await harness.fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/ingresar?cambiada=1');
  });

  it('SG-4: no envía una contraseña que no cumple la regla', async () => {
    await abrir(ENLACE);
    await guardar('cocinasinnumeros');
    http.expectNone(API);
    expect(el.textContent).toContain('Falta al menos un número.');
  });

  it('SG-4: enlace vencido al abrirlo', async () => {
    await abrir('/nueva-contrasena#error=access_denied&error_code=otp_expired');
    expect(el.textContent).toContain('El enlace venció o ya se usó. Pedí uno nuevo.');
    expect(el.querySelector('.error a')?.getAttribute('href')).toBe('/recuperar');
    expect(el.querySelector('form')).toBeNull();
  });

  it('SG-4: enlace vencido al guardar', async () => {
    await abrir(ENLACE);
    await guardar('Cocina2027');
    http.expectOne(API).flush({ mensaje: 'x' }, { status: 401, statusText: 'Unauthorized' });
    harness.detectChanges();
    expect(el.textContent).toContain('El enlace venció o ya se usó. Pedí uno nuevo.');
  });

  it('muestra lo que falta según el servidor, la contraseña repetida y la falla', async () => {
    await abrir(ENLACE);
    await guardar('Cocina2027');
    http
      .expectOne(API)
      .flush(
        { mensaje: 'La contraseña no cumple las reglas.', detalles: ['Falta al menos una letra.'] },
        { status: 400, statusText: 'Bad Request' },
      );
    harness.detectChanges();
    expect(el.textContent).toContain('Falta al menos una letra.');

    await guardar('Cocina2026');
    http
      .expectOne(API)
      .flush(
        { mensaje: 'La contraseña nueva tiene que ser distinta de la anterior.' },
        { status: 400, statusText: 'Bad Request' },
      );
    harness.detectChanges();
    expect(el.textContent).toContain('tiene que ser distinta de la anterior.');

    await guardar('Cocina2028');
    http.expectOne(API).flush(null, { status: 503, statusText: 'Unavailable' });
    harness.detectChanges();
    expect(el.textContent).toContain(ERROR_GUARDAR);
  });
});
