import { provideHttpClient } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { environment } from '../../environments/environment';
import { Plan, Rol, ServicioNegocios } from '../negocios/servicio-negocios';
import {
  ERROR_GENERAL,
  FALTA_NOMBRE,
  FALTA_UNIDAD,
  PRECIO_INVALIDO,
  STOCK_ACTUAL_INVALIDO,
  STOCK_INVALIDO,
} from './errores';
import { FALTA_CATEGORIA } from './formulario-insumo';
import { InsumosPage } from './insumos';
import { paginasVisibles } from './paginado';
import { Insumo, ResumenInsumos } from './servicio-insumos';

const URL = `${environment.apiUrl}/ingredientes`;
const QUESO: Insumo = {
  id: 'i1',
  nombre: 'Queso mozzarella',
  categoria: 'LACTEOS',
  unidad: 'KG',
  precio: 6330,
  actualizado: '2026-12-20T15:00:00Z',
  unidadFija: true,
  stockMinimo: 2.5,
  stockDeseado: 10,
  variacion: 12.5,
  evolucion: [5626, 6330],
};
const PEREJIL: Insumo = {
  id: 'i2',
  nombre: 'Perejil',
  categoria: 'OTROS',
  unidad: 'UNIDAD',
  precio: null,
  actualizado: null,
  unidadFija: false,
  stockMinimo: null,
  stockDeseado: null,
};
const RESUMEN: ResumenInsumos = {
  variaciones: {
    aumentaron: { cantidad: 1, porcentaje: 50 },
    disminuyeron: { cantidad: 0, porcentaje: 0 },
    sinCambios: { cantidad: 0, porcentaje: 0 },
    sinActualizar: { cantidad: 1, porcentaje: 50 },
    total: 2,
  },
  mayores: [{ id: 'i1', nombre: 'Queso mozzarella', categoria: 'LACTEOS', variacion: 12.5 }],
};
const VACIO = { status: 204, statusText: 'No Content' };

/** Insumos (CU-17, IN-1, IN-2). */
describe('InsumosPage', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<InsumosPage>;
  let el: HTMLElement;

  const lista = () => http.expectOne((r) => r.url === URL && r.method === 'GET');
  const estable = () => fixture.whenStable();

  async function responder(
    insumos: Insumo[],
    total = insumos.length,
    conStock = false,
  ): Promise<TestRequest> {
    const req = lista();
    req.flush({ insumos, total, conStock });
    await estable();
    return req;
  }

  async function abrir(
    rol: Rol = 'ENCARGADO',
    plan: Plan = 'AVANZADO',
    parametros = {},
  ): Promise<void> {
    localStorage.clear();
    // jsdom no implementa las ventanas modales.
    HTMLDialogElement.prototype.showModal = vi.fn();
    HTMLDialogElement.prototype.close = function () {
      this.dispatchEvent(new Event('close'));
    };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: convertToParamMap(parametros) } },
        },
      ],
    });
    TestBed.inject(ServicioNegocios).lista.set([
      { id: 'n1', nombre: 'Donato', rubro: 'BAR', cuit: null, moneda: 'ARS', plan, rol },
    ]);
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(InsumosPage);
    el = fixture.nativeElement as HTMLElement;
    document.body.append(el);
  }

  const resumenes = () => http.match(`${URL}/resumen`);
  const propias = () => http.match(`${URL}/categorias`);

  afterEach(() => {
    resumenes();
    propias();
    http?.verify();
    el?.remove();
  });

  const botones = (texto: string, dentro: ParentNode = el) =>
    [...dentro.querySelectorAll('button')].filter((b) => b.textContent?.trim() === texto);

  async function tocar(texto: string, dentro: ParentNode = el): Promise<void> {
    botones(texto, dentro)[0].click();
    await estable();
  }

  async function escribir(id: string, valor: string): Promise<void> {
    const campo = el.querySelector<HTMLInputElement | HTMLSelectElement>(`#${id}`)!;
    campo.value = valor;
    campo.dispatchEvent(new Event(campo.tagName === 'SELECT' ? 'change' : 'input'));
    await estable();
  }

  const ventana = () => el.querySelector('dialog');
  const avisos = () =>
    [...el.querySelectorAll('[role=alert]')].map((e) => e.textContent?.trim()).filter(Boolean);

  async function accion(nombre: string, cual: string): Promise<void> {
    el.querySelector<HTMLButtonElement>(`[aria-label="Acciones de ${nombre}"]`)!.click();
    await estable();
    await tocar(cual);
  }

  it('RD-1: desde el Dashboard se abre con los de stock bajo, solo en el plan avanzado', async () => {
    await abrir('ENCARGADO', 'AVANZADO', { stock: 'bajo' });
    expect((await responder([QUESO], 1, true)).request.params.get('bajo')).toBe('true');
    expect(botones('Stock bajo')[0].getAttribute('aria-pressed')).toBe('true');
  });

  it('lista con categoría, unidad, precio y fecha (IN-1)', async () => {
    await abrir();
    const req = await responder([QUESO, PEREJIL]);
    expect(req.request.params.get('tamano')).toBe('8');
    expect(req.request.params.get('pagina')).toBe('1');
    const filas = [...el.querySelectorAll('.renglones .renglon')].map((f) =>
      f.textContent?.replace(/\s+/g, ' ').trim(),
    );
    expect(filas[0]).toContain('Queso mozzarella');
    expect(filas[0]).toContain('Lácteos');
    expect(filas[0]).toContain('$ 6.330');
    expect(filas[0]).toContain('20/12/2026');
    expect(filas[1]).toContain('Sin precio');
    expect(el.textContent).toContain('Mostrando 1-2 de 2 insumos');
  });

  it('busca después de una pausa, filtra y vuelve a la primera página (IN-1)', async () => {
    vi.useFakeTimers({
      toFake: ['Date', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'],
    });
    try {
      await abrir();
      lista().flush({ insumos: [QUESO], total: 20 });
      fixture.componentInstance.irA(3);
      lista().flush({ insumos: [QUESO], total: 20 });

      fixture.componentInstance.escribir('lim');
      fixture.componentInstance.escribir(' limon ');
      vi.advanceTimersByTime(299);
      http.expectNone((r) => r.url === URL);
      vi.advanceTimersByTime(1);
      const buscado = lista();
      expect(buscado.request.params.get('buscar')).toBe('limon');
      expect(buscado.request.params.get('pagina')).toBe('1');
      buscado.flush({ insumos: [], total: 0 });

      fixture.componentInstance.filtrar('VERDURAS');
      const filtrado = lista();
      expect(filtrado.request.params.get('categoria')).toBe('VERDURAS');
      filtrado.flush({ insumos: [], total: 0 });
    } finally {
      vi.useRealTimers();
    }
    fixture.detectChanges();
    expect(el.textContent).toContain('No encontramos insumos con esa búsqueda.');
  });

  it('pagina, y si la página quedó vacía muestra la última', async () => {
    await abrir();
    await responder([QUESO], 17);
    el.querySelector<HTMLButtonElement>('[aria-label="Página 3"]')!.click();
    await estable();
    await responder([], 16);
    const req = await responder([PEREJIL], 16);
    expect(req.request.params.get('pagina')).toBe('2');
    expect(el.querySelector('[aria-current=page]')?.textContent?.trim()).toBe('2');
  });

  it('calcula los números del paginado', () => {
    expect(paginasVisibles(1, 0)).toEqual([]);
    expect(paginasVisibles(1, 2)).toEqual([1, 2]);
    expect(paginasVisibles(1, 16)).toEqual([1, 2, 3, null, 16]);
    expect(paginasVisibles(8, 16)).toEqual([1, null, 7, 8, 9, null, 16]);
    expect(paginasVisibles(16, 16)).toEqual([1, null, 14, 15, 16]);
  });

  it('sin insumos invita a cargar el primero, y si falla deja reintentar', async () => {
    await abrir();
    lista().error(new ProgressEvent('error'));
    await estable();
    await tocar('Reintentar');
    await responder([]);
    expect(el.textContent).toContain('Todavía no cargaste insumos.');
    await tocar('Nuevo insumo', el.querySelector('.vacio')!);
    expect(ventana()?.textContent).toContain('Nuevo insumo');
  });

  it('el Cocinero no ve precios ni acciones', async () => {
    await abrir('COCINERO', 'BASICO');
    await responder([{ id: 'i1', nombre: 'Queso', categoria: 'LACTEOS', unidad: 'KG' }]);
    expect(el.textContent).toContain('Queso');
    expect(el.textContent).not.toMatch(/precio|\$/i);
    expect(botones('Nuevo insumo')).toHaveLength(0);
    expect(el.querySelector('[aria-label^="Acciones"]')).toBeNull();
  });

  it('muestra el stock y filtra los que están bajos (IN-4)', async () => {
    await abrir();
    const con = (id: string, nombre: string, cantidad: number, bajo: boolean): Insumo => ({
      ...QUESO,
      id,
      nombre,
      stock: { cantidad, movido: '2026-12-20T15:00:00Z', bajo },
    });
    await responder([con('a', 'Queso', 7, true), con('b', 'Sal', -2, false), PEREJIL], 3, true);
    const celdas = () =>
      [...el.querySelectorAll('.stock')].map((c) => c.textContent?.replace(/\s+/g, ' ').trim());
    expect(celdas()).toEqual([
      '7 kg Stock bajo',
      '-2 kg Revisá el stock: quedó en negativo.',
      'Sin registrar',
    ]);
    await tocar('Stock bajo');
    const req = await responder([], 0, true);
    expect(req.request.params.get('bajo')).toBe('true');
    expect(el.textContent).toContain('Ningún insumo está debajo de su mínimo.');
    await tocar('Stock bajo');
    expect((await responder([PEREJIL], 1, true)).request.params.has('bajo')).toBe(false);
  });

  it('con plan básico y sin stock, no hay columna ni filtro (SG-8)', async () => {
    await abrir('DUENO', 'BASICO');
    await responder([QUESO]);
    expect(el.querySelector('.stock')).toBeNull();
    expect(botones('Stock bajo')).toHaveLength(0);
  });

  it('el Cocinero ve el stock sin precios (CP-11)', async () => {
    await abrir('COCINERO');
    const stock = { cantidad: 7, movido: '2026-12-20T15:00:00Z', bajo: false };
    const queso: Insumo = { id: 'i1', nombre: 'Queso', categoria: 'LACTEOS', unidad: 'KG', stock };
    await responder([queso], 1, true);
    expect(el.querySelector('.stock')?.textContent).toContain('7\u00a0kg');
    expect(el.textContent).not.toMatch(/precio|\$/i);
    // Solo puede ajustar el stock (IN-6).
    el.querySelector<HTMLButtonElement>('[aria-label="Acciones de Queso"]')!.click();
    await estable();
    expect([...el.querySelectorAll('.opciones button')].map((b) => b.textContent?.trim())).toEqual([
      'Registrar merma',
      'Hacer recuento',
    ]);
  });

  it('registra una merma desde la fila, avisa y actualiza la lista (IN-6)', async () => {
    await abrir();
    const stock = { cantidad: 7, movido: '2026-12-20T15:00:00Z', bajo: false };
    await responder([{ ...QUESO, stock }], 1, true);
    await accion('Queso mozzarella', 'Registrar merma');
    await escribir('cantidad', '2');
    await escribir('motivo', 'Rotura');
    await tocar('Guardar');
    http
      .expectOne({ url: `${environment.apiUrl}/ajustes`, method: 'POST' })
      .flush({ stock: 5, cambio: -2 });
    await responder([{ ...QUESO, stock: { ...stock, cantidad: 5 } }], 1, true);
    expect(ventana()).toBeNull();
    expect(el.querySelector('.hecho')?.textContent).toContain('Merma registrada');
    expect(el.querySelector('.stock')?.textContent).toContain('5\u00a0kg');
    await accion('Queso mozzarella', 'Hacer recuento');
    expect(el.querySelector('.hecho')).toBeNull();
    expect(ventana()?.textContent).toContain('¿Cuánto hay en realidad?');
  });

  it('con plan básico no ofrece mermas ni recuentos (SG-8)', async () => {
    await abrir('DUENO', 'BASICO');
    await responder([QUESO]);
    el.querySelector<HTMLButtonElement>('[aria-label="Acciones de Queso mozzarella"]')!.click();
    await estable();
    expect([...el.querySelectorAll('.opciones button')].map((b) => b.textContent?.trim())).toEqual([
      'Editar',
      'Eliminar',
    ]);
  });

  it('carga el stock inicial, y con movimientos ya no se escribe (IN-4)', async () => {
    await abrir();
    const stock = { cantidad: 7, movido: '2026-12-20T15:00:00Z', bajo: false };
    await responder([PEREJIL, { ...QUESO, stock }], 2, true);
    await accion('Queso mozzarella', 'Editar');
    expect(el.querySelector('#actual')).toBeNull();
    expect(ventana()?.textContent?.replace(/\s+/g, ' ')).toContain('Stock actual: 7 kg');
    await tocar('Cancelar');
    await accion('Perejil', 'Editar');
    await escribir('actual', '0');
    await tocar('Guardar');
    expect(avisos()).toEqual([STOCK_ACTUAL_INVALIDO]);
    await escribir('actual', '2,5');
    await tocar('Guardar');
    const put = http.expectOne({ url: `${URL}/i2`, method: 'PUT' });
    expect(put.request.body).toMatchObject({ stockActual: '2.5' });
    put.flush(null, VACIO);
    await responder([PEREJIL]);
  });

  it('crea un insumo con los números como texto exacto (IN-1)', async () => {
    await abrir();
    await responder([]);
    await tocar('Nuevo insumo');
    await tocar('Guardar');
    expect(avisos()).toEqual([FALTA_NOMBRE]);
    await escribir('nombre', ' Harina 000 ');
    await tocar('Guardar');
    expect(avisos()).toEqual([FALTA_UNIDAD]);
    await escribir('unidad', 'G');
    expect(ventana()?.textContent).toContain('Si lo comprás por kilo, elegí kg');
    await escribir('unidad', 'KG');
    await escribir('precio', '0');
    await tocar('Guardar');
    expect(avisos()).toEqual([PRECIO_INVALIDO]);
    await escribir('precio', '1.050,75');
    await escribir('minimo', '5');
    await escribir('deseado', '3');
    await tocar('Guardar');
    expect(avisos()).toEqual([STOCK_INVALIDO]);
    await escribir('deseado', '12,5');
    await tocar('Guardar');

    const alta = http.expectOne({ url: URL, method: 'POST' });
    expect(alta.request.body).toEqual({
      nombre: 'Harina 000',
      categoria: 'OTROS',
      unidad: 'KG',
      precio: '1050.75',
      stockMinimo: '5',
      stockDeseado: '12.5',
      stockActual: null,
    });
    alta.flush({ id: 'i9' });
    await estable();
    expect(ventana()).toBeNull();
    await responder([PEREJIL]);
  });

  it('crea una categoría propia y la ofrece en el filtro (IN-1)', async () => {
    await abrir();
    await responder([]);
    propias().forEach((r) => r.flush(['Frutos secos']));
    await estable();
    const opciones = () =>
      [...el.querySelectorAll('[aria-label="Categoría"] option')].map((o) => o.textContent?.trim());
    expect(opciones()).toContain('Especias y condimentos');
    expect(opciones().slice(-2)).toEqual(['Frutos secos', 'Otros']);

    await tocar('Nuevo insumo');
    propias().forEach((r) => r.flush(['Frutos secos']));
    await estable();
    expect(el.querySelector('#nueva-categoria')).toBeNull();
    await escribir('nombre', 'Servilletas');
    await escribir('unidad', 'UNIDAD');
    await escribir('categoria', '+');
    await tocar('Guardar');
    expect(avisos()).toEqual([FALTA_CATEGORIA]);
    await escribir('nueva-categoria', ' Descartables ');
    await tocar('Guardar');
    const alta = http.expectOne({ url: URL, method: 'POST' });
    expect(alta.request.body).toMatchObject({ categoria: 'Descartables' });
    alta.flush({ id: 'i9' });
    await responder([{ ...PEREJIL, categoria: 'Descartables' }]);
    propias().forEach((r) => r.flush(['Descartables', 'Frutos secos']));
    await estable();
    expect(el.querySelector('.renglones .etiqueta')?.textContent).toBe('Descartables');
    expect(opciones()).toContain('Descartables');
  });

  it('al editar conserva la categoría propia, y si dejó de existir saca el filtro', async () => {
    await abrir();
    const nuez = { ...PEREJIL, nombre: 'Nuez', categoria: 'Frutos secos' };
    await responder([nuez]);
    propias().forEach((r) => r.flush(['Frutos secos']));
    fixture.componentInstance.filtrar('Frutos secos');
    await responder([nuez]);
    await accion('Nuez', 'Editar');
    // Sin la lista de propias, la del insumo está igual.
    expect(el.querySelector<HTMLSelectElement>('#categoria')!.value).toBe('Frutos secos');
    propias().forEach((r) => r.error(new ProgressEvent('error')));
    await escribir('categoria', 'VERDURAS');
    await tocar('Guardar');
    http.expectOne({ url: `${URL}/i2`, method: 'PUT' }).flush(null, VACIO);
    lista().flush({ insumos: [], total: 0 });
    propias().forEach((r) => r.flush([]));
    const req = await responder([nuez]);
    expect(req.request.params.get('categoria')).toBe('');
  });

  it('muestra el nombre repetido en su casillero y deja corregirlo', async () => {
    await abrir('DUENO', 'BASICO');
    await responder([]);
    await tocar('Nuevo insumo');
    expect(el.querySelector('#minimo')).toBeNull();
    await escribir('nombre', 'limon');
    await escribir('unidad', 'KG');
    await tocar('Guardar');
    const alta = http.expectOne({ url: URL, method: 'POST' });
    expect(alta.request.body).toMatchObject({ precio: null, stockMinimo: null });
    alta.flush(
      { mensaje: 'Ya tenés un insumo con ese nombre.', detalles: ['nombre'] },
      { status: 409, statusText: 'x' },
    );
    await estable();
    expect(el.querySelector('#error-nombre')?.textContent).toBe(
      'Ya tenés un insumo con ese nombre.',
    );
    await tocar('Cancelar');
    expect(ventana()).toBeNull();
  });

  it('edita con la unidad fija y no deja borrar el precio (IN-1, IN-2)', async () => {
    await abrir();
    await responder([QUESO]);
    await accion(QUESO.nombre, 'Editar');
    expect(el.querySelector<HTMLSelectElement>('#unidad')!.disabled).toBe(true);
    expect(el.querySelector<HTMLInputElement>('#precio')!.value).toBe('6.330');
    expect(el.querySelector<HTMLInputElement>('#minimo')!.value).toBe('2,5');
    await escribir('precio', '');
    await tocar('Guardar');
    expect(avisos()).toEqual([PRECIO_INVALIDO]);
    await escribir('precio', '7.120,50');
    await tocar('Guardar');
    const req = http.expectOne({ url: `${URL}/i1`, method: 'PUT' });
    expect(req.request.body).toMatchObject({ unidad: 'KG', precio: '7120.50', stockMinimo: '2.5' });
    req.flush(null, VACIO);
    await responder([QUESO]);
  });

  it('elimina con confirmación, y si está en uso dice en qué platos', async () => {
    await abrir();
    await responder([QUESO, PEREJIL]);
    const mensaje = 'No se puede eliminar porque está en estos platos: Pizza.';
    await accion(QUESO.nombre, 'Eliminar');
    await tocar('Eliminar', ventana()!);
    http
      .expectOne({ url: `${URL}/i1`, method: 'DELETE' })
      .flush({ mensaje, detalles: ['Pizza'] }, { status: 409, statusText: 'x' });
    await estable();
    expect(avisos()).toEqual([mensaje]);
    await tocar('Cancelar');

    await accion(PEREJIL.nombre, 'Eliminar');
    await tocar('Eliminar', ventana()!);
    http.expectOne({ url: `${URL}/i2`, method: 'DELETE' }).flush(null, VACIO);
    await responder([QUESO]);
    expect(ventana()).toBeNull();
  });

  it('el menú de la fila se cierra al tocar afuera', async () => {
    await abrir();
    await responder([QUESO]);
    el.querySelector<HTMLButtonElement>('.puntos')!.click();
    await estable();
    expect(botones('Editar')).toHaveLength(1);
    el.querySelector('h1')!.click();
    await estable();
    expect(botones('Editar')).toHaveLength(0);
  });

  it('actualiza varios precios juntos, también los que oculta la búsqueda (IN-2)', async () => {
    await abrir();
    await responder([QUESO]);
    await tocar('Actualizar');
    const primera = lista();
    expect(primera.request.params.get('tamano')).toBe('200');
    primera.flush({ insumos: [QUESO], total: 201 });
    const segunda = lista();
    expect(segunda.request.params.get('pagina')).toBe('2');
    segunda.flush({ insumos: [PEREJIL], total: 201 });
    await estable();
    expect(botones('Guardar 0 precios')[0].disabled).toBe(true);

    await escribir('precio-i1', '7000');
    await escribir('precio-i2', 'x');
    const buscador = ventana()!.querySelector<HTMLInputElement>('[type=search]')!;
    buscador.value = 'QUESO';
    buscador.dispatchEvent(new Event('input'));
    await estable();
    expect(el.querySelector('#precio-i2')).toBeNull();
    await tocar('Guardar 2 precios');
    expect(avisos()).toEqual([PRECIO_INVALIDO]);

    await escribir('precio-i2', '320,5');
    await tocar('Guardar 2 precios');
    const falla = http.expectOne({ url: `${URL}/precios`, method: 'PUT' });
    falla.error(new ProgressEvent('error'));
    await estable();
    expect(avisos()).toEqual([ERROR_GENERAL]);
    await tocar('Guardar 2 precios');
    const req = http.expectOne({ url: `${URL}/precios`, method: 'PUT' });
    expect(req.request.body).toEqual([
      { id: 'i1', precio: '7000' },
      { id: 'i2', precio: '320.5' },
    ]);
    req.flush(null, VACIO);
    await responder([QUESO]);
    expect(ventana()).toBeNull();
  });

  it('muestra la variación, el resumen de 30 días y los mayores aumentos (IN-3)', async () => {
    await abrir();
    resumenes()[0].flush(RESUMEN);
    await responder([QUESO, PEREJIL]);
    const variaciones = [...el.querySelectorAll('.renglones .variacion')];
    expect(variaciones[0].textContent?.trim()).toBe('+12,5%');
    expect(variaciones[0].querySelector('path')).not.toBeNull();
    expect(variaciones[1].textContent?.trim()).toBe('—');
    expect(variaciones[1].querySelector('path')).toBeNull();

    const panel = el.querySelector('app-resumen-insumos')!;
    expect(panel.textContent?.replace(/\s+/g, ' ')).toContain('Aumentaron: 1 (50%)');
    expect(panel.textContent).toContain('+12,5%');
    // Solo se dibujan las partes con insumos, y juntas completan la vuelta.
    expect(panel.querySelectorAll('circle')).toHaveLength(2);
    expect(panel.querySelector('a')?.getAttribute('href')).toBe('/insumos/i1');
  });

  it('«Ver todos los aumentos» filtra la lista y se puede volver (IN-3)', async () => {
    await abrir();
    resumenes()[0].flush(RESUMEN);
    await responder([QUESO], 20);
    await tocar('Ver todos los aumentos');
    const aumentos = await responder([]);
    expect(aumentos.request.params.get('orden')).toBe('aumento');
    expect(el.textContent).toContain('Ningún insumo aumentó en los últimos 30 días.');
    await tocar('Ver todos los insumos');
    const todos = await responder([QUESO]);
    expect(todos.request.params.has('orden')).toBe(false);
  });

  it('sin aumentos lo dice, y si el resumen falla la lista sirve igual', async () => {
    await abrir();
    resumenes()[0].error(new ProgressEvent('error'));
    await responder([QUESO]);
    expect(el.querySelector('app-resumen-insumos')).toBeNull();
    fixture.componentInstance.actualizar();
    resumenes()[0].flush({ ...RESUMEN, mayores: [] });
    await responder([QUESO]);
    expect(el.querySelector('app-resumen-insumos')?.textContent).toContain(
      'Ningún insumo aumentó en los últimos 30 días.',
    );
  });

  it('el Cocinero no pide el resumen', async () => {
    await abrir('COCINERO');
    await responder([{ id: 'i1', nombre: 'Queso', categoria: 'LACTEOS', unidad: 'KG' }]);
    expect(resumenes()).toHaveLength(0);
    expect(el.querySelector('.renglones a')).toBeNull();
  });
});
