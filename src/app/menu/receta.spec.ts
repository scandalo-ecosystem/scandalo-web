import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { environment } from '../../environments/environment';
import { conEscandallo, conReceta } from '../negocios/guardas';
import { Rol, ServicioNegocios } from '../negocios/servicio-negocios';
import { ServicioSesion } from '../sesion/sesion';
import { RecetaPage } from './receta';
import { Receta } from './servicio-platos';

const MILANESA: Receta = {
  id: 'm',
  nombre: 'Milanesa napolitana',
  categoria: 'PRINCIPALES',
  foto: 'https://storage/m.jpg',
  porciones: 4,
  items: [
    { nombre: 'Aceite', cantidad: 200, unidad: 'ML', limpia: null },
    { nombre: 'Huevos', cantidad: 3, unidad: 'UNIDAD', limpia: null },
    { nombre: 'Limón', cantidad: 1, unidad: 'UNIDAD', limpia: 0.5 },
    { nombre: 'Papas', cantidad: 1.25, unidad: 'KG', limpia: 1 },
  ],
};

/** Receta para la cocina (CU-25, PC-7, CP-11.1). */
describe('RecetaPage', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  const el = () => harness.routeNativeElement as HTMLElement;
  const texto = () => el().textContent?.replace(/\s+/g, ' ') ?? '';
  const pedido = (id = 'm') => http.expectOne(`${environment.apiUrl}/platos/${id}`);

  async function abrir(url = '/menu/m/receta', rol: Rol = 'COCINERO') {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([
          { path: 'menu/:id', children: [], canActivate: [conEscandallo] },
          { path: 'menu/:id/receta', component: RecetaPage, canActivate: [conReceta] },
        ]),
      ],
    });
    vi.spyOn(TestBed.inject(ServicioSesion), 'iniciada').mockReturnValue(true);
    TestBed.inject(ServicioNegocios).lista.set([
      {
        id: 'n1',
        nombre: 'Donato',
        rubro: 'BAR',
        cuit: null,
        moneda: 'ARS',
        plan: 'AVANZADO',
        rol,
      },
    ]);
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create(url);
  }

  const mostrar = async (r: Partial<Receta> = {}) => {
    pedido().flush({ ...MILANESA, ...r });
    await harness.fixture.whenStable();
  };

  it('muestra las porciones y cada insumo con su cantidad', async () => {
    await abrir();
    expect(texto()).toContain('Cargando…');
    await mostrar();
    expect(el().querySelector('h1')!.textContent).toBe('Milanesa napolitana');
    expect(texto()).toContain('Platos principales Rinde 4 porciones');
    expect(
      [...el().querySelectorAll('li')].map((l) => l.textContent?.replace(/\s+/g, ' ').trim()),
    ).toEqual([
      'Aceite200 ml',
      'Huevos3 unidades',
      'Limón1 unidadlimpio: 0,500 unidades',
      'Papas1,250 kglimpio: 1 kg',
    ]);
    expect(el().querySelectorAll('button')).toHaveLength(0);
  });

  it('avisa si todavía no tiene receta y tolera una foto caída', async () => {
    await abrir();
    await mostrar({ items: [], porciones: 1 });
    expect(texto()).toContain('Rinde 1 porción');
    expect(texto()).toContain('Este plato todavía no tiene la receta cargada.');
    el().querySelector('img')!.dispatchEvent(new Event('error'));
    await harness.fixture.whenStable();
    expect(el().querySelector('img')).toBeNull();
  });

  it('avisa si el plato no existe o salió de la carta, y si falla el servidor', async () => {
    await abrir();
    pedido().flush(null, { status: 404, statusText: '' });
    await harness.fixture.whenStable();
    expect(texto()).toContain('No encontramos este plato.');
    await harness.navigateByUrl('/menu/x/receta');
    pedido('x').flush({ mensaje: 'Falló.' }, { status: 500, statusText: '' });
    await harness.fixture.whenStable();
    expect(texto()).toContain('Falló.');
  });

  it('el mismo enlace lleva al Cocinero a la receta y a los demás al escandallo', async () => {
    await abrir('/menu/m');
    await mostrar();
    expect(TestBed.inject(Router).url).toBe('/menu/m/receta');
  });

  it('el Encargado que abre una receta va al escandallo', async () => {
    await abrir('/menu/m/receta', 'ENCARGADO');
    expect(TestBed.inject(Router).url).toBe('/menu/m');
    http.verify();
  });
});
