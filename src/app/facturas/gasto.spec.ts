import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { Gasto } from './gasto';
import { GastoDelMes } from './servicio-comprobantes';

/** Gasto del mes (ID-5): el total es lo facturado. */
describe('Gasto', () => {
  async function mostrar(datos: GastoDelMes): Promise<HTMLElement> {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(Gasto);
    TestBed.inject(HttpTestingController)
      .expectOne(`${environment.apiUrl}/comprobantes/gasto`)
      .flush(datos);
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  }

  it('muestra una categoría propia, «Otros» en gris y el IVA aparte', async () => {
    const el = await mostrar({
      total: 121,
      partes: [
        { categoria: 'Frutos secos', monto: 60, porcentaje: 50 },
        { categoria: 'OTROS', monto: 40, porcentaje: 33 },
      ],
      otrosConceptos: 21,
      porcentajeOtrosConceptos: 17,
    });
    const nombres = [...el.querySelectorAll('li')].map((l) => l.textContent?.trim().split(':')[0]);
    expect(nombres).toEqual(['Frutos secos', 'Otros', 'IVA y otros conceptos']);
    const colores = [...el.querySelectorAll('circle')].map((c) => c.getAttribute('stroke'));
    expect(colores).toEqual(['var(--serie-1)', 'var(--grafico-gris)', 'var(--grafico-trazo)']);
  });

  it('con descuentos lo aclara y no dibuja una parte negativa', async () => {
    const el = await mostrar({
      total: 90,
      partes: [{ categoria: 'CARNES', monto: 100, porcentaje: 100 }],
      otrosConceptos: -10,
      porcentajeOtrosConceptos: 0,
    });
    expect(el.textContent).toMatch(/Incluye \$\s?10 de descuentos/);
    expect(el.querySelectorAll('circle')).toHaveLength(1);
  });

  it('sin facturas del mes lo dice', async () => {
    const el = await mostrar({
      total: 0,
      partes: [],
      otrosConceptos: 0,
      porcentajeOtrosConceptos: 0,
    });
    expect(el.textContent).toContain('Todavía no hay facturas confirmadas');
  });
});
