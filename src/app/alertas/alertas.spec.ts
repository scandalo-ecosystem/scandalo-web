import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { environment } from '../../environments/environment';
import { Plan, Rol, ServicioNegocios } from '../negocios/servicio-negocios';
import { AlertasPage, cuando } from './alertas';
import { Alerta, Bandeja } from './servicio-alertas';

const URL = `${environment.apiUrl}/alertas`;
const ACEITE: Alerta = {
  id: 'a1',
  tipo: 'AUMENTO_PRECIO',
  severidad: 'CRITICAL',
  titulo: 'Aceite de girasol aumentó 18,0%',
  mensaje: 'Pasó de $ 2.000 a $ 2.360 por litro. Afecta el costo de 6 platos.',
  entidadId: 'aceite',
  estado: null,
  leida: false,
  resuelta: false,
  fecha: '2026-12-23T12:12:00Z',
};
const SALMON: Alerta = {
  ...ACEITE,
  id: 'a2',
  tipo: 'MARGEN_EN_RIESGO',
  severidad: 'WARNING',
  titulo: 'Salmón grillado quedó debajo del margen objetivo',
  mensaje: 'Margen actual 60,0%, objetivo 65,0%.',
  entidadId: 'salmon',
  leida: true,
};

/** Bandeja de alertas (Figma 13, CU-27, AN-2, AN-5). */
describe('AlertasPage', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<AlertasPage>;
  let el: HTMLElement;

  const texto = () => el.textContent?.replace(/\s+/g, ' ') ?? '';
  const boton = (nombre: string) =>
    [...el.querySelectorAll('button')].find((b) => b.textContent?.trim().startsWith(nombre));
  const tocar = async (nombre: string) => {
    boton(nombre)!.click();
    await fixture.whenStable();
  };
  const pedido = () => http.expectOne((r) => r.url === URL && r.method === 'GET');

  async function responder(alertas: Alerta[], total = alertas.length) {
    const r = pedido();
    const datos: Bandeja = {
      alertas,
      total,
      cantidades: {
        todas: total,
        sinLeer: alertas.filter((a) => !a.leida).length,
        altas: 1,
        medias: 1,
        bajas: 0,
      },
    };
    r.flush(datos);
    await fixture.whenStable();
    return r.request.params;
  }

  const contar = () => http.expectOne(`${URL}/sin-leer`).flush({ cantidad: 0 });

  function abrir(rol: Rol = 'DUENO', plan: Plan = 'BASICO'): void {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    TestBed.inject(ServicioNegocios).lista.set([
      { id: 'n1', nombre: 'Donato', rubro: 'BAR', cuit: null, moneda: 'ARS', plan, rol },
    ]);
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AlertasPage);
    el = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    const configuracion = http.match(`${URL}/configuracion`);
    // Solo el Dueño configura (AN-4).
    expect(configuracion.length).toBe(rol === 'DUENO' ? 1 : 0);
    configuracion.forEach((r) =>
      r.flush({ umbral: 5, precio: true, margen: true, stock: true, resumen: true }),
    );
  }

  afterEach(() => http.verify());

  it('muestra cada alerta con su severidad y adónde ir a corregirla', async () => {
    abrir();
    const p = await responder([ACEITE, SALMON]);
    expect(p.get('resuelta')).toBe('false');
    expect(p.has('leida')).toBe(false);
    const filas = [...el.querySelectorAll('li')];
    expect(filas[0].textContent).toContain('Sin leer');
    expect(filas[0].textContent).toContain('Alta');
    expect(filas[0].querySelector('a')!.getAttribute('href')).toBe('/menu?insumo=aceite');
    expect(filas[1].textContent).not.toContain('Sin leer');
    expect(filas[1].querySelector('a')!.getAttribute('href')).toBe('/menu/salmon');
    expect(texto()).toContain('Todas (2)');
    expect(texto()).toContain('Mostrando 1-2 de 2 alertas');
  });

  it('AN-2: una de stock lleva al insumo', async () => {
    abrir();
    await responder([{ ...ACEITE, tipo: 'STOCK_BAJO' }]);
    const enlace = el.querySelector('li a')!;
    expect(enlace.textContent?.trim()).toBe('Ver insumo');
    expect(enlace.getAttribute('href')).toBe('/insumos/aceite');
    expect(el.querySelector('select')!.textContent).toContain('Stock bajo');
  });

  it('CU-14: con el plan avanzado, una de stock lleva a armar el pedido', async () => {
    abrir('ENCARGADO', 'AVANZADO');
    const stock = { ...ACEITE, tipo: 'STOCK_BAJO' as const };
    await responder([stock, { ...stock, id: 'otra', resuelta: true }]);
    expect(
      [...el.querySelectorAll('li a')].map((a) => [a.textContent?.trim(), a.getAttribute('href')]),
    ).toEqual([
      ['Armar pedido', '/proveedores/pedidos/nuevo?insumo=aceite'],
      ['Ver insumo', '/insumos/aceite'],
    ]);
  });

  it('un comprobante lleva a su revisión, a la carga a mano o al detalle', async () => {
    abrir('ENCARGADO');
    const de = (estado: Alerta['estado']): Alerta => ({
      ...ACEITE,
      id: estado!,
      tipo: 'OCR_PENDIENTE',
      entidadId: 'c1',
      estado,
    });
    await responder([de('POR_REVISAR'), de('CON_ERROR'), de('CONFIRMADO')]);
    const enlaces = [...el.querySelectorAll('li a')].map((a) => [
      a.textContent?.trim(),
      a.getAttribute('href'),
    ]);
    expect(enlaces).toEqual([
      ['Revisar', '/facturas/c1/revisar'],
      ['Cargar a mano', '/facturas/c1/revisar'],
      ['Ver detalle', '/facturas/c1'],
    ]);
    expect(el.querySelector('select')!.textContent).toContain('Facturas y remitos');
  });

  it('filtra por estado, severidad y tipo', async () => {
    abrir();
    await responder([ACEITE]);
    await tocar('Sin leer');
    expect((await responder([ACEITE])).get('leida')).toBe('false');
    await tocar('Alta');
    const alta = await responder([ACEITE]);
    expect(alta.get('severidad')).toBe('CRITICAL');
    expect(alta.has('leida')).toBe(false);
    await tocar('Resueltas');
    expect((await responder([{ ...ACEITE, resuelta: true, leida: true }])).get('resuelta')).toBe(
      'true',
    );
    expect(boton('Marcar resuelta')).toBeUndefined();
    const tipo = el.querySelector('select')!;
    tipo.value = 'MARGEN_EN_RIESGO';
    tipo.dispatchEvent(new Event('change'));
    expect((await responder([])).get('tipo')).toBe('MARGEN_EN_RIESGO');
    expect(texto()).toContain('No hay alertas con ese filtro.');
  });

  it('marca leída, resuelta y todas; después vuelve a consultar', async () => {
    abrir();
    await responder([ACEITE]);
    await tocar('Marcar leída');
    const leida = http.expectOne({ method: 'PATCH', url: `${URL}/a1` });
    expect(leida.request.body).toEqual({ resuelta: false });
    leida.flush(null);
    contar();
    await responder([ACEITE]);
    await tocar('Marcar todas leídas');
    http.expectOne({ method: 'POST', url: `${URL}/leidas` }).flush(null);
    contar();
    await responder([ACEITE]);
    await tocar('Marcar resuelta');
    const resuelta = http.expectOne({ method: 'PATCH', url: `${URL}/a1` });
    expect(resuelta.request.body).toEqual({ resuelta: true });
    resuelta.flush(null);
    contar();
    await responder([]);
    expect(texto()).toContain('No tenés alertas pendientes.');
    expect(boton('Marcar todas leídas')).toBeUndefined();
  });

  it('si no se pudo guardar, lo dice y la alerta sigue', async () => {
    abrir();
    await responder([ACEITE]);
    await tocar('Marcar resuelta');
    http.expectOne(`${URL}/a1`).flush({}, { status: 500, statusText: 'x' });
    await fixture.whenStable();
    expect(texto()).toContain('No pudimos guardar el cambio. Probá de nuevo.');
    expect(texto()).toContain('Aceite de girasol');
  });

  it('si falla la consulta, ofrece reintentar', async () => {
    abrir();
    pedido().error(new ProgressEvent('error'));
    await fixture.whenStable();
    expect(texto()).toContain('No pudimos cargar tus alertas.');
    await tocar('Reintentar');
    await responder([ACEITE]);
    expect(texto()).toContain('Aceite de girasol');
  });

  it('si la última página quedó vacía, vuelve a la anterior', async () => {
    abrir();
    await responder([ACEITE], 21);
    await tocar('2');
    expect((await responder([], 20)).get('pagina')).toBe('2');
    expect((await responder([ACEITE], 20)).get('pagina')).toBe('1');
  });

  it('AN-5: al Encargado no se le ofrece el tipo de margen', async () => {
    abrir('ENCARGADO');
    await responder([ACEITE]);
    expect(el.querySelector('select')!.textContent).not.toContain('Margen');
  });

  it('dice cuándo fue', () => {
    const ahora = new Date(2026, 11, 23, 10, 0);
    expect(cuando(new Date(2026, 11, 23, 9, 12).toISOString(), ahora)).toBe('Hoy, 09:12');
    expect(cuando(new Date(2026, 11, 22, 23, 50).toISOString(), ahora)).toBe('Ayer, 23:50');
    expect(cuando(new Date(2026, 11, 1, 8, 0).toISOString(), ahora)).toBe('01/12/2026');
  });
});
