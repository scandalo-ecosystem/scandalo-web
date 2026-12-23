import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { environment } from '../../environments/environment';
import { CANTIDAD_INVALIDA } from '../insumos/errores';
import { Plan, ServicioNegocios } from '../negocios/servicio-negocios';
import { NO_EXISTE, PedidoPage, SIN_INSUMOS } from './pedido';
import { DetallePedido, InsumoDelPedido, Sugerencia, textoDiferencia } from './servicio-pedidos';

const API = environment.apiUrl;
const URL = `${API}/pedidos`;
const SUR = {
  id: 's',
  razonSocial: 'Lácteos del Sur',
  telefono: '+54 11 5555-1234',
  email: 'sur@correo.com',
  observaciones: 'Reparte martes y jueves.',
  activo: true,
};
const QUESO: InsumoDelPedido = {
  id: 'q',
  nombre: 'Queso mozzarella',
  unidad: 'KG',
  stock: 4,
  minimo: 10,
  elegido: true,
  cantidad: 12,
  precio: 6330,
  subtotal: 75960,
  recibida: null,
  diferencia: null,
};
const RICOTA = { ...QUESO, id: 'r', nombre: 'Ricota', stock: null, elegido: false, cantidad: null };
const SUGERENCIA: Sugerencia = { proveedor: SUR, insumos: [QUESO, RICOTA], sinRecibir: null };
const CALCULO = { subtotales: { q: 75960 }, total: 75960, sinPrecio: 0, mensaje: 'Hola, 12 kg' };
const PEDIDO: DetallePedido = {
  id: 'p1',
  estado: 'BORRADOR',
  canal: null,
  proveedor: SUR,
  entrega: null,
  pago: null,
  observaciones: null,
  creado: '2026-12-23T12:00:00Z',
  enviado: null,
  total: 75960,
  recibido: null,
  insumos: [QUESO, RICOTA],
  agregados: [],
  comprobante: null,
  mensaje: 'Hola, 12 kg',
  enlace: null,
};
const ENVIADO: DetallePedido = {
  ...PEDIDO,
  estado: 'ENVIADO',
  canal: 'WHATSAPP',
  enviado: '2026-12-23T13:00:00Z',
  enlace: 'https://wa.me/5491155551234?text=Hola',
  insumos: [QUESO],
};
const VACIO = { status: 204, statusText: 'No Content' };

/** Armar y enviar un pedido (CU-14, CU-15, PP-3, PP-4, CP-10, CP-11.3). */
describe('PedidoPage', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let el: HTMLElement;
  let pestana: { opener: unknown; location: { href: string }; close: () => void };

  const estable = () => harness.fixture.whenStable();
  const texto = () => el.textContent?.replace(/\s+/g, ' ') ?? '';
  const boton = (nombre: string) =>
    [...el.querySelectorAll('button')].find((b) => b.textContent!.trim() === nombre);
  const tocar = async (nombre: string) => {
    boton(nombre)!.click();
    await estable();
  };
  const casillero = (id: string) => el.querySelector<HTMLInputElement>(`#${id}`)!;
  const escribir = async (id: string, valor: string, evento = 'input') => {
    casillero(id).value = valor;
    casillero(id).dispatchEvent(new Event(evento));
    await estable();
  };
  const espera = (metodo: string, camino: string) =>
    http.expectOne((r) => r.method === metodo && r.url === `${URL}${camino}`);
  const responder = async (
    metodo: string,
    camino: string,
    cuerpo: object | null,
    opciones = {},
  ) => {
    const r = espera(metodo, camino);
    r.flush(cuerpo, opciones);
    await estable();
    return r.request.body as Record<string, unknown>;
  };
  const calcular = async (cuerpo: object = CALCULO, opciones = {}) => {
    await new Promise((r) => setTimeout(r, 320));
    return responder('POST', '/calculo', cuerpo, opciones);
  };

  async function abrir(url: string, plan: Plan = 'AVANZADO'): Promise<void> {
    HTMLDialogElement.prototype.showModal = vi.fn();
    HTMLDialogElement.prototype.close = function () {
      this.dispatchEvent(new Event('close'));
    };
    pestana = { opener: 'x', location: { href: '' }, close: vi.fn() };
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    vi.spyOn(window, 'open').mockImplementation(() => pestana as unknown as Window);
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'pedidos/nuevo', component: PedidoPage },
          { path: 'pedidos/:id', component: PedidoPage },
          { path: 'proveedores', children: [] },
        ]),
      ],
    });
    TestBed.inject(ServicioNegocios).lista.set([
      { id: 'n1', nombre: 'Donato', rubro: 'BAR', cuit: null, moneda: 'ARS', plan, rol: 'DUENO' },
    ]);
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create(url);
    el = harness.fixture.nativeElement as HTMLElement;
    http
      .match(`${API}/proveedores/activos`)
      .forEach((r) => r.flush([{ id: 's', razonSocial: 'Lácteos del Sur', cuit: '1' }]));
  }

  async function nuevo(s: Sugerencia = SUGERENCIA): Promise<void> {
    await abrir('/pedidos/nuevo?proveedor=s');
    expect(await responder('POST', '/sugerido', s)).toEqual({
      proveedorId: 's',
      ingredienteId: null,
    });
  }

  async function ver(p: DetallePedido, plan: Plan = 'AVANZADO'): Promise<void> {
    await abrir('/pedidos/p1', plan);
    await responder('GET', '/p1', p);
  }

  afterEach(() => {
    // La lista de últimos pedidos se prueba aparte.
    http.match((r) => r.method === 'GET' && r.url === URL);
    http.verify();
    vi.restoreAllMocks();
  });

  it('CP-10.1: propone lo que falta, con subtotal, total y mensaje del servidor', async () => {
    await nuevo({ ...SUGERENCIA, sinRecibir: '2026-12-20T12:00:00Z' });
    expect(casillero('pedir-q').value).toBe('12');
    expect(casillero('pedir-r').value).toBe('');
    expect(texto()).toContain('Sin registrar');
    expect(texto()).toContain('Reparte martes y jueves.');
    expect(texto()).toContain('Ya le mandaste un pedido el 20/12/2026 que figura sin recibir.');
    expect(boton('Enviar por WhatsApp')!.disabled).toBe(true);
    expect(await calcular()).toMatchObject({
      proveedorId: 's',
      entrega: null,
      pago: null,
      items: [{ ingredienteId: 'q', cantidad: 12 }],
    });
    expect(texto()).toMatch(/Total estimado \(1 insumo\)\s*\$\s75\.960/);
    expect(el.querySelector('.mensaje')!.textContent).toBe('Hola, 12 kg');
  });

  it('desde la alerta sin proveedor, lo pide y conserva el insumo', async () => {
    await abrir('/pedidos/nuevo?insumo=q');
    expect(await responder('POST', '/sugerido', { ...SUGERENCIA, proveedor: null })).toEqual({
      proveedorId: null,
      ingredienteId: 'q',
    });
    await tocar('Guardar borrador');
    expect(texto()).toContain('Elegí el proveedor.');
    await escribir('proveedor', 's', 'change');
    expect(await responder('POST', '/sugerido', SUGERENCIA)).toEqual({
      proveedorId: 's',
      ingredienteId: 'q',
    });
    await calcular();
  });

  it('CU-14: no acepta cantidades de cero ni un pedido vacío', async () => {
    await nuevo();
    await calcular();
    await escribir('pedir-q', '0');
    expect(texto()).toContain('Se arma con las cantidades del pedido.');
    await tocar('Guardar borrador');
    expect(texto()).toContain(CANTIDAD_INVALIDA);
    expect(casillero('pedir-q').getAttribute('aria-invalid')).toBe('true');
    el.querySelector<HTMLInputElement>('[type=checkbox]')!.click();
    await estable();
    await tocar('Guardar borrador');
    expect(texto()).toContain(SIN_INSUMOS);
    // Escribir una cantidad ya lo elige.
    await escribir('pedir-r', '1.200,5');
    expect((await calcular())['items']).toEqual([{ ingredienteId: 'r', cantidad: 1200.5 }]);
  });

  it('guarda el borrador con la entrega, el pago y las observaciones, y después lo cambia', async () => {
    await nuevo();
    await calcular();
    await escribir('entrega', '2020-01-01', 'change');
    await tocar('Guardar borrador');
    expect(texto()).toContain('Elegí una fecha de entrega desde hoy.');
    await escribir('entrega', '2099-01-01', 'change');
    await escribir('pago', 'CUENTA_CORRIENTE', 'change');
    await escribir('observaciones', 'Por la puerta');
    await tocar('Guardar borrador');
    expect(await responder('POST', '', { id: 'p1' })).toEqual({
      proveedorId: 's',
      entrega: '2099-01-01',
      pago: 'CUENTA_CORRIENTE',
      observaciones: 'Por la puerta',
      items: [{ ingredienteId: 'q', cantidad: 12 }],
    });
    expect(texto()).toContain('Borrador guardado.');
    expect(casillero('proveedor').disabled).toBe(true);
    await calcular({ mensaje: 'x', detalles: ['entrega'] }, { status: 400, statusText: 'x' });
    expect(casillero('entrega').getAttribute('aria-invalid')).toBe('true');
    await escribir('pedir-q', '5');
    await tocar('Guardar borrador');
    expect((await responder('PUT', '/p1', null, VACIO))['items']).toEqual([
      { ingredienteId: 'q', cantidad: 5 },
    ]);
    await calcular();
  });

  it('CP-10.2: guarda, manda el mensaje que se veía y abre WhatsApp', async () => {
    await nuevo();
    await calcular();
    await tocar('Enviar por WhatsApp');
    expect(window.open).toHaveBeenCalledOnce();
    expect(pestana.opener).toBeNull();
    await responder('POST', '', { id: 'p1' });
    expect(await responder('POST', '/p1/enviar', { enlace: ENVIADO.enlace })).toEqual({
      canal: 'WHATSAPP',
      mensaje: 'Hola, 12 kg',
    });
    expect(pestana.location.href).toBe(ENVIADO.enlace);
    await responder('GET', '/p1', ENVIADO);
    expect(texto()).toContain('falta que lo mandes desde ahí');
    expect(texto()).toContain('Enviado');
    expect(boton('Guardar borrador')).toBeUndefined();
    expect(el.querySelector('.whatsapp')!.getAttribute('href')).toBe(ENVIADO.enlace);

    await tocar('No lo mandé');
    await responder('POST', '/p1/reabrir', null, VACIO);
    await responder('GET', '/p1', PEDIDO);
    expect(texto()).toContain('El pedido volvió a borrador.');
    await calcular();
  });

  it('CP-10.3: sin teléfono lo pide y no pierde lo cargado', async () => {
    await nuevo({ ...SUGERENCIA, proveedor: { ...SUR, telefono: null } });
    await escribir('pedir-q', '7');
    await calcular();
    await tocar('Enviar por WhatsApp');
    expect(window.open).not.toHaveBeenCalled();
    const detalle = { ...SUR, telefono: null, cuit: '30-71234567-1', rubro: null };
    http.expectOne(`${API}/proveedores/s`).flush({ ...detalle, insumos: [], comprobantes: [] });
    await estable();
    expect(texto()).toContain('Completá el dato que falta');
    await escribir('telefono', '11 5555-1234');
    await tocar('Guardar');
    http.expectOne({ method: 'PUT', url: `${API}/proveedores/s` }).flush(null, VACIO);
    http.expectOne(`${API}/proveedores/s`).flush({ ...detalle, telefono: SUR.telefono });
    await calcular();
    expect(casillero('pedir-q').value).toBe('7');
    await tocar('Enviar por WhatsApp');
    expect(window.open).toHaveBeenCalledOnce();
    espera('POST', '');
  });

  it('CP-10.4: si falla el correo avisa y el pedido sigue en borrador', async () => {
    await ver(PEDIDO);
    expect(texto()).toContain('Sale en el momento a sur@correo.com');
    await calcular();
    await tocar('Enviar por correo');
    await responder('PUT', '/p1', null, VACIO);
    const mensaje = 'No pudimos enviar el correo. Probá de nuevo o usá WhatsApp.';
    await responder('POST', '/p1/enviar', { mensaje }, { status: 502, statusText: 'x' });
    expect(texto()).toContain(mensaje);
    expect(boton('Enviar por correo')!.disabled).toBe(false);
    expect(boton('Eliminar borrador')).toBeDefined();
  });

  it('si el mensaje cambió, lo vuelve a armar antes de enviar', async () => {
    await ver(PEDIDO);
    await calcular();
    await tocar('Enviar por correo');
    await responder('PUT', '/p1', null, VACIO);
    await responder(
      'POST',
      '/p1/enviar',
      { mensaje: 'Cambió.', detalles: ['mensaje'] },
      { status: 409, statusText: 'x' },
    );
    expect(boton('Enviar por correo')!.disabled).toBe(true);
    await calcular({ ...CALCULO, mensaje: 'Hola, otro' });
    expect(el.querySelector('.mensaje')!.textContent).toBe('Hola, otro');
    expect(texto()).toContain('Cambió.');
  });

  it('elimina un borrador después de confirmar', async () => {
    await ver(PEDIDO);
    await calcular();
    await tocar('Eliminar borrador');
    await tocar('Cancelar');
    http.expectNone({ method: 'DELETE' });
    await tocar('Eliminar borrador');
    await tocar('Eliminar');
    await responder('DELETE', '/p1', null, VACIO);
  });

  it('pregunta antes de perder los cambios', async () => {
    await nuevo();
    await calcular();
    const pagina = harness.routeDebugElement!.componentInstance as PedidoPage;
    expect(pagina.puedeSalir()).toBe(true);
    await escribir('pedir-q', '3');
    const respuesta = pagina.puedeSalir();
    await estable();
    await tocar('Seguir con el pedido');
    expect(await respuesta).toBe(false);
    await calcular();
  });

  it('CP-11.3: con el plan básico no arma pedidos y los anteriores se consultan', async () => {
    await abrir('/pedidos/nuevo?proveedor=s', 'BASICO');
    await estable();
    expect(texto()).toContain('Esta función es del plan avanzado.');
    expect(boton('Guardar borrador')).toBeUndefined();
    await harness.navigateByUrl('/pedidos/p1');
    await responder('GET', '/p1', ENVIADO);
    expect(texto()).toContain('Queso mozzarella');
    expect(texto()).toMatch(/\$\s75\.960/);
    expect(boton('No lo mandé')).toBeUndefined();
  });

  it('PP-5: uno recibido muestra las diferencias y el comprobante, en cualquier plan', async () => {
    await abrir('/pedidos/p1', 'BASICO');
    await responder('GET', '/p1', {
      ...ENVIADO,
      estado: 'COMPLETADO',
      recibido: '2026-12-24T13:00:00Z',
      insumos: [
        { ...QUESO, recibida: 10, diferencia: -2 },
        { ...QUESO, id: 'r', nombre: 'Ricota', cantidad: 3, recibida: 0, diferencia: -3 },
      ],
      agregados: [{ id: 'c', nombre: 'Crema', unidad: 'L', cantidad: 1.5 }],
      comprobante: { id: 'c9', tipo: 'REMITO', numero: 'R-1', fecha: '2026-12-24' },
    });
    expect(texto()).toContain('Recibido el 24/12/2026 con el remito R-1');
    expect(el.querySelector('a[href="/facturas/c9"]')).not.toBeNull();
    const filas = [...el.querySelectorAll('.recibido [role=row]')].map((f) =>
      [...f.children].map((c) => c.textContent!.replace(/\s+/g, ' ').trim()).join(' '),
    );
    expect(filas.slice(1)).toEqual([
      'Queso mozzarella Pedido: 12 kg Recibido: 10 kg Faltaron 2 kg',
      'Ricota Pedido: 3 kg Recibido: 0 kg No vino',
      'Crema Pedido: — Recibido: 1,5 L No lo habías pedido',
    ]);
    expect(texto()).not.toContain('Abrir WhatsApp de nuevo');
  });

  it('PP-5: dice la diferencia con palabras', () => {
    const con = (recibida: number | null, diferencia: number | null) =>
      textoDiferencia({ ...QUESO, recibida, diferencia });
    expect([con(null, null), con(12, 0), con(11, -1), con(13, 1), con(14.5, 2.5)]).toEqual([
      '—',
      'Completo',
      'Faltó 1\u00a0kg',
      'Vino 1\u00a0kg de más',
      'Vinieron 2,5\u00a0kg de más',
    ]);
  });

  it('un pedido que no existe lo dice', async () => {
    await abrir('/pedidos/p1');
    await responder('GET', '/p1', {}, { status: 404, statusText: 'x' });
    expect(texto()).toContain(NO_EXISTE);
  });
});
