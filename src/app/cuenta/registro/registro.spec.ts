import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../../environments/environment';
import { ERROR_GENERICO, RegistroPage } from './registro';

const SG_1_3 = 'Ya existe una cuenta con ese correo. Iniciá sesión o recuperá tu contraseña.';

/** Creá tu cuenta (CU-01 S-1, SG-1, SG-1.3, E-2, E-4). */
describe('RegistroPage', () => {
  let fixture: ComponentFixture<RegistroPage>;
  let http: HttpTestingController;
  let el: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RegistroPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(RegistroPage);
    el = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  function completar(contrasena = 'Cocina2026', acepta = true): void {
    fixture.componentInstance.form.setValue({
      nombre: 'Ana Pérez',
      email: 'ana@ejemplo.com',
      contrasena,
      aceptaDocumentos: acepta,
    });
  }

  async function enviar(): Promise<void> {
    (el.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await fixture.whenStable();
  }

  function boton(): HTMLButtonElement {
    return el.querySelector('button[type=submit]') as HTMLButtonElement;
  }

  it('muestra los textos de la pantalla de Figma', () => {
    const texto = el.textContent ?? '';
    expect(texto).toContain('Creá tu cuenta');
    expect(texto).toContain('Al menos 8 caracteres, con letras y números.');
    expect(texto).toContain('Te vamos a enviar un correo para verificar la cuenta.');
    expect(el.querySelector('a[href="/terminos"]')?.textContent).toContain(
      'Términos y Condiciones',
    );
    expect(el.querySelector('a[href="/privacidad"]')?.textContent).toContain(
      'Política de Privacidad',
    );
  });

  it('E-4: sin aceptar los documentos el botón queda deshabilitado', async () => {
    completar('Cocina2026', false);
    await fixture.whenStable();
    expect(boton().disabled).toBe(true);

    completar('Cocina2026', true);
    await fixture.whenStable();
    expect(boton().disabled).toBe(false);
  });

  it('E-2: indica lo que le falta a la contraseña y no envía', async () => {
    completar('CocinaRica');
    await fixture.whenStable();
    expect(el.textContent).toContain('Falta al menos un número.');

    await enviar();
    http.expectNone(`${environment.apiUrl}/auth/registrar`);
  });

  it('SG-1: crea la cuenta y pide revisar el correo', async () => {
    completar();
    await enviar();

    const req = http.expectOne(`${environment.apiUrl}/auth/registrar`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      nombre: 'Ana Pérez',
      email: 'ana@ejemplo.com',
      contrasena: 'Cocina2026',
      aceptaDocumentos: true,
    });
    req.flush({ email: 'ana@ejemplo.com' }, { status: 201, statusText: 'Created' });
    await fixture.whenStable();

    expect(el.textContent).toContain('Revisá tu correo');
    expect(el.textContent).toContain('ana@ejemplo.com');
  });

  it('SG-1.3: muestra el mensaje del correo ya registrado', async () => {
    completar();
    await enviar();
    http
      .expectOne(`${environment.apiUrl}/auth/registrar`)
      .flush({ mensaje: SG_1_3, detalles: [] }, { status: 409, statusText: 'Conflict' });
    await fixture.whenStable();

    expect(el.querySelector('[role=alert]')?.textContent).toContain(SG_1_3);
  });

  it('muestra los faltantes que devuelve el backend', async () => {
    completar();
    await enviar();
    http
      .expectOne(`${environment.apiUrl}/auth/registrar`)
      .flush(
        { mensaje: 'La contraseña no cumple las reglas.', detalles: ['Falta al menos un número.'] },
        { status: 400, statusText: 'Bad Request' },
      );
    await fixture.whenStable();

    expect(el.textContent).toContain('Falta al menos un número.');
  });

  it('avisa si el servicio no responde', async () => {
    completar();
    await enviar();
    http
      .expectOne(`${environment.apiUrl}/auth/registrar`)
      .flush(null, { status: 0, statusText: 'Unknown Error' });
    await fixture.whenStable();

    expect(el.querySelector('[role=alert]')?.textContent).toContain(ERROR_GENERICO);
  });
});
