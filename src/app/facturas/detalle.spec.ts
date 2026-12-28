import { Location } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { environment } from '../../environments/environment';
import { consecuencia } from './anular';
import { DetallePage } from './detalle';
import { textoAfectados } from './platos-afectados';
import { DetalleComprobante, PrecioDeCompra } from './servicio-comprobantes';

const URL_API = `${environment.apiUrl}/comprobantes/c1`;
const HARINA: PrecioDeCompra = {
  insumoId: 'h',
  insumo: 'Harina 000',
  unidad: 'KG',
  registrado: 980,
  vigente: 980,
  alAnular: 960,
};
const item = {
  descripcion: 'HARINA 000 X 25 KG',
  cantidad: 25,
  unidad: 'KG' as const,
  precio: 980,
  subtotal: 24500,
  excluido: false,
  insumo: 'Harina 000',
};
const DATOS: DetalleComprobante = {
  estado: 'CONFIRMADO',
  tipo: 'FACTURA',
  origen: 'MANUAL',
  cargado: '2026-01-10T15:00:00Z',
  proveedor: 'Mayorista Central',
  cuit: '30-71234567-1',
  numero: 'MM-002154',
  fecha: '2026-01-10',
  total: 32150,
  confirmado: { nombre: 'Ana', momento: '2026-01-10T15:00:00Z' },
  anulado: null,
  items: [item, { ...item, descripcion: 'Lavandina', insumo: null, excluido: true }],
  precios: [HARINA],
  stock: [],
  pedido: null,
};

@Component({ template: '' })
class Vacia {}

const limpio = (t: string) => t.replace(/\s+/g, ' ').trim();

/** Detalle y anulación (CU-12, ID-5, RNF-12, CP-06). */
describe('DetallePage', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let el: HTMLElement;
  const estable = () => harness.fixture.whenStable();
  const texto = () => limpio(el.textContent ?? '');
  const tocar = async (nombre: string, donde: ParentNode = el) => {
    [...donde.querySelectorAll('button')]
      .find((b) => (b.getAttribute('aria-label') ?? b.textContent?.trim()) === nombre)!
      .click();
    await estable();
  };
  const responder = async (d: DetalleComprobante) => {
    http.expectOne(`${URL_API}/detalle`).flush(d);
    await estable();
  };

  beforeEach(async () => {
    HTMLDialogElement.prototype.showModal = vi.fn();
    HTMLDialogElement.prototype.close = function () {
      this.dispatchEvent(new Event('close'));
    };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'facturas/:id', component: DetallePage },
          { path: 'facturas/:id/revisar', component: Vacia },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create('/facturas/c1');
    el = harness.routeNativeElement!;
  });

  afterEach(() => http.verify());

  it('ID-5: escribe las unidades en plural y en singular', async () => {
    const huevos = { ...item, insumo: 'Huevos', unidad: 'UNIDAD' as const };
    await responder({
      ...DATOS,
      items: [
        { ...huevos, cantidad: 5 },
        { ...huevos, cantidad: 1 },
      ],
    });
    const items = [...el.querySelectorAll('.items li')].map((l) => limpio(l.textContent ?? ''));
    expect(items[0]).toContain('5 unidades');
    expect(items[1]).toMatch(/1 unidad(?!es)/);
  });

  it('ID-5: muestra los datos, los ítems, los precios que dejó y quién lo confirmó', async () => {
    await responder(DATOS);
    expect(texto()).toContain('Factura MM-002154');
    expect(texto()).toContain('Mayorista Central');
    expect(texto()).toMatch(/Confirmado \d\d\/01\/2026 \d\d:\d\d por Ana/);
    const items = [...el.querySelectorAll('.items li')].map((l) => limpio(l.textContent ?? ''));
    expect(items[0]).toMatch(/Harina 000 ?HARINA 000 X 25 KG 25 kg a \$ ?980 ?\$ ?24\.500/);
    expect(items[1]).toMatch(/Lavandina ?Quedó afuera/);
    expect(limpio(el.querySelector('.recuadro')!.textContent!)).toMatch(
      /Harina 000: \$ ?980 por kg/,
    );
    expect(el.querySelector('app-original')).toBeNull();
  });

  it('PP-5: enlaza el pedido que completó y avisa que vuelve a «Enviado» al anular', async () => {
    await responder({ ...DATOS, pedido: { id: 'p9', enviado: '2026-01-08T15:00:00Z' } });
    const enlace = [...el.querySelectorAll('a')].find((a) =>
      a.textContent!.includes('Pedido del 08/01/2026'),
    )!;
    expect(enlace.getAttribute('href')).toBe('/proveedores/pedidos/p9');
    await tocar('Más opciones');
    await tocar('Anular');
    http.match(`${environment.apiUrl}/platos/afectados`);
    expect(limpio(el.querySelector('dialog')!.textContent!)).toContain(
      'El pedido del 08/01/2026 vuelve a «Enviado» y se borra lo recibido.',
    );
  });

  it('CP-06.1: avisa a qué precio vuelve, anula y queda «Anulado» sin la opción', async () => {
    await responder(DATOS);
    await tocar('Más opciones');
    await tocar('Anular');
    const ventana = el.querySelector('dialog')!;
    expect(limpio(ventana.textContent!)).toMatch(/Harina 000 vuelve de \$ ?980 a \$ ?960 por kg\./);
    const platos = http.expectOne(`${environment.apiUrl}/platos/afectados`);
    expect(platos.request.body).toEqual({ insumos: ['h'] });
    platos.flush({ total: 1, nombres: ['Pizza'] });
    await estable();
    expect(limpio(ventana.textContent!)).toContain('Se recalcula 1 plato: Pizza.');
    await tocar('Anular', ventana);
    http
      .expectOne(`${URL_API}/anular`)
      .flush(
        { mensaje: 'Solo podés anular un comprobante confirmado.' },
        { status: 409, statusText: 'x' },
      );
    await estable();
    expect(texto()).toContain('Solo podés anular un comprobante confirmado.');
    await tocar('Anular', ventana);
    http.expectOne(`${URL_API}/anular`).flush(null);
    await responder({
      ...DATOS,
      estado: 'ANULADO',
      anulado: { nombre: 'Ana', momento: '2026-01-11T15:00:00Z' },
    });
    expect(texto()).toContain('Comprobante anulado.');
    expect(texto()).toMatch(/Anulado \d\d\/01\/2026 \d\d:\d\d por Ana/);
    expect(el.querySelector('[aria-label="Más opciones"]')).toBeNull();
    expect(el.querySelector('dialog')).toBeNull();
  });

  it('ID-5: dice cuánto stock sumó y cuánto baja al anular', async () => {
    await responder({
      ...DATOS,
      precios: [],
      stock: [
        { insumoId: 'q', insumo: 'Queso', unidad: 'KG', sumado: 5, vigente: 12, alAnular: 7 },
        { insumoId: 's', insumo: 'Sal', unidad: 'KG', sumado: 5, vigente: 3, alAnular: -2 },
      ],
    });
    expect(texto()).toMatch(/Stock que sumó ?Queso: ?5 kg/);
    await tocar('Más opciones');
    await tocar('Anular');
    const ventana = limpio(el.querySelector('dialog')!.textContent!);
    expect(ventana).toContain('Queso baja de 12 kg a 7 kg.');
    expect(ventana).toContain('Sal baja de 3 kg a -2 kg: queda en negativo, revisalo después.');
  });

  it('el menú se cierra con Escape o tocando afuera', async () => {
    await responder(DATOS);
    const abierto = () => el.querySelector('.puntos')!.getAttribute('aria-expanded');
    await tocar('Más opciones');
    expect(abierto()).toBe('true');
    el.querySelector('.puntos')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    await estable();
    expect(abierto()).toBe('false');
    await tocar('Más opciones');
    el.querySelector('h1')!.click();
    await estable();
    expect(abierto()).toBe('false');
  });

  it('ID-5: uno por revisar lleva a la revisión', async () => {
    http.expectOne(`${URL_API}/detalle`).flush({}, { status: 409, statusText: 'x' });
    await estable();
    expect(TestBed.inject(Location).path()).toBe('/facturas/c1/revisar');
  });

  it('CP-12.1: si no existe lo dice, y si falla deja reintentar', async () => {
    http.expectOne(`${URL_API}/detalle`).flush({}, { status: 404, statusText: 'x' });
    await estable();
    expect(texto()).toContain('No encontramos ese comprobante.');
    await tocar('Reintentar');
    await responder({ ...DATOS, tipo: 'REMITO', total: null, precios: [] });
    expect(texto()).toContain('Remito MM-002154');
    await tocar('Más opciones');
    await tocar('Anular');
    expect(texto()).toContain('Ningún precio cambia.');
  });
});

describe('textoAfectados', () => {
  it('PC-4: nombra hasta cinco y cuenta el resto', () => {
    expect(textoAfectados({ total: 0, nombres: [] })).toBeNull();
    expect(textoAfectados({ total: 3, nombres: ['A', 'B', 'C'] })).toBe(
      'Se recalculan 3 platos: A, B y C.',
    );
    expect(textoAfectados({ total: 9, nombres: ['A', 'B', 'C', 'D', 'E'] })).toBe(
      'Se recalculan 9 platos: A, B, C, D, E y 4 más.',
    );
  });
});

describe('consecuencia', () => {
  it('ID-5: qué le pasa a cada insumo', () => {
    const dice = (p: Partial<PrecioDeCompra>) => limpio(consecuencia({ ...HARINA, ...p }, 'ARS'));
    expect(dice({ alAnular: null })).toBe('Harina 000 queda sin precio: no tenía uno anterior.');
    expect(dice({ vigente: 1000, alAnular: 1000 })).toMatch(
      /sigue en \$ ?1\.000 por kg: su precio es posterior\.$/,
    );
    expect(dice({ alAnular: 980 })).toMatch(/sigue en \$ ?980 por kg\.$/);
    expect(dice({ vigente: null, alAnular: null })).toBe('Harina 000 sigue sin precio.');
  });
});
