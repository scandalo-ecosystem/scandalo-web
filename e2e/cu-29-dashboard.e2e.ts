import { Page, expect, test } from './base';

/** CU-29 y RD-1: el Dashboard, con el backend simulado. Las cuentas se prueban en el backend. */
const API = 'http://localhost:8080';

const hace = (dias: number) => new Date(Date.now() - dias * 86_400_000).toISOString();
const plato = (nombre: string, costo: number, precio: number, real: number, nivel: string) => ({
  id: nombre,
  nombre,
  foto: null,
  costo,
  precio,
  margen: { real, foodCost: 100 - real, nivel },
});
const DATOS = {
  conInsumos: true,
  conPlatos: true,
  indicadores: {
    costo: { valor: 4620.35, variacion: -3.2 },
    foodCost: { valor: 28.4, variacion: -1.2 },
    precio: { valor: 15900, variacion: 6.2 },
    platos: { valor: 42, variacion: 5 },
  },
  evolucion: [
    { dia: hace(30).slice(0, 10), variacion: 0 },
    { dia: hace(24).slice(0, 10), variacion: -1.5 },
    { dia: hace(15).slice(0, 10), variacion: 3.4 },
    { dia: hace(6).slice(0, 10), variacion: 7.9 },
    { dia: hace(0).slice(0, 10), variacion: 7.9 },
  ],
  alertas: [
    {
      id: 'a1',
      tipo: 'AUMENTO_PRECIO',
      severidad: 'CRITICAL',
      titulo: 'Queso parmesano estacionado aumentó 14,0%',
      mensaje: '',
      entidadId: 'queso',
      estado: null,
      leida: false,
      resuelta: false,
      fecha: hace(0),
    },
    {
      id: 'a2',
      tipo: 'OCR_PENDIENTE',
      severidad: 'INFO',
      titulo: 'Factura de Lácteos del Sur lista para revisar',
      mensaje: '',
      entidadId: 'c1',
      estado: 'POR_REVISAR',
      leida: false,
      resuelta: false,
      fecha: hace(3),
    },
  ],
  mejores: [
    plato('Milanesa napolitana con papas rústicas', 3820, 12500, 69.44, 'EN_RANGO'),
    plato('Pasta carbonara', 5150, 12000, 57.08, 'BAJO'),
    plato('Salmón grillado', 7800, 16500.5, 52.73, 'CRITICO'),
  ],
  precios: [
    { id: 'risotto', nombre: 'Risotto', foto: null, margenObjetivo: 70, precioSugerido: 15200 },
    { id: 'pasta', nombre: 'Pasta', foto: null, margenObjetivo: 65, precioSugerido: 14714.29 },
  ],
  aumentos: [{ id: 'queso', nombre: 'Queso parmesano', variacion: 14, platos: 6 }],
  stockBajo: 3,
};
const COSTOS = { costo: 4560, costoPorPorcion: 4560, precioSugerido: 15200, items: [] };

async function entrar(page: Page, rol = 'DUENO', datos: object | null = DATOS) {
  const pedidos: string[] = [];
  await page.route(`${API}/me`, (r) =>
    r.fulfill({ json: { id: 'u1', email: 'a@b.com', nombre: 'Ana' } }),
  );
  await page.route(`${API}/me/negocios`, (r) =>
    r.fulfill({
      json: ['Donato Resto', 'Donato Bar'].map((nombre, i) => ({
        id: `n${i + 1}`,
        nombre,
        moneda: 'ARS',
        plan: 'AVANZADO',
        rol,
      })),
    }),
  );
  if (datos) {
    await page.route(/:8080\/dashboard/, (r) => {
      pedidos.push(new URL(r.request().url()).searchParams.get('dias')!);
      return r.fulfill({ json: datos });
    });
  }
  await page.route(/:8080\/ingredientes/, (r) => {
    const url = new URL(r.request().url());
    if (!url.pathname.endsWith('/ingredientes')) return r.fulfill({ json: [] });
    pedidos.push(`insumos ${url.searchParams.get('bajo')}`);
    return r.fulfill({ json: { insumos: [], total: 0, conStock: true } });
  });
  await page.route(/:8080\/platos/, (r) => {
    const { pathname } = new URL(r.request().url());
    if (pathname.endsWith('/calculo')) {
      pedidos.push(`simula ${(r.request().postDataJSON() as { precioNuevo: string }).precioNuevo}`);
      const simulado = { real: 70, foodCost: 30, nivel: 'EN_RANGO' };
      return r.fulfill({ json: { ...COSTOS, margen: null, simulado, diferencia: 2.6 } });
    }
    if (pathname.endsWith('/risotto')) {
      return r.fulfill({
        json: {
          id: 'risotto',
          nombre: 'Risotto',
          categoria: 'PRINCIPALES',
          activo: true,
          foto: null,
          porciones: 1,
          margenObjetivo: 70,
          costos: COSTOS,
          precioCarta: 14000,
          precioDesde: hace(3),
          margen: null,
          variacion: null,
        },
      });
    }
    return r.fulfill({ json: { platos: [], total: 0, insumo: null, menores: [], mayores: [] } });
  });
  await page.goto('/ingresar');
  await page.evaluate(() => {
    localStorage.setItem(
      'scandalo.sesion',
      JSON.stringify({ tokenAcceso: 'a', tokenRenovacion: 'r', vence: '2099-01-01T00:00:00Z' }),
    );
    localStorage.setItem('scandalo.negocio', 'n1');
  });
  await page.goto('/dashboard');
  return pedidos;
}

const sinDesborde = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

for (const colorScheme of ['light', 'dark'] as const) {
  test(`RD-1: el Dueño ve el estado de su negocio (${colorScheme})`, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme });
    if (info.project.name === 'celular') await page.setViewportSize({ width: 360, height: 780 });
    const pedidos = await entrar(page);
    const indicadores = page.getByRole('region', { name: 'Indicadores' });
    await expect(indicadores.getByRole('link')).toHaveCount(5);
    await expect(indicadores).toContainText('-1,2 pts vs. mes anterior');
    await expect(page.getByRole('img', { name: /Evolución del costo.*\+7,9%/ })).toBeVisible();
    expect(await sinDesborde(page)).toBe(true);
    await page.screenshot({ path: info.outputPath('dashboard.png'), fullPage: true });

    await page.getByLabel('Período del gráfico').selectOption('Últimos 6 meses');
    await expect(page.getByText('últimos 6 meses.')).toBeVisible();
    expect(pedidos).toEqual(['30', '180']);
    await page.getByText('Ver los datos en una tabla').click();
    await expect(page.getByRole('row')).toHaveCount(6);
    await page.getByRole('button', { name: 'Ver todas (3)' }).click();
    await expect(page.getByRole('link', { name: 'Ver simulación: Pasta' })).toBeVisible();
    expect(await sinDesborde(page)).toBe(true);
  });
}

/** Importes que se cortan en más de un renglón. */
const cortados = (page: Page) =>
  page.getByRole('region', { name: 'Indicadores' }).evaluate((caja) =>
    [...caja.querySelectorAll('strong')]
      .filter((e) => {
        const texto = document.createRange();
        texto.selectNodeContents(e);
        return new Set([...texto.getClientRects()].map((r) => Math.round(r.top))).size > 1;
      })
      .map((e) => e.textContent),
  );

/** Lugar vacío a la derecha de cada fila de indicadores, en píxeles. */
const huecos = (page: Page) =>
  page.getByRole('region', { name: 'Indicadores' }).evaluate((caja) => {
    const filas = new Map<number, number>();
    for (const t of caja.children) {
      const { top, right } = t.getBoundingClientRect();
      filas.set(Math.round(top), Math.max(filas.get(Math.round(top)) ?? 0, right));
    }
    const borde = caja.getBoundingClientRect().right;
    return [...filas.values()].map((r) => Math.abs(Math.round(borde - r)));
  });

for (const stockBajo of [3, null]) {
  test(`RD-1: los indicadores llenan sus filas (stock bajo: ${stockBajo})`, async ({
    page,
  }, info) => {
    await entrar(page, 'DUENO', { ...DATOS, stockBajo });
    const tarjetas = page.getByRole('region', { name: 'Indicadores' }).getByRole('link');
    await expect(tarjetas).toHaveCount(stockBajo ? 5 : 4);
    for (const width of [360, 800, 1024, 1280, 1700]) {
      await page.setViewportSize({ width, height: 900 });
      await expect.poll(async () => Math.max(...(await huecos(page))), `a ${width} px`).toBe(0);
      expect(await cortados(page), `a ${width} px`).toEqual([]);
      expect(await sinDesborde(page)).toBe(true);
      await page.screenshot({ path: info.outputPath(`indicadores-${width}.png`) });
    }
  });
}

test('RD-1: el food cost es la cifra más grande, también en celular', async ({ page }) => {
  await entrar(page);
  const cifras = page.getByRole('region', { name: 'Indicadores' }).locator('strong');
  await expect(cifras).toHaveCount(5);
  for (const width of [360, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    const [foodCost, ...otras] = await cifras.evaluateAll((es) =>
      es.map((e) => parseFloat(getComputedStyle(e).fontSize)),
    );
    expect(foodCost, `a ${width} px`).toBeGreaterThan(Math.max(...otras) * 1.4);
  }
});

test('RNF: ningún texto del Dashboard baja de 12 píxeles en computadora', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await entrar(page);
  await expect(page.getByRole('region', { name: 'Indicadores' })).toBeVisible();
  const chicos = await page.evaluate(() =>
    [...document.querySelectorAll('body *')]
      .filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim()))
      .filter((e) => e.getClientRects().length && parseFloat(getComputedStyle(e).fontSize) < 12)
      .map((e) => e.textContent),
  );
  expect(chicos).toEqual([]);
});

test.describe('en una tablet', () => {
  test.skip(({ browserName }) => browserName === 'firefox', 'Firefox no simula un táctil');
  test.use({ viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true });

  test('RNF: los botones miden 44 píxeles o más', async ({ page }, info) => {
    await entrar(page);
    const boton = page.getByRole('link', { name: 'Ver histórico insumos' });
    await expect(boton).toBeVisible();
    expect((await boton.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await cortados(page)).toEqual([]);
    expect(await sinDesborde(page)).toBe(true);
    await page.screenshot({ path: info.outputPath('tablet.png') });
  });
});

test('RD-1: «Ver simulación» abre el simulador con el precio recomendado', async ({ page }) => {
  const pedidos = await entrar(page);
  await page.getByRole('link', { name: 'Ver simulación: Risotto' }).click();
  await expect(page).toHaveURL(/\/menu\/risotto$/);
  const precio = page.getByLabel('Nuevo precio de carta');
  await expect(precio).toHaveValue('15.200');
  await expect(precio).toBeInViewport();
  await expect(page.getByText('+2,6 pts')).toBeVisible();
  expect(pedidos).toContain('simula 15200');
});

test('RD-1: «Revisar platos» y «stock bajo» abren cada lista ya filtrada', async ({ page }) => {
  const pedidos = await entrar(page);
  await page.getByRole('link', { name: 'Revisar platos: Queso parmesano' }).click();
  await expect(page).toHaveURL(/\/menu\?insumo=queso$/);
  await page.goBack();
  await page.getByRole('link', { name: /Insumos con stock bajo/ }).click();
  await expect(page.getByRole('button', { name: 'Stock bajo' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  expect(pedidos.filter((p) => p.startsWith('insumos'))).toEqual(['insumos true']);
});

test('CU-29: un negocio sin datos ve los primeros pasos', async ({ page }) => {
  await entrar(page, 'DUENO', null);
  await expect(page.getByRole('heading', { name: 'Todavía no hay datos' })).toBeVisible();
  expect(await sinDesborde(page)).toBe(true);
  await page.getByRole('link', { name: /Crear un plato/ }).click();
  await expect(page).toHaveURL(/\/menu\/nuevo$/);
});

test('CU-29: el Cocinero llega al Menú, también al cambiar de negocio', async ({
  page,
  isMobile,
}) => {
  const pedidos = await entrar(page, 'COCINERO');
  await expect(page).toHaveURL(/\/menu$/);
  expect(pedidos).not.toContain('30');
  if (isMobile) await page.getByRole('button', { name: /Donato Resto/ }).click();
  const otro = isMobile ? page.getByRole('button', { name: 'Donato Bar' }) : null;
  const recarga = page.waitForRequest(
    (r) => r.url().includes('/platos') && r.headers()['x-negocio-id'] === 'n2',
  );
  await (otro ?? page.getByRole('link', { name: 'Donato Bar' })).click();
  await recarga;
  await expect(page).toHaveURL(/\/menu$/);
});
