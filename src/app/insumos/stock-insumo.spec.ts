import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../environments/environment';
import { Plan, ServicioNegocios } from '../negocios/servicio-negocios';
import { cantidadConUnidad } from './numeros';
import { StockDeInsumo } from './servicio-insumos';
import { StockInsumo } from './stock-insumo';

const DIRECCION = `${environment.apiUrl}/ingredientes/i1/movimientos`;
const DATOS: StockDeInsumo = {
  unidad: 'KG',
  minimo: 10,
  stock: { cantidad: 7, movido: '2026-12-20T15:00:00Z', bajo: true },
  total: 11,
  movimientos: [
    {
      fecha: '2026-12-20T15:00:00Z',
      tipo: 'REVERSION_COMPRA',
      cantidad: -5,
      resultante: 7,
      motivo: null,
      usuario: null,
      comprobante: { id: 'c1', tipo: 'FACTURA', numero: 'F-1', proveedor: 'Mayorista' },
      venta: null,
    },
    {
      fecha: '2026-12-19T15:00:00Z',
      tipo: 'AJUSTE_RECUENTO',
      cantidad: 12,
      resultante: 12,
      motivo: 'Stock inicial',
      usuario: 'Ana',
      comprobante: null,
      venta: null,
    },
  ],
};

/** Stock y movimientos de un insumo (IN-4, RNF-12, SG-8). */
describe('StockInsumo', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<StockInsumo>;
  let el: HTMLElement;
  const texto = () => el.textContent?.replace(/\s+/g, ' ') ?? '';

  async function abrir(plan: Plan = 'AVANZADO'): Promise<void> {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    TestBed.inject(ServicioNegocios).lista.set([
      { id: 'n1', nombre: 'Donato', rubro: 'BAR', cuit: null, moneda: 'ARS', plan, rol: 'DUENO' },
    ]);
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(StockInsumo);
    fixture.componentRef.setInput('id', 'i1');
    el = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  }

  async function responder(d: StockDeInsumo, pagina = 1): Promise<void> {
    http.expectOne(`${DIRECCION}?pagina=${pagina}`).flush(d);
    await fixture.whenStable();
  }

  afterEach(() => http.verify());

  it('RNF-12: muestra cada movimiento con su origen, y pagina', async () => {
    await abrir();
    await responder(DATOS);
    expect(texto()).toContain('7 kg');
    expect(texto()).toContain('Stock bajo');
    expect(texto()).toContain('Mínimo: 10 kg');
    const [baja, inicial] = [...el.querySelectorAll('li')].map((l) =>
      l.textContent!.replace(/\s+/g, ' ').trim(),
    );
    expect(baja).toContain('Compra anulada');
    expect(baja).toContain('Factura F-1 · Mayorista');
    expect(baja).toContain('-5 kg');
    expect(baja).toContain('Quedó en 7 kg');
    expect(inicial).toContain('Stock inicial');
    expect(inicial).toContain('· Ana');
    expect(inicial).toContain('+12 kg');
    expect(el.querySelector('li a')!.getAttribute('href')).toBe('/facturas/c1');
    el.querySelector<HTMLButtonElement>('[aria-label="Página 2"]')!.click();
    await fixture.whenStable();
    await responder(DATOS, 2);
  });

  it('IN-5: una venta dice el plato y lleva a ese día', async () => {
    await abrir();
    const venta = { plato: 'Pizza', fecha: '2026-12-22' };
    await responder({
      ...DATOS,
      movimientos: [-5, 2].map((cantidad) => ({
        ...DATOS.movimientos[1],
        tipo: 'SALIDA_VENTA' as const,
        cantidad,
        motivo: null,
        venta,
      })),
    });
    expect([...el.querySelectorAll('.que strong')].map((s) => s.textContent)).toEqual([
      'Venta',
      'Venta corregida',
    ]);
    const enlace = el.querySelector('li a')!;
    expect(enlace.textContent!.trim()).toBe('Pizza · 22/12/2026');
    expect(enlace.getAttribute('href')).toBe('/menu/ventas?fecha=2026-12-22');
  });

  it('RNF-12: dice el motivo de una merma y de un recuento', async () => {
    await abrir();
    const [, base] = DATOS.movimientos;
    await responder({
      ...DATOS,
      movimientos: [
        { ...base, tipo: 'AJUSTE_MERMA', cantidad: -2, motivo: 'Rotura' },
        { ...base, motivo: 'Se contó dos veces' },
        { ...base, motivo: 'Recuento físico' },
      ],
    });
    const filas = [...el.querySelectorAll('.que')].map((l) =>
      [...l.querySelectorAll('strong, span')].map((s) => s.textContent),
    );
    expect(filas).toEqual([
      ['Merma', 'Rotura'],
      ['Recuento', 'Se contó dos veces'],
      ['Recuento físico'],
    ]);
  });

  it('IN-4: sin movimientos dice «Sin registrar», y en negativo pide revisarlo', async () => {
    await abrir();
    await responder({ ...DATOS, stock: null, movimientos: [], total: 0 });
    expect(texto()).toContain('Sin registrar');
    fixture.componentInstance.reintentar();
    await fixture.whenStable();
    await responder({ ...DATOS, stock: { ...DATOS.stock!, cantidad: -2 } });
    expect(texto()).toContain('-2 kg');
    expect(texto()).toContain('Revisá el stock: quedó en negativo.');
  });

  it('SG-8: con plan básico solo se consulta lo que había', async () => {
    await abrir('BASICO');
    await responder({ ...DATOS, minimo: null, stock: { ...DATOS.stock!, bajo: false } });
    expect(texto()).toContain('Plan avanzado');
    expect(texto()).toContain('Sin actualizar desde el 20/12/2026');
    expect(texto()).not.toContain('Stock bajo');
  });

  it('SG-8: si nunca tuvo stock, en el básico no se muestra nada', async () => {
    await abrir('BASICO');
    await responder({ ...DATOS, stock: null, movimientos: [], total: 0 });
    expect(el.querySelector('section')).toBeNull();
  });

  it('si falla, deja reintentar', async () => {
    await abrir();
    http.expectOne(`${DIRECCION}?pagina=1`).error(new ProgressEvent('error'));
    await fixture.whenStable();
    expect(texto()).toContain('No pudimos cargar el stock.');
    el.querySelector('button')!.click();
    await fixture.whenStable();
    await responder(DATOS);
    expect(texto()).toContain('7 kg');
  });

  it('escribe la cantidad con su unidad', () => {
    expect(cantidadConUnidad(1234.5, 'KG')).toBe('1.234,5\u00a0kg');
    expect(cantidadConUnidad(1, 'UNIDAD')).toBe('1\u00a0unidad');
    expect(cantidadConUnidad(0, 'UNIDAD')).toBe('0\u00a0unidades');
  });
});
