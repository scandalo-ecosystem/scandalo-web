import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { of } from 'rxjs';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { environment } from '../../environments/environment';
import { Rol, ServicioNegocios } from '../negocios/servicio-negocios';
import { MenuPage } from './menu';
import { CartaEnCurso } from './servicio-cartas';
import { PanelesDeMargen, PlatoDestacado, PlatoListado } from './servicio-platos';

const URL = `${environment.apiUrl}/platos`;
const MILANESA: PlatoListado = {
  id: 'm',
  nombre: 'Milanesa napolitana',
  categoria: 'PRINCIPALES',
  activo: true,
  foto: 'https://storage/m.jpg',
  costoPorPorcion: 3820,
  conReceta: true,
  precioCarta: 12500,
  margen: { real: 69.44, foodCost: 30.56, nivel: 'EN_RANGO' },
};
const SALMON: PlatoDestacado = {
  id: 's',
  nombre: 'Salmón grillado',
  foto: 'https://storage/s.jpg',
  margen: { real: 52.73, foodCost: 47.27, nivel: 'CRITICO' },
};

/** Menú (Figma 09, CU-21, PC-1, PC-5). */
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

  function abrir(
    rol: Rol = 'ENCARGADO',
    paneles?: PanelesDeMargen | 'falla',
    carta: CartaEnCurso | null = null,
    insumo?: string,
  ): void {
    localStorage.clear();
    HTMLDialogElement.prototype.showModal = vi.fn();
    HTMLDialogElement.prototype.close = function () {
      this.dispatchEvent(new Event('close'));
    };
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    if (insumo) {
      TestBed.overrideProvider(ActivatedRoute, {
        useValue: { queryParamMap: of(convertToParamMap({ insumo })) },
      });
    }
    TestBed.inject(ServicioNegocios).lista.set([
      { id: 'n1', nombre: 'Donato', rubro: 'BAR', cuit: null, moneda: 'ARS', plan: 'BASICO', rol },
    ]);
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(MenuPage);
    el = fixture.nativeElement as HTMLElement;
    document.body.append(el);
    fixture.detectChanges();
    if (rol === 'COCINERO') return;
    if (rol === 'DUENO') http.expectOne(`${environment.apiUrl}/cartas/actual`).flush(carta);
    const margenes = http.expectOne(`${URL}/margenes`);
    if (paneles === 'falla') margenes.error(new ProgressEvent('error'));
    else margenes.flush(paneles ?? { menores: [], mayores: [] });
  }

  afterEach(() => {
    http.verify();
    el.remove();
  });

  it('muestra cada plato con su costo, o por qué no lo tiene', async () => {
    abrir();
    await responder([
      MILANESA,
      { ...MILANESA, id: 'r', nombre: 'Risotto', foto: null, costoPorPorcion: null, margen: null },
      {
        ...MILANESA,
        id: 'f',
        nombre: 'Flan',
        activo: false,
        costoPorPorcion: null,
        conReceta: false,
        precioCarta: null,
        margen: null,
      },
    ]);
    const tarjetas = [...el.querySelectorAll('.platos li')].map((l) =>
      l.textContent!.replace(/\s+/g, ' ').trim(),
    );
    expect(tarjetas[0]).toMatch(
      /Platos principales.*Activo.*Milanesa napolitana.*Costo.*\$ ?3\.820.*Precio.*\$ ?12\.500.*Margen.*69,4%/,
    );
    expect(tarjetas[1]).toContain('Costo incompleto');
    expect(tarjetas[2]).toMatch(/Inactivo.*Sin receta.*Sin precio.*Margen\s?—/);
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

  it('destaca los de menor y mayor margen, y «Ver todos» ordena la lista', async () => {
    abrir('DUENO', { menores: [SALMON], mayores: [{ ...SALMON, id: 'm', nombre: 'Limonada' }] });
    await responder([MILANESA]);
    expect(texto()).toMatch(/Platos con menor margen.*Salmón grillado\s?52,7%/);
    expect(texto()).toMatch(/Platos con mayor margen.*Limonada/);
    expect(el.querySelector('app-margenes a')!.getAttribute('href')).toBe('/menu/s');
    el.querySelector('app-margenes img')!.dispatchEvent(new Event('error'));
    await fixture.whenStable();
    expect(el.querySelectorAll('app-margenes img')).toHaveLength(1);

    await tocar('Postres');
    await responder([]);
    await tocar('Ver todos');
    const p = await responder([MILANESA]);
    expect([p.get('orden'), p.get('activo'), p.get('categoria')]).toEqual([
      'margen_asc',
      'true',
      '',
    ]);
    expect(texto()).toContain('Ordenados por margen, de menor a mayor.');
    await tocar('Volver al orden habitual');
    const q = await responder([MILANESA]);
    expect([q.get('orden'), q.get('activo')]).toEqual(['', null]);
  });

  it('si los paneles no cargan, el Menú funciona igual', async () => {
    abrir('DUENO', 'falla');
    await responder([MILANESA]);
    expect(texto()).toContain('Milanesa napolitana');
    expect(el.querySelector('app-margenes section')).toBeNull();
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

  it('AN-2: con un insumo en la dirección, muestra los platos que lo usan', async () => {
    abrir('ENCARGADO', undefined, null, 'aceite');
    const r = pedido();
    expect(r.request.params.get('insumo')).toBe('aceite');
    r.flush({ platos: [], total: 0, insumo: 'Aceite de girasol' });
    await fixture.whenStable();
    expect(texto()).toContain('Platos que usan Aceite de girasol. Ver todos los platos');
    expect(texto()).toContain('Ningún plato usa este insumo.');
  });

  /** Lo que le llega al Cocinero: sin costos, precios ni estado. */
  const deCocina = (nombre: string, conReceta: boolean) =>
    ({ id: nombre, nombre, categoria: 'POSTRES', foto: null, conReceta }) as PlatoListado;

  it('PC-7: el Cocinero ve los platos sin costos ni precios, y solo puede consultarlos', async () => {
    abrir('COCINERO');
    await responder([deCocina('Flan', true), deCocina('Budín', false)]);
    const tarjetas = [...el.querySelectorAll('.platos li')].map((l) => l.textContent?.trim());
    expect(tarjetas[0]).toMatch(/^Postres\s*Flan$/);
    expect(tarjetas[1]).toMatch(/^Postres\s*Sin receta\s*Budín$/);
    expect(texto()).toContain('Las recetas de la carta');
    expect(texto()).not.toMatch(/Costo|Precio|Margen|Nuevo plato|Duplicar|Filtros|activo/i);
  });

  it('el Cocinero filtra por categoría y, sin platos, no se le ofrece crear', async () => {
    abrir('COCINERO');
    await responder([]);
    expect(texto()).toContain('Todavía no hay platos en la carta.');
    expect(texto()).not.toContain('Crear el primero');
    await tocar('Postres');
    expect((await responder([])).get('categoria')).toBe('POSTRES');
    expect(texto()).toContain('No encontramos platos con esa búsqueda.');
  });

  it('PC-6: solo el Dueño importa la carta y ve cómo va', async () => {
    const carta = {
      id: 'c',
      estado: 'POR_REVISAR' as const,
      motivo: null,
      cargada: '',
      platos: [],
    };
    abrir('DUENO', undefined, carta);
    await responder([]);
    expect(texto()).toContain('Importar desde imagen');
    expect(texto()).toContain('Tu carta ya está leída.');
    expect(el.querySelectorAll('a[href="/menu/importar"]').length).toBe(2);
  });

  it('PC-6: al Encargado no se le ofrece', async () => {
    abrir('ENCARGADO');
    await responder([MILANESA]);
    expect(texto()).not.toContain('Importar desde imagen');
  });
});
