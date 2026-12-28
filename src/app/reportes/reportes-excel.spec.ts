import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { Plan, ServicioNegocios } from '../negocios/servicio-negocios';
import { AVISO_PLAN } from '../plan/plan-avanzado';
import { ReportesExcel } from './reportes-excel';
import { NO_SE_DESCARGO } from './servicio-reportes';

/** Recuadro «Reportes en Excel» (Figma 13, CU-31, RD-4). */
describe('ReportesExcel', () => {
  let bajados: string[];

  function abrir(plan: Plan = 'AVANZADO') {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    TestBed.inject(ServicioNegocios).lista.set([
      { id: 'n1', nombre: 'Donato', rubro: 'BAR', cuit: null, moneda: 'ARS', plan, rol: 'DUENO' },
    ]);
    bajados = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      bajados.push(this.download);
    });
    URL.createObjectURL = () => 'blob:prueba';
    URL.revokeObjectURL = () => undefined;
    const fixture = TestBed.createComponent(ReportesExcel);
    fixture.detectChanges();
    return {
      fixture,
      el: fixture.nativeElement as HTMLElement,
      http: TestBed.inject(HttpTestingController),
    };
  }

  afterEach(() => vi.restoreAllMocks());

  it('RD-4: cada flecha baja su reporte con el período de Figma y el nombre del backend', async () => {
    const { fixture, el, http } = abrir();
    const botones = [...el.querySelectorAll('button')];
    expect(botones.map((b) => b.textContent!.replace(/\s+/g, ' ').trim())).toEqual([
      'Costos y márgenes por platoMes actual',
      'Evolución de precios de insumosÚltimos 6 meses',
      'Compras por proveedorMes actual',
    ]);
    botones[1].click();
    botones[0].click(); // Mientras baja uno, no pide otro.
    await fixture.whenStable();
    expect(el.textContent).toContain('Descargando…');
    const pedido = http.expectOne(
      `${environment.apiUrl}/reportes/precios-insumos?periodo=6-meses&formato=xlsx`,
    );
    pedido.flush(new Blob(['x']), {
      headers: { 'Content-Disposition': 'attachment; filename="precios-insumos_a_b.xlsx"' },
    });
    await fixture.whenStable();
    expect(bajados).toEqual(['precios-insumos_a_b.xlsx']);
    expect(el.textContent).not.toContain('Descargando…');
    http.verify();
  });

  it('avisa si no se pudo y deja reintentar', async () => {
    const { fixture, el, http } = abrir();
    const boton = el.querySelector('button')!;
    boton.click();
    http
      .expectOne((r) => r.url.endsWith('/costos-margenes'))
      .flush(new Blob(), { status: 500, statusText: 'Error' });
    await fixture.whenStable();
    expect(el.querySelector('[role=alert]')?.textContent).toBe(NO_SE_DESCARGO);
    boton.click();
    http.expectOne((r) => r.url.endsWith('/costos-margenes')).flush(new Blob(['x']));
    await fixture.whenStable();
    expect(el.querySelector('[role=alert]')).toBeNull();
    expect(bajados).toEqual(['costos-margenes.xlsx']);
  });

  it('CP-11: con el plan básico se ve bloqueado', () => {
    const { el } = abrir('BASICO');
    expect(el.textContent).toContain(AVISO_PLAN);
    expect(el.querySelector('button')).toBeNull();
  });
});
