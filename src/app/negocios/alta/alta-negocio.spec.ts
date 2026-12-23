import { Location } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { environment } from '../../../environments/environment';
import { ServicioSesion } from '../../sesion/sesion';
import { AltaNegocioPage, CUIT_INVALIDO, FALTA_NOMBRE, NOMBRE_LARGO } from './alta-negocio';

const API = environment.apiUrl;

/** Contanos de tu negocio (CU-04, SG-2). */
describe('AltaNegocioPage', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let el: HTMLElement;
  let page: AltaNegocioPage;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'alta-negocio', component: AltaNegocioPage },
          { path: 'dashboard', children: [] },
        ]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create('/alta-negocio');
    el = harness.routeNativeElement as HTMLElement;
    page = harness.routeDebugElement!.componentInstance as AltaNegocioPage;
  });

  afterEach(() => http.verify());

  async function enviar(): Promise<void> {
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await harness.fixture.whenStable();
  }

  it('muestra los textos de Figma, los siete rubros y los dos planes', () => {
    const texto = el.textContent ?? '';
    expect(texto).toContain('Paso 2 de 2 · Datos del negocio');
    expect(texto).toContain('Contanos de tu negocio');
    expect(texto).toContain('Se valida con el dígito verificador.');
    expect(texto).toContain('Quien crea el negocio queda como su Dueño.');
    expect(el.querySelectorAll('.ficha')).toHaveLength(7);
    expect(el.querySelectorAll('.plan')).toHaveLength(2);
    expect((el.querySelector('#moneda') as HTMLSelectElement).value).toBe('ARS');
  });

  it('sin el panel de presentación, y «Cerrar sesión» vuelve al ingreso', async () => {
    expect(el.querySelector('.panel')).toBeNull();
    const salir = vi.spyOn(TestBed.inject(ServicioSesion), 'salir').mockReturnValue();
    const boton = el.querySelector<HTMLButtonElement>('.atras')!;
    expect(boton.textContent).toContain('Cerrar sesión');
    boton.click();
    expect(salir).toHaveBeenCalled();
  });

  it('SG-2: sin nombre no envía y lo pide', async () => {
    await enviar();
    expect(el.textContent).toContain(FALTA_NOMBRE);
    http.expectNone(`${API}/negocios`);
  });

  it('nombre de más de 120 caracteres', async () => {
    page.form.controls.nombre.setValue('x'.repeat(121));
    await enviar();
    expect(el.textContent).toContain(NOMBRE_LARGO);
  });

  it('SG-2: CUIT con dígito verificador incorrecto', async () => {
    page.form.patchValue({ nombre: 'Donato Resto', cuit: '30-71234567-9' });
    await enviar();
    expect(el.textContent).toContain(CUIT_INVALIDO);
    http.expectNone(`${API}/negocios`);
  });

  it('SG-2: crea el negocio y va al Dashboard', async () => {
    page.form.patchValue({ nombre: 'Donato Resto', cuit: '30-71234567-1', plan: 'AVANZADO' });
    (el.querySelectorAll('.ficha input')[4] as HTMLInputElement).click();
    await enviar();

    const req = http.expectOne(`${API}/negocios`);
    expect(req.request.body).toMatchObject({
      rubro: 'FOOD_TRUCK',
      plan: 'AVANZADO',
      moneda: 'ARS',
    });
    req.flush({ id: 'n1', nombre: 'Donato Resto', rol: 'DUENO', plan: 'AVANZADO' });
    await harness.fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/dashboard');
  });

  it('muestra el mensaje del backend o uno genérico', async () => {
    page.form.patchValue({ nombre: 'Donato Resto' });
    await enviar();
    http
      .expectOne(`${API}/negocios`)
      .flush(
        { mensaje: 'Revisá los datos ingresados.', detalles: ['rubro'] },
        { status: 400, statusText: 'x' },
      );
    await harness.fixture.whenStable();
    expect(el.querySelector('[role=alert]')?.textContent).toContain('Revisá los datos ingresados.');

    await enviar();
    http.expectOne(`${API}/negocios`).flush(null, { status: 503, statusText: 'x' });
    await harness.fixture.whenStable();
    expect(el.querySelector('[role=alert]')?.textContent).toContain('No pudimos crear el negocio.');
  });
});

describe('AltaNegocioPage para agregar', () => {
  it('cambia el título y no muestra el paso', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'agregar-negocio', component: AltaNegocioPage, data: { agregar: true } },
          { path: 'dashboard', children: [] },
        ]),
      ],
    });
    const harness = await RouterTestingHarness.create('/agregar-negocio');
    const el = harness.routeNativeElement as HTMLElement;
    expect(el.querySelector('h1')?.textContent).toContain('Agregá un negocio');
    expect(el.textContent).not.toContain('Paso 2 de 2');

    // Sin una pantalla anterior, «Volver» va al Dashboard; si la hay, vuelve a ella.
    const historia = TestBed.inject(Location);
    const atras = vi.spyOn(historia, 'back').mockReturnValue();
    const boton = el.querySelector<HTMLButtonElement>('.atras')!;
    const estado = vi.spyOn(historia, 'getState').mockReturnValue({ navigationId: 4 });
    boton.click();
    expect(atras).toHaveBeenCalled();
    estado.mockReturnValue(null);
    boton.click();
    await harness.fixture.whenStable();
    expect(TestBed.inject(Router).url).toBe('/dashboard');
  });
});
