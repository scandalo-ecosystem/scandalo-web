import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { environment } from '../../environments/environment';
import { conSesion, sinSesion } from './guardas';
import { interceptorSesion } from './interceptor';
import { CLAVE_SESION, DatosSesion, ServicioSesion } from './sesion';

const API = environment.apiUrl;
const enUnaHora = () => new Date(Date.now() + 3_600_000).toISOString();
const SESION: DatosSesion = { tokenAcceso: 'acceso', tokenRenovacion: 'renovar', vence: '' };

/** Sesión, interceptor y guardas (SG-3, SG-9, Diseño 2.3). */
describe('Sesión', () => {
  let http: HttpTestingController;

  function preparar(guardada: DatosSesion | null): ServicioSesion {
    localStorage.clear();
    if (guardada) localStorage.setItem(CLAVE_SESION, JSON.stringify(guardada));
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([interceptorSesion])),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    return TestBed.inject(ServicioSesion);
  }

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('CP-01.1: guarda la sesión al ingresar, sin mandar token', () => {
    const sesion = preparar(null);
    sesion.ingresar('ana@ejemplo.com', 'Cocina2026').subscribe();

    const req = http.expectOne(`${API}/auth/ingresar`);
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({ ...SESION, vence: enUnaHora() });

    expect(sesion.iniciada()).toBe(true);
    expect(JSON.parse(localStorage.getItem(CLAVE_SESION)!).tokenAcceso).toBe('acceso');
  });

  it('SG-3: la sesión guardada sigue al volver a abrir', () => {
    expect(preparar({ ...SESION, vence: enUnaHora() }).iniciada()).toBe(true);
  });

  it('adjunta el token a las solicitudes al backend', () => {
    preparar({ ...SESION, vence: enUnaHora() });
    TestBed.inject(HttpClient).get(`${API}/me`).subscribe();

    expect(http.expectOne(`${API}/me`).request.headers.get('Authorization')).toBe('Bearer acceso');
  });

  it('no adjunta el token a otros sitios', () => {
    preparar({ ...SESION, vence: enUnaHora() });
    TestBed.inject(HttpClient).get('https://otro.sitio/datos').subscribe();

    expect(http.expectOne('https://otro.sitio/datos').request.headers.has('Authorization')).toBe(
      false,
    );
  });

  it('renueva antes de vencer y usa el token nuevo', () => {
    const sesion = preparar({ ...SESION, vence: new Date(Date.now() + 10_000).toISOString() });
    TestBed.inject(HttpClient).get(`${API}/me`).subscribe();

    const renovar = http.expectOne(`${API}/auth/renovar`);
    expect(renovar.request.body).toEqual({ tokenRenovacion: 'renovar' });
    renovar.flush({ tokenAcceso: 'nuevo', tokenRenovacion: 'renovar2', vence: enUnaHora() });

    expect(http.expectOne(`${API}/me`).request.headers.get('Authorization')).toBe('Bearer nuevo');
    expect(sesion.datos()?.tokenRenovacion).toBe('renovar2');
  });

  it('ante un 401 renueva y reintenta una vez', () => {
    preparar({ ...SESION, vence: enUnaHora() });
    TestBed.inject(HttpClient).get(`${API}/me`).subscribe();

    http.expectOne(`${API}/me`).flush(null, { status: 401, statusText: 'Unauthorized' });
    http
      .expectOne(`${API}/auth/renovar`)
      .flush({ tokenAcceso: 'nuevo', tokenRenovacion: 'r2', vence: enUnaHora() });
    expect(http.expectOne(`${API}/me`).request.headers.get('Authorization')).toBe('Bearer nuevo');
  });

  it('si no puede renovar, borra la sesión y lleva al ingreso', () => {
    const sesion = preparar({ ...SESION, vence: enUnaHora() });
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    let error = 0;
    TestBed.inject(HttpClient)
      .get(`${API}/me`)
      .subscribe({ error: (e: { status: number }) => (error = e.status) });

    http.expectOne(`${API}/me`).flush(null, { status: 401, statusText: 'Unauthorized' });
    http.expectOne(`${API}/auth/renovar`).flush({}, { status: 401, statusText: 'Unauthorized' });

    expect(error).toBe(401);
    expect(sesion.iniciada()).toBe(false);
    expect(navegar).toHaveBeenCalledWith('/ingresar');
  });

  it('SG-9: salir revoca en el backend, borra la sesión y vuelve al ingreso', () => {
    const sesion = preparar({ ...SESION, vence: enUnaHora() });
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    sesion.salir();

    const req = http.expectOne(`${API}/auth/salir`);
    expect(req.request.headers.get('Authorization')).toBe('Bearer acceso');
    req.flush(null, { status: 204, statusText: 'No Content' });

    expect(sesion.iniciada()).toBe(false);
    expect(localStorage.getItem(CLAVE_SESION)).toBeNull();
    expect(navegar).toHaveBeenCalledWith('/ingresar');
  });

  it('SG-9: si el backend no responde, igual cierra en el dispositivo', () => {
    const sesion = preparar({ ...SESION, vence: enUnaHora() });
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    sesion.salir();
    http.expectOne(`${API}/auth/salir`).flush(null, { status: 0, statusText: 'Unknown Error' });

    expect(sesion.iniciada()).toBe(false);
  });

  it('guardas: sin sesión al ingreso, con sesión al Dashboard', () => {
    preparar(null);
    const sin = TestBed.runInInjectionContext(() => conSesion({} as never, {} as never));
    expect(String(sin)).toBe('/ingresar');
    expect(TestBed.runInInjectionContext(() => sinSesion({} as never, {} as never))).toBe(true);

    TestBed.inject(ServicioSesion).datos.set({ ...SESION, vence: enUnaHora() });
    expect(TestBed.runInInjectionContext(() => conSesion({} as never, {} as never))).toBe(true);
    expect(String(TestBed.runInInjectionContext(() => sinSesion({} as never, {} as never)))).toBe(
      '/dashboard',
    );
  });

  it('ignora una sesión guardada dañada', () => {
    localStorage.setItem(CLAVE_SESION, '{no es json');
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
    expect(TestBed.inject(ServicioSesion).iniciada()).toBe(false);
  });
});
