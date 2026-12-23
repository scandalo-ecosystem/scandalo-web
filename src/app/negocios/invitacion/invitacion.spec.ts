import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { environment } from '../../../environments/environment';
import { ServicioSesion } from '../../sesion/sesion';
import { CLAVE_NEGOCIO } from '../servicio-negocios';
import { ERROR_INVITACION, InvitacionPage } from './invitacion';
import { CLAVE_INVITACION, conInvitacion } from './servicio-invitacion';

const API = environment.apiUrl;
const OFERTA = { negocio: 'Donato Resto', rol: 'COCINERO', correo: 'lu•••@ejemplo.com' };

/** Aceptar una invitación (CU-05, SG-6). */
describe('InvitacionPage', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let el: HTMLElement;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'invitacion', component: InvitacionPage, canActivate: [conInvitacion] },
          { path: 'ingresar', children: [] },
          { path: 'dashboard', children: [] },
          { path: 'aceptar-documentos', children: [] },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  async function abrir(url = '/invitacion#clave', conSesion = false): Promise<void> {
    if (conSesion) {
      const sesion = TestBed.inject(ServicioSesion);
      sesion.iniciar({
        tokenAcceso: 'a',
        tokenRenovacion: 'r',
        vence: '2099-01-01T00:00:00Z',
      });
    }
    harness = await RouterTestingHarness.create(url);
    el = harness.fixture.nativeElement as HTMLElement;
  }

  const ruta = () => TestBed.inject(Router).url;
  const boton = (texto: string) =>
    [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === texto)!;

  it('sin clave va al ingreso', async () => {
    await abrir('/invitacion');
    expect(ruta()).toBe('/ingresar');
  });

  it('guarda la clave, la saca de la dirección y pide ingresar', async () => {
    await abrir();
    expect(ruta()).toBe('/invitacion');
    const req = http.expectOne(`${API}/invitaciones/ver`);
    expect(req.request.body).toEqual({ token: 'clave' });
    req.flush(OFERTA);
    await harness.fixture.whenStable();
    expect(el.textContent).toContain('Te invitaron a Donato Resto');
    expect(boton('Aceptar la invitación')).toBeUndefined();
    boton('Ahora no').click();
    await harness.fixture.whenStable();
    expect(localStorage.getItem(CLAVE_INVITACION)).toBeNull();
  });

  it('con sesión acepta y pasa a trabajar en ese negocio', async () => {
    await abrir('/invitacion#clave', true);
    http.expectOne(`${API}/me`).flush({ id: 'u', email: 'lu@ejemplo.com', nombre: 'Lu' });
    http.expectOne(`${API}/invitaciones/ver`).flush(OFERTA);
    await harness.fixture.whenStable();
    boton('Aceptar la invitación').click();
    http.expectOne(`${API}/invitaciones/aceptar`).flush({ negocioId: 'n7' });
    await harness.fixture.whenStable();
    expect(localStorage.getItem(CLAVE_NEGOCIO)).toBe('n7');
    expect(localStorage.getItem(CLAVE_INVITACION)).toBeNull();
    expect(ruta()).toBe('/dashboard');
  });

  it('SG-1: en el primer ingreso con Google, antes acepta los documentos', async () => {
    await abrir('/invitacion#clave', true);
    http.expectOne(`${API}/invitaciones/ver`).flush(OFERTA);
    http
      .expectOne(`${API}/me`)
      .flush(
        { mensaje: 'x', detalles: ['falta_consentimiento'] },
        { status: 403, statusText: 'x' },
      );
    await harness.fixture.whenStable();
    expect(ruta()).toBe('/aceptar-documentos');
    expect(localStorage.getItem(CLAVE_INVITACION)).toBe('clave');
  });

  it('si no hay conexión deja reintentar sin perder la invitación', async () => {
    await abrir();
    http.expectOne(`${API}/invitaciones/ver`).error(new ProgressEvent('error'));
    await harness.fixture.whenStable();
    expect(el.querySelector('[role=alert]')?.textContent).toBe(ERROR_INVITACION);
    boton('Reintentar').click();
    http.expectOne(`${API}/invitaciones/ver`).flush(OFERTA);
    await harness.fixture.whenStable();
    expect(el.textContent).toContain('Donato Resto');
  });
});
