import { Page, expect, test } from './base';

/** CU-30, RD-2 y RD-3: la pestaña «Reportes», con el backend simulado. */
const API = 'http://localhost:8080';

const hace = (dias: number) => new Date(Date.now() - dias * 86_400_000).toISOString();
const PERIODO = { desde: hace(20).slice(0, 10), hasta: hace(0).slice(0, 10) };
const plato = (nombre: string, cambios: object = {}) => ({
  id: nombre.split(' ')[0].toLowerCase(),
  nombre,
  activo: true,
  desde: null,
  costoInicial: 3820,
  costoFinal: 4584.5,
  variacionCosto: 20,
  margenInicial: 69.44,
  margenFinal: 63.32,
  variacionMargen: -6.1,
  ...cambios,
});
const RESPUESTAS: Record<string, object> = {
  'costos-margenes': {
    ...PERIODO,
    filas: [
      plato('Milanesa napolitana con papas rústicas'),
      plato('Agua', {
        desde: hace(4),
        margenInicial: null,
        margenFinal: null,
        variacionMargen: null,
      }),
      plato('Risotto', { activo: false, variacionCosto: -3, variacionMargen: 1.2 }),
    ],
  },
  'costos-margenes/milanesa': {
    nombre: 'Milanesa napolitana con papas rústicas',
    puntos: [
      { fecha: hace(20), costo: 3820, margen: 69.44 },
      { fecha: hace(12), costo: 4100, margen: 67.2 },
      { fecha: hace(3), costo: 4584.5, margen: 63.32 },
    ],
  },
  'precios-insumos': {
    ...PERIODO,
    filas: [
      {
        id: 'queso',
        nombre: 'Queso parmesano estacionado',
        unidad: 'KG',
        desde: null,
        inicial: 8000,
        ultimo: 9120,
        variacion: 14,
      },
    ],
  },
  'compras-proveedor': {
    ...PERIODO,
    total: 1250300.5,
    barras: [
      { nombre: 'Distribuidora Mayorista de Lácteos del Sur', monto: 800000 },
      { nombre: 'Carnes Premium', monto: 450300.5 },
    ],
    filas: [
      {
        id: 'lacteos',
        nombre: 'Distribuidora Mayorista de Lácteos del Sur',
        facturas: 4,
        monto: 800000,
        insumos: 2,
        variacion: 7,
      },
      {
        id: 'carnes',
        nombre: 'Carnes Premium',
        facturas: 1,
        monto: 450300.5,
        insumos: 1,
        variacion: null,
      },
    ],
  },
  'compras-proveedor/lacteos': {
    nombre: 'Distribuidora Mayorista de Lácteos del Sur',
    total: 800000,
    insumos: [
      { id: 'q', nombre: 'Queso', unidad: 'KG', cantidad: 52.5, monto: 478800, variacion: 14 },
      { id: 'l', nombre: 'Leche', unidad: 'L', cantidad: 200, monto: 180000, variacion: 0 },
    ],
    otrosConceptos: 141200,
  },
};

async function entrar(page: Page, plan = 'AVANZADO') {
  const pedidos: string[] = [];
  await page.route(`${API}/me`, (r) =>
    r.fulfill({ json: { id: 'u1', email: 'a@b.com', nombre: 'Ana' } }),
  );
  await page.route(`${API}/me/negocios`, (r) =>
    r.fulfill({
      json: [{ id: 'n1', nombre: 'Donato Resto', moneda: 'ARS', plan, rol: 'ENCARGADO' }],
    }),
  );
  await page.route(/:8080\/alertas\?/, (r) =>
    r.fulfill({
      json: {
        alertas: [],
        total: 0,
        cantidades: { todas: 0, sinLeer: 0, altas: 0, medias: 0, bajas: 0 },
      },
    }),
  );
  await page.route(/:8080\/reportes\//, (r) => {
    const url = new URL(r.request().url());
    const camino = url.pathname.replace('/reportes/', '');
    const formato = url.searchParams.get('formato');
    pedidos.push([camino, url.searchParams.get('periodo'), formato].filter(Boolean).join(' '));
    if (formato) {
      return r.fulfill({
        body: 'planilla',
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Expose-Headers': 'Content-Disposition',
          'Content-Disposition': `attachment; filename="${camino}_prueba.xlsx"`,
        },
      });
    }
    return r.fulfill({ json: RESPUESTAS[camino] });
  });
  await page.goto('/ingresar');
  await page.evaluate(() => {
    localStorage.setItem(
      'scandalo.sesion',
      JSON.stringify({ tokenAcceso: 'a', tokenRenovacion: 'r', vence: '2099-01-01T00:00:00Z' }),
    );
    localStorage.setItem('scandalo.negocio', 'n1');
  });
  await page.goto('/reportes');
  return pedidos;
}

const sinDesborde = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

for (const colorScheme of ['light', 'dark'] as const) {
  test(`RD-2 y RD-3: los tres reportes (${colorScheme})`, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme });
    if (info.project.name === 'celular') await page.setViewportSize({ width: 360, height: 780 });
    const pedidos = await entrar(page);
    await page.getByRole('link', { name: 'Reportes', exact: true }).click();
    await expect(page).toHaveURL(/\/reportes\/costos-margenes$/);
    await page.getByRole('button', { name: /Milanesa/ }).click();
    await expect(page.getByRole('img', { name: /Costo de Milanesa/ })).toBeVisible();
    await expect(page.getByRole('img', { name: /Margen de Milanesa.*63,3%/ })).toBeVisible();
    expect(await sinDesborde(page)).toBe(true);
    await page.screenshot({ path: info.outputPath('platos.png'), fullPage: true });

    await page.getByLabel('Período').selectOption('Últimos 6 meses');
    await expect(page).toHaveURL(/periodo=6-meses$/);
    await page.getByRole('link', { name: 'Compras por proveedor' }).click();
    await expect(page.getByRole('heading', { name: /Compraste/ })).toContainText('1.250.300,50');
    await page.getByRole('button', { name: /Lácteos/ }).click();
    await expect(page.getByText('52,5 kg')).toBeVisible();
    await expect(page.getByText('IVA y otros conceptos')).toBeVisible();
    expect(await sinDesborde(page)).toBe(true);
    await page.screenshot({ path: info.outputPath('compras.png'), fullPage: true });

    await page.getByRole('link', { name: 'Evolución de precios de insumos' }).click();
    await expect(page.getByText('+14,0%')).toBeVisible();
    expect(await sinDesborde(page)).toBe(true);
    expect(pedidos).toEqual([
      'costos-margenes mes-actual',
      'costos-margenes/milanesa mes-actual',
      'costos-margenes 6-meses',
      'compras-proveedor 6-meses',
      'compras-proveedor/lacteos 6-meses',
      'precios-insumos 6-meses',
    ]);
  });
}

for (const colorScheme of ['light', 'dark'] as const) {
  test(`RD-4: descargar en Excel (${colorScheme})`, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme });
    if (info.project.name === 'celular') await page.setViewportSize({ width: 360, height: 780 });
    const pedidos = await entrar(page);
    const bajar = async (nombre: string | RegExp) => {
      const descarga = page.waitForEvent('download');
      await page.getByRole('button', { name: nombre }).click();
      return (await descarga).suggestedFilename();
    };
    expect(await bajar(/en Excel: Evolución de precios/)).toBe('precios-insumos_prueba.xlsx');
    expect(await sinDesborde(page)).toBe(true);
    await page.screenshot({ path: info.outputPath('recuadro.png'), fullPage: true });

    await page.goto('/reportes/compras-proveedor?periodo=mes-anterior');
    expect(await bajar('Descargar Excel')).toBe('compras-proveedor_prueba.xlsx');
    expect(await sinDesborde(page)).toBe(true);
    await page.screenshot({ path: info.outputPath('boton.png'), fullPage: true });
    expect(pedidos).toEqual([
      'precios-insumos 6-meses xlsx',
      'compras-proveedor mes-anterior',
      'compras-proveedor mes-anterior xlsx',
    ]);
  });
}

test('CP-11: con el plan básico la pestaña se ve bloqueada', async ({ page }) => {
  const pedidos = await entrar(page, 'BASICO');
  await expect(page.getByRole('region', { name: 'Reportes en Excel' })).toContainText(
    'Plan avanzado',
  );
  await expect(page.getByRole('button', { name: /en Excel/ })).toHaveCount(0);
  await page.getByRole('link', { name: 'Reportes', exact: true }).click();
  await expect(page.getByText('Esta función es del plan avanzado.')).toBeVisible();
  await expect(page.getByLabel('Período')).toHaveCount(0);
  expect(pedidos).toEqual([]);
});
