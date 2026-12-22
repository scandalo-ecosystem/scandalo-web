import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { environment } from '../../../environments/environment';
import { CORREO_REENVIADO, IngresarPage, hora } from './ingresar';

const API = environment.apiUrl;

/** Ingresá a tu cuenta (CU-02, SG-1.1, SG-3, SG-3.1, SG-3.2, CP-01). */
describe('IngresarPage', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let el: HTMLElement;

  async function abrir(url = '/ingresar'): Promise<void> {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'ingresar', component: IngresarPage },
          { path: 'dashboard', children: [] },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create(url);
    el = harness.routeNativeElement as HTMLElement;
  }

  async function ingresar(email = 'ana@ejemplo.com', contrasena = 'Cocina2026'): Promise<void> {
    const page = harness.routeDebugElement!.componentInstance as IngresarPage;
    page.form.setValue({ email, contrasena });
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await harness.fixture.whenStable();
  }

  async function responder(cuerpo: object | null, status: number): Promise<void> {
    http.expectOne(`${API}/auth/ingresar`).flush(cuerpo, { status, statusText: 'x' });
    await harness.fixture.whenStable();
  }

  afterEach(() => http.verify());

  it('muestra los textos de la pantalla de Figma', async () => {
    await abrir();
    const texto = el.textContent ?? '';
    expect(texto).toContain('Ingresá a tu cuenta');
    expect(texto).toContain('¿Olvidaste tu contraseña?');
    expect(texto).toContain('Al ingresar aceptás los Términos y Condiciones');
  });

  it('SG-7: avisa que la cuenta quedó eliminada', async () => {
    await abrir('/ingresar?eliminada=1');
    expect(el.textContent).toContain('Tu cuenta quedó eliminada.');
  });

  it('SG-4: avisa que la contraseña quedó cambiada', async () => {
    await abrir('/ingresar?cambiada=1');
    expect(el.textContent).toContain('Tu contraseña quedó cambiada. Ya podés ingresar.');
  });

  it('SG-1.1: avisa que la cuenta quedó verificada', async () => {
    await abrir('/ingresar?verificada=1');
    expect(el.textContent).toContain('Tu cuenta quedó verificada. Ya podés ingresar.');
  });

  it('CP-01.1: ingresa y va al Dashboard', async () => {
    await abrir();
    await ingresar();
    await responder(
      { tokenAcceso: 'a', tokenRenovacion: 'r', vence: new Date(Date.now() + 3e6).toISOString() },
      200,
    );

    expect(TestBed.inject(Router).url).toBe('/dashboard');
    expect(localStorage.getItem('scandalo.negocio')).toBeNull();
  });

  it('CP-01.2: muestra «Correo o contraseña incorrectos.»', async () => {
    await abrir();
    await ingresar();
    await responder({ mensaje: 'Correo o contraseña incorrectos.', detalles: [] }, 401);

    expect(el.querySelector('[role=alert]')?.textContent).toContain(
      'Correo o contraseña incorrectos.',
    );
  });

  it('CP-01.4: informa a qué hora puede volver a intentar', async () => {
    await abrir();
    await ingresar();
    const iso = '2026-12-22T00:35:00Z';
    await responder(
      { mensaje: 'Por seguridad, el ingreso quedó bloqueado por 15 minutos.', detalles: [iso] },
      423,
    );

    const alerta = el.querySelector('[role=alert]')?.textContent ?? '';
    expect(alerta).toContain('Por seguridad, el ingreso quedó bloqueado por 15 minutos.');
    expect(alerta).toContain(`Podés volver a intentar a las ${hora(iso)}.`);
  });

  it('CP-01.6: cuenta sin verificar con la opción de reenviar el correo', async () => {
    await abrir();
    await ingresar();
    await responder(
      {
        mensaje:
          'Tu cuenta todavía no está verificada. Abrí el correo que te enviamos o pedí uno nuevo.',
        detalles: ['cuenta_sin_verificar'],
      },
      403,
    );
    expect(el.textContent).toContain('Tu cuenta todavía no está verificada.');

    (el.querySelector('button.enlace') as HTMLButtonElement).click();
    const req = http.expectOne(`${API}/auth/reenviar-verificacion`);
    expect(req.request.body).toEqual({ email: 'ana@ejemplo.com' });
    req.flush(null, { status: 204, statusText: 'No Content' });
    await harness.fixture.whenStable();

    expect(el.textContent).toContain(CORREO_REENVIADO);
  });

  it('avisa si el servicio no responde', async () => {
    await abrir();
    await ingresar();
    await responder(null, 503);

    expect(el.querySelector('[role=alert]')?.textContent).toContain(
      'No pudimos iniciar la sesión.',
    );
  });

  it('no envía con el formulario incompleto', async () => {
    await abrir();
    await ingresar('', '');
    http.expectNone(`${API}/auth/ingresar`);
  });

  it('hora usa el formato de 24 horas', () => {
    expect(hora('2026-12-22T00:35:00Z')).toMatch(/^\d{2}:\d{2}$/);
  });
});
