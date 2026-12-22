import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { environment } from '../../environments/environment';
import { interceptorSesion } from '../sesion/interceptor';
import { ServicioSesion } from '../sesion/sesion';
import { AccesoPage, ERROR_ACCESO } from './acceso';
import { conAcceso, sinAcceso } from './guardas';
import { CLAVE_ACCESO, ERROR_NO_AUTORIZADO, NO_AUTORIZADO, VIGENCIA_MS } from './servicio-acceso';

const URL_ACCESO = `${environment.apiUrl}/acceso-desarrolladores`;

/** Puerta de la versión de prueba (acceso-desarrolladores). */
describe('Acceso de desarrolladores', () => {
  let http: HttpTestingController;
  let router: Router;
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([interceptorSesion])),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'acceso', component: AccesoPage, canActivate: [sinAcceso] },
          { path: 'inicio', children: [] },
          {
            path: '',
            canActivate: [conAcceso],
            runGuardsAndResolvers: 'always',
            children: [{ path: 'ingresar', children: [] }],
          },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create('/inicio');
  });

  afterEach(() => http.verify());

  const el = () => harness.fixture.nativeElement as HTMLElement;
  const alerta = () => el().querySelector('[role=alert]')?.textContent?.trim();

  const ultimoUso = () => Number(localStorage.getItem(CLAVE_ACCESO));
  const usadoHace = (ms: number) => localStorage.setItem(CLAVE_ACCESO, String(Date.now() - ms));

  async function abrir(ruta: string, activo: boolean | null): Promise<void> {
    const fin = router.navigateByUrl(ruta);
    await vi.waitFor(() => {
      const req = http.expectOne(URL_ACCESO);
      if (activo === null) req.error(new ProgressEvent('error'));
      else req.flush({ activo });
    });
    await fin;
    await harness.fixture.whenStable();
  }

  async function enviar(correo: string): Promise<void> {
    const campo = el().querySelector('input')!;
    campo.value = correo;
    campo.dispatchEvent(new Event('input'));
    el().querySelector('button')!.click();
    await harness.fixture.whenStable();
  }

  it('apagado, no aparece ni se vuelve a consultar', async () => {
    await abrir('/ingresar', false);
    expect(router.url).toBe('/ingresar');
    await router.navigateByUrl('/acceso');
    expect(router.url).toBe('/ingresar');
  });

  it('si el backend no responde, sigue: el control real es suyo', async () => {
    await abrir('/ingresar', null);
    expect(router.url).toBe('/ingresar');
  });

  it('prendido, un correo autorizado pasa al ingreso y no inicia sesión', async () => {
    await abrir('/ingresar', true);
    expect(router.url).toBe('/acceso');
    await enviar('no-es-un-correo');
    expect(el().textContent).toContain('Escribí un correo válido.');

    await enviar('dev@ejemplo.com');
    const req = http.expectOne(URL_ACCESO);
    expect(req.request.body).toEqual({ email: 'dev@ejemplo.com' });
    req.flush(null, { status: 204, statusText: 'x' });
    await harness.fixture.whenStable();
    expect(router.url).toBe('/ingresar');
    expect(ultimoUso()).toBeGreaterThan(Date.now() - 5_000);
    expect(TestBed.inject(ServicioSesion).iniciada()).toBe(false);
  });

  it('con uso en los últimos 10 minutos no lo pide, y cada uso renueva el plazo', async () => {
    usadoHace(VIGENCIA_MS - 5_000);
    await router.navigateByUrl('/ingresar');
    expect(router.url).toBe('/ingresar');
    expect(ultimoUso()).toBeGreaterThan(Date.now() - 5_000);

    usadoHace(VIGENCIA_MS - 5_000);
    document.dispatchEvent(new Event('keydown'));
    expect(ultimoUso()).toBeGreaterThan(Date.now() - 5_000);
  });

  it('después de 10 minutos sin uso lo vuelve a pedir, aunque toque la pantalla', async () => {
    usadoHace(VIGENCIA_MS + 1_000);
    const antes = ultimoUso();
    document.dispatchEvent(new Event('pointerdown'));
    expect(ultimoUso()).toBe(antes);
    await abrir('/ingresar', true);
    expect(router.url).toBe('/acceso');
  });

  it('un correo ajeno no pasa, y avisa si el servidor falla', async () => {
    await abrir('/ingresar', true);
    await enviar('otro@ejemplo.com');
    http
      .expectOne(URL_ACCESO)
      .flush({ mensaje: ERROR_NO_AUTORIZADO }, { status: 403, statusText: 'x' });
    await harness.fixture.whenStable();
    expect(alerta()).toBe(ERROR_NO_AUTORIZADO);
    expect(router.url).toBe('/acceso');

    await enviar('otro@ejemplo.com');
    http.expectOne(URL_ACCESO).error(new ProgressEvent('error'));
    await harness.fixture.whenStable();
    expect(alerta()).toBe(ERROR_ACCESO);
  });

  it('si lo sacan de la lista con la sesión abierta, la cierra y vuelve a la puerta', async () => {
    usadoHace(0);
    const sesion = TestBed.inject(ServicioSesion);
    sesion.iniciar({ tokenAcceso: 'a', tokenRenovacion: 'r', vence: '2099-01-01T00:00:00Z' });
    TestBed.inject(HttpClient)
      .get(`${environment.apiUrl}/me`)
      .subscribe({ error: () => undefined });
    http
      .expectOne(`${environment.apiUrl}/me`)
      .flush({ mensaje: 'x', detalles: [NO_AUTORIZADO] }, { status: 403, statusText: 'x' });
    await vi.waitFor(() => http.expectOne(URL_ACCESO).flush({ activo: true }));
    await vi.waitFor(() => expect(router.url).toBe('/acceso'));
    await harness.fixture.whenStable();
    expect(sesion.iniciada()).toBe(false);
    expect(localStorage.getItem(CLAVE_ACCESO)).toBeNull();
    expect(alerta()).toBe(ERROR_NO_AUTORIZADO);
  });
});
