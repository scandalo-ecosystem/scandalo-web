import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { environment } from '../../../environments/environment';
import { conNegocio } from '../../negocios/guardas';
import { ServicioSesion } from '../../sesion/sesion';
import { AceptarDocumentosPage, ERROR_ACEPTAR } from '../aceptar/aceptar-documentos';
import { IngresarPage } from '../ingresar/ingresar';
import { RegistroPage } from '../registro/registro';
import { IngresoGooglePage } from './ingreso-google';
import { CLAVE_VERIFICADOR, ERROR_GOOGLE, ServicioGoogle } from './servicio-google';

const CANJE = `${environment.supabaseUrl}/auth/v1/token?grant_type=pkce`;
const CONSENTIMIENTO = `${environment.apiUrl}/me/consentimiento`;
const SESION = { tokenAcceso: 'a', tokenRenovacion: 'r', vence: '2099-01-01T00:00:00Z' };

/** Ingreso con Google (CU-01 S-2, CU-02 S-1, SG-1.2, SG-1.4, CP-02). */
describe('Ingreso con Google', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let el: HTMLElement;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'registro', component: RegistroPage },
          { path: 'ingresar', component: IngresarPage },
          { path: 'ingreso-google', component: IngresoGooglePage },
          { path: 'aceptar-documentos', component: AceptarDocumentosPage },
          { path: 'dashboard', children: [] },
          { path: 'protegida', canActivate: [conNegocio], children: [] },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  async function abrir(url: string): Promise<void> {
    harness = await RouterTestingHarness.create(url);
    el = harness.fixture.nativeElement as HTMLElement;
  }

  const ruta = () => TestBed.inject(Router).url;
  const boton = (texto: string) =>
    [...el.querySelectorAll('button')].find((b) => b.textContent?.includes(texto))!;

  for (const pantalla of ['/registro', '/ingresar']) {
    it(`va a Google con PKCE desde ${pantalla}`, async () => {
      const navegar = vi
        .spyOn(TestBed.inject(ServicioGoogle), 'navegar')
        .mockImplementation(() => undefined);
      await abrir(pantalla);
      boton('Continuar con Google').click();
      await vi.waitFor(() => expect(navegar).toHaveBeenCalled());

      const url = new URL(navegar.mock.calls[0][0]);
      expect(url.origin + url.pathname).toBe(`${environment.supabaseUrl}/auth/v1/authorize`);
      expect(url.searchParams.get('provider')).toBe('google');
      expect(url.searchParams.get('prompt')).toBe('select_account');
      expect(url.searchParams.get('redirect_to')).toBe(`${location.origin}/ingreso-google`);
      expect(url.searchParams.get('code_challenge')).toMatch(/^[\w-]{43}$/);
      expect(url.search).not.toContain(sessionStorage.getItem(CLAVE_VERIFICADOR)!);
    });

    it(`SG-1.4: si no puede ir a Google, avisa en ${pantalla}`, async () => {
      vi.spyOn(TestBed.inject(ServicioGoogle), 'ir').mockRejectedValue(new Error('x'));
      await abrir(pantalla);
      boton('Continuar con Google').click();
      await harness.fixture.whenStable();
      expect(el.querySelector('[role=alert]')?.textContent).toContain(ERROR_GOOGLE);
      expect(boton('Continuar con Google').disabled).toBe(false);
    });
  }

  it('CU-02 S-1: canjea el código una sola vez y entra', async () => {
    sessionStorage.setItem(CLAVE_VERIFICADOR, 'v');
    await abrir('/ingreso-google?code=c');
    const req = http.expectOne(CANJE);
    expect(req.request.body).toEqual({ auth_code: 'c', code_verifier: 'v' });
    expect(req.request.headers.get('apikey')).toBe(environment.supabaseClavePublica);
    req.flush({ access_token: 'a', refresh_token: 'r', expires_in: 3600, expires_at: 4070908800 });
    await harness.fixture.whenStable();

    expect(TestBed.inject(ServicioSesion).datos()).toEqual({
      ...SESION,
      vence: '2099-01-01T00:00:00.000Z',
    });
    expect(sessionStorage.getItem(CLAVE_VERIFICADOR)).toBeNull();
    expect(ruta()).toBe('/dashboard');
  });

  it('CP-02.2 y código de otro navegador: vuelve al ingreso con el mensaje', async () => {
    sessionStorage.setItem(CLAVE_VERIFICADOR, 'v');
    await abrir('/ingreso-google?error=access_denied&error_code=access_denied');
    expect(ruta()).toBe('/ingresar?google=error');
    expect(el.querySelector('[role=alert]')?.textContent).toContain(ERROR_GOOGLE);

    await harness.navigateByUrl('/ingreso-google?code=ajeno');
    expect(ruta()).toBe('/ingresar?google=error');
  });

  it('CP-02.3: falla la conexión', async () => {
    sessionStorage.setItem(CLAVE_VERIFICADOR, 'v');
    await abrir('/ingreso-google?code=c');
    http.expectOne(CANJE).error(new ProgressEvent('error'));
    await harness.fixture.whenStable();
    expect(el.querySelector('[role=alert]')?.textContent).toContain(ERROR_GOOGLE);
    expect(TestBed.inject(ServicioSesion).iniciada()).toBe(false);
  });

  describe('Un paso más (CP-02.1)', () => {
    async function abrirAceptar(): Promise<void> {
      TestBed.inject(ServicioSesion).iniciar(SESION);
      await abrir('/dashboard');
      // La guarda espera la respuesta: la navegación termina después.
      void TestBed.inject(Router).navigateByUrl('/protegida');
      await new Promise((r) => setTimeout(r));
      http
        .expectOne(`${environment.apiUrl}/me/negocios`)
        .flush(
          { mensaje: 'x', detalles: ['falta_consentimiento'] },
          { status: 403, statusText: 'x' },
        );
      await vi.waitFor(() => expect(ruta()).toBe('/aceptar-documentos'));
      http.expectOne(CONSENTIMIENTO).flush({ email: 'ana@ejemplo.com', pendiente: true });
      await harness.fixture.whenStable();
    }

    it('pide la aceptación y renueva la sesión', async () => {
      await abrirAceptar();
      expect(el.textContent).toContain('Vas a usar Scandalo con ana@ejemplo.com.');
      expect(boton('Continuar').disabled).toBe(true);
      (el.querySelector('[type=checkbox]') as HTMLInputElement).click();
      await harness.fixture.whenStable();
      boton('Continuar').click();
      const req = http.expectOne(CONSENTIMIENTO);
      expect(req.request.body).toEqual({ aceptaDocumentos: true });
      req.flush(null, { status: 204, statusText: 'x' });
      http
        .expectOne(`${environment.apiUrl}/auth/renovar`)
        .flush({ ...SESION, tokenAcceso: 'nuevo' });
      await harness.fixture.whenStable();
      expect(TestBed.inject(ServicioSesion).datos()?.tokenAcceso).toBe('nuevo');
      expect(ruta()).toBe('/dashboard');
    });

    async function abrirDirecto(pendiente: boolean): Promise<void> {
      TestBed.inject(ServicioSesion).iniciar(SESION);
      await abrir('/aceptar-documentos');
      http.expectOne(CONSENTIMIENTO).flush({ email: 'ana@ejemplo.com', pendiente });
      await harness.fixture.whenStable();
    }

    it('cancelar borra la cuenta y vuelve al ingreso; si falla, avisa', async () => {
      await abrirDirecto(true);
      boton('Cancelar').click();
      http.expectOne(CONSENTIMIENTO).flush(null, { status: 503, statusText: 'x' });
      await harness.fixture.whenStable();
      expect(el.querySelector('[role=alert]')?.textContent).toContain(ERROR_ACEPTAR);
      expect(TestBed.inject(ServicioSesion).iniciada()).toBe(true);

      boton('Cancelar').click();
      const req = http.expectOne(CONSENTIMIENTO);
      expect(req.request.method).toBe('DELETE');
      req.flush(null, { status: 204, statusText: 'x' });
      await harness.fixture.whenStable();
      expect(TestBed.inject(ServicioSesion).iniciada()).toBe(false);
      expect(ruta()).toBe('/ingresar');
    });

    it('quien ya aceptó sigue de largo', async () => {
      await abrirDirecto(false);
      expect(ruta()).toBe('/dashboard');
    });
  });
});
