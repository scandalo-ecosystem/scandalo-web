import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { environment } from '../../environments/environment';
import { GraficoPrecios, marcas } from './grafico-precios';
import { HistorialPage, NO_EXISTE } from './historial';
import { Historial } from './servicio-insumos';
import { textoVariacion } from './variacion';

const DIRECCION = `${environment.apiUrl}/ingredientes/i1/historial`;
const HARINA: Historial = {
  nombre: 'Harina 000',
  categoria: 'DESPENSA',
  unidad: 'KG',
  precio: 1050,
  total: 21,
  renglones: [
    {
      fecha: '2026-12-20T15:00:00Z',
      precio: 1050,
      variacion: 7.1,
      origen: 'AJUSTE_MANUAL',
      proveedor: null,
    },
    {
      fecha: '2026-12-10T15:00:00Z',
      precio: 980,
      variacion: null,
      origen: 'FACTURA',
      proveedor: 'Mayorista Central',
    },
  ],
  puntos: [
    { fecha: '2026-12-10T15:00:00Z', precio: 980 },
    { fecha: '2026-12-20T15:00:00Z', precio: 1050 },
  ],
};

/** Historial de precios (CU-18, IN-3). */
describe('HistorialPage', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<HistorialPage>;
  let el: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ id: 'i1' }) } },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(HistorialPage);
    el = fixture.nativeElement as HTMLElement;
  });

  afterEach(() => {
    // El stock tiene su propia prueba.
    http.match((r) => r.url.endsWith('/movimientos'));
    http.verify();
  });

  const texto = () => el.textContent?.replace(/\s+/g, ' ') ?? '';

  it('muestra el precio actual, la tabla con proveedor y pagina', async () => {
    http.expectOne(`${DIRECCION}?pagina=1`).flush(HARINA);
    await fixture.whenStable();
    expect(texto()).toContain('Almacén · por kg');
    const filas = [...el.querySelectorAll('tbody tr')].map((f) =>
      [...f.querySelectorAll('td')].map((c) => c.textContent?.replace(/\s+/g, ' ').trim()),
    );
    expect(filas).toEqual([
      ['20/12/2026 Ajuste manual', '$ 1.050', '+7,1%', 'Ajuste manual'],
      ['10/12/2026 Mayorista Central', '$ 980', '—', 'Mayorista Central'],
    ]);
    el.querySelector<HTMLButtonElement>('[aria-label="Página 2"]')!.click();
    http.expectOne(`${DIRECCION}?pagina=2`).flush({ ...HARINA, renglones: [] });
    await fixture.whenStable();
    expect(texto()).toContain('Mostrando 21-21 de 21 precios');
  });

  it('sin precios lo dice', async () => {
    http
      .expectOne(`${DIRECCION}?pagina=1`)
      .flush({ ...HARINA, precio: null, total: 0, renglones: [], puntos: [] });
    await fixture.whenStable();
    expect(texto()).toContain('Este insumo todavía no tiene precios.');
    expect(el.querySelector('app-grafico-precios')).toBeNull();
  });

  it('avisa si el insumo no existe', async () => {
    http
      .expectOne(`${DIRECCION}?pagina=1`)
      .flush({ mensaje: 'No existe.' }, { status: 404, statusText: 'x' });
    await fixture.whenStable();
    expect(el.querySelector('[role=alert]')?.textContent).toBe(NO_EXISTE);
  });
});

describe('GraficoPrecios', () => {
  async function dibujar(puntos: Historial['puntos'], hasta = '2026-12-30T15:00:00Z') {
    const f = TestBed.createComponent(GraficoPrecios);
    f.componentRef.setInput('puntos', puntos);
    f.componentRef.setInput('moneda', 'ARS');
    f.componentRef.setInput('hasta', Date.parse(hasta));
    await f.whenStable();
    return f;
  }

  it('dibuja escalones con las fechas a escala y llega hasta hoy', async () => {
    const f = await dibujar(HARINA.puntos);
    const c = f.componentInstance;
    const [a, b] = c.dibujados();
    // 10 de 20 días: el segundo precio cae en la mitad.
    expect(b.x).toBeCloseTo((a.x + c.final()) / 2, 0);
    expect(b.y).toBeLessThan(a.y);
    expect(c.linea()).toMatch(/^M[\d.]+ [\d.]+H[\d.]+V[\d.]+H[\d.]+$/);
  });

  it('se recorre con las flechas', async () => {
    const f = await dibujar(HARINA.puntos);
    const el = f.nativeElement as HTMLElement;
    const flecha = async (key: string) => {
      el.querySelector('svg')!.dispatchEvent(new KeyboardEvent('keydown', { key }));
      await f.whenStable();
      return el.querySelector('.dato')?.textContent?.replace(/\s+/g, ' ').trim();
    };
    expect(await flecha('ArrowLeft')).toBe('$ 1.050 desde el 20/12/2026');
    expect(await flecha('ArrowLeft')).toBe('$ 980 desde el 10/12/2026');
    expect(await flecha('ArrowLeft')).toBe('$ 980 desde el 10/12/2026');
  });

  it('con un solo precio de hoy también se dibuja', async () => {
    const f = await dibujar([{ fecha: '2026-12-30T15:00:00Z', precio: 500 }]);
    expect(f.componentInstance.linea()).not.toContain('NaN');
    expect(f.componentInstance.marcasX()).toHaveLength(1);
  });

  it('elige marcas redondas que cubren los datos', () => {
    expect(marcas(980, 1050)).toEqual([980, 1000, 1020, 1040, 1060]);
    expect(marcas(500, 500)).toEqual([400, 600]);
    expect(marcas(-7, 3)).toEqual([-10, -5, 0, 5]);
    expect(marcas(0, 0)).toEqual([0, 0.5]);
    expect(marcas(0.1, 0.35)).toEqual([0.1, 0.2, 0.3, 0.4]);
    for (const [a, b] of [
      [1, 999999],
      [6330.5, 7120.75],
      [0.01, 0.02],
    ]) {
      const m = marcas(a, b);
      expect(m[0]).toBeLessThanOrEqual(a);
      expect(m.at(-1)).toBeGreaterThanOrEqual(b);
      expect(m.length).toBeLessThanOrEqual(7);
    }
  });

  it('escribe la variación con signo', () => {
    expect([20, -3.1, 0, null].map(textoVariacion)).toEqual(['+20,0%', '-3,1%', '0,0%', '—']);
  });
});
