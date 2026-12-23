import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../environments/environment';
import { Plan, Rol, ServicioNegocios } from '../negocios/servicio-negocios';
import { DashboardPage } from './dashboard';
import { Dashboard } from './servicio-dashboard';

@Component({ template: '' })
class Destino {}

const URL = `${environment.apiUrl}/dashboard`;
const NADA: Dashboard = {
  conInsumos: false,
  conPlatos: false,
  indicadores: {
    costo: { valor: null, variacion: null },
    foodCost: { valor: null, variacion: null },
    precio: { valor: null, variacion: null },
    platos: { valor: 0, variacion: null },
  },
  evolucion: [],
  alertas: [],
  mejores: [],
  precios: [],
  aumentos: [],
  stockBajo: null,
};
const LLENO: Dashboard = {
  conInsumos: true,
  conPlatos: true,
  indicadores: {
    costo: { valor: 4000, variacion: 0 },
    foodCost: { valor: 35, variacion: 0.5 },
    precio: { valor: 11250, variacion: 6.2 },
    platos: { valor: 2, variacion: -1 },
  },
  evolucion: [
    { dia: '2026-06-01', variacion: 0 },
    { dia: '2026-06-10', variacion: 5 },
    { dia: '2026-07-01', variacion: 5 },
  ],
  alertas: [
    {
      id: 'a1',
      tipo: 'AUMENTO_PRECIO',
      severidad: 'CRITICAL',
      titulo: 'Queso aumentó 14,0%',
      mensaje: '',
      entidadId: 'queso',
      estado: null,
      leida: false,
      resuelta: false,
      fecha: '2026-06-10T12:00:00Z',
    },
  ],
  mejores: [
    {
      id: 'mila',
      nombre: 'Milanesa',
      foto: null,
      costo: 3000,
      precio: 10000,
      margen: { real: 70, foodCost: 30, nivel: 'EN_RANGO' },
    },
  ],
  precios: ['Ravioles', 'Bife'].map((nombre) => ({
    id: nombre,
    nombre,
    foto: null,
    margenObjetivo: 70,
    precioSugerido: 15200,
  })),
  aumentos: [{ id: 'queso', nombre: 'Queso', variacion: 14, platos: 6 }],
  stockBajo: 3,
};

/** Dashboard (Figma 04, CU-29, RD-1). */
describe('DashboardPage', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<DashboardPage>;
  let el: HTMLElement;

  const estable = () => fixture.whenStable();
  const texto = (dentro: Element | null = el) =>
    dentro?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const panel = (titulo: string) =>
    [...el.querySelectorAll('section')].find((s) => texto(s.querySelector('h2')) === titulo)!;
  const tarjeta = (nombre: string) =>
    [...el.querySelectorAll('.tarjeta')].find((t) => texto(t).startsWith(nombre))!;
  const enlace = (nombre: string) =>
    [...el.querySelectorAll('a')].find(
      (a) => (a.getAttribute('aria-label') ?? texto(a)) === nombre,
    )!;

  async function responder(d: Dashboard, dias = 30): Promise<void> {
    http.expectOne(`${URL}?dias=${dias}`).flush(d);
    await estable();
  }

  async function abrir(d: Dashboard | null, rol: Rol = 'DUENO', plan: Plan = 'AVANZADO') {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'menu', component: Destino }]),
      ],
    });
    const base = { rubro: 'BAR' as const, cuit: null, moneda: 'ARS' as const, plan, rol };
    TestBed.inject(ServicioNegocios).lista.set([
      { ...base, id: 'n1', nombre: 'Donato Resto' },
      { ...base, id: 'n2', nombre: 'Donato Bar' },
    ]);
    TestBed.inject(ServicioNegocios).elegir('n1');
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DashboardPage);
    el = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    if (d) await responder(d);
  }

  afterEach(() => http.verify());

  it('muestra los indicadores con su variación y si conviene', async () => {
    await abrir(LLENO);
    expect(texto()).toContain('Resumen financiero de Donato Resto');
    expect(texto(tarjeta('Costo'))).toBe('Costo promedio por plato $ 4.0000,0% vs. mes anterior');
    expect(texto(tarjeta('Food cost'))).toBe('Food cost promedio 35,0%+0,5 pts vs. mes anterior');
    expect(texto(tarjeta('Precio'))).toBe(
      'Precio promedio de venta $ 11.250+6,2% vs. mes anterior',
    );
    expect(texto(tarjeta('Platos'))).toBe('Platos analizados 2-1 vs. mes anterior');
    expect(tarjeta('Costo').querySelector('.favorable, .desfavorable')).toBeNull();
    expect(tarjeta('Food cost').querySelector('.desfavorable')).not.toBeNull();
    expect(tarjeta('Precio').querySelector('.favorable')).not.toBeNull();
    expect(tarjeta('Costo').getAttribute('href')).toBe('/menu');
    expect(texto(tarjeta('Insumos con stock bajo'))).toContain('3');
    expect(tarjeta('Insumos con stock bajo').getAttribute('href')).toBe('/insumos?stock=bajo');
  });

  it('sin datos anteriores lo dice, y en el plan básico no hay stock', async () => {
    const i = LLENO.indicadores;
    const costo = { valor: 4000, variacion: null };
    await abrir({ ...LLENO, indicadores: { ...i, costo }, stockBajo: null });
    expect(texto(tarjeta('Costo'))).toContain('Sin datos del mes anterior');
    expect(tarjeta('Insumos con stock bajo')).toBeUndefined();
  });

  it('muestra la evolución en gráfico y tabla, y cambia el período', async () => {
    await abrir(LLENO);
    const evolucion = panel('Evolución del costo de insumos');
    expect(evolucion.querySelector('svg')?.getAttribute('aria-label')).toBe(
      'Evolución del costo de insumos: de 0,0% a +5,0%. Con las flechas se recorre uno por uno.',
    );
    expect([...evolucion.querySelectorAll('tbody tr')].map((f) => texto(f))).toEqual([
      '01/06/20260,0%',
      '10/06/2026+5,0%',
      '01/07/2026+5,0%',
    ]);
    expect(texto(evolucion)).toContain('últimos 30 días');

    const lista = el.querySelector('select')!;
    lista.value = '90';
    lista.dispatchEvent(new Event('change'));
    await estable();
    expect(tarjeta('Costo')).toBeDefined();
    await responder({ ...LLENO, evolucion: [{ dia: '2026-04-02', variacion: 0 }] }, 90);
    expect(texto(panel('Evolución del costo de insumos'))).toContain('últimos 90 días');
    expect(el.querySelectorAll('tbody tr')).toHaveLength(1);
  });

  it('las alertas llevan a corregirlas y recién ahí quedan leídas', async () => {
    await abrir(LLENO);
    const alerta = panel('Alertas').querySelector<HTMLAnchorElement>('li a')!;
    expect(alerta.getAttribute('href')).toBe('/menu?insumo=queso');
    expect(texto(alerta)).toContain('Severidad alta: Queso aumentó 14,0%');
    http.expectNone(`${environment.apiUrl}/alertas/a1`);
    alerta.click();
    http.expectOne(`${environment.apiUrl}/alertas/a1`).flush(null);
    http.expectOne(`${environment.apiUrl}/alertas/sin-leer`).flush({ cantidad: 0 });
    await estable();
  });

  it('alterna las recomendaciones, muestra dos y despliega el resto', async () => {
    await abrir(LLENO);
    const renglones = () =>
      [...panel('Recomendaciones').querySelectorAll('li p')].map((p) => texto(p));
    expect(renglones()).toEqual([
      'Tu Ravioles podría llegar a su margen objetivo del 70,0% con un precio de $ 15.200.',
      'Queso aumentó 14,0% en 30 días, afecta 6 platos.',
    ]);
    expect(enlace('Ver simulación: Ravioles').getAttribute('href')).toBe('/menu/Ravioles');
    expect(enlace('Revisar platos: Queso').getAttribute('href')).toBe('/menu?insumo=queso');
    const boton = panel('Recomendaciones').querySelector('button')!;
    expect(texto(boton)).toBe('Ver todas (3)');
    boton.click();
    await estable();
    expect(renglones()).toHaveLength(3);
    expect(boton.getAttribute('aria-expanded')).toBe('true');
  });

  it('sin nada para avisar, lo dice', async () => {
    const afectado = { ...LLENO.aumentos[0], platos: 1 };
    await abrir({ ...LLENO, alertas: [], precios: [], aumentos: [afectado], mejores: [] });
    expect(texto(panel('Alertas'))).toContain('No tenés alertas pendientes.');
    expect(texto(panel('Recomendaciones'))).toContain('afecta 1 plato.');
    expect(panel('Recomendaciones').querySelector('button')).toBeNull();
    TestBed.inject(ServicioNegocios).elegir('n2');
    await estable();
    await responder({ ...LLENO, precios: [], aumentos: [] });
    expect(texto()).toContain('Resumen financiero de Donato Bar');
    expect(texto(panel('Recomendaciones'))).toContain('No hay recomendaciones por ahora.');
  });

  it('un negocio sin datos ve los primeros pasos', async () => {
    await abrir(NADA);
    expect(texto()).toContain('Todavía no hay datos para mostrar.');
    expect([...el.querySelectorAll('.pasos a')].map((a) => a.getAttribute('href'))).toEqual([
      '/facturas',
      '/menu/nuevo',
    ]);
    expect(el.querySelector('select')).toBeNull();
  });

  it('con insumos y sin platos invita a crear el primero', async () => {
    await abrir({ ...LLENO, ...{ conPlatos: false, precios: [], aumentos: [], mejores: [] } });
    expect(texto()).toContain('Creá tu primer plato');
    expect(tarjeta('Costo')).toBeUndefined();
    expect(panel('Evolución del costo de insumos')).toBeDefined();
    expect(panel('Alertas')).toBeDefined();
    expect(panel('Platos con mejor margen')).toBeUndefined();
  });

  it('si no carga, avisa y deja reintentar', async () => {
    await abrir(null);
    expect(texto()).toContain('Cargando…');
    http.expectOne(`${URL}?dias=30`).flush(null, { status: 500, statusText: 'x' });
    await estable();
    expect(texto(el.querySelector('[role=alert]'))).toContain('No pudimos cargar tu dashboard.');
    el.querySelector<HTMLButtonElement>('[role=alert] button')!.click();
    await estable();
    await responder(LLENO);
    expect(tarjeta('Costo')).toBeDefined();
  });
});
