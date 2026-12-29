import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { environment } from '../../environments/environment';
import { interceptorAlertas } from './interceptor-alertas';
import { ServicioAlertas } from './servicio-alertas';

/** El número del menú se actualiza cuando un cambio puede tocar las alertas (AN-2). */
describe('interceptorAlertas', () => {
  const api = environment.apiUrl;
  const actualizar = vi.fn();
  let http: HttpClient;
  let backend: HttpTestingController;

  beforeEach(() => {
    actualizar.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([interceptorAlertas])),
        provideHttpClientTesting(),
        { provide: ServicioAlertas, useValue: { actualizar } },
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
  });

  function pedir(metodo: string, ruta: string, estado = 200): void {
    http.request(metodo, `${api}${ruta}`).subscribe({ error: () => undefined });
    backend.expectOne(`${api}${ruta}`).flush(null, { status: estado, statusText: 'x' });
  }

  it.each([
    ['PUT', '/ingredientes/1'],
    ['PUT', '/ingredientes/precios'],
    ['DELETE', '/ingredientes/1'],
    ['POST', '/platos'],
    ['PUT', '/platos/1/precio-carta'],
    ['POST', '/comprobantes/1/confirmar'],
    ['POST', '/comprobantes/manuales/confirmar'],
    ['POST', '/comprobantes/1/anular'],
    ['DELETE', '/comprobantes/1'],
    ['POST', '/ventas'],
  ])('actualiza después de %s %s', (metodo, ruta) => {
    pedir(metodo, ruta);
    expect(actualizar).toHaveBeenCalledOnce();
  });

  it.each([
    ['GET', '/ingredientes'],
    ['POST', '/platos/calculo'],
    ['POST', '/platos/afectados'],
    ['PUT', '/platos/1/foto'],
    ['PUT', '/proveedores/1/ingredientes'],
    ['GET', '/comprobantes/1/detalle'],
    ['POST', '/comprobantes'],
    ['PUT', '/comprobantes/1'],
    ['POST', '/comprobantes/manuales'],
  ])('no actualiza después de %s %s', (metodo, ruta) => {
    pedir(metodo, ruta);
    expect(actualizar).not.toHaveBeenCalled();
  });

  it('no actualiza si el cambio no se guardó', () => {
    pedir('PUT', '/ingredientes/1', 409);
    expect(actualizar).not.toHaveBeenCalled();
  });
});
