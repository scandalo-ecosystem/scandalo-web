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
import {
  Calculo,
  Costos,
  DatosCalculo,
  DatosPlato,
  ItemCosteado,
  Margen,
  Plato,
} from './servicio-platos';
import { GUARDAR_RECETA_ANTES, PRECIO_INVALIDO } from './simulador';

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
  precioCarta: null,
  precioDesde: null,
  margen: null,
  variacion: null,
};
const HOY: Margen = { real: 69.44, foodCost: 30.56, nivel: 'EN_RANGO' };
const CON_PRECIO: Partial<Plato> = {
  precioCarta: 12500,
  precioDesde: '2026-12-22T01:30:00Z',
  margen: HOY,
};

@Component({ template: 'lista' })
class Lista {}

/** Escandallo de un plato (Figma 10, CU-21, CU-23, PC-1, PC-2, PC-3, PC-5, CP-07, CP-08). */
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
  const cuenta = async (costos: Partial<Calculo> = {}): Promise<DatosCalculo> => {
    await new Promise((r) => setTimeout(r, 310));
    const pedido = http.expectOne(`${API}/platos/calculo`);
    pedido.flush({ ...COSTOS, margen: null, simulado: null, diferencia: null, ...costos });
    await estable();
    return pedido.request.body as DatosCalculo;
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

  const tarjetaCosto = () =>
    el.querySelector('[aria-labelledby="t-costo"]')!.textContent!.replace(/\s+/g, ' ');

  it('PC-4: muestra cuánto varió el costo en 30 días mientras sea el guardado', async () => {
    await abrir({ variacion: 4.7 });
    expect(tarjetaCosto()).toContain('+4,7% vs. hace 30 días');
    expect(el.querySelector('app-variacion.sube')).not.toBeNull();

    await poner(de('Cantidad', 'Papas'), '0,5');
    await cuenta({ costoPorPorcion: 2966 });
    expect(tarjetaCosto()).not.toContain('30 días');
  });

  it('PC-4: baja en verde, sin cambios lo dice y sin costo no compara', async () => {
    await abrir({ variacion: -5 });
    expect(tarjetaCosto()).toContain('-5,0% vs. hace 30 días');
    expect(el.querySelector('app-variacion.baja')).not.toBeNull();
    TestBed.resetTestingModule();
    await abrir({ variacion: 0 });
    expect(tarjetaCosto()).toContain('Sin cambios en 30 días');
    TestBed.resetTestingModule();
    await abrir({ variacion: null });
    expect(tarjetaCosto()).not.toContain('30 días');
  });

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
    http.expectOne(`${API}/ingredientes/categorias`).flush([]);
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

  describe('precio de carta (CU-23)', () => {
    const NUEVO = '#precio-nuevo';

    it('CP-08.3: muestra el precio, cuándo cambió y el margen contra el objetivo', async () => {
      await abrir(CON_PRECIO);
      expect(texto()).toMatch(/Precio de carta\s?\$ ?12\.500\s?Actualizado 21\/12\/2026/);
      expect(texto()).toMatch(/Margen real\s?69,4%\s?Objetivo 65%: en rango/);
      expect(el.querySelector('app-margen .EN_RANGO')).not.toBeNull();
    });

    it('CP-08.4: simula otro precio sin guardarlo', async () => {
      await abrir(CON_PRECIO);
      await poner(NUEVO, '13.500');
      const pedido = await cuenta({
        margen: HOY,
        simulado: { real: 71.7, foodCost: 28.3, nivel: 'EN_RANGO' },
        diferencia: 2.26,
      });
      expect(pedido.precioCarta).toBe(12500);
      expect(pedido.precioNuevo).toBe('13500');
      expect(texto()).toMatch(/Margen con el nuevo precio\s?71,7%\s?\+2,3 pts/);
      expect(texto()).toMatch(/Food cost\s?28,3%\s?\(hoy 30,6%\)/);
      expect(texto()).toMatch(/Precio de carta\s?\$ ?12\.500/);
      expect(await TestBed.inject(Router).navigate(['/menu'])).toBe(true);
    });

    it('RD-1: abierto desde una recomendación, ya simula ese precio', async () => {
      history.replaceState({ precioNuevo: 6637.14 }, '');
      await abrir(CON_PRECIO);
      history.replaceState(null, '');
      expect(campo(NUEVO).value).toBe('6.637,14');
      expect((await cuenta()).precioNuevo).toBe('6637.14');
      expect(texto()).toMatch(/Precio de carta\s?\$ ?12\.500/);
      expect(await TestBed.inject(Router).navigate(['/menu'])).toBe(true);
    });

    it('adopta el sugerido y lo aplica', async () => {
      await abrir();
      expect(texto()).toMatch(/Precio de carta\s?Sin precio/);
      expect(texto()).toContain('Falta el precio de carta');
      await tocar('Usar el sugerido');
      expect(campo(NUEVO).value).toBe('6.637,14');
      await cuenta({ simulado: { real: 65, foodCost: 35, nivel: 'EN_RANGO' } });
      expect(texto()).not.toContain('pts');
      await tocar('Aplicar precio de carta');
      const pedido = http.expectOne({ method: 'PUT', url: `${UNO}/precio-carta` });
      expect(pedido.request.body).toEqual({ precio: '6637.14' });
      pedido.flush({ ...PLATO, precioCarta: 6637.14, precioDesde: '2026-12-22T15:00:00Z' });
      await cuenta({ margen: { real: 65, foodCost: 35, nivel: 'EN_RANGO' } });
      expect(texto()).toContain('Precio de carta actualizado.');
      expect(texto()).toMatch(/Precio de carta\s?\$ ?6\.637,14\s?Actualizado 22\/12\/2026/);
      expect(texto()).toMatch(/Margen real\s?65,0%/);
      expect(campo(NUEVO).value).toBe('');
    });

    it('marca un precio inválido y no lo aplica', async () => {
      await abrir(CON_PRECIO);
      await tocar('Aplicar precio de carta');
      expect(marcado(NUEVO)).toBe(true);
      for (const malo of ['0', '-5', 'mil', '12.50.0']) {
        await poner(NUEVO, malo);
        expect(texto()).toContain(PRECIO_INVALIDO);
        await tocar('Aplicar precio de carta');
      }
    });

    it('con la receta cambiada pide guardar antes', async () => {
      await abrir(CON_PRECIO);
      await poner(de('Cantidad', 'Papas'), '1');
      await poner(NUEVO, '13500');
      await cuenta();
      await tocar('Aplicar precio de carta');
      expect(texto()).toContain(GUARDAR_RECETA_ANTES);
    });

    it('guardar el plato no manda el precio y sigue simulando', async () => {
      await abrir(CON_PRECIO);
      await poner(NUEVO, '13500');
      await cuenta();
      await tocar('Guardar cambios');
      const pedido = http.expectOne({ method: 'PUT', url: UNO });
      expect(Object.keys(pedido.request.body as object)).not.toContain('precioCarta');
      pedido.flush({ ...PLATO, ...CON_PRECIO });
      expect((await cuenta()).precioNuevo).toBe('13500');
    });

    it('si no se puede aplicar, avisa y conserva lo escrito', async () => {
      await abrir(CON_PRECIO);
      await poner(NUEVO, '13500');
      await cuenta();
      await tocar('Aplicar precio de carta');
      http
        .expectOne(`${UNO}/precio-carta`)
        .flush({ mensaje: 'No existe.' }, { status: 404, statusText: 'x' });
      await estable();
      expect(texto()).toContain('Este plato ya no existe.');
      expect(campo(NUEVO).value).toBe('13500');
    });

    it('sin costo se puede poner precio y aclara cuándo se ve el margen', async () => {
      await abrir({ ...CON_PRECIO, margen: null });
      expect(texto()).toContain('Falta el costo del plato');
      await poner(NUEVO, '900');
      await cuenta({ costo: null, costoPorPorcion: null, precioSugerido: null });
      expect(texto()).toContain('Vas a ver el margen cuando el plato tenga su costo completo.');
      expect(boton('Usar el sugerido')).toBeUndefined();
    });

    it('el Encargado ve el precio y el margen, sin simulador', async () => {
      await abrir({ ...CON_PRECIO, margen: { ...HOY, real: 50, nivel: 'CRITICO' } }, 'ENCARGADO');
      expect(texto()).toMatch(/Margen real\s?50,0%\s?Objetivo 65%: muy por debajo/);
      expect(texto()).not.toContain('Simular precio');
    });

    it('un plato nuevo todavía no tiene precio', async () => {
      await nuevo();
      expect(texto()).not.toContain('Simular precio');
      expect(texto()).not.toContain('Margen real 6');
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
