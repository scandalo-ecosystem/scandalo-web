import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { environment } from '../../../environments/environment';
import { Rol, ServicioNegocios } from '../servicio-negocios';
import { Equipo, Persona } from './servicio-equipo';
import { ERROR_EQUIPO, SIN_CORREO, UsuariosPage } from './usuarios';

const URL = `${environment.apiUrl}/negocios/n1`;
const VACIO = { status: 204, statusText: 'x' };
const persona = (id: string, rol: Rol, vos = false): Persona => ({
  id,
  nombre: id,
  email: `${id}@ejemplo.com`,
  rol,
  vos,
});

/** Usuarios del negocio (CU-05, SG-6). */
describe('UsuariosPage', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<UsuariosPage>;
  let el: HTMLElement;
  let page: UsuariosPage;
  const equipo: Equipo = {
    personas: [persona('Ana', 'DUENO', true), persona('Pablo', 'DUENO')],
    invitaciones: [{ id: 'i1', email: 'lu@ejemplo.com', rol: 'COCINERO', dias: 1 }],
    ocupados: 3,
    maximo: 5,
  };

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'dashboard', children: [] }]),
      ],
    });
    TestBed.inject(ServicioNegocios).lista.set([
      {
        id: 'n1',
        nombre: 'Donato Resto',
        rubro: 'BAR',
        cuit: null,
        moneda: 'ARS',
        plan: 'AVANZADO',
        rol: 'DUENO',
      },
    ]);
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(UsuariosPage);
    page = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    await refrescar();
    const ventana = el.querySelector('dialog') as HTMLDialogElement;
    ventana.showModal = vi.fn();
    ventana.close = vi.fn();
  });

  afterEach(() => http.verify());

  async function refrescar(): Promise<void> {
    fixture.detectChanges();
    http.expectOne(`${URL}/usuarios`).flush(equipo);
    await fixture.whenStable();
  }

  it('muestra personas, invitaciones y cuándo vencen', () => {
    expect(el.textContent).toContain('3 de 5 usuarios del plan');
    expect(el.textContent).toContain('Vence en 1 día');
    expect(page.vence({ ...equipo.invitaciones[0], dias: 0 })).toBe('Se puede reenviar');
  });

  it('avisa si el correo no salió y si el servidor no contesta', async () => {
    page.reenviar(equipo.invitaciones[0]);
    http.expectOne(`${URL}/invitaciones/i1/reenviar`).flush({ enviado: false });
    await refrescar();
    expect(page.aviso()?.texto).toBe(SIN_CORREO);

    page.cambiarRolOfrecido(equipo.invitaciones[0], 'ENCARGADO');
    http.expectOne(`${URL}/invitaciones/i1`).error(new ProgressEvent('error'));
    await refrescar();
    expect(page.aviso()?.texto).toBe(ERROR_EQUIPO);
  });

  it('no manda nada con un correo mal escrito', () => {
    page.form.controls.email.setValue('lu');
    page.invitar();
    http.expectNone(`${URL}/invitaciones`);
    expect(page.form.controls.email.touched).toBe(true);
  });

  it('quien deja el negocio vuelve a pedir su lista y sale de la pantalla', async () => {
    page.quitar(equipo.personas[0]);
    expect(page.pregunta()?.titulo).toBe('¿Dejar el negocio?');
    page.confirmar();
    http.expectOne(`${URL}/usuarios/Ana`).flush(null, VACIO);
    await fixture.whenStable();
    expect(TestBed.inject(ServicioNegocios).lista()).toBeNull();
    expect(TestBed.inject(Router).url).toBe('/dashboard');
  });
});
