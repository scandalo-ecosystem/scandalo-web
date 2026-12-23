import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { environment } from '../../environments/environment';
import { Plan, ServicioNegocios } from '../negocios/servicio-negocios';
import { PlatoDelDia, VentasDelDia } from './servicio-ventas';
import { TOTAL_INVALIDO, VentasPage } from './ventas';

const URL = `${environment.apiUrl}/ventas`;
const PIZZA: PlatoDelDia = {
  id: 'p',
  nombre: 'Pizza',
  categoria: 'PRINCIPALES',
  activo: true,
  conReceta: true,
  total: 10,
};
const FLAN = { ...PIZZA, id: 'f', nombre: 'Flán', categoria: 'POSTRES', total: 0 };
const DIA: VentasDelDia = {
  fecha: '2026-12-23',
  hoy: '2026-12-23',
  editable: true,
  platos: [FLAN, PIZZA],
};

/** Ventas del día (CU-19, IN-5, PC-1, SG-8). */
describe('VentasPage', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<VentasPage>;
  let el: HTMLElement;

  const texto = () => el.textContent?.replace(/\s+/g, ' ') ?? '';
  const casillero = (id: string) => el.querySelector<HTMLInputElement>(`#total-${id}`)!;
  const boton = () => el.querySelector<HTMLButtonElement>('button[type=submit]')!;
  const pedido = (metodo = 'GET') => http.expectOne((r) => r.url === URL && r.method === metodo);
  const escribir = async (id: string, valor: string) => {
    casillero(id).value = valor;
    casillero(id).dispatchEvent(new Event('input'));
    await fixture.whenStable();
  };
  const guardar = async () => {
    boton().click();
    await fixture.whenStable();
  };
  const elegirDia = async (fecha: string) => {
    const caja = el.querySelector<HTMLInputElement>('#dia')!;
    caja.value = fecha;
    caja.dispatchEvent(new Event('change'));
    await fixture.whenStable();
  };
  const contestar = async (nombre: string) => {
    [...el.querySelectorAll('button')].find((b) => b.textContent!.trim() === nombre)!.click();
    await fixture.whenStable();
  };

  async function abrir(dia: VentasDelDia | null = DIA, plan: Plan = 'AVANZADO', fecha?: string) {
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
          useValue: { snapshot: { queryParamMap: convertToParamMap(fecha ? { fecha } : {}) } },
        },
      ],
    });
    TestBed.inject(ServicioNegocios).lista.set([
      { id: 'n1', nombre: 'Donato', rubro: 'BAR', cuit: null, moneda: 'ARS', plan, rol: 'DUENO' },
    ]);
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(VentasPage);
    el = fixture.nativeElement as HTMLElement;
    document.body.append(el);
    fixture.detectChanges();
    if (dia) {
      pedido().flush(dia);
      await fixture.whenStable();
    }
  }

  afterEach(() => {
    http.verify();
    el.remove();
  });

  it('muestra los platos por categoría con lo ya anotado', async () => {
    await abrir({ ...DIA, platos: [{ ...FLAN, conReceta: false }, PIZZA] });
    expect([...el.querySelectorAll('h2')].map((h) => h.textContent)).toEqual([
      'Platos principales',
      'Postres',
    ]);
    expect(casillero('p').value).toBe('10');
    expect(casillero('f').value).toBe('');
    expect(texto()).toContain('Sin receta: no descuenta stock.');
    expect(boton().disabled).toBe(true);
  });

  it('manda solo lo que cambió, con lo que se veía, y nombra los insumos con problemas', async () => {
    await abrir();
    await escribir('p', '1.025');
    expect(texto()).toContain('Había 10');
    expect(boton().textContent).toContain('Guardar 1 plato');
    await guardar();
    const r = pedido('POST');
    expect(r.request.body).toEqual({
      fecha: '2026-12-23',
      platos: [{ platoId: 'p', total: 1025, visto: 10 }],
    });
    r.flush({ enNegativo: ['Queso', 'Harina'], sinRegistrar: ['Orégano'] });
    await fixture.whenStable();
    pedido().flush({ ...DIA, platos: [FLAN, { ...PIZZA, total: 1025 }] });
    await fixture.whenStable();
    expect(texto()).toContain('Ventas guardadas.');
    expect(texto()).toContain('Quedó en negativo: Queso y Harina.');
    expect(texto()).toContain('no sabemos cuánto hay: Orégano.');
    expect(casillero('p').value).toBe('1.025');
    expect(boton().disabled).toBe(true);
  });

  it('vaciar el casillero es 0, y volver al total anotado no es un cambio', async () => {
    await abrir();
    await escribir('f', '0');
    await escribir('p', '');
    expect(boton().textContent).toContain('Guardar 1 plato');
    await escribir('p', '10');
    expect(boton().disabled).toBe(true);
  });

  it.each(['-1', '2,5', '100.000', 'diez'])('no manda «%s»', async (valor) => {
    await abrir();
    await escribir('p', valor);
    await guardar();
    expect(casillero('p').getAttribute('aria-invalid')).toBe('true');
    expect(texto()).toContain(TOTAL_INVALIDO);
  });

  it('si otra persona cambió el total, muestra el vigente y deja lo escrito', async () => {
    await abrir();
    await escribir('p', '25');
    await guardar();
    pedido('POST').flush(
      { mensaje: 'Las ventas cambiaron mientras tanto.', detalles: ['p', '12'] },
      { status: 409, statusText: 'Conflict' },
    );
    await fixture.whenStable();
    expect(texto()).toContain('Las ventas cambiaron mientras tanto.');
    expect(texto()).toContain('Había 12');
    await guardar();
    const r = pedido('POST');
    expect(r.request.body.platos).toEqual([{ platoId: 'p', total: 25, visto: 12 }]);
    r.error(new ProgressEvent('error'));
    await fixture.whenStable();
    expect(texto()).toContain('No pudimos completar la acción.');
    expect(casillero('p').value).toBe('25');
  });

  it('elige otro día, y antes pregunta si hay ventas sin guardar', async () => {
    await abrir();
    await escribir('p', '25');
    await elegirDia('2026-12-22');
    await contestar('Seguir cargando');
    expect(el.querySelector<HTMLInputElement>('#dia')!.value).toBe('2026-12-23');
    await elegirDia('2026-12-22');
    await contestar('Salir sin guardar');
    const r = pedido();
    expect(r.request.params.get('fecha')).toBe('2026-12-22');
    r.flush({ ...DIA, fecha: '2026-12-22' });
    await fixture.whenStable();
    expect(casillero('p').value).toBe('10');
    await elegirDia('2026-12-24');
    expect(el.querySelector<HTMLInputElement>('#dia')!.value).toBe('2026-12-22');
  });

  it('avisa antes de cerrar la pestaña con ventas sin guardar', async () => {
    await abrir();
    const cerrar = () => {
      const e = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(e);
      return e.defaultPrevented;
    };
    expect(cerrar()).toBe(false);
    await escribir('p', '25');
    expect(cerrar()).toBe(true);
  });

  it('SG-8: con el plan básico solo se consulta', async () => {
    await abrir({ ...DIA, editable: false, platos: [PIZZA] }, 'BASICO');
    expect(casillero('p')).toBeNull();
    expect(el.querySelector('.total')!.textContent).toBe('10');
    expect(texto()).toContain('plan básico');
    expect(boton()).toBeNull();
  });

  it('un día de hace más de una semana se ve, pero no se cambia', async () => {
    await abrir(
      { ...DIA, fecha: '2026-12-01', editable: false, platos: [] },
      'AVANZADO',
      '2026-12-01',
    );
    expect(texto()).toContain('Las ventas del 01/12/2026 ya no se pueden cambiar');
    expect(texto()).toContain('No hay ventas anotadas ese día.');
  });

  it('un enlace con un día inválido muestra el de hoy', async () => {
    await abrir(null, 'AVANZADO', 'ayer');
    pedido().flush(null, { status: 400, statusText: 'Bad Request' });
    const r = pedido();
    expect(r.request.params.has('fecha')).toBe(false);
    r.flush(DIA);
    await fixture.whenStable();
    expect(texto()).toContain('Pizza');
  });

  it('busca sin acentos y reintenta si no pudo cargar', async () => {
    await abrir(null);
    pedido().error(new ProgressEvent('error'));
    await fixture.whenStable();
    await contestar('Reintentar');
    pedido().flush(DIA);
    await fixture.whenStable();
    const buscar = el.querySelector<HTMLInputElement>('[type=search]')!;
    buscar.value = 'flan';
    buscar.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(casillero('p')).toBeNull();
    expect(casillero('f')).not.toBeNull();
  });
});
