import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { RedirectCommand, Router, UrlTree, provideRouter } from '@angular/router';
import { Observable, firstValueFrom, isObservable } from 'rxjs';
import { environment } from '../../environments/environment';
import { interceptorSesion } from '../sesion/interceptor';
import { CLAVE_SESION, ServicioSesion } from '../sesion/sesion';
import { cuitValido } from './cuit';
import { conNegocio, conNegocios, sinNegocio } from './guardas';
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

  it('carga una sola vez; con un negocio, ese es el activo', () => {
    const negocios = preparar();
    negocios.cargar().subscribe();
    http.expectOne(`${API}/me/negocios`).flush([DONATO]);
    negocios.cargar().subscribe();

    expect(negocios.activo()?.id).toBe('n1');
  });

  it('SG-5: con varios y ninguno elegido no hay activo', () => {
    const negocios = preparar();
    negocios.lista.set([DONATO, DELIVERY]);
    expect(negocios.activo()).toBeNull();

    negocios.elegir('n2');
    expect(negocios.activo()?.nombre).toBe('Donato Delivery');
  });

  it('SG-5: cambiar elige y vuelve a pedir la lista', () => {
    const negocios = preparar(true, 'n1');
    negocios.lista.set([DONATO, DELIVERY]);
    negocios.cambiar('n2');
    http.expectOne(`${API}/me/negocios`).flush([DONATO, { ...DELIVERY, plan: 'BASICO' }]);

    expect(negocios.activo()?.plan).toBe('BASICO');
    expect(localStorage.getItem(CLAVE_NEGOCIO)).toBe('n2');
  });

  it('cambiar no falla si la lista no responde', () => {
    const negocios = preparar(true, 'n1');
    negocios.lista.set([DONATO, DELIVERY]);
    negocios.cambiar('n2');
    http.expectOne(`${API}/me/negocios`).flush(null, { status: 503, statusText: 'x' });

    expect(negocios.activo()?.id).toBe('n2');
  });

  it('CU-02: al ingresar se olvida la elección anterior', () => {
    const negocios = preparar(true, 'n2');
    negocios.lista.set([DONATO, DELIVERY]);
    negocios.olvidarEleccion();

    expect(negocios.lista()).toBeNull();
    expect(localStorage.getItem(CLAVE_NEGOCIO)).toBeNull();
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

  it('guardas: sin negocios lleva al alta y con uno al Dashboard', async () => {
    const negocios = preparar();
    const router = TestBed.inject(Router);
    const url = async (g: typeof conNegocio) => {
      const r = await guarda(g);
      return r === true ? true : router.serializeUrl(r as UrlTree);
    };
    negocios.lista.set([]);
    expect(await url(conNegocio)).toBe('/alta-negocio');
    expect(await url(conNegocios)).toBe('/alta-negocio');
    expect(await url(sinNegocio)).toBe(true);

    negocios.lista.set([DONATO]);
    expect(await url(conNegocio)).toBe(true);
    expect(await url(conNegocios)).toBe(true);
    expect(await url(sinNegocio)).toBe('/dashboard');
  });

  it('CP-01.7: con varios sin elegir, a la lista', async () => {
    const negocios = preparar();
    const router = TestBed.inject(Router);
    negocios.lista.set([DONATO, DELIVERY]);
    expect(router.serializeUrl((await guarda(conNegocio)) as UrlTree)).toBe('/elegir-negocio');
    expect(await guarda(conNegocios)).toBe(true);

    negocios.elegir('n2');
    expect(await guarda(conNegocio)).toBe(true);
  });

  it('guardas: sin sesión, al ingreso', async () => {
    preparar(false);
    const router = TestBed.inject(Router);
    for (const g of [conNegocio, conNegocios, sinNegocio]) {
      expect(router.serializeUrl((await guarda(g)) as UrlTree)).toBe('/ingresar');
    }
  });

  it('guardas: si la lista no carga con la sesión abierta, al aviso y sin bucle', async () => {
    preparar();
    const router = TestBed.inject(Router);
    const resultado = guarda(conNegocio);
    http.expectOne(`${API}/me/negocios`).flush(null, { status: 503, statusText: 'x' });
    const destino = (await resultado) as unknown as RedirectCommand;
    expect(router.serializeUrl(destino.redirectTo)).toBe('/sin-servicio');
    expect(destino.navigationBehaviorOptions?.skipLocationChange).toBe(true);
    expect(TestBed.inject(ServicioSesion).iniciada()).toBe(true);
  });

  it('guardas: si la sesión venció mientras cargaba, al ingreso', async () => {
    preparar();
    const router = TestBed.inject(Router);
    const resultado = guarda(conNegocio);
    TestBed.inject(ServicioSesion).limpiar();
    http.expectOne(`${API}/me/negocios`).flush(null, { status: 503, statusText: 'x' });
    expect(router.serializeUrl((await resultado) as UrlTree)).toBe('/ingresar');
  });
});

describe('cuitValido', () => {
  it.each(['30-71234567-1', '30712345671', '20-00000006-0', '20-12345678-6'])('%s es válido', (c) =>
    expect(cuitValido(c)).toBe(true),
  );
  it.each(['30-71234567-9', '20-12345678-5', '3071234567', '20000000010', '30.71234567.1', 'abc'])(
    '%s no es válido',
    (c) => expect(cuitValido(c)).toBe(false),
  );
});
