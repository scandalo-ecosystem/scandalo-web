import { Location } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { environment } from '../../environments/environment';
import {
  A_MANO_INCOMPLETOS,
  FALTAN_ITEMS,
  FALTA_PROVEEDOR,
  FECHA_INVALIDA,
  ITEMS_INCOMPLETOS,
  NO_EXISTE,
  NUMERO_MAL_ESCRITO,
  RevisarPage,
  SIN_ITEMS,
  nombreSugerido,
} from './revisar';
import { ServicioNegocios } from '../negocios/servicio-negocios';
import { DatosRevision, ItemRevision, Revision } from './servicio-comprobantes';

const API = environment.apiUrl;
const UNO = `${API}/comprobantes/c1`;
const AFECTADOS = `${API}/platos/afectados`;
const item = (
  descripcion: string,
  cantidad: number,
  unidad: ItemRevision['unidad'],
  precio: number,
  sugerido: string | null,
): ItemRevision => ({
  descripcion,
  cantidad,
  unidad,
  precio,
  subtotal: cantidad * precio,
  dudoso: false,
  excluido: false,
  ingredienteId: null,
  sugerido,
});
const insumo = (id: string, nombre: string, unidad: 'KG' | 'L', precio: number | null) => ({
  id,
  nombre,
  unidad,
  precio,
  ultimaFactura: null,
});
/** La factura de CP-05.1, con la sal sin vincular. */
const FACTURA: Revision = {
  tipo: 'FACTURA',
  origen: 'IMAGEN',
  cargado: '2026-01-10T15:00:00Z',
  proveedorId: 'p1',
  proveedorLeido: 'MAYORISTA CENTRAL',
  cuitLeido: '30-71234567-1',
  inactivo: null,
  numero: 'MM-002154',
  fecha: '2026-01-10',
  total: 32150,
  impuestos: null,
  dudas: ['fecha', 'cuit'],
  repetido: null,
  items: [
    item('HARINA 000 X 25 KG', 25, 'KG', 980, 'harina'),
    item('ACEITE OLIVA 1 L', 1, 'L', 4120, 'aceite'),
    { ...item('ARROZ LARGO FINO 1 KG', 2, 'KG', 1320, 'arroz'), dudoso: true },
    item('SAL FINA 500 G', 0.5, 'KG', 1780, null),
  ],
  aMano: false,
  pedidoId: null,
  insumos: [
    insumo('aceite', 'Aceite de oliva', 'L', null),
    insumo('arroz', 'Arroz', 'KG', 1320),
    insumo('harina', 'Harina 000', 'KG', 960),
    insumo('sal', 'Sal', 'KG', 400),
  ],
};

@Component({ template: 'lista' })
class Lista {}

@Component({ template: 'pedido' })
class Pedido {}

/** Revisar comprobante (CU-10, ID-3, CP-05). */
describe('RevisarPage', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let el: HTMLElement;

  const estable = () => harness.fixture.whenStable();
  const texto = () => el.textContent?.replace(/\s+/g, ' ') ?? '';
  const boton = (nombre: string) =>
    [...el.querySelectorAll('button')].find(
      (b) => (b.getAttribute('aria-label') ?? b.textContent?.trim()) === nombre,
    )!;
  const tocar = async (nombre: string) => {
    boton(nombre).click();
    await estable();
  };
  const campo = (selector: string) =>
    el.querySelector<HTMLInputElement | HTMLSelectElement>(selector)!;
  const poner = async (selector: string, valor: string) => {
    const c = campo(selector);
    c.value = valor;
    c.dispatchEvent(new Event(c instanceof HTMLSelectElement ? 'change' : 'input'));
    await estable();
  };
  const deItem = (que: string, descripcion: string) => `[aria-label="${que} de ${descripcion}"]`;
  const aviso = () => (TestBed.inject(Location).getState() as { aviso: string }).aviso;
  const recuadro = () => el.querySelector('.recuadro')!.textContent!.replace(/\s+/g, ' ');
  const proveedores = () =>
    http
      .expectOne(`${API}/proveedores/activos`)
      .flush([{ id: 'p1', razonSocial: 'Mayorista Central', cuit: '30-71234567-1' }]);

  async function abrir(cambios: Partial<Revision> = {}): Promise<void> {
    harness = await RouterTestingHarness.create('/facturas/c1/revisar');
    el = harness.routeNativeElement!;
    proveedores();
    http.expectOne(UNO).flush({ ...FACTURA, ...cambios });
    await estable();
    http.match(`${UNO}/archivo`).forEach((r) => r.flush({ url: 'https://storage/a.jpg' }));
    await estable();
  }

  beforeEach(() => {
    HTMLDialogElement.prototype.showModal = () => undefined;
    HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
      this.dispatchEvent(new Event('close'));
    };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'facturas', component: Lista },
          { path: 'proveedores/pedidos/:id', component: Pedido },
          {
            path: 'facturas/nueva',
            component: RevisarPage,
            canDeactivate: [(p: RevisarPage) => p.puedeSalir()],
          },
          {
            path: 'facturas/:id/revisar',
            component: RevisarPage,
            canDeactivate: [(p: RevisarPage) => p.puedeSalir()],
          },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });

  /** Contesta la consulta de platos que quedó pendiente; devuelve los insumos por los que preguntó. */
  const afectados = async (total: number, nombres: string[]) => {
    const pedidos = http.match(AFECTADOS).filter((r) => !r.cancelled);
    pedidos.forEach((r) => r.flush({ total, nombres }));
    await estable();
    return pedidos.map((r) => (r.request.body as { insumos: string[] }).insumos);
  };

  afterEach(() => {
    http.match(AFECTADOS);
    http.verify();
  });

  it('PC-4: nombra los platos que se recalculan y vuelve a preguntar si cambian los insumos', async () => {
    await abrir();
    expect(await afectados(2, ['Milanesa', 'Pizza'])).toEqual([['aceite', 'harina']]);
    expect(recuadro()).toContain('Se recalculan 2 platos: Milanesa y Pizza.');
    expect(recuadro()).toContain(
      'Si alguno queda debajo del margen objetivo, se genera una alerta.',
    );

    await poner(deItem('Precio unitario', 'HARINA 000 X 25 KG'), '990');
    expect(await afectados(0, [])).toEqual([]);

    await poner(deItem('Insumo', 'SAL FINA 500 G'), 'sal');
    expect(recuadro()).not.toContain('Se recalcula');
    expect(await afectados(0, [])).toEqual([['aceite', 'harina', 'sal']]);
    expect(recuadro()).not.toContain('Se recalcula');
  });

  it('PC-4: si no se pueden consultar los platos, usa la frase general', async () => {
    await abrir();
    http.expectOne(AFECTADOS).flush({}, { status: 500, statusText: 'x' });
    await estable();
    expect(recuadro()).toContain('Se recalculan los platos que usan estos insumos.');
  });

  it('muestra lo leído, lo dudoso y lo sugerido', async () => {
    await abrir();
    expect(el.querySelector('h1')!.textContent).toBe('Revisar factura');
    expect(el.querySelector('img')!.src).toBe('https://storage/a.jpg');
    expect(campo('#cuit-proveedor').value).toBe('30-71234567-1');
    expect(texto()).toContain('Lectura: 3 de 4 ítems sin dudas');
    expect(el.querySelectorAll('.campos .duda').length).toBe(1);
    expect(campo(deItem('Insumo', 'HARINA 000 X 25 KG')).value).toBe('harina');
    expect(texto().match(/Coincide con tu insumo/g)).toHaveLength(3);
    expect(texto()).toContain('Sin vincular: revisar');
    expect(texto()).toContain('Lectura dudosa');
    expect(texto()).not.toContain('no coincide con la suma');
  });

  it('avisa qué precios van a cambiar', async () => {
    await abrir();
    expect(recuadro()).toContain('se actualiza el precio de 2 insumos');
    expect(recuadro()).toMatch(/Harina 000 pasa de \$\s960 a \$\s980 por kg \(\+2,1%\)/);
    expect(recuadro()).toMatch(/Aceite de oliva: \$\s4\.120 por L, su primer precio/);
    expect(recuadro()).not.toContain('Arroz');

    await poner(deItem('Insumo', 'SAL FINA 500 G'), 'sal');
    expect(recuadro()).toContain('Sal pasa de');
    expect(recuadro()).toContain('Cambia mucho');
  });

  it('avisa si ya hay una factura más nueva', async () => {
    const insumos = FACTURA.insumos.map((i) => ({ ...i, ultimaFactura: '2026-02-01' }));
    await abrir({ insumos });
    expect(recuadro()).toContain('Ya confirmaste una factura más nueva, del 01/02/2026');
  });

  it('CP-05.1 y CP-05.4: no confirma hasta vincular, y después manda lo que se ve', async () => {
    await abrir();
    await tocar('Confirmar factura');
    expect(texto()).toContain(ITEMS_INCOMPLETOS);

    await poner(deItem('Insumo', 'SAL FINA 500 G'), 'sal');
    await tocar('Confirmar factura');
    const r = http.expectOne(`${UNO}/confirmar`);
    const datos = r.request.body as DatosRevision;
    expect(datos).toMatchObject({
      tipo: 'FACTURA',
      proveedorId: 'p1',
      numero: 'MM-002154',
      fecha: '2026-01-10',
      total: '32150',
    });
    expect(datos.items.map((i) => i.ingredienteId)).toEqual(['harina', 'aceite', 'arroz', 'sal']);
    expect(datos.items[3]).toMatchObject({ cantidad: '0.5', precio: '1780', subtotal: '890.00' });
    r.flush(null);
    await estable();
    expect(TestBed.inject(Router).url).toBe('/facturas');
    expect(aviso()).toBe('Factura confirmada. Se actualizaron los precios de 3 insumos.');
  });

  it('dejar un ítem afuera alcanza para confirmar', async () => {
    await abrir();
    await tocar('Dejar afuera SAL FINA 500 G');
    expect(texto()).toContain('Queda afuera');
    await tocar('Confirmar factura');
    const r = http.expectOne(`${UNO}/confirmar`);
    expect((r.request.body as DatosRevision).items[3].excluido).toBe(true);
    r.flush({ mensaje: 'Falló' }, { status: 500, statusText: 'x' });
    await estable();
    expect(texto()).toContain('Falló');
    for (const i of ['HARINA 000 X 25 KG', 'ACEITE OLIVA 1 L', 'ARROZ LARGO FINO 1 KG']) {
      await tocar(`Dejar afuera ${i}`);
    }
    await tocar('Confirmar factura');
    expect(texto()).toContain(SIN_ITEMS);
  });

  it('CP-05.2: un repetido no se puede confirmar', async () => {
    await abrir({ repetido: '2026-01-31' });
    expect(texto()).toContain('Este comprobante ya fue cargado el 31/01/2026');
    expect(boton('Confirmar factura').disabled).toBe(true);
    await poner('#numero', 'MM-002155');
    expect(boton('Confirmar factura').disabled).toBe(false);

    await tocar('Dejar afuera SAL FINA 500 G');
    await tocar('Confirmar factura');
    http
      .expectOne(`${UNO}/confirmar`)
      .flush(
        { mensaje: 'Este comprobante ya fue cargado el 01/02/2026', detalles: ['numero'] },
        { status: 409, statusText: 'x' },
      );
    await estable();
    expect(texto()).toContain('Este comprobante ya fue cargado el 01/02/2026');
    expect(campo('#numero').getAttribute('aria-invalid')).toBe('true');
  });

  it('IN-4: pregunta si la mercadería ya entró y manda la respuesta', async () => {
    await abrir();
    await tocar('Dejar afuera SAL FINA 500 G');
    const preguntar = async () => {
      const r = http.expectOne(`${UNO}/confirmar`);
      expect(r.request.body).not.toHaveProperty('yaEntro');
      r.flush(
        { mensaje: '¿Esta mercadería ya entró con el remito R-1?', detalles: ['yaEntro'] },
        { status: 409, statusText: 'x' },
      );
      await estable();
      expect(texto()).toContain('¿Esta mercadería ya entró con el remito R-1?');
    };
    await tocar('Confirmar factura');
    await preguntar();
    // Cancelar no confirma nada.
    await tocar('Cancelar');
    expect(el.querySelector('app-ya-entro')).toBeNull();
    http.expectNone(`${UNO}/confirmar`);

    await tocar('Confirmar factura');
    await preguntar();
    await tocar('No, es otra compra');
    const otra = http.expectOne(`${UNO}/confirmar`);
    expect(otra.request.body).toMatchObject({ yaEntro: false });
    otra.flush({ mensaje: 'Falló' }, { status: 500, statusText: 'x' });
    await estable();

    await tocar('Confirmar factura');
    await preguntar();
    await tocar('Sí, ya entró');
    const si = http.expectOne(`${UNO}/confirmar`);
    expect(si.request.body).toMatchObject({ yaEntro: true });
    si.flush(null);
    await estable();
    expect(TestBed.inject(Router).url).toBe('/facturas');
  });

  it('CP-05.3: el total distinto avisa y no frena', async () => {
    await abrir({ total: 33000 });
    expect(texto()).toMatch(/no coincide con la suma de los ítems \(\$\s32\.150\).*de \$\s850/);
    await tocar('Dejar afuera SAL FINA 500 G');
    await tocar('Confirmar factura');
    http.expectOne(`${UNO}/confirmar`).flush(null);
  });

  it('corregir cantidad o precio recalcula el subtotal y saca la duda', async () => {
    await abrir();
    await poner(deItem('Cantidad', 'ARROZ LARGO FINO 1 KG'), '3');
    expect(texto()).toMatch(/\$\s3\.960/);
    expect(texto()).toContain('Lectura: 4 de 4 ítems sin dudas');
    await poner(deItem('Precio unitario', 'ARROZ LARGO FINO 1 KG'), '1.400,5');
    expect(texto()).toMatch(/\$\s4\.201,50/);
    await poner(deItem('Precio unitario', 'ARROZ LARGO FINO 1 KG'), '1,4,5');
    await tocar('Guardar borrador');
    expect(texto()).toContain(NUMERO_MAL_ESCRITO);
  });

  it('si cantidad por precio no da el subtotal, permite recalcularlo', async () => {
    await abrir({ items: [{ ...FACTURA.items[0], subtotal: 30000 }] });
    expect(texto()).toContain('no da el subtotal leído');
    await tocar('Recalcular el subtotal de HARINA 000 X 25 KG');
    expect(texto()).not.toContain('no da el subtotal leído');
    expect(texto()).toMatch(/\$\s24\.500/);
  });

  it('IN-7: pide otra unidad si no se puede convertir', async () => {
    await abrir();
    await poner(deItem('Unidad', 'HARINA 000 X 25 KG'), 'UNIDAD');
    expect(texto()).toContain('el insumo se mide en kg');
    await poner(deItem('Unidad', 'HARINA 000 X 25 KG'), 'G');
    expect(recuadro()).toMatch(/Harina 000 pasa de \$\s960 a \$\s980\.000/);
  });

  it('un remito no cambia precios ni exige total', async () => {
    await abrir({ tipo: 'REMITO', total: null });
    expect(recuadro()).toContain('Un remito no cambia precios');
    await tocar('Dejar afuera SAL FINA 500 G');
    await tocar('Confirmar remito');
    http.expectOne(`${UNO}/confirmar`).flush(null);
    await estable();
    expect(aviso()).toBe('Remito confirmado. Ningún precio cambió.');
  });

  it('pide proveedor y fecha', async () => {
    await abrir({ proveedorId: null, cuitLeido: null });
    await tocar('Confirmar factura');
    expect(texto()).toContain(FALTA_PROVEEDOR);
    await poner('#proveedor', 'p1');
    http.expectOne(`${UNO}?proveedorId=p1`).flush(FACTURA);
    await poner('#fecha', '2199-01-01');
    await tocar('Confirmar factura');
    expect(texto()).toContain(FECHA_INVALIDA);
  });

  it('PP-1: crea el proveedor con los datos leídos y trae sus sugerencias', async () => {
    await abrir({ proveedorId: null });
    expect(texto()).toContain('Leímos «MAYORISTA CENTRAL»');
    await tocar('Crear proveedor');
    expect(campo('#razon').value).toBe('MAYORISTA CENTRAL');
    expect(campo('#cuit').value).toBe('30-71234567-1');
    await tocar('Guardar');
    http.expectOne(`${API}/proveedores`).flush({ id: 'p1' });
    await estable();
    proveedores();
    const items = FACTURA.items.map((i) => ({ ...i, sugerido: 'sal' }));
    http.expectOne(`${UNO}?proveedorId=p1`).flush({ ...FACTURA, items });
    await estable();
    expect(campo('#proveedor').value).toBe('p1');
    // Completa solo lo que estaba sin vincular.
    expect(campo(deItem('Insumo', 'SAL FINA 500 G')).value).toBe('sal');
    expect(campo(deItem('Insumo', 'HARINA 000 X 25 KG')).value).toBe('harina');
  });

  it('ofrece activar un proveedor desactivado', async () => {
    await abrir({ proveedorId: null, inactivo: { id: 'p1', razonSocial: 'Mayorista Central' } });
    await tocar('Activarlo');
    http.expectOne(`${API}/proveedores/p1/estado`).flush(null);
    proveedores();
    http.expectOne(`${UNO}?proveedorId=p1`).flush('x', { status: 500, statusText: 'x' });
    await estable();
    expect(campo('#proveedor').value).toBe('p1');
  });

  it('crea el insumo con el nombre y la unidad del ítem y lo vincula', async () => {
    await abrir();
    await tocar('Crear insumo para SAL FINA 500 G');
    http.expectOne(`${API}/ingredientes/categorias`).flush([]);
    expect(campo('#nombre').value).toBe('Sal fina');
    expect(campo('#unidad').value).toBe('KG');
    await tocar('Guardar');
    http.expectOne(`${API}/ingredientes`).flush({ id: 'nuevo' });
    await estable();
    expect(campo(deItem('Insumo', 'SAL FINA 500 G')).value).toBe('nuevo');
    expect(recuadro()).toContain('Sal fina');
  });

  it('agrega y quita un ítem que no se leyó', async () => {
    await abrir({ items: [] });
    expect(texto()).toContain('No encontramos ítems');
    await tocar('+ Agregar ítem');
    await poner(deItem('Insumo', 'ítem nuevo'), 'arroz');
    await poner(deItem('Cantidad', 'ítem nuevo'), '2');
    await poner(deItem('Unidad', 'ítem nuevo'), 'KG');
    await poner(deItem('Precio unitario', 'ítem nuevo'), '1500');
    await tocar('Guardar borrador');
    const r = http.expectOne(UNO);
    expect((r.request.body as DatosRevision).items[0]).toMatchObject({
      descripcion: 'Arroz',
      subtotal: '3000.00',
    });
    r.flush(null);
    await estable();
    expect(texto()).toContain('Borrador guardado');
    await tocar('Quitar ítem nuevo');
    expect(el.querySelectorAll('.item').length).toBe(0);
  });

  it('pregunta antes de salir con cambios sin guardar', async () => {
    await abrir();
    const router = TestBed.inject(Router);
    await poner('#numero', 'OTRO');
    const evento = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(evento);
    expect(evento.defaultPrevented).toBe(true);

    const quedarse = router.navigateByUrl('/facturas');
    await vi.waitFor(() => {
      expect(boton('Seguir revisando')).toBeTruthy();
    });
    boton('Seguir revisando').click();
    expect(await quedarse).toBe(false);
    await estable();

    const irse = router.navigateByUrl('/facturas');
    await vi.waitFor(() => {
      expect(boton('Salir sin guardar')).toBeTruthy();
    });
    boton('Salir sin guardar').click();
    expect(await irse).toBe(true);
  });

  describe('carga a mano (CU-11, ID-4)', () => {
    const VACIO: Revision = {
      ...FACTURA,
      origen: 'MANUAL',
      proveedorId: null,
      proveedorLeido: null,
      cuitLeido: null,
      numero: null,
      fecha: null,
      total: null,
      dudas: [],
      items: [],
      aMano: true,
    };

    async function nueva(consulta = ''): Promise<void> {
      harness = await RouterTestingHarness.create('/facturas/nueva' + consulta);
      el = harness.routeNativeElement!;
      proveedores();
      http.expectOne(`${API}/comprobantes/nuevo`).flush(VACIO);
      await estable();
    }

    async function completar(): Promise<void> {
      await poner('#proveedor', 'p1');
      await poner('#numero', 'A-0001');
      await poner('#fecha', '2026-01-10');
      await poner('#total', '29.645');
      await poner(deItem('Insumo', 'ítem 1'), 'harina');
      await poner(deItem('Cantidad', 'ítem 1'), '25');
      await poner(deItem('Precio unitario', 'ítem 1'), '980');
    }

    it('confirma en un solo paso, con la unidad del insumo ya puesta', async () => {
      await nueva();
      expect(el.querySelector('h1')!.textContent).toBe('Cargar factura');
      expect(texto()).not.toMatch(/leíd|Lectura|Pendiente de revisión|Descartar/);
      expect(el.querySelector('app-original')).toBeNull();
      expect(el.querySelector('.item.falta')).toBeNull();

      await completar();
      expect(campo(deItem('Unidad', 'ítem 1')).value).toBe('KG');
      expect(recuadro()).toContain('Harina 000 pasa de');
      // ID-3.2: 24.500 más 21% de IVA.
      expect(texto()).toMatch(/de \$\s5\.145\..*Puede ser el IVA u otros impuestos\./);
      await tocar('+ Agregar ítem');
      await tocar('Confirmar factura');
      const r = http.expectOne(`${API}/comprobantes/manuales/confirmar`);
      expect(r.request.body).toMatchObject({ numero: 'A-0001', total: '29645' });
      // El renglón en blanco no se manda.
      expect((r.request.body as DatosRevision).items).toEqual([
        expect.objectContaining({ descripcion: 'Harina 000', subtotal: '24500.00', unidad: 'KG' }),
      ]);
      r.flush(null);
      await estable();
      expect(TestBed.inject(Router).url).toBe('/facturas');
      expect(aviso()).toBe('Factura confirmada. Se actualizó el precio de 1 insumo.');
    });

    it('abre como remito si se eligió antes, y no habla de IVA', async () => {
      await nueva('?tipo=REMITO');
      expect(el.querySelector('h1')!.textContent).toBe('Cargar remito');
      await completar();
      expect(texto()).toContain('El total no coincide');
      expect(texto()).not.toContain('IVA');
    });

    it('dice qué falta y lleva el foco', async () => {
      await nueva();
      await poner('#proveedor', 'p1');
      await poner('#numero', '1');
      await poner('#fecha', '2026-01-10');
      await poner('#total', '100');
      await tocar('Confirmar factura');
      expect(texto()).toContain(FALTAN_ITEMS);
      expect(document.activeElement!.getAttribute('aria-label')).toBe('Insumo de ítem 1');
      expect(el.querySelector('.item.falta')).not.toBeNull();
      await tocar('+ Agregar ítem');
      await poner(deItem('Cantidad', 'ítem 2'), '3');
      await tocar('Confirmar factura');
      expect(texto()).toContain(A_MANO_INCOMPLETOS);
      expect(document.activeElement!.getAttribute('aria-label')).toBe('Insumo de ítem 2');
    });

    it('el borrador sigue en su propia dirección y no se duplica', async () => {
      await nueva();
      await poner('#proveedor', 'p1');
      await tocar('Guardar borrador');
      http.expectOne(`${API}/comprobantes/manuales`).flush({ id: 'c1' });
      await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/facturas/c1/revisar'));
      el = harness.routeNativeElement!;
      proveedores();
      http.expectOne(UNO).flush({ ...VACIO, proveedorId: 'p1' });
      await estable();
      expect(el.querySelector('h1')!.textContent).toBe('Cargar factura');
      expect(texto()).toContain('Borrador guardado');
      expect(document.activeElement!.id).toBe('guardar');
      await tocar('Guardar borrador');
      const r = http.expectOne(UNO);
      expect(r.request.method).toBe('PUT');
      r.flush(null);
    });

    it('si no se pudo crear, conserva lo escrito', async () => {
      await nueva();
      await completar();
      await tocar('Confirmar factura');
      http
        .expectOne(`${API}/comprobantes/manuales/confirmar`)
        .flush(
          { mensaje: 'Este comprobante ya fue cargado el 01/02/2026', detalles: ['numero'] },
          { status: 409, statusText: 'x' },
        );
      await estable();
      expect(texto()).toContain('Este comprobante ya fue cargado el 01/02/2026');
      expect(campo('#numero').value).toBe('A-0001');
    });

    it('CP-04.4: uno con error se completa mirando su archivo', async () => {
      await abrir({ ...VACIO, origen: 'IMAGEN' });
      expect(el.querySelector('h1')!.textContent).toBe('Cargar factura');
      expect(el.querySelector('img')!.src).toBe('https://storage/a.jpg');
      await completar();
      await tocar('Confirmar factura');
      http.expectOne(`${UNO}/confirmar`).flush(null);
    });
  });

  /** ¿Es de un pedido? (CU-16, PP-5). */
  describe('con pedidos', () => {
    const pendiente = (id: string, insumos: string[]) => ({
      id,
      enviado: '2026-01-08T15:00:00Z',
      total: 25000,
      insumos,
    });
    const PENDIENTES = `${API}/pedidos/pendientes?proveedorId=p1`;
    const elegido = () => {
      const s = campo('#pedido') as HTMLSelectElement;
      return s.options[s.selectedIndex].textContent!.replace(/\s+/g, ' ').trim();
    };

    async function abrirCon(
      pedidos: ReturnType<typeof pendiente>[],
      cambios: Partial<Revision> = {},
    ): Promise<void> {
      TestBed.inject(ServicioNegocios).lista.set([
        {
          id: 'n1',
          nombre: 'Donato',
          rubro: 'BAR',
          cuit: null,
          moneda: 'ARS',
          plan: 'AVANZADO',
          rol: 'DUENO',
        },
      ]);
      await abrir({
        items: FACTURA.items.slice(0, 1),
        total: 24500,
        ...cambios,
      });
      http.expectOne(PENDIENTES).flush(pedidos);
      await estable();
    }
    const confirmado = () => {
      const r = http.expectOne(`${UNO}/confirmar`);
      return { r, pedidoId: (r.request.body as DatosRevision).pedidoId };
    };

    it('trae elegido el único que comparte un insumo y al confirmar abre el pedido', async () => {
      await abrirCon([pendiente('x', ['harina', 'otro'])]);
      expect(elegido()).toMatch(/^Pedido del 08\/01\/2026 · \$ ?25\.000 · 2 insumos$/);
      await tocar('Confirmar factura');
      const { r, pedidoId } = confirmado();
      expect(pedidoId).toBe('x');
      r.flush(null);
      await estable();
      expect(TestBed.inject(Router).url).toBe('/proveedores/pedidos/x');
      expect(aviso()).toContain('Factura confirmada.');
    });

    it('se puede decir que no es de un pedido', async () => {
      await abrirCon([pendiente('x', ['harina'])]);
      await poner('#pedido', '');
      expect(elegido()).toBe('No es de un pedido');
      await tocar('Confirmar factura');
      const { r, pedidoId } = confirmado();
      expect(pedidoId).toBeNull();
      r.flush(null);
      await estable();
      expect(TestBed.inject(Router).url).toBe('/facturas');
    });

    it('con varios, o con uno que no comparte insumos, no elige ninguno', async () => {
      await abrirCon([pendiente('x', ['harina']), pendiente('y', ['harina'])]);
      expect(elegido()).toBe('Sin indicar');
      await tocar('Confirmar factura');
      const { r, pedidoId } = confirmado();
      expect(pedidoId).toBeNull();
      r.flush(null);
    });

    it('sin pedidos no pregunta nada', async () => {
      await abrirCon([]);
      expect(el.querySelector('#pedido')).toBeNull();
    });

    it('vuelve al que se guardó con el borrador, si todavía espera', async () => {
      await abrirCon([pendiente('x', ['harina']), pendiente('y', [])], { pedidoId: 'y' });
      expect(campo('#pedido').value).toBe('y');
    });

    it('si otra persona ya lo recibió, avisa y los vuelve a traer', async () => {
      await abrirCon([pendiente('x', ['harina'])]);
      await tocar('Confirmar factura');
      confirmado().r.flush(
        { mensaje: 'Ese pedido ya se recibió.', detalles: ['pedido'] },
        { status: 409, statusText: 'x' },
      );
      await estable();
      http.expectOne(PENDIENTES).flush([]);
      await estable();
      expect(texto()).toContain('Ese pedido ya se recibió.');
      expect(el.querySelector('#pedido')).toBeNull();
      await tocar('Confirmar factura');
      const { r, pedidoId } = confirmado();
      expect(pedidoId).toBeNull();
      r.flush(null);
    });

    it('si no los puede traer, deja reintentar', async () => {
      TestBed.inject(ServicioNegocios).lista.set([
        {
          id: 'n1',
          nombre: 'Donato',
          rubro: 'BAR',
          cuit: null,
          moneda: 'ARS',
          plan: 'AVANZADO',
          rol: 'DUENO',
        },
      ]);
      await abrir();
      http.expectOne(PENDIENTES).flush({}, { status: 500, statusText: 'x' });
      await estable();
      expect(texto()).toContain('No pudimos cargar los pedidos a este proveedor.');
      await tocar('Reintentar');
      http.expectOne(PENDIENTES).flush([pendiente('x', ['harina'])]);
      await estable();
      expect(campo('#pedido').value).toBe('x');
    });
  });

  it('dice por qué no se puede revisar', async () => {
    for (const [estado, cuerpo, esperado] of [
      [404, null, NO_EXISTE],
      [409, { mensaje: 'Ya no está por revisar.' }, 'Ya no está por revisar.'],
    ] as const) {
      const pagina = TestBed.createComponent(RevisarPage);
      proveedores();
      http
        .expectOne((r) => r.url.startsWith(`${API}/comprobantes/`))
        .flush(cuerpo, {
          status: estado,
          statusText: 'x',
        });
      await pagina.whenStable();
      expect(pagina.nativeElement.textContent).toContain(esperado);
    }
  });

  it('propone el nombre del insumo sin el envase', () => {
    expect(nombreSugerido('HARINA 000 X 25 KG')).toBe('Harina 000');
    expect(nombreSugerido('Aceite oliva 1L')).toBe('Aceite oliva');
    expect(nombreSugerido('5 KG')).toBe('5 kg');
  });
});
