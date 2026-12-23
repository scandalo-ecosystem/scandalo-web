import { Page, Route, expect, test } from './base';

/** CU-21, CU-23, PC-1, PC-2, PC-3, PC-5, PC-7, CU-25, CP-07, CP-08 y CP-11.1. Menú y escandallo, con el backend simulado. */
const API = 'http://localhost:8080';
const FOTO = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);
const INSUMOS = [
  {
    id: 'carne',
    nombre: 'Carne vacuna para milanesa',
    categoria: 'CARNES',
    unidad: 'KG',
    precio: 8400,
  },
  { id: 'papas', nombre: 'Papas', categoria: 'VERDURAS', unidad: 'KG', precio: 1000 },
];

/** Lo que el backend le manda al Cocinero; que no haya costos se prueba en PlatosIntegracionTest. */
const RECETA = {
  id: 'm',
  nombre: 'Milanesa napolitana',
  categoria: 'PRINCIPALES',
  foto: null,
  porciones: 4,
  items: [
    { nombre: 'Carne vacuna para milanesa', cantidad: 0.8, unidad: 'KG', limpia: null },
    { nombre: 'Huevos', cantidad: 3, unidad: 'UNIDAD', limpia: null },
    { nombre: 'Papas', cantidad: 0.25, unidad: 'KG', limpia: 0.2 },
  ],
};
const DE_COCINA = [
  { id: 'f', nombre: 'Flan casero', categoria: 'POSTRES', foto: null, conReceta: false },
  { id: 'm', nombre: 'Milanesa napolitana', categoria: 'PRINCIPALES', foto: null, conReceta: true },
];

interface Item {
  ingredienteId: string;
  cantidad: string | null;
  unidad: string;
  merma: string | null;
}
interface Datos {
  nombre: string;
  categoria: string;
  activo: boolean;
  porciones: string | null;
  margenObjetivo: string | null;
  items: Item[];
}

/** Imita la cuenta del backend; la de verdad se prueba en EscandalloTest. */
function costos(d: Pick<Datos, 'porciones' | 'margenObjetivo' | 'items'>) {
  const items = d.items.map((i) => {
    const insumo = INSUMOS.find((x) => x.id === i.ingredienteId)!;
    const factor = i.unidad === 'G' ? 0.001 : 1;
    const cantidad = i.cantidad === null ? null : Number(i.cantidad);
    const merma = Number(i.merma ?? 0);
    return {
      ingredienteId: insumo.id,
      nombre: insumo.nombre,
      unidadInsumo: insumo.unidad,
      precio: insumo.precio,
      cantidad,
      unidad: i.unidad,
      merma,
      neta: cantidad === null ? null : cantidad * (1 - merma / 100),
      costo: cantidad === null ? null : cantidad * factor * insumo.precio,
      peso: null as number | null,
    };
  });
  const total = items.reduce((s, i) => s + (i.costo ?? 0), 0);
  items.forEach((i) => (i.peso = total && i.costo !== null ? (i.costo / total) * 100 : null));
  const listo = items.length > 0 && items.every((i) => i.costo !== null) && !!d.porciones;
  const porcion = listo ? total / Number(d.porciones) : null;
  return {
    costo: listo ? total : null,
    costoPorPorcion: porcion,
    precioSugerido:
      porcion !== null && d.margenObjetivo !== null
        ? Math.round((porcion / (1 - Number(d.margenObjetivo) / 100)) * 100) / 100
        : null,
    items,
  };
}

/** También imita al backend: la cuenta de verdad se prueba en MargenTest. */
function margen(costo: number | null, precio: number | null, objetivo = 65) {
  if (costo === null || !precio) return null;
  const real = Math.round((1 - costo / precio) * 10000) / 100;
  const nivel = real >= objetivo ? 'EN_RANGO' : real >= objetivo - 10 ? 'BAJO' : 'CRITICO';
  return { real, foodCost: Math.round((costo / precio) * 10000) / 100, nivel };
}

const json = (route: Route, cuerpo: unknown, status = 200) =>
  route.fulfill({ status, json: cuerpo as object });

async function entrar(page: Page, rol = 'DUENO') {
  const platos = new Map<string, Datos & { foto: string | null; precio: number | null }>();
  const ver = (id: string) => {
    const p = platos.get(id)!;
    const c = costos(p);
    return {
      id,
      nombre: p.nombre,
      categoria: p.categoria,
      activo: p.activo,
      foto: p.foto,
      porciones: Number(p.porciones),
      margenObjetivo: Number(p.margenObjetivo),
      costos: c,
      precioCarta: p.precio,
      precioDesde: p.precio && '2026-12-22T15:00:00Z',
      margen: margen(c.costoPorPorcion, p.precio),
      variacion: c.costoPorPorcion === null ? null : 4.7,
    };
  };
  await page.route(`${API}/me`, (r) => json(r, { id: 'u1', email: 'a@b.com', nombre: 'Ana' }));
  await page.route(`${API}/me/negocios`, (r) =>
    json(r, [{ id: 'n1', nombre: 'Donato', moneda: 'ARS', plan: 'BASICO', rol }]),
  );
  await page.route(/:8080\/ingredientes/, (r) => {
    if (r.request().url().endsWith('/categorias')) return json(r, []);
    const buscar = new URL(r.request().url()).searchParams.get('buscar')!.toLowerCase();
    const insumos = INSUMOS.filter((i) => i.nombre.toLowerCase().includes(buscar));
    return json(r, { insumos, total: insumos.length });
  });
  await page.route(/:8080\/platos/, (r) => {
    const url = new URL(r.request().url());
    const [, , id, accion] = url.pathname.split('/');
    const metodo = r.request().method();
    if (id === 'calculo') {
      const d = r.request().postDataJSON() as Datos & {
        precioCarta: number | null;
        precioNuevo: string | null;
      };
      const c = costos(d);
      const hoy = margen(c.costoPorPorcion, d.precioCarta);
      const simulado = margen(c.costoPorPorcion, Number(d.precioNuevo));
      const diferencia = hoy && simulado ? simulado.real - hoy.real : null;
      return json(r, { ...c, margen: hoy, simulado, diferencia });
    }
    if (id === 'margenes') {
      const menores = [...platos.keys()].map(ver).filter((p) => p.margen);
      return json(r, { menores, mayores: [] });
    }
    if (accion === 'precio-carta') {
      platos.get(id)!.precio = Number(r.request().postDataJSON().precio);
      return json(r, ver(id));
    }
    if (accion === 'foto') {
      platos.get(id)!.foto = `data:image/png;base64,${FOTO.toString('base64')}`;
      return json(r, { foto: platos.get(id)!.foto });
    }
    if (accion === 'duplicar') {
      const original = platos.get(id)!;
      platos.set('copia', {
        ...original,
        nombre: `${original.nombre} (copia)`,
        foto: null,
        precio: null,
      });
      return json(r, ver('copia'), 201);
    }
    if (metodo === 'POST' || metodo === 'PUT') {
      const clave = id ?? 'p1';
      const datos = r.request().postDataJSON() as Datos;
      platos.set(clave, {
        ...datos,
        foto: platos.get(clave)?.foto ?? null,
        precio: platos.get(clave)?.precio ?? null,
      });
      return json(r, ver(clave), id ? 200 : 201);
    }
    if (metodo === 'DELETE') {
      platos.delete(id);
      return r.fulfill({ status: 204 });
    }
    if (rol === 'COCINERO') return json(r, id ? RECETA : { platos: DE_COCINA, total: 2 });
    if (id) return json(r, ver(id));
    const activo = url.searchParams.get('activo');
    const lista = [...platos.keys()]
      .map((clave) => ({ ...ver(clave), conReceta: !!platos.get(clave)!.items.length }))
      .filter((p) => !activo || String(p.activo) === activo)
      .map((p) => ({ ...p, costoPorPorcion: p.costos.costoPorPorcion }));
    return json(r, { platos: lista, total: lista.length });
  });
  await page.goto('/ingresar');
  await page.evaluate(() =>
    localStorage.setItem(
      'scandalo.sesion',
      JSON.stringify({ tokenAcceso: 'a', tokenRenovacion: 'r', vence: '2099-01-01T00:00:00Z' }),
    ),
  );
  await page.goto('/menu');
}

const desborde = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

async function agregar(page: Page, insumo: string, cantidad: string) {
  await page.getByRole('button', { name: 'Agregar insumo' }).click();
  const ventana = page.getByRole('dialog');
  await ventana.getByRole('searchbox').fill(insumo.slice(0, 4));
  await ventana.getByRole('button', { name: insumo }).click();
  await expect(ventana).toBeHidden();
  const casillero = page.getByRole('textbox', { name: `Cantidad de ${insumo}` });
  await expect(casillero).toBeFocused();
  await casillero.fill(cantidad);
}

test('CU-21: crea un plato con foto, ve el costo, lo duplica y lo elimina', async ({ page }) => {
  await entrar(page);
  await expect(page.getByText('Todavía no cargaste platos.')).toBeVisible();
  expect(await desborde(page)).toBeLessThanOrEqual(0);
  await page.getByRole('link', { name: 'Crear el primero' }).click();

  await page.getByLabel('Nombre').fill('Milanesa napolitana');
  await agregar(page, 'Carne vacuna para milanesa', '200');
  await page
    .getByRole('combobox', { name: 'Unidad de Carne vacuna para milanesa' })
    .selectOption('g');
  await agregar(page, 'Papas', '0,25');
  await page.getByRole('textbox', { name: 'Merma de Papas' }).fill('20');
  await expect(page.getByText('Cantidad neta: 0,2 kg')).toBeVisible();
  // 200 g a $ 8.400 el kg son $ 1.680 (CP-08.5).
  await expect(page.getByRole('row', { name: /Carne vacuna/ })).toContainText('1.680');
  await expect(page.getByRole('region', { name: 'Costo por porción' })).toContainText('1.930');
  await expect(page.getByRole('region', { name: 'Precio sugerido' })).toContainText('5.514,29');
  await expect(page.getByRole('region', { name: 'Composición del costo' })).toContainText('87,0%');
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'mila.png', mimeType: 'image/png', buffer: FOTO });
  await expect(page.getByRole('img', { name: 'Foto del plato' })).toBeVisible();
  expect(await desborde(page)).toBeLessThanOrEqual(0);

  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByText('Plato guardado.')).toBeVisible();
  await expect(page).toHaveURL(/\/menu\/p1$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Milanesa napolitana');

  await page.getByRole('button', { name: 'Duplicar' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Milanesa napolitana (copia)');
  await page.getByRole('button', { name: 'Eliminar plato' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Eliminar' }).click();

  await expect(page).toHaveURL(/\/menu$/);
  await expect(page.getByRole('listitem').filter({ hasText: 'Milanesa' })).toHaveCount(1);
  await expect(page.getByRole('listitem').filter({ hasText: 'Milanesa' })).toContainText('1.930');
  expect(await desborde(page)).toBeLessThanOrEqual(0);
});

test('CU-23: simula un precio, lo aplica y ve el margen en el Menú', async ({ page }) => {
  await entrar(page);
  await page.getByRole('link', { name: 'Crear el primero' }).click();
  await page.getByLabel('Nombre').fill('Milanesa napolitana');
  await agregar(page, 'Papas', '3,82');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page).toHaveURL(/\/menu\/p1$/);

  const casillero = page.getByRole('textbox', { name: 'Nuevo precio de carta' });
  const aplicar = page.getByRole('button', { name: 'Aplicar precio de carta' });
  await casillero.fill('12.500');
  await aplicar.click();
  await expect(page.getByText('Precio de carta actualizado.')).toBeVisible();
  // CP-08.3 y CP-08.4.
  await expect(page.getByRole('region', { name: 'Margen real' })).toContainText('69,4%');
  await casillero.fill('13.500');
  const simulador = page.getByRole('region', { name: 'Simular precio' });
  await expect(simulador).toContainText('71,7%');
  await expect(simulador).toContainText('+2,3 pts');
  await expect(simulador).toContainText('28,3% (hoy 30,6%)');
  await expect(page.getByRole('region', { name: 'Precio de carta', exact: true })).toContainText(
    '12.500',
  );
  expect(await desborde(page)).toBeLessThanOrEqual(0);

  await page.getByRole('link', { name: 'Menú' }).first().click();
  const panel = page.getByRole('region', { name: 'Platos con menor margen' });
  await expect(panel).toContainText('69,4%');
  await panel.getByRole('button', { name: 'Ver todos' }).click();
  await expect(page.getByText('Ordenados por margen, de menor a mayor.')).toBeVisible();
  expect(await desborde(page)).toBeLessThanOrEqual(0);
});

test('PC-4: el costo muestra su variación de 30 días', async ({ page }) => {
  await entrar(page);
  await page.goto('/menu/nuevo');
  await page.getByLabel('Nombre', { exact: true }).fill('Papas fritas');
  await agregar(page, 'Papas', '0,25');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Costo por porción' })).toContainText(
    '+4,7% vs. hace 30 días',
  );
});

test('CP-07: los valores fuera de rango se marcan y no se guardan', async ({ page }) => {
  await entrar(page);
  await page.getByRole('link', { name: 'Nuevo plato' }).first().click();
  await page.getByLabel('Nombre').fill('Papas fritas');
  await agregar(page, 'Papas', '0');
  const invalidos = {
    'Margen objetivo (%)': ['95,01', '95'],
    Porciones: ['0', '1'],
    'Merma de Papas': ['100', '99'],
    'Cantidad de Papas': ['0', '0,001'],
  };
  for (const [campo, [malo]] of Object.entries(invalidos)) await page.getByLabel(campo).fill(malo);
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByText('Hay datos para corregir')).toBeVisible();
  for (const [campo, [, bueno]] of Object.entries(invalidos)) {
    await expect(page.getByLabel(campo)).toHaveAttribute('aria-invalid', 'true');
    await page.getByLabel(campo).fill(bueno);
    await expect(page.getByLabel(campo)).toHaveAttribute('aria-invalid', 'false');
  }
  expect(await desborde(page)).toBeLessThanOrEqual(0);
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.getByText('Plato guardado.')).toBeVisible();
});

test('CP-11.1: el Cocinero ve la receta sin costos ni precios', async ({ page }) => {
  await entrar(page, 'COCINERO');
  await expect(page.getByRole('list', { name: 'Platos' }).getByRole('listitem')).toHaveCount(2);
  await expect(page.getByText('Sin receta')).toBeVisible();
  await expect(page.getByText('Nuevo plato')).toHaveCount(0);
  await page.getByRole('link', { name: 'Milanesa napolitana' }).click();
  await expect(page).toHaveURL(/\/menu\/m\/receta$/);
  await expect(page.getByText('Rinde 4 porciones')).toBeVisible();
  await expect(page.locator('main')).toContainText('0,250 kg');
  await expect(page.locator('main')).toContainText('limpio: 0,200 kg');
  await expect(page.locator('main')).toContainText('3 unidades');
  await expect(page.locator('main')).not.toContainText(/\$|costo|precio|margen/i);
  expect(await desborde(page)).toBeLessThanOrEqual(0);
  await page.goto('/menu/nuevo');
  await expect(page).toHaveURL(/\/dashboard$/);
});
