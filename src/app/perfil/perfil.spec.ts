import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { environment } from '../../environments/environment';
import { ServicioSesion } from '../sesion/sesion';
import { iniciales } from './iniciales';
import {
  ARCHIVO_DATOS,
  CAMBIOS_GUARDADOS,
  CONTRASENA_CAMBIADA,
  ERROR_GENERAL,
  NO_COINCIDEN,
  PerfilPage,
} from './perfil';
import { Perfil } from './servicio-perfil';

const ME = `${environment.apiUrl}/me`;
const PERFIL: Perfil = {
  nombre: 'Ana Pérez',
  email: 'ana@ejemplo.com',
  foto: null,
  conGoogle: false,
  conContrasena: true,
  recibeResumen: true,
  negocios: [{ id: 'n1', nombre: 'Donato Resto', rol: 'COCINERO' }],
  unicoDuenoDe: [],
};
const VACIO = { status: 204, statusText: 'No Content' };

/** Mi perfil (CU-06, CU-07, SG-7). */
describe('PerfilPage', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<PerfilPage>;
  let el: HTMLElement;
  let page: PerfilPage;

  async function abrir(cambios: Partial<Perfil> = {}): Promise<void> {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'ingresar', children: [] }]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PerfilPage);
    page = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    http.expectOne(`${ME}/perfil`).flush({ ...PERFIL, ...cambios });
    await fixture.whenStable();
    // jsdom no implementa las ventanas modales.
    const ventana = el.querySelector('dialog') as HTMLDialogElement;
    ventana.showModal = vi.fn();
    ventana.close = vi.fn();
  }

  function boton(texto: string): HTMLButtonElement {
    return [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === texto)!;
  }

  async function tocar(texto: string): Promise<void> {
    boton(texto).click();
    await fixture.whenStable();
  }

  it('muestra los datos, los negocios con el rol y cierra la sesión (SG-9)', async () => {
    await abrir();
    const salir = vi
      .spyOn(TestBed.inject(ServicioSesion), 'salir')
      .mockImplementation(() => undefined);

    expect(el.querySelector('h1')?.textContent).toBe('Mi perfil');
    expect(el.querySelector('.avatar')?.textContent?.trim()).toBe('AP');
    expect((el.querySelector('#correo') as HTMLInputElement).disabled).toBe(true);
    expect(el.querySelector('.negocio')?.textContent).toContain('Cocinero');
    await tocar('Cerrar sesión');
    expect(salir).toHaveBeenCalled();
  });

  it('SG-7: guarda el nombre y actualiza el menú', async () => {
    await abrir();
    const sesion = TestBed.inject(ServicioSesion);
    sesion.actual.set({ id: 'u', email: PERFIL.email, nombre: PERFIL.nombre });
    page.nombre.setValue('  Ana Gómez ');
    await tocar('Guardar cambios');
    const req = http.expectOne(ME);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ nombre: 'Ana Gómez' });
    req.flush(null, VACIO);
    await fixture.whenStable();

    expect(el.textContent).toContain(CAMBIOS_GUARDADOS);
    expect(sesion.actual()?.nombre).toBe('Ana Gómez');
  });

  it('no guarda un nombre vacío', async () => {
    await abrir();
    page.nombre.setValue('  ');
    await tocar('Guardar cambios');
    http.expectNone(ME);
    expect(el.textContent).toContain('Escribí tu nombre.');
  });

  it('SG-7: cambia la contraseña y vacía los campos', async () => {
    await abrir();
    page.clave.setValue({ actual: 'Cocina2026', nueva: 'Cocina2027', repetida: 'Cocina2027' });
    await tocar('Cambiar contraseña');
    const req = http.expectOne(`${ME}/contrasena`);
    expect(req.request.body).toEqual({ actual: 'Cocina2026', nueva: 'Cocina2027' });
    req.flush(null, VACIO);
    await fixture.whenStable();

    expect(el.textContent).toContain(CONTRASENA_CAMBIADA);
    expect(page.clave.getRawValue()).toEqual({ actual: '', nueva: '', repetida: '' });
  });

  it('valida la contraseña antes de enviar', async () => {
    await abrir();
    page.clave.setValue({ actual: '', nueva: 'cocinas', repetida: 'otra' });
    await tocar('Cambiar contraseña');
    http.expectNone(`${ME}/contrasena`);
    expect(el.textContent).toContain('Escribí tu contraseña actual.');
    expect(el.textContent).toContain('Falta al menos un número.');
    expect(el.textContent).toContain(NO_COINCIDEN);
  });

  it('SG-3.1: muestra la contraseña actual incorrecta y el bloqueo con la hora', async () => {
    await abrir();
    page.clave.setValue({ actual: 'Otra2026', nueva: 'Cocina2027', repetida: 'Cocina2027' });
    await tocar('Cambiar contraseña');
    http
      .expectOne(`${ME}/contrasena`)
      .flush(
        { mensaje: 'La contraseña actual no es correcta.', detalles: [] },
        { status: 400, statusText: 'x' },
      );
    await fixture.whenStable();
    expect(el.textContent).toContain('La contraseña actual no es correcta.');

    await tocar('Cambiar contraseña');
    http
      .expectOne(`${ME}/contrasena`)
      .flush(
        { mensaje: 'Bloqueado.', detalles: ['2026-12-22T21:35:00Z'] },
        { status: 423, statusText: 'x' },
      );
    await fixture.whenStable();
    expect(el.textContent).toMatch(/Bloqueado\. Podés volver a intentar a las \d\d:35\./);
  });

  it('guarda el resumen diario y lo vuelve atrás si falla', async () => {
    await abrir();
    const casilla = el.querySelector('[role=switch]') as HTMLInputElement;
    casilla.click();
    const req = http.expectOne(ME);
    expect(req.request.body).toEqual({ recibeResumen: false });
    req.flush(null, VACIO);
    await fixture.whenStable();
    expect(casilla.checked).toBe(false);

    casilla.click();
    http.expectOne(ME).flush(null, { status: 503, statusText: 'x' });
    await fixture.whenStable();
    expect(casilla.checked).toBe(false);
    expect(el.textContent).toContain(ERROR_GENERAL);
  });

  it('SG-7: descarga los datos en un archivo', async () => {
    await abrir();
    const crear = vi.fn<(b: Blob) => string>(() => 'blob:x');
    URL.createObjectURL = crear as typeof URL.createObjectURL;
    URL.revokeObjectURL = vi.fn();
    let archivo = '';
    const clic = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      archivo = this.download;
    });
    await tocar('Descargar mis datos');
    http.expectOne(`${ME}/datos`).flush({ nombre: 'Ana' });

    expect(archivo).toBe(ARCHIVO_DATOS);
    expect(crear.mock.calls[0][0].type).toBe('application/json');
    clic.mockRestore();
  });

  it('SG-7: el único Dueño ve el aviso y no puede eliminar', async () => {
    await abrir({ unicoDuenoDe: ['Donato Resto', 'Donato Delivery'] });
    expect(el.querySelector('.bloqueo')?.textContent).toBe(
      'Sos el único Dueño de Donato Resto y Donato Delivery. Antes de eliminar la cuenta, asigná otro Dueño o eliminá esos negocios.',
    );
    expect(boton('Eliminar mi cuenta').disabled).toBe(true);
  });

  it('SG-7: elimina la cuenta solo con el correo escrito', async () => {
    await abrir({ negocios: [] });
    expect(el.textContent).toContain('Todavía no trabajás en ningún negocio.');
    await tocar('Eliminar mi cuenta');
    const enviar = el.querySelector('dialog [type=submit]') as HTMLButtonElement;
    expect(enviar.disabled).toBe(true);

    page.confirmacion.setValue('Ana@Ejemplo.com');
    fixture.changeDetectorRef.markForCheck();
    await fixture.whenStable();
    page.eliminar();
    http
      .expectOne(ME)
      .flush({ mensaje: 'No pudimos eliminar la cuenta.' }, { status: 503, statusText: 'x' });
    await fixture.whenStable();
    expect(el.querySelector('dialog')?.textContent).toContain('No pudimos eliminar la cuenta.');

    page.eliminar();
    const req = http.expectOne(ME);
    expect(req.request.method).toBe('DELETE');
    expect(req.request.body).toEqual({ email: 'Ana@Ejemplo.com' });
    req.flush(null, VACIO);
    await fixture.whenStable();
    expect(TestBed.inject(ServicioSesion).iniciada()).toBe(false);
    expect(TestBed.inject(Router).url).toBe('/ingresar?eliminada=1');
  });

  it('SG-1.2: con Google muestra la foto y no pide contraseña', async () => {
    const foto = 'https://lh3.googleusercontent.com/a/foto';
    await abrir({ foto, conGoogle: true, conContrasena: false });
    const img = el.querySelector('.avatar img') as HTMLImageElement;
    expect(img.src).toBe(foto);
    expect(img.getAttribute('referrerpolicy')).toBe('no-referrer');
    expect(el.querySelector('.etiqueta')?.textContent).toBe('Ingresa con Google');
    expect(el.textContent).toContain('tu cuenta de Scandalo no tiene contraseña.');
    expect(el.querySelector('#actual')).toBeNull();

    img.dispatchEvent(new Event('error'));
    await fixture.whenStable();
    expect(el.querySelector('.avatar')?.textContent?.trim()).toBe('AP');
  });

  it('con las dos formas de ingreso puede cambiar la contraseña', async () => {
    await abrir({ conGoogle: true });
    expect(el.querySelector('.etiqueta')?.textContent).toBe(
      'Ingresa con Google o con correo y contraseña',
    );
    expect(el.querySelector('#actual')).not.toBeNull();
  });

  it('arma las iniciales', () => {
    expect(iniciales('Ana')).toBe('A');
    expect(iniciales('ana maría pérez')).toBe('AP');
    expect(iniciales(null)).toBe('');
  });
});
