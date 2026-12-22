import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { environment } from '../../environments/environment';
import { Rol, ServicioNegocios } from '../negocios/servicio-negocios';
import {
  CANTIDAD_INVALIDA,
  EscandalloPage,
  FALTA_NOMBRE,
  GUARDAR_ANTES,
  MARGEN_INVALIDO,
  MERMA_INVALIDA,
  NO_EXISTE,
  PORCIONES_INVALIDAS,
  SIN_FOTO,
} from './escandallo';
import { FOTO_INVALIDA } from './achicar';
import { Costos, DatosPlato, DatosReceta, ItemCosteado, Plato } from './servicio-platos';

const API = environment.apiUrl;
const UNO = `${API}/platos/m`;
const CARNE: ItemCosteado = {
  ingredienteId: 'carne',
  nombre: 'Carne vacuna',
  unidadInsumo: 'KG',
  precio: 8400,
  cantidad: 200,
  unidad: 'G',
  merma: 0,
  neta: 200,
  costo: 1680,
  peso: 72.3,
};
const PAPAS: ItemCosteado = {
  ...CARNE,
  ingredienteId: 'papas',
  nombre: 'Papas',
  precio: 2572,
  cantidad: 0.25,
  unidad: 'KG',
  merma: 20,
  neta: 0.2,
  costo: 643,
  peso: 27.7,
};
const COSTOS: Costos = {
  costo: 2323,
  costoPorPorcion: 2323,
  precioSugerido: 6637.14,
  items: [CARNE, PAPAS],
};
const PLATO: Plato = {
  id: 'm',
  nombre: 'Milanesa napolitana',
  categoria: 'PRINCIPALES',
  activo: true,
  foto: null,
  porciones: 1,
  margenObjetivo: 65,
  costos: COSTOS,
};

@Component({ template: 'lista' })
class Lista {}

/** Escandallo de un plato (Figma 10, CU-21, PC-1, PC-2, PC-3, CP-07, CP-08). */
describe('EscandalloPage', () => {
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
  const de = (que: string, insumo: string) => `[aria-label="${que} de ${insumo}"]`;
  const merma = (insumo: string) => `[aria-label="Merma de ${insumo}, en porcentaje"]`;
  const marcado = (selector: string) => campo(selector).getAttribute('aria-invalid') === 'true';
  /** Espera la pausa de escritura y contesta la cuenta. */
  const cuenta = async (costos: Partial<Costos> = {}): Promise<DatosReceta> => {
    await new Promise((r) => setTimeout(r, 310));
    const pedido = http.expectOne(`${API}/platos/calculo`);
    pedido.flush({ ...COSTOS, ...costos });
    await estable();
    return pedido.request.body as DatosReceta;
  };

  function preparar(rol: Rol): void {
    localStorage.clear();
    HTMLDialogElement.prototype.showModal = () => undefined;
    HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
      this.dispatchEvent(new Event('close'));
    };
    const canDeactivate = [(p: EscandalloPage) => p.puedeSalir()];
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'menu', component: Lista },
          { path: 'menu/nuevo', component: EscandalloPage, canDeactivate },
          { path: 'menu/:id', component: EscandalloPage, canDeactivate },
        ]),
      ],
    });
    TestBed.inject(ServicioNegocios).lista.set([
      { id: 'n1', nombre: 'Donato', rubro: 'BAR', cuit: null, moneda: 'ARS', plan: 'BASICO', rol },
    ]);
    http = TestBed.inject(HttpTestingController);
  }

  async function abrir(cambios: Partial<Plato> = {}, rol: Rol = 'DUENO'): Promise<void> {
    preparar(rol);
    harness = await RouterTestingHarness.create('/menu/m');
    el = harness.routeNativeElement!;
    http.expectOne(UNO).flush({ ...PLATO, ...cambios });
    await estable();
  }

  async function nuevo(rol: Rol = 'DUENO'): Promise<void> {
    preparar(rol);
    harness = await RouterTestingHarness.create('/menu/nuevo');
    el = harness.routeNativeElement!;
    await estable();
  }

  afterEach(() => http.verify());

  it('muestra la receta con los costos del backend', async () => {
    await abrir();
    expect(el.querySelector('h1')!.textContent).toBe('Milanesa napolitana');
    expect(texto()).toMatch(/Costo por porción\s?\$ ?2\.323/);
    expect(texto()).toMatch(/Precio sugerido\s?\$ ?6\.637,14\s?Con margen objetivo 65%/);
    expect(texto()).toContain('Ingredientes por porción');
    expect(texto()).toMatch(/\$ ?8\.400 \/ kg 72,3% \$ ?1\.680/);
    expect(texto()).toContain('Cantidad neta: 0,2 kg');
    expect(texto()).toMatch(/Composición del costo.*Carne vacuna\s?72,3%.*Papas\s?27,7%/);
  });

  it('pide la cuenta al cambiar una cantidad, sin guardar', async () => {
    await abrir();
    await poner(de('Cantidad', 'Carne vacuna'), '1.250,5');
    expect(el.querySelector('.tarjetas')!.classList).toContain('viejo');
    const pedido = await cuenta({ costoPorPorcion: 999 });
    expect(pedido.items[0]).toEqual({
      ingredienteId: 'carne',
      cantidad: '1250.5',
      unidad: 'G',
      merma: null,
    });
    expect(texto()).toMatch(/Costo por porción\s?\$ ?999/);
    expect(el.querySelector('.viejo')).toBeNull();
  });

  it('descarta la cuenta de una receta que ya cambió', async () => {
    await abrir();
    await poner(de('Cantidad', 'Papas'), '1');
    await new Promise((r) => setTimeout(r, 310));
    const vieja = http.expectOne(`${API}/platos/calculo`);
    await poner(de('Cantidad', 'Papas'), '2');
    expect((await cuenta({ costoPorPorcion: 222 })).items[1].cantidad).toBe('2');
    expect(vieja.cancelled).toBe(true);
    expect(texto()).toMatch(/Costo por porción\s?\$ ?222/);
  });

  it('CP-07: marca lo que está fuera de rango y no guarda', async () => {
    await abrir();
    for (const [valor, mal] of [
      ['0', false],
      ['95', false],
      ['-1', true],
      ['95,01', true],
    ] as const) {
      await poner('#margen', valor);
      expect(marcado('#margen'), `margen ${valor}`).toBe(mal);
    }
    expect(texto()).toContain(MARGEN_INVALIDO);
    for (const [valor, mal] of [
      ['0', false],
      ['99', false],
      ['100', true],
    ] as const) {
      await poner(merma('Papas'), valor);
      expect(marcado(merma('Papas')), `merma ${valor}`).toBe(mal);
    }
    expect(texto()).toContain(MERMA_INVALIDA);
    await poner('#porciones', '0');
    expect(texto()).toContain(PORCIONES_INVALIDAS);
    await poner(de('Cantidad', 'Carne vacuna'), '0');
    await tocar('Guardar cambios');
    expect(marcado(de('Cantidad', 'Carne vacuna'))).toBe(true);
    expect(texto()).toContain(CANTIDAD_INVALIDA);
    await poner(de('Cantidad', 'Carne vacuna'), '0,001');
    expect(marcado(de('Cantidad', 'Carne vacuna'))).toBe(false);
    // Lo inválido viaja vacío: el backend calcula lo que se puede.
    expect(await cuenta()).toMatchObject({ porciones: null, margenObjetivo: null });
    http.expectNone({ method: 'PUT' });
  });

  it('guarda los cambios con los números exactos', async () => {
    await abrir();
    await poner('#nombre', '  Milanesa  ');
    await tocar('Guardar cambios');
    const pedido = http.expectOne({ method: 'PUT', url: UNO });
    expect(pedido.request.body).toEqual({
      nombre: 'Milanesa',
      categoria: 'PRINCIPALES',
      activo: true,
      porciones: '1',
      margenObjetivo: '65',
      items: [
        { ingredienteId: 'carne', cantidad: '200', unidad: 'G', merma: null },
        { ingredienteId: 'papas', cantidad: '0.25', unidad: 'KG', merma: '20' },
      ],
    } satisfies DatosPlato);
    pedido.flush({ ...PLATO, nombre: 'Milanesa' });
    await estable();
    expect(texto()).toContain('Cambios guardados.');
    expect(el.querySelector('h1')!.textContent).toBe('Milanesa');
  });

  it('un nombre repetido se marca en su casillero', async () => {
    await abrir();
    await poner('#nombre', 'Flan');
    await tocar('Guardar cambios');
    http
      .expectOne({ method: 'PUT', url: UNO })
      .flush(
        { mensaje: 'Ya tenés un plato con ese nombre.', detalles: ['nombre'] },
        { status: 409, statusText: 'Conflict' },
      );
    await estable();
    expect(marcado('#nombre')).toBe(true);
    expect(el.querySelector('#e-nombre')!.textContent).toBe('Ya tenés un plato con ese nombre.');
  });

  it('el Encargado ve el margen y no lo cambia', async () => {
    await abrir({}, 'ENCARGADO');
    expect((campo('#margen') as HTMLInputElement).readOnly).toBe(true);
    expect(texto()).toContain('Lo define el Dueño.');
    await tocar('Guardar cambios');
    const pedido = http.expectOne({ method: 'PUT', url: UNO });
    expect((pedido.request.body as DatosPlato).margenObjetivo).toBeNull();
    pedido.flush(PLATO);
  });

  it('con varias porciones muestra los dos totales', async () => {
    await abrir({ porciones: 4, costos: { ...COSTOS, costoPorPorcion: 580.75 } });
    expect(texto()).toContain('Ingredientes de la receta');
    expect(texto()).toMatch(/Costo de la receta\s?\$ ?2\.323/);
    expect(texto()).toMatch(/Costo total por porción\s?\$ ?580,75/);
  });

  it('avisa qué insumo no tiene precio', async () => {
    await abrir({
      costos: {
        costo: null,
        costoPorPorcion: null,
        precioSugerido: null,
        items: [CARNE, { ...PAPAS, precio: null, costo: null, peso: null }],
      },
    });
    expect(texto()).toMatch(/Costo por porción\s?Costo incompleto/);
    expect(texto()).toMatch(/Precio sugerido\s?—/);
    expect(texto()).toContain('falta el precio de Papas');
    expect(el.querySelector('app-composicion')).toBeNull();
  });

  it('crea un plato buscando un insumo y creando otro', async () => {
    await nuevo();
    await tocar('Guardar');
    expect(texto()).toContain(FALTA_NOMBRE);
    await poner('#nombre', 'Papas fritas');
    expect(campo('#margen').value).toBe('65');

    const insumos = () =>
      http.expectOne((r) => r.url === `${API}/ingredientes` && r.method === 'GET');
    await tocar('Agregar insumo');
    insumos().flush({
      insumos: [{ id: 'papas', nombre: 'Papas', unidad: 'KG', precio: 2572 }],
      total: 1,
    });
    await estable();
    el.querySelector<HTMLButtonElement>('.hallados button')!.click();
    await estable();
    const unidades = [...el.querySelectorAll(`${de('Unidad', 'Papas')} option`)];
    expect(unidades.map((o) => o.textContent)).toEqual(['kg', 'g']);
    await poner(de('Cantidad', 'Papas'), '0,25');
    await cuenta({ items: [PAPAS] });

    await tocar('Agregar insumo');
    insumos().flush({ insumos: [], total: 0 });
    await estable();
    await tocar('Crear un insumo nuevo');
    expect(el.querySelector('app-formulario-insumo')).not.toBeNull();
    await poner('dialog #nombre', 'Sal');
    await poner('dialog #unidad', 'KG');
    el.querySelector<HTMLButtonElement>('dialog .principal')!.click();
    await estable();
    http.expectOne({ method: 'POST', url: `${API}/ingredientes` }).flush({ id: 'sal' });
    await estable();
    await poner(de('Cantidad', 'Sal'), '5');
    await cuenta({ costo: null, costoPorPorcion: null, precioSugerido: null });
    expect(texto()).toContain('falta el precio de Sal');

    await tocar('Guardar');
    const pedido = http.expectOne({ method: 'POST', url: `${API}/platos` });
    expect((pedido.request.body as DatosPlato).items.map((i) => i.ingredienteId)).toEqual([
      'papas',
      'sal',
    ]);
    pedido.flush(PLATO);
    await estable();
    http.expectOne(UNO).flush(PLATO);
    await estable();
    expect(TestBed.inject(Router).url).toBe('/menu/m');
  });

  it('duplica, y pide guardar antes si hay cambios', async () => {
    await abrir();
    await poner('#nombre', 'Otra');
    await tocar('Duplicar');
    expect(texto()).toContain(GUARDAR_ANTES);
    await tocar('Guardar cambios');
    http.expectOne({ method: 'PUT', url: UNO }).flush(PLATO);
    await estable();
    await tocar('Duplicar');
    http
      .expectOne({ method: 'POST', url: `${UNO}/duplicar` })
      .flush({ ...PLATO, id: 'c', nombre: 'Milanesa napolitana (copia)' });
    await estable();
    http
      .expectOne(`${API}/platos/c`)
      .flush({ ...PLATO, id: 'c', nombre: 'Milanesa napolitana (copia)' });
    await estable();
    expect(el.querySelector('h1')!.textContent).toBe('Milanesa napolitana (copia)');
    expect(boton('Duplicar').disabled).toBe(false);
  });

  it('no elimina un plato con ventas y explica por qué', async () => {
    await abrir();
    await tocar('Eliminar plato');
    await tocar('Eliminar');
    const mensaje =
      'No se puede eliminar porque tiene ventas registradas. Podés marcarlo como inactivo.';
    http
      .expectOne({ method: 'DELETE', url: UNO })
      .flush({ mensaje }, { status: 409, statusText: 'Conflict' });
    await estable();
    expect(el.querySelector('dialog [role=alert]')!.textContent).toBe(mensaje);
    expect(boton('Eliminar').disabled).toBe(true);
  });

  it('elimina y vuelve al Menú', async () => {
    await abrir();
    await tocar('Eliminar plato');
    await tocar('Eliminar');
    http.expectOne({ method: 'DELETE', url: UNO }).flush(null);
    await estable();
    expect(TestBed.inject(Router).url).toBe('/menu');
  });

  it('pregunta antes de salir con cambios sin guardar', async () => {
    await abrir();
    await poner('#nombre', 'Otra');
    // Con la navegación en espera la página no queda estable.
    const contestar = async (respuesta: string) => {
      const salida = TestBed.inject(Router).navigateByUrl('/menu');
      await vi.waitFor(() => {
        harness.fixture.detectChanges();
        expect(boton(respuesta)).toBeDefined();
      });
      boton(respuesta).click();
      return salida;
    };
    expect(await contestar('Seguir editando')).toBe(false);
    expect(campo('#nombre').value).toBe('Otra');
    expect(await contestar('Salir sin guardar')).toBe(true);
  });

  describe('foto', () => {
    const elegir = async (archivo: File) => {
      const caja = campo('input[type=file]') as HTMLInputElement;
      Object.defineProperty(caja, 'files', { value: [archivo], configurable: true });
      Object.defineProperty(caja, 'value', { value: '', writable: true });
      caja.dispatchEvent(new Event('change'));
      await new Promise((r) => setTimeout(r));
      await estable();
    };

    beforeEach(() => {
      vi.stubGlobal('createImageBitmap', async () => ({
        width: 2400,
        height: 1200,
        close: vi.fn(),
      }));
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
        fillRect: vi.fn(),
        drawImage: vi.fn(),
      } as never);
      vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (
        this: HTMLCanvasElement,
        listo,
      ) {
        listo(new Blob([`${this.width}x${this.height}`], { type: 'image/jpeg' }));
      });
      globalThis.URL.createObjectURL = () => 'blob:foto';
      globalThis.URL.revokeObjectURL = vi.fn();
    });
    afterEach(() => {
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    });

    it('se achica y se sube al guardar', async () => {
      await abrir();
      await elegir(new File(['x'], 'mila.png', { type: 'image/png' }));
      expect(el.querySelector<HTMLImageElement>('.foto img')!.src).toBe('blob:foto');
      await tocar('Guardar cambios');
      http.expectOne({ method: 'PUT', url: UNO }).flush(PLATO);
      const pedido = http.expectOne({ method: 'PUT', url: `${UNO}/foto` });
      const foto = (pedido.request.body as FormData).get('foto') as File;
      expect(await foto.text()).toBe('1200x600');
      pedido.flush({ foto: 'https://storage/m.jpg' });
      await estable();
      expect(el.querySelector<HTMLImageElement>('.foto img')!.src).toBe('https://storage/m.jpg');
    });

    it('rechaza lo que no es una foto', async () => {
      await abrir();
      await elegir(new File(['x'], 'a.pdf', { type: 'application/pdf' }));
      expect(texto()).toContain(FOTO_INVALIDA);
    });

    it('si no se puede subir, el plato queda guardado y avisa', async () => {
      await abrir({ foto: 'https://storage/m.jpg' });
      await tocar('Quitar foto');
      await tocar('Guardar cambios');
      http.expectOne({ method: 'PUT', url: UNO }).flush(PLATO);
      http
        .expectOne({ method: 'DELETE', url: `${UNO}/foto` })
        .flush(null, { status: 503, statusText: 'x' });
      await estable();
      expect(texto()).toContain('Cambios guardados.');
      expect(texto()).toContain(SIN_FOTO);
    });
  });

  it('avisa si el plato no existe', async () => {
    preparar('DUENO');
    harness = await RouterTestingHarness.create('/menu/m');
    el = harness.routeNativeElement!;
    http.expectOne(UNO).flush(null, { status: 404, statusText: 'Not Found' });
    await estable();
    expect(texto()).toContain(NO_EXISTE);
  });
});
