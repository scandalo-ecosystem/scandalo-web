import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { environment } from '../../environments/environment';
import { AjusteStock } from './ajuste-stock';
import { CANTIDAD_INVALIDA, FALTA_CANTIDAD, FALTA_CUAL, FALTA_MOTIVO } from './errores';
import { TipoAjuste, Unidad } from './servicio-insumos';

/** Merma y recuento (CU-20, IN-6, IN-7). */
describe('AjusteStock', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<AjusteStock>;
  let el: HTMLElement;
  let avisos: string[];
  const texto = () => el.textContent?.replace(/\s+/g, ' ') ?? '';
  const errores = () =>
    [...el.querySelectorAll('[role=alert]')].map((e) => e.textContent?.trim()).filter(Boolean);

  async function abrir(
    tipo: TipoAjuste,
    cantidad: number | null = 12,
    unidad: Unidad = 'KG',
  ): Promise<void> {
    HTMLDialogElement.prototype.showModal = vi.fn();
    HTMLDialogElement.prototype.close = function () {
      this.dispatchEvent(new Event('close'));
    };
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AjusteStock);
    const stock =
      cantidad === null ? null : { cantidad, movido: '2026-12-20T15:00:00Z', bajo: false };
    fixture.componentRef.setInput('insumo', {
      id: 'i1',
      nombre: 'Queso',
      categoria: 'LACTEOS',
      unidad,
      stock,
    });
    fixture.componentRef.setInput('tipo', tipo);
    avisos = [];
    fixture.componentInstance.guardado.subscribe((a) => avisos.push(a));
    el = fixture.nativeElement as HTMLElement;
    await fixture.whenStable();
  }

  async function escribir(id: string, valor: string): Promise<void> {
    const campo = el.querySelector<HTMLInputElement | HTMLSelectElement>(`#${id}`)!;
    campo.value = valor;
    campo.dispatchEvent(new Event(campo.tagName === 'SELECT' ? 'change' : 'input'));
    await fixture.whenStable();
  }

  async function guardar(): Promise<void> {
    el.querySelector('form')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
  }

  const pedido = () => http.expectOne(`${environment.apiUrl}/ajustes`);

  afterEach(() => http.verify());

  it('IN-6: registra una merma y dice cómo quedó', async () => {
    await abrir('MERMA');
    await escribir('cantidad', '2,5');
    await escribir('motivo', 'Vencimiento');
    expect(texto()).toContain('El stock queda en 9,5 kg.');
    await guardar();
    await guardar(); // Un segundo toque no repite el pedido.
    const p = pedido();
    expect(p.request.body).toEqual({
      ingredienteId: 'i1',
      tipo: 'MERMA',
      cantidad: '2.5',
      unidad: 'KG',
      motivo: 'Vencimiento',
      stockVisto: 12,
    });
    p.flush({ stock: 9.5, cambio: -2.5 });
    expect(avisos).toEqual(['Merma registrada: Queso queda en 9,5\u00a0kg.']);
  });

  it('IN-6: pide la cantidad y el motivo, y con «Otra» pide cuál', async () => {
    await abrir('MERMA');
    await guardar();
    expect(errores()).toEqual([FALTA_CANTIDAD]);
    await escribir('cantidad', '0');
    await guardar();
    expect(errores()).toEqual([CANTIDAD_INVALIDA]);
    await escribir('cantidad', '1');
    await guardar();
    expect(errores()).toEqual([FALTA_MOTIVO]);
    await escribir('motivo', 'Otra');
    await guardar();
    expect(errores()).toEqual([FALTA_CUAL]);
    await escribir('detalle', ' Se cortó la luz ');
    await guardar();
    const p = pedido();
    expect(p.request.body.motivo).toBe('Se cortó la luz');
    p.flush({ stock: 11, cambio: -1 });
  });

  it('IN-7: en gramos, y avisa antes de dejarlo en negativo', async () => {
    await abrir('MERMA', 3);
    await escribir('unidad-ajuste', 'G');
    await escribir('cantidad', '500');
    expect(texto()).toContain('El stock queda en 2,5 kg.');
    await escribir('cantidad', '5000');
    expect(texto()).toContain('Es más de lo que figura: el stock queda en -2 kg.');
    expect(el.querySelector('[type=submit]')!.textContent).toContain('Guardar igual');
  });

  it('IN-7: desde la unidad chica y por unidades', async () => {
    await abrir('MERMA', 1500, 'ML');
    await escribir('unidad-ajuste', 'L');
    await escribir('cantidad', '1');
    expect(texto()).toContain('El stock queda en 500 ml.');
    TestBed.resetTestingModule();
    await abrir('MERMA', 3, 'UNIDAD');
    expect(el.querySelectorAll('#unidad-ajuste option')).toHaveLength(1);
  });

  it('IN-6: el recuento muestra la diferencia y su motivo es opcional', async () => {
    await abrir('RECUENTO', 10);
    await escribir('cantidad', '8,5');
    expect(texto()).toContain('Diferencia: -1,5 kg.');
    await escribir('cantidad', '11');
    expect(texto()).toContain('Diferencia: +1 kg.');
    await escribir('cantidad', '10');
    expect(texto()).toContain('Coincide con lo que figura.');
    await guardar();
    const p = pedido();
    expect(p.request.body).toMatchObject({ tipo: 'RECUENTO', motivo: null, stockVisto: 10 });
    p.flush({ stock: 10, cambio: 0 });
    expect(avisos).toEqual(['El recuento de Queso coincide con el stock.']);
  });

  it('IN-6: sin registrar no admite mermas y lleva al recuento', async () => {
    await abrir('MERMA', null);
    expect(el.querySelector('form')).toBeNull();
    [...el.querySelectorAll('button')].find((b) => b.textContent === 'Hacer recuento')!.click();
    await fixture.whenStable();
    expect(el.querySelector('#detalle')).toBeNull();
    await escribir('cantidad', '0');
    await guardar();
    expect(errores()).toEqual([CANTIDAD_INVALIDA]);
    await escribir('cantidad', '25');
    await guardar();
    const p = pedido();
    expect(p.request.body).toMatchObject({ tipo: 'RECUENTO', stockVisto: null });
    p.flush({ stock: 25, cambio: 25 });
    expect(avisos).toEqual(['Recuento guardado: Queso queda en 25\u00a0kg.']);
  });

  it('IN-6: si el stock cambió, muestra el nuevo y hay que guardar otra vez', async () => {
    await abrir('RECUENTO', 10);
    let avisado = 0;
    fixture.componentInstance.desactualizado.subscribe(() => avisado++);
    await escribir('cantidad', '9');
    await guardar();
    const mensaje = 'El stock cambió mientras tanto. Revisá la cantidad y guardá de nuevo.';
    pedido().flush(
      { mensaje, detalles: ['stockVisto', '15.000'] },
      { status: 409, statusText: 'Conflict' },
    );
    await fixture.whenStable();
    expect(errores()).toEqual([mensaje]);
    expect(texto()).toContain('figuran 15 kg');
    expect(texto()).toContain('Diferencia: -6 kg.');
    expect(avisado).toBe(1);
    await guardar();
    const p = pedido();
    expect(p.request.body.stockVisto).toBe(15);
    p.flush({ stock: 9, cambio: -6 });
  });

  it('un error de un casillero se muestra en su lugar', async () => {
    await abrir('MERMA');
    await escribir('cantidad', '999999999999');
    await escribir('motivo', 'Rotura');
    await guardar();
    pedido().flush(
      { mensaje: 'La cantidad es demasiado grande. Revisala.', detalles: ['cantidad'] },
      { status: 400, statusText: 'Bad Request' },
    );
    await fixture.whenStable();
    expect(el.querySelector('#error-cantidad')!.textContent).toContain('demasiado grande');
  });
});
