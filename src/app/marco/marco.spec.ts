import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { environment } from '../../environments/environment';
import { ServicioNegocios } from '../negocios/servicio-negocios';
import { ServicioSesion } from '../sesion/sesion';
import { MarcoPage } from './marco';

@Component({ template: '<h1>Insumos</h1>' })
class OtraPagina {}

@Component({ template: '<h1>Dashboard</h1>' })
class Tablero {}

let menus = 0;
@Component({ template: '<h1>Menú</h1>' })
class Menu {
  readonly numero = ++menus;
}

/** Menú lateral, barra inferior (SG-9, Manual 4). */
describe('MarcoPage', () => {
  it('muestra los negocios, las secciones, el nombre, el rol y cierra la sesión', async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          {
            path: '',
            component: MarcoPage,
            children: [
              { path: 'dashboard', component: Tablero },
              { path: 'menu', component: Menu },
              { path: 'insumos', component: OtraPagina },
            ],
          },
        ]),
      ],
    });
    TestBed.inject(ServicioNegocios).lista.set([
      {
        id: 'n1',
        nombre: 'Donato Resto',
        rubro: 'BAR',
        cuit: null,
        moneda: 'ARS',
        plan: 'BASICO',
        rol: 'DUENO',
      },
      {
        id: 'n2',
        nombre: 'Donato Delivery',
        rubro: 'BAR',
        cuit: null,
        moneda: 'ARS',
        plan: 'BASICO',
        rol: 'COCINERO',
      },
    ]);
    TestBed.inject(ServicioNegocios).elegir('n1');
    const http = TestBed.inject(HttpTestingController);
    const salir = vi
      .spyOn(TestBed.inject(ServicioSesion), 'salir')
      .mockImplementation(() => undefined);

    /** El contador se consulta al entrar y al cambiar de negocio o de pantalla (AN-2). */
    const contar = (cantidad: number) =>
      http
        .match(`${environment.apiUrl}/alertas/sin-leer`)
        .filter((r) => !r.cancelled)
        .forEach((r) => r.flush({ cantidad }));

    const harness = await RouterTestingHarness.create('/dashboard');
    http
      .expectOne(`${environment.apiUrl}/me`)
      .flush({ id: 'u', email: 'a@b.c', nombre: 'Chef Donato' });
    contar(4);
    await harness.fixture.whenStable();
    const el = harness.fixture.nativeElement as HTMLElement;

    expect(el.querySelector('.lateral a.activo')?.textContent).toContain('Donato Resto');
    expect(el.querySelectorAll('.lateral a')).toHaveLength(9);
    expect(
      [...el.querySelectorAll('.lateral ul:last-of-type a')].map((a) =>
        a.textContent?.replace(/\s+/g, ' ').trim(),
      ),
    ).toEqual(['Menú', 'Insumos', 'Proveedores', 'Facturas', 'Reportes y alertas 4 sin leer']);
    expect(el.querySelector('.pie .perfil')?.getAttribute('href')).toBe('/perfil');
    expect(el.querySelector('.superior .avatar')?.textContent?.trim()).toBe('CD');
    expect(el.querySelector('.pie .nombre')?.textContent).toContain('Chef Donato');
    expect(el.querySelector('.pie .rol')?.textContent).toContain('Dueño');
    expect(el.querySelectorAll('.barra a')).toHaveLength(4);
    expect(el.querySelector('.barra .cuenta')?.textContent).toContain('4');
    expect(el.querySelector('.campana')?.textContent).toContain('4');
    expect(el.querySelector('main')?.textContent).toContain('Dashboard');

    (el.querySelector('.pie button') as HTMLButtonElement).click();
    expect(salir).toHaveBeenCalled();

    // En el celular, Insumos y Proveedores se abren desde el selector.
    const selector = el.querySelector<HTMLButtonElement>('.superior .negocio')!;
    selector.click();
    await harness.fixture.whenStable();
    const accesos = () => [...el.querySelectorAll('.opciones a')].map((x) => x.textContent?.trim());
    expect(accesos()).toEqual(['Agregar negocio', 'Insumos', 'Proveedores']);
    // Tabla 6.1: el Cocinero no usa Proveedores ni Facturas.
    TestBed.inject(ServicioNegocios).elegir('n2');
    await harness.fixture.whenStable();
    // Las dos que usa entran en la barra, y no tiene Dashboard (CU-29).
    expect(accesos()).toEqual(['Agregar negocio']);
    expect([...el.querySelectorAll('.barra a')].map((x) => x.textContent?.trim())).toEqual([
      'Menú',
      'Insumos',
    ]);
    expect(el.querySelector('.lateral')?.textContent).not.toMatch(/Proveedores|Facturas/);
    expect(el.querySelector('.barra')?.textContent).not.toContain('Facturas');
    // AN-5: tampoco recibe alertas, y no se consultan.
    expect(el.textContent).not.toContain('alertas');
    expect(el.querySelector('.campana')).toBeNull();
    http.expectNone(`${environment.apiUrl}/alertas/sin-leer`);
    TestBed.inject(ServicioNegocios).elegir('n1');
    await harness.fixture.whenStable();
    expect(el.querySelector('.barra')?.textContent).toContain('Facturas');
    selector.click();
    await harness.fixture.whenStable();

    contar(120);
    await harness.fixture.whenStable();
    expect(el.querySelector('.campana')?.textContent).toContain('99+');

    // SG-5: cambiar de negocio desde el menú
    (el.querySelectorAll('.lateral a')[1] as HTMLAnchorElement).click();
    http.expectOne(`${environment.apiUrl}/me/negocios`).flush([]);
    await harness.fixture.whenStable();
    expect(localStorage.getItem('scandalo.negocio')).toBe('n2');

    // Selector del celular
    (el.querySelector('.superior .negocio') as HTMLButtonElement).click();
    await harness.fixture.whenStable();
    expect(el.querySelectorAll('.opciones li')).toHaveLength(1);
    (el.querySelector('.superior .negocio') as HTMLButtonElement).click();
    await harness.fixture.whenStable();
    expect(el.querySelector('.opciones')).toBeNull();

    await harness.navigateByUrl('/insumos');
    expect(el.querySelector('h1')?.textContent).toContain('Insumos');
    contar(0);
    http.verify();
  });

  it('un Cocinero que cambia de negocio ve el Menú del otro, no el que tenía abierto', async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: '', component: MarcoPage, children: [{ path: 'menu', component: Menu }] },
        ]),
      ],
    });
    const base = { rubro: 'BAR', cuit: null, moneda: 'ARS', plan: 'BASICO', rol: 'COCINERO' };
    const negocios = TestBed.inject(ServicioNegocios);
    negocios.lista.set(
      ['n1', 'n2'].map((id) => ({ ...base, id, nombre: id })) as ReturnType<typeof negocios.lista>,
    );
    negocios.elegir('n1');
    const harness = await RouterTestingHarness.create('/menu?insumo=x');
    const antes = menus;
    const el = harness.fixture.nativeElement as HTMLElement;
    (el.querySelectorAll('.lateral a')[1] as HTMLAnchorElement).click();
    await harness.fixture.whenStable();
    expect(menus).toBe(antes + 1);
    expect(el.querySelectorAll('main h1')).toHaveLength(1);
  });
});
