import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { environment } from '../../environments/environment';
import { ServicioNegocios } from '../negocios/servicio-negocios';
import { CUIT_INVALIDO, FALTA_RAZON_SOCIAL } from './formulario-proveedor';
import { NO_EXISTE, ProveedoresPage } from './proveedores';
import { DetalleProveedor, PaginaProveedores } from './servicio-proveedores';

const URL = `${environment.apiUrl}/proveedores`;
const PEDIDOS = `${environment.apiUrl}/pedidos`;
const SUR: DetalleProveedor = {
  id: 'p1',
  razonSocial: 'Lácteos del Sur S.R.L.',
  cuit: '30-71234567-1',
  telefono: '+54 11 5555-1234',
  email: 'lacteos@correo.com',
  activo: true,
  rubro: null,
  observaciones: 'Reparte martes.',
  insumos: [{ id: 'i1', nombre: 'Manteca' }],
  comprobantes: [
    { tipo: 'FACTURA', numero: '0003-00012345', fecha: '2026-12-13', total: 75960 },
    { tipo: 'REMITO', numero: '0001-00004520', fecha: '2026-12-01', total: 0 },
  ],
  eliminable: false,
};
const NORTE: DetalleProveedor = {
  ...SUR,
  id: 'p2',
  razonSocial: 'Norte',
  telefono: null,
  email: null,
  activo: false,
  insumos: [],
  comprobantes: [],
  eliminable: true,
};
const PAGINA: PaginaProveedores = {
  proveedores: [
    { ...SUR, insumos: 1, ultimaCompra: '2026-12-13' },
    { ...NORTE, insumos: 0, ultimaCompra: null },
  ],
  encontrados: 2,
  total: 2,
  activos: 1,
};
const VACIO = { status: 204, statusText: 'No Content' };

/** Proveedores (CU-13, PP-1, PP-2). */
describe('ProveedoresPage', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let el: HTMLElement;

  const estable = () => harness.fixture.whenStable();
  const texto = () => el.textContent?.replace(/\s+/g, ' ') ?? '';
  const lista = (p: PaginaProveedores = PAGINA) => {
    const r = http.expectOne((q) => q.url === URL && q.method === 'GET');
    r.flush(p);
    return r.request.params;
  };
  const detalle = (d: DetalleProveedor) => http.expectOne(`${URL}/${d.id}`).flush(d);
  const compras = (c: unknown[] = []) => http.expectOne(`${URL}/compras`).flush(c);
  const boton = (nombre: string) =>
    [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === nombre)!;
  const tocar = async (nombre: string) => {
    boton(nombre).click();
    await estable();
  };
  const escribir = (id: string, valor: string) => {
    const i = el.querySelector<HTMLInputElement>(`#${id}`)!;
    i.value = valor;
    i.dispatchEvent(new Event('input'));
  };

  const ancho = (doble: boolean) =>
    vi.stubGlobal('matchMedia', () => ({
      matches: doble,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));

  async function abrir(url = '/proveedores', doble = true): Promise<void> {
    ancho(doble);
    HTMLDialogElement.prototype.showModal = vi.fn();
    HTMLDialogElement.prototype.close = function () {
      this.dispatchEvent(new Event('close'));
    };
    window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'proveedores', component: ProveedoresPage }]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create(url);
    el = harness.fixture.nativeElement as HTMLElement;
  }

  async function abrirConDatos(): Promise<void> {
    await abrir();
    expect(lista().get('estado')).toBe('ACTIVOS');
    compras([
      { id: 'p1', razonSocial: 'Sur', total: 200000 },
      { id: 'p2', razonSocial: 'Norte', total: 50000 },
    ]);
    await estable();
    detalle(SUR);
    await estable();
  }

  afterEach(() => {
    http.match((r) => r.url === PEDIDOS);
    http.verify();
    vi.unstubAllGlobals();
  });

  it('CP-11.3: el plan avanzado arma pedidos y el básico los ve bloqueados', async () => {
    await abrirConDatos();
    const lista = http.expectOne((r) => r.url === PEDIDOS);
    expect(lista.request.params.get('proveedorId')).toBe('p1');
    const pedido = { id: 'x', estado: 'BORRADOR', fecha: '2026-12-23T12:00:00Z', total: 10 };
    lista.flush([
      { ...pedido, insumos: 1 },
      { ...pedido, id: 'y', estado: 'ENVIADO', insumos: 3 },
    ]);
    await estable();
    const pedidos = [...el.querySelectorAll('app-ultimos-pedidos li')];
    expect(pedidos[0].textContent).toContain('Pedido del 23/12/2026');
    expect(pedidos[0].textContent).toContain('Borrador');
    expect(pedidos[1].querySelector('a')!.getAttribute('href')).toBe('/proveedores/pedidos/y');
    expect(boton('Nuevo pedido').disabled).toBe(true);
    expect(texto()).toContain('Esta función es del plan avanzado.');
    TestBed.inject(ServicioNegocios).lista.set([
      {
        id: 'n1',
        nombre: 'Donato',
        rubro: 'BAR',
        cuit: null,
        moneda: 'ARS',
        plan: 'AVANZADO',
        rol: 'ENCARGADO',
      },
    ]);
    await estable();
    expect(boton('Nuevo pedido')).toBeUndefined();
    expect(el.querySelector('a.nuevo')!.getAttribute('href')).toBe(
      '/proveedores/pedidos/nuevo?proveedor=p1',
    );
  });

  it('muestra la lista, el primero elegido, sus comprobantes y las compras', async () => {
    await abrirConDatos();
    const filas = el.querySelectorAll('.renglones .renglon');
    expect(filas[0].textContent?.replace(/\s+/g, ' ')).toContain('11 5555-1234 1 insumo');
    expect(filas[0].querySelector('.compra')?.textContent).toMatch(/Últ. compra:\s+13\/12\/2026/);
    expect(filas[0].classList).toContain('elegido');
    expect(filas[1].textContent).toContain('Sin correo');
    expect(filas[1].textContent).toContain('Inactivo');
    expect(texto()).toContain('2 proveedores · 1 activo');
    expect(texto()).toContain('+54 11 5555-1234');
    expect(texto()).toContain('Factura 0003-00012345');
    expect(texto()).toContain('Sin importe');
    expect(boton('Eliminar proveedor')).toBeUndefined();
    const barras = [...el.querySelectorAll<HTMLElement>('.barra')].map((b) => b.style.width);
    expect(barras).toEqual(['100%', '25%']);
  });

  it('elige otro, que queda en la dirección', async () => {
    await abrirConDatos();
    [...el.querySelectorAll<HTMLAnchorElement>('.nombre a')][1].click();
    await estable();
    detalle(NORTE);
    await estable();
    expect(texto()).toContain('Todavía no hay comprobantes confirmados.');
    expect(boton('Activar')).toBeDefined();
    expect(boton('Eliminar proveedor')).toBeDefined();
  });

  it('sin proveedores lo dice', async () => {
    await abrir();
    lista({ proveedores: [], encontrados: 0, total: 0, activos: 0 });
    compras();
    await estable();
    expect(texto()).toContain('Todavía no tenés proveedores.');
    expect(el.querySelector('app-compras')).toBeNull();
  });

  it('avisa si falla la lista y reintenta; sin compras explica cuándo aparecen', async () => {
    await abrir();
    http.expectOne((q) => q.url === URL).error(new ProgressEvent('error'));
    compras();
    await estable();
    await tocar('Reintentar');
    lista();
    await estable();
    detalle(SUR);
    await estable();
    expect(texto()).toContain('Cuando confirmes facturas');
  });

  it('proveedor inexistente', async () => {
    await abrir('/proveedores?ver=x');
    lista();
    compras();
    http.expectOne(`${URL}/x`).flush({}, { status: 404, statusText: 'x' });
    await estable();
    expect(el.querySelector('.lado [role=alert]')?.textContent).toBe(NO_EXISTE);
  });

  it('da de alta: valida, muestra el CUIT repetido y deja elegido el nuevo', async () => {
    await abrirConDatos();
    await tocar('+ Nuevo proveedor');
    await tocar('Guardar');
    expect(el.querySelector('#error-razon')?.textContent).toBe(FALTA_RAZON_SOCIAL);
    escribir('razon', 'Norte');
    escribir('cuit', '30-71234567-9');
    await tocar('Guardar');
    expect(el.querySelector('#error-cuit')?.textContent).toBe(CUIT_INVALIDO);
    escribir('cuit', '20-12345678-6');
    await tocar('Guardar');
    http
      .expectOne({ url: URL, method: 'POST' })
      .flush(
        { mensaje: 'Ya tenés un proveedor con ese CUIT: X.', detalles: ['cuit'] },
        { status: 409, statusText: 'x' },
      );
    await estable();
    expect(el.querySelector('#error-cuit')?.textContent).toContain('Ya tenés');
    await tocar('Guardar');
    const alta = http.expectOne({ url: URL, method: 'POST' });
    expect(alta.request.body.razonSocial).toBe('Norte');
    alta.flush({ id: 'p2' });
    await estable();
    lista();
    await estable();
    detalle(NORTE);
    await estable();
    expect(el.querySelector('dialog')).toBeNull();
    expect(el.querySelector('#titulo-proveedor')?.textContent).toBe('Norte');
  });

  it('edita con los datos cargados', async () => {
    await abrirConDatos();
    await tocar('Editar');
    expect(el.querySelector<HTMLInputElement>('#telefono')?.value).toBe('11 5555-1234');
    await tocar('Guardar');
    http.expectOne({ url: `${URL}/p1`, method: 'PUT' }).flush(null, VACIO);
    await estable();
    http.match(`${URL}/p1`).forEach((r) => !r.cancelled && r.flush(SUR));
    lista();
    compras();
    await estable();
    expect(el.querySelector('dialog')).toBeNull();
  });

  it('desactiva con confirmación y sigue mostrando el detalle', async () => {
    await abrirConDatos();
    await tocar('Desactivar');
    expect(texto()).toContain('¿Desactivar «Lácteos del Sur S.R.L.»?');
    el.querySelector<HTMLButtonElement>('dialog .rojo')!.click();
    const r = http.expectOne(`${URL}/p1/estado`);
    expect(r.request.body).toEqual({ activo: false });
    r.flush(null, VACIO);
    await estable();
    http.match(`${URL}/p1`).forEach((q) => !q.cancelled && q.flush({ ...SUR, activo: false }));
    lista({ proveedores: [PAGINA.proveedores[1]], encontrados: 1, total: 2, activos: 0 });
    compras();
    await estable();
    expect(el.querySelector('#titulo-proveedor')?.textContent).toContain('Lácteos');
    await tocar('Activar');
    http
      .expectOne(`${URL}/p1/estado`)
      .flush({ mensaje: 'Falló.' }, { status: 500, statusText: 'x' });
    await estable();
    expect(el.querySelector('.lado [role=alert]')?.textContent).toBe('Falló.');
  });

  it('elimina y vuelve a la lista', async () => {
    await abrir('/proveedores?ver=p2');
    lista();
    compras();
    detalle(NORTE);
    await estable();
    await tocar('Eliminar proveedor');
    el.querySelector<HTMLButtonElement>('dialog .rojo')!.click();
    http.expectOne({ url: `${URL}/p2`, method: 'DELETE' }).flush(null, VACIO);
    await estable();
    http.match(`${URL}/p1`).forEach((q) => !q.cancelled && q.flush(SUR));
    lista({ ...PAGINA, proveedores: [PAGINA.proveedores[0]], encontrados: 1, total: 1 });
    await estable();
    http.match(`${URL}/p1`).forEach((q) => !q.cancelled && q.flush(SUR));
    await estable();
    expect(el.querySelector('#titulo-proveedor')?.textContent).toContain('Lácteos');
  });

  it('elige los insumos en la lista con casilleros (PP-2)', async () => {
    await abrirConDatos();
    await tocar('Editar insumos');
    http
      .expectOne((q) => q.url === `${environment.apiUrl}/ingredientes`)
      .flush({
        insumos: [
          { id: 'i1', nombre: 'Manteca' },
          { id: 'i2', nombre: 'Ricota' },
        ],
        total: 2,
      });
    await estable();
    const casilleros = el.querySelectorAll<HTMLInputElement>('.casilleros input');
    expect([...casilleros].map((c) => c.checked)).toEqual([true, false]);
    casilleros.forEach((c) => c.click());
    await tocar('Guardar');
    const r = http.expectOne(`${URL}/p1/ingredientes`);
    expect(r.request.body).toEqual(['i2']);
    r.flush(null, VACIO);
    await estable();
    http.match(`${URL}/p1`).forEach((q) => !q.cancelled && q.flush(SUR));
    lista();
    compras();
    await estable();
  });

  it('en pantallas angostas muestra la lista o el detalle, no los dos', async () => {
    await abrir('/proveedores', false);
    lista();
    compras();
    await estable();
    expect(el.querySelector('.lado')).toBeNull();
    el.querySelector<HTMLAnchorElement>('.nombre a')!.click();
    await estable();
    detalle(SUR);
    await estable();
    expect(el.querySelector<HTMLElement>('.panel')?.hidden).toBe(true);
    el.querySelector<HTMLAnchorElement>('.volver')!.click();
    await estable();
    expect(el.querySelector<HTMLElement>('.panel')?.hidden).toBe(false);
    expect(el.querySelector('.lado')).toBeNull();
  });
});
