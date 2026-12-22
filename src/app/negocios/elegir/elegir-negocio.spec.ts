import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ServicioNegocios } from '../servicio-negocios';
import { ElegirNegocioPage } from './elegir-negocio';

/** Elegí el negocio (SG-5, CP-01.7). */
describe('ElegirNegocioPage', () => {
  it('CP-01.7: lista los negocios con rol y plan y abre el elegido', async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'elegir-negocio', component: ElegirNegocioPage },
          { path: 'dashboard', children: [] },
        ]),
      ],
    });
    const negocios = TestBed.inject(ServicioNegocios);
    negocios.lista.set([
      {
        id: 'n1',
        nombre: 'Donato Resto',
        rubro: 'BAR',
        cuit: null,
        moneda: 'ARS',
        plan: 'AVANZADO',
        rol: 'DUENO',
      },
      {
        id: 'n2',
        nombre: 'Donato Delivery',
        rubro: 'BAR',
        cuit: null,
        moneda: 'ARS',
        plan: 'BASICO',
        rol: 'ENCARGADO',
      },
    ]);
    const harness = await RouterTestingHarness.create('/elegir-negocio');
    const el = harness.routeNativeElement as HTMLElement;

    expect(el.querySelector('h1')?.textContent).toContain('Elegí el negocio');
    expect(el.textContent).toContain('Trabajás en más de un negocio.');
    const botones = el.querySelectorAll('.negocios button');
    expect(botones).toHaveLength(2);
    expect(botones[1].textContent).toContain('Encargado · Plan básico');
    expect(el.querySelector('.agregar a')?.getAttribute('href')).toBe('/agregar-negocio');

    (botones[1] as HTMLButtonElement).click();
    await harness.fixture.whenStable();
    expect(negocios.activo()?.nombre).toBe('Donato Delivery');
    expect(TestBed.inject(Router).url).toBe('/dashboard');
  });
});
