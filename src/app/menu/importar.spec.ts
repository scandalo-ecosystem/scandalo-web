import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { environment } from '../../environments/environment';
import { ServicioNegocios } from '../negocios/servicio-negocios';
import { ImportarPage } from './importar';
import { CartaEnCurso, ESPERA_MS } from './servicio-cartas';

const URL_API = `${environment.apiUrl}/cartas`;
const LEYENDO: CartaEnCurso = {
  id: 'c1',
  estado: 'LEYENDO',
  motivo: null,
  cargada: '2026-12-22T15:00:00Z',
  platos: [],
};
const LEIDA: CartaEnCurso = {
  ...LEYENDO,
  estado: 'POR_REVISAR',
  platos: [
    {
      nombre: 'Milanesa napolitana',
      categoria: 'PRINCIPALES',
      precio: 14500,
      dudoso: false,
      existente: true,
    },
    {
      nombre: 'Flan casero',
      categoria: 'POSTRES',
      precio: 4500.5,
      dudoso: false,
      existente: false,
    },
    {
      nombre: 'Pesca del día',
      categoria: 'PRINCIPALES',
      precio: null,
      dudoso: true,
      existente: false,
    },
  ],
};

/** Importar la carta (CU-24, PC-6). */
describe('ImportarPage', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<ImportarPage>;
  let el: HTMLElement;

  const texto = () => el.textContent?.replace(/\s+/g, ' ') ?? '';
  const boton = (nombre: string) =>
    [...el.querySelectorAll('button')].find((b) =>
      (b.getAttribute('aria-label') ?? b.textContent)?.trim().startsWith(nombre),
    )!;
  const tocar = async (nombre: string) => {
    boton(nombre).click();
    await fixture.whenStable();
  };
  const actual = async (c: CartaEnCurso | null) => {
    const r = http.expectOne(`${URL_API}/actual`);
    if (c) r.flush(c);
    else r.flush(null, { status: 204, statusText: 'No Content' });
    await fixture.whenStable();
  };
  const casilleros = (campo: string) => [
    ...el.querySelectorAll<HTMLInputElement>(`.platos .${campo} input`),
  ];
  const escribir = async (campo: string, i: number, valor: string) => {
    const c = casilleros(campo)[i];
    c.value = valor;
    c.dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };
  const confirmacion = () => http.expectOne(`${URL_API}/c1/confirmar`);

  beforeEach(() => {
    localStorage.clear();
    URL.createObjectURL = vi.fn(() => 'blob:vista');
    URL.revokeObjectURL = vi.fn();
    HTMLDialogElement.prototype.showModal = vi.fn();
    HTMLDialogElement.prototype.close = function () {
      this.dispatchEvent(new Event('close'));
    };
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    TestBed.inject(ServicioNegocios).lista.set([
      {
        id: 'n1',
        nombre: 'Donato',
        rubro: 'BAR',
        cuit: null,
        moneda: 'ARS',
        plan: 'BASICO',
        rol: 'DUENO',
      },
    ]);
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ImportarPage);
    el = fixture.nativeElement as HTMLElement;
    document.body.append(el);
    fixture.detectChanges();
  });

  afterEach(() => {
    http.verify();
    el.remove();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('PC-6: sube un solo archivo y pasa a la lectura', async () => {
    await actual(null);
    http.expectOne(`${environment.apiUrl}/proveedores/activos`).flush([]);
    expect(texto()).not.toContain('Factura');
    const i = el.querySelectorAll<HTMLInputElement>('input[type=file]')[1];
    const elegir = async (...nombres: string[]) => {
      const files = nombres.map((n) => new File(['x'], n));
      Object.defineProperty(i, 'files', { value: files, configurable: true });
      i.dispatchEvent(new Event('change'));
      await fixture.whenStable();
    };
    await elegir('a.jpg', 'b.jpg');
    expect(texto()).toContain('Subí la carta en un solo archivo.');
    await elegir('a.jpg');
    await elegir('carta.pdf');
    expect(el.querySelectorAll('.elegidos li').length).toBe(1);
    await tocar('Subir');
    const r = http.expectOne(`${URL_API}/importar`);
    expect(((r.request.body as FormData).get('archivo') as File).name).toBe('carta.pdf');
    r.flush({ id: 'c1' }, { status: 202, statusText: 'Accepted' });
    await actual(LEYENDO);
    expect(texto()).toContain('Estamos leyendo tu carta');
  });

  it('PC-6: pregunta cada tanto hasta que termina la lectura, aunque se corte la conexión', async () => {
    vi.useFakeTimers();
    const responder = (c: CartaEnCurso | null) => {
      const r = http.expectOne(`${URL_API}/actual`);
      if (c) r.flush(c);
      else r.error(new ProgressEvent('error'));
    };
    responder(LEYENDO);
    vi.advanceTimersByTime(ESPERA_MS);
    responder(null);
    vi.advanceTimersByTime(ESPERA_MS);
    responder(LEIDA);
    vi.advanceTimersByTime(ESPERA_MS * 3);
    http.expectNone(`${URL_API}/actual`);
    expect(fixture.componentInstance.renglones().length).toBe(3);
  });

  it('PC-6: muestra lo leído, lo dudoso y lo que ya está en la carta', async () => {
    await actual(LEIDA);
    expect(casilleros('nombre').map((c) => c.value)).toEqual([
      'Milanesa napolitana',
      'Flan casero',
      'Pesca del día',
    ]);
    expect(casilleros('precio').map((c) => c.value)).toEqual(['14.500', '4.500,5', '']);
    expect(casilleros('precio')[0].disabled).toBe(true);
    expect([...el.querySelectorAll('.nota')].map((n) => n.textContent?.trim())).toEqual([
      'Ya lo tenés',
      '',
      'Revisar',
    ]);
    expect(texto()).toContain('Hay 1 plato marcado');
    expect(boton('Crear 2 platos').disabled).toBe(false);
  });

  it('PC-6: corrige, quita, agrega y crea', async () => {
    await actual(LEIDA);
    await tocar('Quitar Pesca del día');
    await escribir('precio', 1, '4.800,50');
    await tocar('Agregar plato');
    await escribir('nombre', 2, ' Café ');
    // Corregido el nombre, deja de ser el que ya tenía.
    await escribir('nombre', 0, 'Milanesa a caballo');
    await tocar('Crear 3 platos');
    const r = confirmacion();
    expect(r.request.body).toEqual({
      platos: [
        { nombre: 'Milanesa a caballo', categoria: 'PRINCIPALES', precio: '14500' },
        { nombre: 'Flan casero', categoria: 'POSTRES', precio: '4800.50' },
        { nombre: 'Café', categoria: 'OTROS', precio: null },
      ],
    });
    r.flush({ creados: 3 });
    expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(['/menu'], {
      state: {
        aviso: 'Creamos 3 platos. Cargá la receta de cada uno para ver su costo y su margen.',
      },
    });
    expect(fixture.componentInstance.puedeSalir()).toBe(true);
  });

  it('PC-6: marca los datos inválidos sin crear nada', async () => {
    await actual(LEIDA);
    await escribir('nombre', 1, ' ');
    await escribir('precio', 2, '0');
    await tocar('Crear 2 platos');
    expect(texto()).toContain('Hay 2 platos para corregir.');
    expect(texto()).toContain('Escribí el nombre del plato.');
    expect(texto()).toContain('El precio tiene que ser mayor que cero.');

    await escribir('nombre', 1, 'Pesca del dia');
    await escribir('precio', 2, '');
    await tocar('Crear 2 platos');
    confirmacion().flush(
      {
        mensaje: 'Hay platos repetidos en la lista.',
        detalles: ['platos[0].nombre', 'platos[1].nombre'],
      },
      { status: 409, statusText: 'Conflict' },
    );
    await fixture.whenStable();
    expect(casilleros('nombre').map((c) => c.getAttribute('aria-invalid'))).toEqual([
      null,
      'true',
      'true',
    ]);
    expect(texto()).toContain('Hay platos repetidos en la lista.');
  });

  it('PC-6: si ya se importó en otra pestaña, lo dice y deja subir otra', async () => {
    await actual(LEIDA);
    await tocar('Crear 2 platos');
    const mensaje = 'Esta carta ya se importó o se descartó.';
    confirmacion().flush({ mensaje, detalles: [] }, { status: 404, statusText: 'Not Found' });
    await actual(null);
    http.expectOne(`${environment.apiUrl}/proveedores/activos`).flush([]);
    expect(texto()).toContain(mensaje);
    expect(texto()).toContain('Seleccionar archivo');
  });

  it('PC-6: si no se pudo leer, dice por qué y ofrece otro archivo o cargar a mano', async () => {
    await actual({
      ...LEYENDO,
      estado: 'CON_ERROR',
      motivo: 'No encontramos platos en el archivo',
    });
    http.expectOne(`${environment.apiUrl}/proveedores/activos`).flush([]);
    expect(texto()).toContain('No encontramos platos en el archivo.');
    expect(el.querySelector('a[href="/menu/nuevo"]')).not.toBeNull();
    expect(texto()).toContain('Seleccionar archivo');
  });

  it('PC-6: descartar pide confirmación', async () => {
    await actual(LEIDA);
    await tocar('Descartar la carta');
    expect(texto()).toContain('¿Descartar la carta?');
    [...el.querySelectorAll<HTMLButtonElement>('dialog button')].at(-1)!.click();
    http.expectOne({ method: 'DELETE', url: `${URL_API}/c1` }).flush(null);
    await fixture.whenStable();
    expect(TestBed.inject(Router).navigate).toHaveBeenCalledWith(['/menu']);
  });

  it('PC-6: con cambios sin confirmar pregunta antes de salir', async () => {
    await actual(LEIDA);
    expect(fixture.componentInstance.puedeSalir()).toBe(true);
    await tocar('Quitar Flan casero');
    const salida = fixture.componentInstance.puedeSalir();
    await fixture.whenStable();
    expect(texto()).toContain('La carta leída te sigue esperando en Menú.');
    await tocar('Salir sin guardar');
    expect(await salida).toBe(true);
  });

  it('sin conexión ofrece reintentar', async () => {
    http.expectOne(`${URL_API}/actual`).error(new ProgressEvent('error'));
    await fixture.whenStable();
    await tocar('Reintentar');
    await actual(LEYENDO);
    expect(texto()).toContain('Estamos leyendo tu carta');
  });
});
