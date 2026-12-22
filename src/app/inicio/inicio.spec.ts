import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../environments/environment';
import { ServicioSesion } from '../sesion/sesion';
import { InicioPage } from './inicio';

/** Inicio provisorio con el nombre y «Cerrar sesión» (SG-9). */
describe('InicioPage', () => {
  it('saluda con el nombre y cierra la sesión', async () => {
    TestBed.configureTestingModule({
      imports: [InicioPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    const http = TestBed.inject(HttpTestingController);
    const salir = vi
      .spyOn(TestBed.inject(ServicioSesion), 'salir')
      .mockImplementation(() => undefined);
    const fixture = TestBed.createComponent(InicioPage);
    await fixture.whenStable();

    http
      .expectOne(`${environment.apiUrl}/me`)
      .flush({ id: '1', email: 'ana@ejemplo.com', nombre: 'Ana' });
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h1')?.textContent).toContain('Hola, Ana');

    (el.querySelector('button') as HTMLButtonElement).click();
    expect(salir).toHaveBeenCalled();
    http.verify();
  });
});
