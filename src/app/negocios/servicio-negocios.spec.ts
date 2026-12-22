import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, UrlTree, provideRouter } from '@angular/router';
import { Observable, firstValueFrom, isObservable, of } from 'rxjs';
import { environment } from '../../environments/environment';
import { interceptorSesion } from '../sesion/interceptor';
import { CLAVE_SESION, ServicioSesion } from '../sesion/sesion';
import { cuitValido } from './cuit';
import { conNegocio, sinNegocio } from './guardas';
import { CLAVE_NEGOCIO, Negocio, ServicioNegocios } from './servicio-negocios';

const API = environment.apiUrl;
const DONATO: Negocio = {
  id: 'n1',
  nombre: 'Donato Resto',
  rubro: 'RESTAURANTE',
  cuit: null,
  moneda: 'ARS',
  plan: 'AVANZADO',
  rol: 'DUENO',
};
const DELIVERY: Negocio = { ...DONATO, id: 'n2', nombre: 'Donato Delivery' };

/** Negocios del usuario, negocio activo y guardas (SG-2, CP-12.2). */
describe('ServicioNegocios', () => {
  let http: HttpTestingController;

  function preparar(conSesion = true, activo: string | null = null): ServicioNegocios {
    localStorage.clear();
    if (conSesion) {
      const vence = new Date(Date.now() + 3_600_000).toISOString();
      localStorage.setItem(
        CLAVE_SESION,
        JSON.stringify({ tokenAcceso: 'a', tokenRenovacion: 'r', vence }),
      );
    }
    if (activo) localStorage.setItem(CLAVE_NEGOCIO, activo);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([interceptorSesion])),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    return TestBed.inject(ServicioNegocios);
  }

  async function guarda(g: typeof conNegocio): Promise<boolean | UrlTree> {
    const r = TestBed.runInInjectionContext(() => g({} as never, {} as never));
    const valor = isObservable(r)
      ? firstValueFrom(r as Observable<boolean | UrlTree>)
      : Promise.resolve(r);
    return valor as Promise<boolean | UrlTree>;
  }

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  it('carga una sola vez y el activo es el primero', () => {
    const negocios = preparar();
    negocios.cargar().subscribe();
    http.expectOne(`${API}/me/negocios`).flush([DONATO, DELIVERY]);
    negocios.cargar().subscribe();

    expect(negocios.activo()?.id).toBe('n1');
  });

  it('recuerda el negocio elegido y descarta uno que ya no es suyo', () => {
    const negocios = preparar(true, 'n2');
    negocios.cargar().subscribe();
    http.expectOne(`${API}/me/negocios`).flush([DONATO, DELIVERY]);
    expect(negocios.activo()?.id).toBe('n2');

    negocios.lista.set([DONATO]);
    expect(negocios.activo()?.id).toBe('n1');
  });

  it('SG-2: crea el negocio, lo suma y lo deja activo', () => {
    const negocios = preparar();
    negocios.lista.set([]);
    negocios
      .crear({
        nombre: ' Donato Resto ',
        rubro: 'RESTAURANTE',
        cuit: ' ',
        moneda: 'ARS',
        plan: 'AVANZADO',
      })
      .subscribe();

    const req = http.expectOne(`${API}/negocios`);
    expect(req.request.body).toEqual({
      nombre: 'Donato Resto',
      rubro: 'RESTAURANTE',
      cuit: null,
      moneda: 'ARS',
      plan: 'AVANZADO',
    });
    req.flush(DONATO);

    expect(negocios.activo()?.nombre).toBe('Donato Resto');
    expect(localStorage.getItem(CLAVE_NEGOCIO)).toBe('n1');
  });

  it('CP-12.2: manda el negocio activo en X-Negocio-Id', () => {
    const negocios = preparar();
    negocios.lista.set([DONATO]);
    TestBed.inject(HttpClient).get(`${API}/negocio`).subscribe();

    expect(http.expectOne(`${API}/negocio`).request.headers.get('X-Negocio-Id')).toBe('n1');
  });

  it('sin negocio activo no manda la cabecera', () => {
    preparar();
    TestBed.inject(HttpClient).get(`${API}/me`).subscribe();

    expect(http.expectOne(`${API}/me`).request.headers.has('X-Negocio-Id')).toBe(false);
  });

  it('al cerrar la sesión olvida los negocios', () => {
    const negocios = preparar(true, 'n1');
    negocios.lista.set([DONATO]);
    TestBed.inject(ServicioSesion).limpiar();

    expect(negocios.lista()).toBeNull();
    expect(localStorage.getItem(CLAVE_NEGOCIO)).toBeNull();
  });

  it('guardas: sin negocios lleva al alta y con negocios al Dashboard', async () => {
    const negocios = preparar();
    const router = TestBed.inject(Router);
    negocios.lista.set([]);
    expect(router.serializeUrl((await guarda(conNegocio)) as UrlTree)).toBe('/alta-negocio');
    expect(await guarda(sinNegocio)).toBe(true);

    negocios.lista.set([DONATO]);
    expect(await guarda(conNegocio)).toBe(true);
    expect(router.serializeUrl((await guarda(sinNegocio)) as UrlTree)).toBe('/dashboard');
  });

  it('guardas: sin sesión, al ingreso', async () => {
    preparar(false);
    const router = TestBed.inject(Router);
    expect(router.serializeUrl((await guarda(conNegocio)) as UrlTree)).toBe('/ingresar');
    expect(router.serializeUrl((await guarda(sinNegocio)) as UrlTree)).toBe('/ingresar');
  });

  it('guardas: si la lista no carga, al ingreso', async () => {
    const negocios = preparar();
    vi.spyOn(negocios, 'tieneNegocios').mockReturnValue(
      new Observable((s) => s.error(new Error('caído'))),
    );
    const router = TestBed.inject(Router);
    expect(router.serializeUrl((await guarda(conNegocio)) as UrlTree)).toBe('/ingresar');
    vi.spyOn(negocios, 'tieneNegocios').mockReturnValue(of(true));
    expect(await guarda(conNegocio)).toBe(true);
  });
});

describe('cuitValido', () => {
  it.each(['30-71234567-1', '30712345671', '20-00000006-0'])('%s es válido', (c) =>
    expect(cuitValido(c)).toBe(true),
  );
  it.each(['30-71234567-9', '3071234567', '20000000010', '30.71234567.1', 'abc'])(
    '%s no es válido',
    (c) => expect(cuitValido(c)).toBe(false),
  );
});
