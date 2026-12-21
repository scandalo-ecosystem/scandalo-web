import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { IngresarPage } from './ingresar';

/** Vuelta desde el enlace de verificación (SG-1.1). */
describe('IngresarPage', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter([{ path: 'ingresar', component: IngresarPage }])],
    });
  });

  it('avisa que la cuenta quedó verificada', async () => {
    const harness = await RouterTestingHarness.create('/ingresar?verificada=1');
    expect(harness.routeNativeElement?.textContent).toContain('Tu cuenta quedó verificada. Ya podés ingresar.');
  });

  it('sin el parámetro no muestra el aviso', async () => {
    const harness = await RouterTestingHarness.create('/ingresar');
    expect(harness.routeNativeElement?.textContent).not.toContain('quedó verificada');
  });
});
