import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { environment } from '../../environments/environment';
import { Rol, ServicioNegocios } from '../negocios/servicio-negocios';
import { MenuPage } from './menu';
import { PlatoListado } from './servicio-platos';

const URL = `${environment.apiUrl}/platos`;
const MILANESA: PlatoListado = {
  id: 'm',
  nombre: 'Milanesa napolitana',
  categoria: 'PRINCIPALES',
  activo: true,
  foto: 'https://storage/m.jpg',
  costoPorPorcion: 3820,
  conReceta: true,
};

/** Menú (Figma 09, CU-21, PC-1). */
describe('MenuPage', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<MenuPage>;
  let el: HTMLElement;

  const texto = () => el.textContent?.replace(/\s+/g, ' ') ?? '';
  const pedido = () => http.expectOne((r) => r.url === URL && r.method === 'GET');
  const tocar = async (nombre: string) => {
    [...el.querySelectorAll('button')]
      .find((b) => b.textContent?.trim().startsWith(nombre))!
      .click();
    await fixture.whenStable();
  };

  async function responder(platos: PlatoListado[], total = platos.length) {
    const r = pedido();
    r.flush({ platos, total });
    await fixture.whenStable();
    return r.request.params;
  }

  function abrir(rol: Rol = 'ENCARGADO'): void {
    localStorage.clear();
    HTMLDialogElement.prototype.showModal = vi.fn();
    HTMLDialogElement.prototype.close = function () {
      this.dispatchEvent(new Event('close'));
    };
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    TestBed.inject(ServicioNegocios).lista.set([
      { id: 'n1', nombre: 'Donato', rubro: 'BAR', cuit: null, moneda: 'ARS', plan: 'BASICO', rol },
    ]);
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(MenuPage);
    el = fixture.nativeElement as HTMLElement;
    document.body.append(el);
  }

  afterEach(() => {
    http.verify();
    el.remove();
  });

  it('muestra cada plato con su costo, o por qué no lo tiene', async () => {
    abrir();
    await responder([
      MILANESA,
      { ...MILANESA, id: 'r', nombre: 'Risotto', foto: null, costoPorPorcion: null },
      {
        ...MILANESA,
        id: 'f',
        nombre: 'Flan',
        activo: false,
        costoPorPorcion: null,
        conReceta: false,
      },
    ]);
    const tarjetas = [...el.querySelectorAll('.platos li')].map((l) =>
      l.textContent!.replace(/\s+/g, ' ').trim(),
    );
    expect(tarjetas[0]).toMatch(
      /Platos principales.*Activo.*Milanesa napolitana.*Costo.*\$ ?3\.820/,
    );
    expect(tarjetas[1]).toContain('Costo incompleto');
    expect(tarjetas[2]).toMatch(/Inactivo.*Sin receta/);
    expect(el.querySelector('.platos a')!.getAttribute('href')).toBe('/menu/m');
    expect(texto()).toContain('Mostrando 1-3 de 3 platos');
  });

  it('filtra por categoría y por estado, y avisa si no hay resultados', async () => {
    abrir();
    await responder([MILANESA], 20);
    await tocar('Postres');
    expect((await responder([MILANESA])).get('categoria')).toBe('POSTRES');
    await tocar('Filtros');
    await tocar('Inactivos');
    const p = await responder([]);
    expect(p.get('activo')).toBe('false');
    expect(p.get('pagina')).toBe('1');
    expect(texto()).toContain('No encontramos platos con esa búsqueda.');
    expect(el.querySelector('.opciones')).toBeNull();
  });

  it('busca mientras se escribe', async () => {
    abrir();
    await responder([MILANESA]);
    const caja = el.querySelector('input')!;
    caja.value = 'mila';
    caja.dispatchEvent(new Event('input'));
    await new Promise((r) => setTimeout(r, 320));
    expect((await responder([MILANESA])).get('buscar')).toBe('mila');
  });

  it('sin platos invita a crear el primero', async () => {
    abrir();
    await responder([]);
    expect(texto()).toContain('Todavía no cargaste platos.');
    expect(texto()).not.toContain('Duplicar plato');
  });

  it('si no carga, se puede reintentar', async () => {
    abrir();
    pedido().error(new ProgressEvent('error'));
    await fixture.whenStable();
    expect(texto()).toContain('No pudimos cargar tus platos.');
    await tocar('Reintentar');
    await responder([MILANESA]);
    expect(texto()).toContain('Milanesa napolitana');
  });

  it('una foto que no carga se reemplaza por el ícono', async () => {
    abrir();
    await responder([MILANESA]);
    el.querySelector('img')!.dispatchEvent(new Event('error'));
    await fixture.whenStable();
    expect(el.querySelector('.foto img')).toBeNull();
    expect(el.querySelector('.foto svg')).not.toBeNull();
  });

  it('duplica el plato elegido y abre la copia', async () => {
    abrir();
    await responder([MILANESA]);
    const ir = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    await tocar('Duplicar plato');
    await responder([MILANESA]);
    const lista = el.querySelector<HTMLSelectElement>('#original')!;
    lista.value = 'm';
    lista.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    el.querySelector<HTMLButtonElement>('dialog .principal')!.click();
    http.expectOne({ method: 'POST', url: `${URL}/m/duplicar` }).flush({ id: 'copia' });
    expect(ir).toHaveBeenCalledWith(['/menu', 'copia']);
  });

  it('el Cocinero todavía no ve platos ni costos', () => {
    abrir('COCINERO');
    fixture.detectChanges();
    expect(texto()).toContain('Las recetas para la cocina todavía no están disponibles.');
    expect(texto()).not.toContain('Nuevo plato');
  });
});
