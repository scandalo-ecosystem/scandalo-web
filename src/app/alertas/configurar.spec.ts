import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { Plan, ServicioNegocios } from '../negocios/servicio-negocios';
import { ConfigurarAlertas, UMBRAL_INVALIDO } from './configurar';

const URL = `${environment.apiUrl}/alertas/configuracion`;

/** Panel «Configurar alertas» (Figma 13, CU-28, AN-4). */
describe('ConfigurarAlertas', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<ConfigurarAlertas>;
  let el: HTMLElement;

  const negocio = (plan: Plan) =>
    TestBed.inject(ServicioNegocios).lista.set([
      { id: 'n1', nombre: 'Donato', rubro: 'BAR', cuit: null, moneda: 'ARS', plan, rol: 'DUENO' },
    ]);
  const casilla = (nombre: string) =>
    el.querySelector<HTMLInputElement>(`[role="switch"][aria-label^="${nombre}"]`)!;
  const umbral = () => el.querySelector<HTMLInputElement>('#umbral')!;
  const guardar = async (valor: string) => {
    umbral().value = valor;
    el.querySelector<HTMLButtonElement>('button[type="submit"]')!.click();
    await fixture.whenStable();
  };
  const cambio = () => http.expectOne({ method: 'PUT', url: URL });

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    negocio('AVANZADO');
    fixture = TestBed.createComponent(ConfigurarAlertas);
    el = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  const cargar = async () => {
    http
      .expectOne(URL)
      .flush({ umbral: 7.5, precio: true, margen: false, stock: true, resumen: true });
    await fixture.whenStable();
  };

  afterEach(() => http.verify());

  it('muestra lo guardado; los de comprobantes no se apagan', async () => {
    await cargar();
    expect(el.textContent).toContain('7,5% o más');
    expect(umbral().value).toBe('7,5');
    expect(casilla('Aumento').checked).toBe(true);
    expect(casilla('Margen').checked).toBe(false);
    expect(el.querySelectorAll('[role="switch"]').length).toBe(4);
    expect(el.textContent).toContain('Siempre activos');
  });

  it('cambia el porcentaje', async () => {
    await cargar();
    await guardar('12,25');
    const r = cambio();
    expect(r.request.body).toEqual({
      umbral: 12.25,
      precio: true,
      margen: false,
      stock: true,
      resumen: true,
    });
    r.flush(null);
    await fixture.whenStable();
    expect(el.textContent).toContain('12,25% o más');
    expect(el.textContent).toContain('Guardado');
  });

  it('un porcentaje inválido no se guarda', async () => {
    await cargar();
    for (const mal of ['', '0', '0,99', '100,01', '5,555', 'hola']) {
      await guardar(mal);
      expect(el.querySelector('[role="alert"]')?.textContent).toBe(UMBRAL_INVALIDO);
    }
    expect(umbral().getAttribute('aria-invalid')).toBe('true');
  });

  it('un interruptor se guarda al tocarlo y conserva el porcentaje', async () => {
    await cargar();
    casilla('Aumento').click();
    await fixture.whenStable();
    expect(casilla('Margen').disabled).toBe(true);
    const r = cambio();
    expect(r.request.body).toEqual({
      umbral: 7.5,
      precio: false,
      margen: false,
      stock: true,
      resumen: true,
    });
    r.flush(null);
    await fixture.whenStable();
    expect(umbral().disabled).toBe(true);
    expect(umbral().value).toBe('7,5');
    expect(casilla('Margen').disabled).toBe(false);
  });

  it('AN-4: apaga el resumen por correo del negocio', async () => {
    await cargar();
    casilla('Resumen').click();
    const r = cambio();
    expect(r.request.body).toEqual({
      umbral: 7.5,
      precio: true,
      margen: false,
      stock: true,
      resumen: false,
    });
    r.flush(null);
    await fixture.whenStable();
    expect(casilla('Resumen').checked).toBe(false);
  });

  it('AN-4: apaga los de stock; en el plan básico está bloqueado y conserva su valor', async () => {
    await cargar();
    casilla('Stock').click();
    const r = cambio();
    expect(r.request.body).toMatchObject({ stock: false });
    r.flush(null);
    negocio('BASICO');
    await fixture.whenStable();
    expect(casilla('Stock').disabled).toBe(true);
    expect(casilla('Stock').checked).toBe(false);
    expect(el.textContent).toContain('Plan avanzado');
  });

  it('si no se pudo guardar, el interruptor vuelve y avisa', async () => {
    await cargar();
    casilla('Margen').click();
    cambio().flush(null, { status: 500, statusText: 'x' });
    await fixture.whenStable();
    expect(casilla('Margen').checked).toBe(false);
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('No pudimos guardar');
  });

  it('si no carga, permite reintentar', async () => {
    http.expectOne(URL).flush(null, { status: 500, statusText: 'x' });
    await fixture.whenStable();
    el.querySelector('button')!.click();
    await cargar();
    expect(casilla('Aumento')).not.toBeNull();
  });
});
