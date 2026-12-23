import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { environment } from '../../../environments/environment';
import { CUIT_INVALIDO, FALTA_NOMBRE } from '../alta/alta-negocio';
import { CLAVE_NEGOCIO, Negocio, Plan, Rol, ServicioNegocios } from '../servicio-negocios';
import { ConfiguracionPage } from './configuracion';
import { DatosPage, NO_SE_DESCARGO, NO_SE_ELIMINO, NO_SE_GUARDO } from './datos';
import { NO_SE_CAMBIO, PlanPage } from './plan';

const URL_NEGOCIO = `${environment.apiUrl}/negocios/n1`;
const OK = { status: 204, statusText: 'x' };
const negocio = (id: string, rol: Rol = 'DUENO', plan: Plan = 'AVANZADO'): Negocio => ({
  id,
  nombre: `Bar ${id}`,
  rubro: 'BAR',
  cuit: null,
  moneda: 'ARS',
  plan,
  rol,
});

/** Configuración del negocio (SG-2, SG-7, SG-8). */
describe('Configuración del negocio', () => {
  let http: HttpTestingController;
  let negocios: ServicioNegocios;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([{ path: 'dashboard', children: [] }]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    negocios = TestBed.inject(ServicioNegocios);
    negocios.lista.set([negocio('n1'), negocio('n2', 'COCINERO')]);
    negocios.elegir('n1');
  });

  afterEach(() => http.verify());

  async function crear<T>(tipo: Type<T>): Promise<ComponentFixture<T>> {
    const fixture = TestBed.createComponent(tipo);
    fixture.detectChanges();
    await fixture.whenStable();
    for (const d of (fixture.nativeElement as HTMLElement).querySelectorAll('dialog')) {
      d.showModal = vi.fn();
      d.close = vi.fn();
    }
    return fixture;
  }

  it('al pasar a un negocio donde no es Dueño, sale', async () => {
    const ir = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');
    const f = await crear(ConfiguracionPage);
    expect((f.nativeElement as HTMLElement).textContent).toContain('Bar n1 · los datos');
    expect(ir).not.toHaveBeenCalled();
    negocios.elegir('n2');
    await f.whenStable();
    expect(ir).toHaveBeenCalledWith('/dashboard');
  });

  describe('Datos', () => {
    let page: DatosPage;
    let f: ComponentFixture<DatosPage>;
    beforeEach(async () => {
      f = await crear(DatosPage);
      page = f.componentInstance;
    });

    it('no manda datos inválidos', () => {
      page.form.patchValue({ nombre: ' ', cuit: '30-71234567-9' });
      page.guardar();
      expect([page.errorNombre(), page.errorCuit()]).toEqual([FALTA_NOMBRE, CUIT_INVALIDO]);
    });

    it('guarda y actualiza el menú', () => {
      page.form.patchValue({ nombre: ' Donato ' });
      page.guardar();
      const r = http.expectOne(URL_NEGOCIO);
      expect(r.request.body).toEqual({ nombre: 'Donato', rubro: 'BAR', cuit: null, moneda: 'ARS' });
      r.flush(null, OK);
      expect(negocios.activo()?.nombre).toBe('Donato');
      expect(page.aviso()?.tipo).toBe('exito');
    });

    it('cambiar la moneda pide confirmación', () => {
      page.form.patchValue({ moneda: 'USD' });
      page.guardar();
      http.expectNone(URL_NEGOCIO);
      expect(page.nombreMoneda('USD')).toContain('Dólares');
      page.confirmarMoneda();
      http.expectOne(URL_NEGOCIO).flush(null, { status: 500, statusText: 'x' });
      expect(page.aviso()).toEqual({ tipo: 'error', texto: NO_SE_GUARDO });
      expect(negocios.activo()?.moneda).toBe('ARS');
    });

    it('otro negocio trae sus datos', async () => {
      page.form.patchValue({ nombre: 'Sin guardar' });
      negocios.elegir('n2');
      await f.whenStable();
      expect(page.form.value.nombre).toBe('Bar n2');
    });

    it('descarga con el nombre del negocio y avisa si falla', () => {
      URL.createObjectURL = vi.fn(() => 'blob:x');
      URL.revokeObjectURL = vi.fn();
      let archivo = '';
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
        this: HTMLAnchorElement,
      ) {
        archivo = this.download;
      });
      page.descargar();
      http.expectOne(`${URL_NEGOCIO}/descarga`).flush(new Blob(['x']));
      expect(archivo).toBe('Scandalo - Bar n1.zip');
      page.descargar();
      http.expectOne(`${URL_NEGOCIO}/descarga`).error(new ProgressEvent('error'));
      expect(page.errorDescarga()).toBe(NO_SE_DESCARGO);
    });

    it('elimina solo con el nombre exacto, y sigue con otro negocio', () => {
      const ir = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');
      page.abrirBaja();
      page.confirmacion.setValue('bar n1');
      page.eliminar();
      http.expectNone(URL_NEGOCIO);

      page.confirmacion.setValue('Bar n1 ');
      page.eliminar();
      http.expectOne(URL_NEGOCIO).error(new ProgressEvent('error'));
      expect(page.errorBaja()).toBe(NO_SE_ELIMINO);

      page.eliminar();
      const r = http.expectOne(URL_NEGOCIO);
      expect(r.request.body).toEqual({ nombre: 'Bar n1' });
      r.flush(null, OK);
      expect(negocios.activo()?.id).toBe('n2');
      expect(localStorage.getItem(CLAVE_NEGOCIO)).toBeNull();
      expect(ir).toHaveBeenCalledWith('/dashboard');
    });
  });

  describe('Plan', () => {
    const equipo = (...ids: string[]) => ({
      personas: [
        { id: 'yo', nombre: 'Ana', email: 'a@x.com', rol: 'DUENO', vos: true },
        ...ids.map((id) => ({ id, nombre: id, email: 'l@x.com', rol: 'COCINERO', vos: false })),
      ],
      invitaciones: [{ id: 'i1', email: 'pablo@x.com', rol: 'COCINERO', dias: 3 }],
    });

    it('nombra a quienes pierden el acceso, y vuelve a preguntar si cambiaron', async () => {
      const f = await crear(PlanPage);
      const page = f.componentInstance;
      page.elegir('BASICO');
      http.expectOne(`${URL_NEGOCIO}/usuarios`).flush(equipo('Laura'));
      await f.whenStable();
      const texto = () => (f.nativeElement as HTMLElement).querySelector('dialog')!.textContent;
      expect(texto()).toContain('Laura');
      expect(texto()).toContain('pablo@x.com');
      expect(texto()).not.toContain('Ana');

      page.confirmar();
      const r = http.expectOne(`${URL_NEGOCIO}/plan`);
      expect(r.request.body).toEqual({ plan: 'BASICO', quitar: ['Laura', 'i1'] });
      r.flush({ mensaje: 'Cambiaron las personas.' }, { status: 409, statusText: 'x' });
      http.expectOne(`${URL_NEGOCIO}/usuarios`).flush(equipo('Laura', 'Martín'));
      await f.whenStable();
      expect(texto()).toContain('Martín');
      expect(page.error()).toBe('Cambiaron las personas.');

      page.confirmar();
      http.expectOne(`${URL_NEGOCIO}/plan`).flush(null, OK);
      expect(negocios.activo()?.plan).toBe('BASICO');
      expect(page.aviso()).toContain('plan básico');
    });

    it('pasa al avanzado sin pedir el equipo', async () => {
      negocios.lista.set([negocio('n1', 'DUENO', 'BASICO')]);
      const page = (await crear(PlanPage)).componentInstance;
      page.elegir('AVANZADO');
      page.confirmar();
      const r = http.expectOne(`${URL_NEGOCIO}/plan`);
      expect(r.request.body).toEqual({ plan: 'AVANZADO', quitar: [] });
      r.error(new ProgressEvent('error'));
      expect(page.error()).toBe(NO_SE_CAMBIO);
    });

    it('si no puede ver el equipo, no pregunta a ciegas', async () => {
      const f = await crear(PlanPage);
      f.componentInstance.elegir('BASICO');
      http.expectOne(`${URL_NEGOCIO}/usuarios`).error(new ProgressEvent('error'));
      const ventana = (f.nativeElement as HTMLElement).querySelector('dialog')!;
      expect(ventana.showModal).not.toHaveBeenCalled();
      expect(f.componentInstance.error()).toBe(NO_SE_CAMBIO);
    });
  });
});
