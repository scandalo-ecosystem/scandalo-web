import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { environment } from '../../environments/environment';
import { AVISO_PLAN } from '../plan/plan-avanzado';
import { Plan, ServicioNegocios } from '../negocios/servicio-negocios';
import { ReportesPage } from './reportes';
import { NO_SE_DESCARGO } from './servicio-reportes';

const URL = `${environment.apiUrl}/reportes`;
const PERIODO = { desde: '2026-11-01', hasta: '2026-11-30' };
const MILANESA = {
  id: 'mila',
  nombre: 'Milanesa',
  activo: true,
  desde: null,
  costoInicial: 3000,
  costoFinal: 3600,
  variacionCosto: 20,
  margenInicial: 70,
  margenFinal: 64,
  variacionMargen: -6,
};
const AGUA = {
  ...MILANESA,
  id: 'agua',
  nombre: 'Água con gas',
  activo: false,
  desde: '2026-11-09T15:00:00Z',
  variacionCosto: 0,
  margenInicial: null,
  margenFinal: null,
  variacionMargen: null,
};

/** Pestaña «Reportes» (Figma 13, CU-30, RD-2, RD-3). */
const junto = (e: Element) => e.textContent!.replace(/\s+/g, ' ');

describe('ReportesPage', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;

  const el = () => harness.routeNativeElement!;
  const texto = () => el().textContent?.replace(/\s+/g, ' ') ?? '';
  const filas = () =>
    [...el().querySelectorAll('.principal > tbody > tr:not(.detalle)')].map((f) =>
      [...f.children].map((c) => junto(c).replace('› ', '').replace('›', '').trim()),
    );
  const boton = (nombre: string) =>
    [...el().querySelectorAll('button')].find((b) => b.textContent?.includes(nombre))!;
  const estable = () => harness.fixture.whenStable();
  const pedido = (camino: string) => http.expectOne((r) => r.url === `${URL}/${camino}`);

  async function abrir(ruta: string, plan: Plan = 'AVANZADO') {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'reportes/:tipo', component: ReportesPage }]),
      ],
    });
    TestBed.inject(ServicioNegocios).lista.set([
      { id: 'n1', nombre: 'Donato', rubro: 'BAR', cuit: null, moneda: 'ARS', plan, rol: 'DUENO' },
    ]);
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create(`/reportes/${ruta}`);
  }

  async function responder(camino: string, datos: object) {
    const r = pedido(camino);
    r.flush(datos);
    await estable();
    return r.request.params.get('periodo');
  }

  afterEach(() => http.verify());

  it('RD-2: costos y márgenes, con el que perdió margen marcado', async () => {
    await abrir('costos-margenes');
    expect(await responder('costos-margenes', { ...PERIODO, filas: [MILANESA, AGUA] })).toBe(
      'mes-actual',
    );
    expect(filas()).toEqual([
      ['Milanesa', '$ 3.000', '$ 3.600', '+20,0%', '70,0%', '64,0%', '-6,0 pts'],
      ['Água con gasInactivoDesde el 09/11/2026', '$ 3.000', '$ 3.600', '0,0%', '—', '—', '—'],
    ]);
    expect([...el().querySelectorAll('.desfavorable')].map((e) => e.textContent)).toEqual([
      '+20,0%',
      '-6,0 pts',
    ]);
    expect(texto()).toContain('Del 01/11/2026 al 30/11/2026');
  });

  it('RD-2: al tocar un plato se ven su costo y su margen, y se puede cerrar', async () => {
    await abrir('costos-margenes?periodo=mes-anterior');
    await responder('costos-margenes', { ...PERIODO, filas: [MILANESA] });
    boton('Milanesa').click();
    const periodo = await responder('costos-margenes/mila', {
      nombre: 'Milanesa',
      puntos: [
        { fecha: '2026-11-01T03:00:00Z', costo: 3000, margen: null },
        { fecha: '2026-11-10T15:00:00Z', costo: 3600, margen: 64 },
      ],
    });
    expect(periodo).toBe('mes-anterior');
    const graficos = [...el().querySelectorAll('app-grafico-precios svg')].map((g) =>
      g.getAttribute('aria-label')!.replace(/\s+/g, ' '),
    );
    expect(graficos[0]).toContain('Costo de Milanesa: 2 precios, de $ 3.000 a $ 3.600');
    expect(graficos[1]).toContain('Margen de Milanesa: de 64,0% a 64,0%');
    expect(el().querySelectorAll('details tbody tr').length).toBe(2);
    expect(boton('Milanesa').getAttribute('aria-expanded')).toBe('true');

    boton('Milanesa').click();
    await estable();
    expect(el().querySelector('.detalle')).toBeNull();
  });

  it('RD-2: un plato sin precio de carta no tiene gráfico de margen', async () => {
    await abrir('costos-margenes');
    await responder('costos-margenes', { ...PERIODO, filas: [AGUA] });
    boton('Água').click();
    await responder('costos-margenes/agua', {
      nombre: 'Água con gas',
      puntos: [{ fecha: '2026-11-09T15:00:00Z', costo: 100, margen: null }],
    });
    expect(el().querySelectorAll('app-grafico-precios').length).toBe(1);
    expect(texto()).toContain('Vas a verlo cuando el plato tenga precio de carta.');
  });

  it('RD-2: precios de insumos, con buscador y detalle que se reintenta', async () => {
    await abrir('precios-insumos');
    const queso = { id: 'q', nombre: 'Queso', unidad: 'KG', desde: null, inicial: 8000 };
    await responder('precios-insumos', {
      ...PERIODO,
      filas: [
        { ...queso, ultimo: 9120, variacion: 14 },
        { ...queso, id: 'a', nombre: 'Azúcar', ultimo: 8000, variacion: 0 },
      ],
    });
    expect(filas()[0]).toEqual(['Queso', '$ 8.000 / kg', '$ 9.120 / kg', '+14,0%']);

    const buscador = el().querySelector<HTMLInputElement>('input[type=search]')!;
    buscador.value = 'azucar';
    buscador.dispatchEvent(new Event('input'));
    await estable();
    expect(filas().map((f) => f[0])).toEqual(['Azúcar']);
    buscador.value = 'xyz';
    buscador.dispatchEvent(new Event('input'));
    await estable();
    expect(texto()).toContain('No hay resultados para esa búsqueda.');
    buscador.value = '';
    buscador.dispatchEvent(new Event('input'));
    await estable();

    boton('Queso').click();
    pedido('precios-insumos/q').flush(null, { status: 500, statusText: 'Error' });
    await estable();
    expect(texto()).toContain('No pudimos cargar el detalle.');
    boton('Reintentar').click();
    await responder('precios-insumos/q', {
      nombre: 'Queso',
      puntos: [{ fecha: '2026-11-01T03:00:00Z', precio: 8000 }],
    });
    expect(el().querySelectorAll('app-grafico-precios').length).toBe(1);
  });

  it('RD-3: compras por proveedor, con barras y el detalle por insumo', async () => {
    await abrir('compras-proveedor');
    await responder('compras-proveedor', {
      ...PERIODO,
      total: 250000,
      barras: [
        { nombre: 'Lácteos del Sur', monto: 200000 },
        { nombre: 'Otros', monto: 50000 },
      ],
      filas: [
        {
          id: 'l',
          nombre: 'Lácteos del Sur',
          facturas: 2,
          monto: 200000,
          insumos: 1,
          variacion: 5,
        },
      ],
    });
    expect(texto()).toContain('Compraste $ 250.000');
    expect(
      [...el().querySelectorAll<HTMLElement>('.pista span')].map((b) => b.style.width),
    ).toEqual(['100%', '25%']);
    expect(filas()[0]).toEqual(['Lácteos del Sur', '$ 200.000', '2', '1', '+5,0%']);
    expect(el().querySelector('input')).toBeNull();

    boton('Lácteos').click();
    await responder('compras-proveedor/l', {
      nombre: 'Lácteos del Sur',
      total: 200000,
      insumos: [
        { id: 'q', nombre: 'Queso', unidad: 'KG', cantidad: 2.5, monto: 165000, variacion: null },
      ],
      otrosConceptos: 35000,
    });
    const detalle = [...el().querySelectorAll('.comprado tbody tr')].map((f) =>
      [...f.children].map((c) => junto(c).trim()),
    );
    expect(detalle).toEqual([
      ['Queso', '2,5 kg', '$ 165.000', '—'],
      ['IVA y otros conceptos', '', '$ 35.000', ''],
    ]);
  });

  it('RD-2: elegir el período lo deja en la dirección, y cambiar de reporte lo conserva', async () => {
    await abrir('costos-margenes');
    await responder('costos-margenes', { ...PERIODO, filas: [] });
    expect(texto()).toContain('No hay datos en este período.');
    const lista = el().querySelector('select')!;
    lista.value = '6-meses';
    lista.dispatchEvent(new Event('change'));
    await estable();
    expect(await responder('costos-margenes', { ...PERIODO, filas: [] })).toBe('6-meses');
    const enlace = [...el().querySelectorAll('.tipos a')].map((a) => a.getAttribute('href'));
    expect(enlace[2]).toBe('/reportes/compras-proveedor?periodo=6-meses');
  });

  it('RD-4: descarga el reporte abierto con el período elegido, y avisa si falla', async () => {
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    globalThis.URL.createObjectURL = () => 'blob:prueba';
    globalThis.URL.revokeObjectURL = () => undefined;
    await abrir('costos-margenes?periodo=mes-anterior');
    expect(boton('Descargar Excel')).toBeUndefined();
    await responder('costos-margenes', { ...PERIODO, filas: [MILANESA] });
    boton('Descargar Excel').click();
    boton('Descargar Excel').click();
    const uno = pedido('costos-margenes');
    expect(uno.request.params.toString()).toBe('periodo=mes-anterior&formato=xlsx');
    uno.flush(new Blob(), { status: 500, statusText: 'Error' });
    await estable();
    expect(texto()).toContain(NO_SE_DESCARGO);
    boton('Descargar Excel').click();
    pedido('costos-margenes').flush(new Blob(['x']));
    await estable();
    expect(texto()).not.toContain(NO_SE_DESCARGO);
    expect(click).toHaveBeenCalledOnce();
    click.mockRestore();
  });

  it('una dirección inválida muestra el primer reporte del mes actual', async () => {
    await abrir('otro?periodo=siempre');
    expect(await responder('costos-margenes', { ...PERIODO, filas: [] })).toBe('mes-actual');
  });

  it('avisa si no pudo cargar y deja reintentar', async () => {
    await abrir('compras-proveedor');
    pedido('compras-proveedor').flush(null, { status: 500, statusText: 'Error' });
    await estable();
    expect(texto()).toContain('No pudimos cargar el reporte.');
    boton('Reintentar').click();
    await responder('compras-proveedor', { ...PERIODO, total: 0, barras: [], filas: [] });
    expect(texto()).toContain('No hay datos en este período.');
  });

  it('CP-11: con el plan básico se ve bloqueada y no pide datos', async () => {
    await abrir('costos-margenes', 'BASICO');
    expect(texto()).toContain('Plan avanzado');
    expect(texto()).toContain(AVISO_PLAN);
    expect(el().querySelector('select')).toBeNull();
  });
});
