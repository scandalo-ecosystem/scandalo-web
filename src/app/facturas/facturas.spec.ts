import { HttpEventType, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { environment } from '../../environments/environment';
import { interceptorAlertas } from '../alertas/interceptor-alertas';
import { Rol, ServicioNegocios } from '../negocios/servicio-negocios';
import { ARCHIVO_INVALIDO, DEMASIADOS, NO_SE_SUBIO, UNA_CARTA } from './carga';
import { ESPERA_MS, FacturasPage } from './facturas';
import { AL_REVES } from './filtros';
import { Comprobante, GastoDelMes, PaginaComprobantes } from './servicio-comprobantes';

const URL_API = `${environment.apiUrl}/comprobantes`;
const SIN_LEER: Comprobante = {
  id: 'c1',
  tipo: 'REMITO',
  numero: null,
  proveedor: null,
  cuit: null,
  rubro: null,
  fecha: null,
  total: null,
  estado: 'EN_PROCESO',
  motivo: null,
  origen: 'IMAGEN',
  cargado: '2026-12-22T15:30:00Z',
};
const LEIDA: Comprobante = {
  ...SIN_LEER,
  id: 'c2',
  tipo: 'FACTURA',
  numero: 'MM-002154',
  proveedor: 'Mayorista Central',
  cuit: '30-44556677-4',
  rubro: 'Almacén',
  fecha: '2026-12-10',
  total: 32150,
  estado: 'POR_REVISAR',
  origen: 'PDF',
};
const GASTO: GastoDelMes = {
  total: 1250,
  otrosConceptos: 250,
  porcentajeOtrosConceptos: 20,
  partes: [
    { categoria: 'DESPENSA', monto: 600, porcentaje: 48 },
    { categoria: 'LACTEOS', monto: 400, porcentaje: 32 },
  ],
};
const PAGINA: PaginaComprobantes = { comprobantes: [SIN_LEER, LEIDA], encontrados: 2 };

function archivo(nombre: string, bytes = 100): File {
  const f = new File(['x'], nombre);
  Object.defineProperty(f, 'size', { value: bytes });
  return f;
}
const fotos = (n: number) => Array.from({ length: n }, (_, i) => archivo(`f${i}.jpg`));

/** Facturas (CU-08, ID-1, ID-5, CP-03). */
describe('FacturasPage', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let el: HTMLElement;

  const estable = () => harness.fixture.whenStable();
  const texto = () => el.textContent?.replace(/\s+/g, ' ') ?? '';
  const lista = (p: PaginaComprobantes = PAGINA) => {
    const r = http.expectOne((q) => q.url === URL_API && q.method === 'GET');
    r.flush(p);
    return r.request.params;
  };
  const boton = (nombre: string) =>
    [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === nombre)!;
  const tocar = async (nombre: string) => {
    boton(nombre).click();
    await estable();
  };
  const elegir = async (...archivos: File[]) => {
    const i = el.querySelector<HTMLInputElement>('input[multiple]')!;
    Object.defineProperty(i, 'files', { value: archivos, configurable: true });
    i.dispatchEvent(new Event('change'));
    await estable();
  };
  const elegidos = () => el.querySelectorAll('.elegidos li').length;
  const subida = () => http.expectOne((q) => q.url === URL_API && q.method === 'POST');

  const abrir = async (rol: Rol = 'ENCARGADO') => {
    localStorage.clear();
    URL.createObjectURL = vi.fn(() => 'blob:vista');
    URL.revokeObjectURL = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([interceptorAlertas])),
        provideHttpClientTesting(),
        provideRouter([{ path: '', component: FacturasPage }]),
      ],
    });
    TestBed.inject(ServicioNegocios).lista.set([
      { id: 'n1', nombre: 'Donato', rubro: 'BAR', cuit: null, moneda: 'ARS', plan: 'BASICO', rol },
    ]);
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create('/');
    el = harness.routeNativeElement!;
    http
      .expectOne(`${environment.apiUrl}/proveedores/activos`)
      .flush([{ id: 'p1', razonSocial: 'Mayorista Central' }]);
    http.expectOne(`${URL_API}/gasto`).flush(GASTO);
  };

  beforeEach(() => abrir());

  /** Responde lo que se haya pedido del contador de alertas y dice cuántas veces fue. */
  const contador = () => {
    const pedidos = http.match(`${environment.apiUrl}/alertas/sin-leer`);
    pedidos.filter((r) => !r.cancelled).forEach((r) => r.flush({ cantidad: 1 }));
    return pedidos.length;
  };

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('ID-5: muestra cada comprobante con los nombres del Manual', async () => {
    lista();
    await estable();
    expect(texto()).toContain('Remito sin número');
    expect(texto()).toContain('Subido el');
    expect(texto()).toContain('Factura MM-002154');
    expect(texto()).toContain('CUIT: 30-44556677-4');
    expect(texto()).toMatch(/\$\s?32\.150/);
    const etiquetas = [...el.querySelectorAll('.etiqueta')].map((e) => e.textContent?.trim());
    expect(etiquetas).toEqual(['En proceso', 'Por revisar']);
  });

  it('ID-5: gasto del mes por categoría, con nombre, monto y porcentaje', async () => {
    lista();
    await estable();
    const panel = el.querySelector('app-gasto')!;
    const renglones = [...panel.querySelectorAll('li')].map((l) => l.textContent?.trim());
    expect(renglones[0]).toMatch(/Almacén: \$\s?600 \(48%\)/);
    expect(renglones[1]).toMatch(/Lácteos: \$\s?400 \(32%\)/);
    expect(renglones[2]).toMatch(/IVA y otros conceptos: \$\s?250 \(20%\)/);
    expect(panel.querySelectorAll('circle')).toHaveLength(3);
    expect(panel.textContent).toMatch(/Total facturado:\s+\$\s?1\.250/);
  });

  it('ID-5: filtra por fecha y proveedor, y avisa si las fechas están al revés', async () => {
    const poner = async (id: string, valor: string) => {
      const campo = el.querySelector<HTMLInputElement | HTMLSelectElement>(`#filtro-${id}`)!;
      campo.value = valor;
      campo.dispatchEvent(new Event(id === 'proveedor' ? 'change' : 'input'));
      await estable();
    };
    expect(lista().has('desde')).toBe(false);
    await estable();
    await tocar('Filtros');
    http.expectOne(`${URL_API}/proveedores`).flush([{ id: 'p9', razonSocial: 'Viejo' }]);
    await estable();
    await poner('desde', '0202-01-10');
    http.expectNone((q) => q.url === URL_API);
    await poner('desde', '2026-01-10');
    expect(lista().get('desde')).toBe('2026-01-10');
    await poner('hasta', '2026-01-01');
    expect(texto()).toContain(AL_REVES);
    http.expectNone((q) => q.url === URL_API);
    await poner('hasta', '2026-01-31');
    expect(texto()).not.toContain(AL_REVES);
    lista();
    await poner('proveedor', 'p9');
    const p = lista({ comprobantes: [], encontrados: 0 });
    expect([p.get('desde'), p.get('hasta'), p.get('proveedorId')]).toEqual([
      '2026-01-10',
      '2026-01-31',
      'p9',
    ]);
    await estable();
    expect(boton('Filtros (3)')).toBeTruthy();
    expect(texto()).toContain('No encontramos comprobantes con esa búsqueda.');
    await tocar('Quitar filtros');
    expect(lista().has('proveedorId')).toBe(false);
  });

  it('ID-5: el ojo de un confirmado o anulado abre su detalle', async () => {
    lista({ comprobantes: [{ ...LEIDA, estado: 'CONFIRMADO' }], encontrados: 1 });
    await estable();
    const ojo = el.querySelector('[aria-label="Ver detalle de Factura MM-002154"]')!;
    expect(ojo.getAttribute('href')).toBe('/facturas/c2');
    expect(el.querySelector('[title="Ver original"]')).toBeNull();
  });

  it('ID-5: pestañas, buscador, vacío y reintento', async () => {
    lista({ comprobantes: [], encontrados: 0 });
    await estable();
    expect(texto()).toContain('Todavía no cargaste comprobantes.');
    await tocar('Con error');
    expect(lista({ comprobantes: [], encontrados: 0 }).get('estado')).toBe('CON_ERROR');
    await estable();
    expect(texto()).toContain('No encontramos comprobantes con esa búsqueda.');

    await tocar('Todos');
    http.expectOne((q) => q.url === URL_API).flush('', { status: 500, statusText: 'x' });
    await estable();
    await tocar('Reintentar');
    lista();
    await estable();
    expect(texto()).toContain('Factura MM-002154');
  });

  it('CP-04.3 e ID-2.1: dice por qué falló y permite descartarlo', async () => {
    const abrir = vi.fn();
    HTMLDialogElement.prototype.showModal = abrir;
    HTMLDialogElement.prototype.close = function () {
      this.dispatchEvent(new Event('close'));
    };
    const motivo = 'No parece una factura ni un remito';
    const mala: Comprobante = { ...SIN_LEER, id: 'c3', estado: 'CON_ERROR', motivo };
    lista({ comprobantes: [SIN_LEER, mala], encontrados: 2 });
    await estable();
    expect(texto()).toContain(motivo);
    // El que se está leyendo no se puede descartar.
    const descartar = el.querySelectorAll<HTMLButtonElement>('[aria-label^="Descartar"]');
    expect(descartar.length).toBe(1);

    descartar[0].click();
    await estable();
    expect(abrir).toHaveBeenCalled();
    expect(texto()).toContain('¿Descartar «Remito sin número»?');
    await tocar('Descartar');
    const pedido = () => http.expectOne({ method: 'DELETE', url: `${URL_API}/c3` });
    const mensaje = 'Solo podés descartar un comprobante por revisar o con error.';
    pedido().flush({ mensaje, detalles: [] }, { status: 409, statusText: 'x' });
    await estable();
    expect(texto()).toContain(mensaje);

    await tocar('Descartar');
    pedido().flush(null);
    await estable();
    lista({ comprobantes: [SIN_LEER], encontrados: 1 });
    await estable();
    expect(el.querySelector('dialog')).toBeNull();
    expect(texto()).not.toContain(motivo);
    // Se fue también su alerta.
    expect(contador()).toBe(1);
  });

  it('CP-03.2 y CP-03.3: lo que no sirve no se agrega y dice cuál es', async () => {
    lista();
    await elegir(archivo('ok.pdf'), archivo('remito.docx'), archivo('grande.jpg', 10.1 * 1048576));
    expect(texto()).toContain(ARCHIVO_INVALIDO);
    expect(texto()).toContain('Revisá: remito.docx, grande.jpg');
    expect(elegidos()).toBe(1);
    await elegir(archivo('justo.JPEG', 10 * 1048576));
    expect(texto()).not.toContain(ARCHIVO_INVALIDO);
    expect(elegidos()).toBe(2);
  });

  it('CP-03.4 y CP-03.5: entran diez archivos y no once', async () => {
    lista();
    await elegir(...fotos(11));
    expect(texto()).toContain(DEMASIADOS);
    expect(elegidos()).toBe(0);
    await elegir(...fotos(10));
    await elegir(archivo('otra.jpg'));
    expect(texto()).toContain(DEMASIADOS);
    expect(elegidos()).toBe(10);
  });

  it('ID-1: revisa antes de subir, muestra el avance y refresca la lista', async () => {
    lista();
    await elegir(archivo('a.jpg'), archivo('b.pdf'));
    http.expectNone((q) => q.method === 'POST');
    el.querySelector<HTMLButtonElement>('[aria-label="Quitar b.pdf"]')!.click();
    el.querySelectorAll<HTMLInputElement>('input[type=radio]')[1].click();
    const s = el.querySelector<HTMLSelectElement>('.proveedor select')!;
    s.value = 'p1';
    s.dispatchEvent(new Event('change'));
    await estable();
    await tocar('Subir');
    const r = subida();
    const datos = r.request.body as FormData;
    expect(datos.get('tipo')).toBe('REMITO');
    expect(datos.get('proveedorId')).toBe('p1');
    expect(datos.getAll('archivos').map((f) => (f as File).name)).toEqual(['a.jpg']);

    r.event({ type: HttpEventType.UploadProgress, loaded: 40, total: 100 });
    await estable();
    expect(texto()).toContain('40%');
    expect(boton('Subiendo…').disabled).toBe(true);

    r.flush({ ids: ['c3'] }, { status: 202, statusText: 'Accepted' });
    await estable();
    lista();
    await estable();
    expect(texto()).toContain('Subimos tu comprobante. Podés seguir usando la aplicación.');
    expect(elegidos()).toBe(0);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:vista');
  });

  it('ID-1: sin conexión los archivos siguen elegidos para reintentar', async () => {
    lista();
    await elegir(archivo('a.jpg'), archivo('b.pdf'));
    await tocar('Subir');
    subida().error(new ProgressEvent('error'));
    await estable();
    expect(texto()).toContain(NO_SE_SUBIO);
    expect(elegidos()).toBe(2);

    await tocar('Subir');
    subida().flush(
      { mensaje: ARCHIVO_INVALIDO, detalles: ['b.pdf'] },
      { status: 400, statusText: 'Bad Request' },
    );
    await estable();
    expect(el.querySelector('.malo')?.textContent).toContain('b.pdf');
  });

  it('ID-5: vuelve a mirar mientras haya algo en proceso', async () => {
    vi.useFakeTimers();
    const pagina = TestBed.runInInjectionContext(() => new FacturasPage());
    http.match((q) => q.url === URL_API).forEach((r) => r.flush(PAGINA));
    vi.advanceTimersByTime(ESPERA_MS);
    lista({ comprobantes: [{ ...SIN_LEER, estado: 'POR_REVISAR' }], encontrados: 1 });
    expect(pagina.datos()?.comprobantes[0].estado).toBe('POR_REVISAR');
    // AN-1: el contador de alertas se entera.
    expect(contador()).toBeGreaterThan(0);
    vi.advanceTimersByTime(ESPERA_MS * 3);
    http.expectNone((q) => q.url === URL_API);
  });

  it('ID-5: «Ver original» abre el enlace o avisa', async () => {
    lista();
    await estable();
    const pestana = { opener: {}, location: { href: '' }, close: vi.fn() };
    vi.spyOn(window, 'open').mockReturnValue(pestana as unknown as Window);
    const ojo = el.querySelector<HTMLButtonElement>(
      '[aria-label="Ver original de Factura MM-002154"]',
    )!;
    ojo.click();
    http.expectOne(`${URL_API}/c2/archivo`).flush({ url: 'https://storage/x' });
    expect(pestana.location.href).toBe('https://storage/x');
    expect(pestana.opener).toBeNull();

    ojo.click();
    http
      .expectOne(`${URL_API}/c2/archivo`)
      .flush({ mensaje: 'No pudimos abrir el archivo.' }, { status: 503, statusText: 'x' });
    await estable();
    expect(pestana.close).toHaveBeenCalled();
    expect(texto()).toContain('No pudimos abrir el archivo.');
  });

  it('PC-6: el Encargado no puede elegir «Menú»', () => {
    lista();
    expect(el.querySelectorAll('input[type=radio]').length).toBe(2);
  });

  describe('Dueño', () => {
    beforeEach(async () => {
      lista();
      TestBed.resetTestingModule();
      await abrir('DUENO');
      lista();
    });

    const elegirMenu = async () => {
      el.querySelectorAll<HTMLInputElement>('input[type=radio]')[2].click();
      await estable();
    };
    const carta = () => http.expectOne(`${environment.apiUrl}/cartas/importar`);

    it('PC-6: con «Menú» sube la carta, de a un archivo', async () => {
      await elegir(...fotos(2));
      await elegirMenu();
      await tocar('Subir');
      expect(texto()).toContain(UNA_CARTA);
      el.querySelector<HTMLButtonElement>('[aria-label="Quitar f0.jpg"]')!.click();
      await estable();
      await tocar('Subir');
      const r = carta();
      expect(((r.request.body as FormData).get('archivo') as File).name).toBe('f1.jpg');
      r.flush({ id: 'c' }, { status: 202, statusText: 'Accepted' });
      await estable();
      lista();
      expect(texto()).toContain('Te avisamos en Menú cuando esté para revisar.');
      expect(el.querySelector('a[href="/menu/importar"]')).not.toBeNull();
    });

    it('PC-6: con otra carta en curso ofrece ir a ella', async () => {
      await elegir(...fotos(1));
      await elegirMenu();
      await tocar('Subir');
      const mensaje = 'Ya tenés una carta en curso. Confirmala o descartala antes de subir otra.';
      carta().flush({ mensaje, detalles: [] }, { status: 409, statusText: 'Conflict' });
      await estable();
      expect(texto()).toContain(mensaje);
      expect(el.querySelector('a[href="/menu/importar"]')).not.toBeNull();
    });
  });
});
