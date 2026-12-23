import { Page, Route, expect, sinGasto, test } from './base';

/** CU-24, PC-6. Importar la carta desde una foto, con el backend simulado. */
const API = 'http://localhost:8080';
const CARTA = { name: 'carta.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.7') };
const PLATOS = [
  ['Milanesa napolitana', 'PRINCIPALES', 14500, false, true],
  ['Flan casero con dulce de leche y crema', 'POSTRES', 4500, false, false],
  ['Pesca del día', 'PRINCIPALES', null, true, false],
].map(([nombre, categoria, precio, dudoso, existente]) => ({
  nombre,
  categoria,
  precio,
  dudoso,
  existente,
}));

const json = (route: Route, cuerpo: unknown, status = 200) =>
  route.fulfill({ status, json: cuerpo as object });

async function entrar(page: Page, ruta: string, rol = 'DUENO') {
  const estado = { carta: null as null | 'LEYENDO' | 'POR_REVISAR', enviado: null as unknown };
  await page.route(`${API}/me`, (r) => json(r, { id: 'u1', email: 'a@b.com', nombre: 'Ana' }));
  await page.route(`${API}/me/negocios`, (r) =>
    json(r, [{ id: 'n1', nombre: 'Donato', moneda: 'ARS', plan: 'BASICO', rol }]),
  );
  await page.route(/:8080\/platos/, (r) =>
    json(r, { platos: [], total: 0, menores: [], mayores: [] }),
  );
  await page.route(`${API}/proveedores/activos`, (r) => json(r, []));
  await page.route(/:8080\/comprobantes/, (r) => json(r, { comprobantes: [], encontrados: 0 }));
  await sinGasto(page);
  await page.route(/:8080\/cartas/, (r) => {
    const accion = new URL(r.request().url()).pathname.split('/').pop();
    if (accion === 'importar') {
      estado.carta = 'LEYENDO';
      return json(r, { id: 'c1' }, 202);
    }
    if (accion === 'confirmar') {
      estado.enviado = r.request().postDataJSON();
      estado.carta = null;
      return json(r, { creados: (estado.enviado as { platos: unknown[] }).platos.length });
    }
    if (r.request().method() === 'DELETE') {
      estado.carta = null;
      return r.fulfill({ status: 204 });
    }
    if (!estado.carta) return r.fulfill({ status: 204 });
    const carta = { id: 'c1', estado: estado.carta, motivo: null, cargada: '2026-12-22T15:00:00Z' };
    // La consulta siguiente ya la encuentra leída.
    const platos = estado.carta === 'POR_REVISAR' ? PLATOS : [];
    estado.carta = 'POR_REVISAR';
    return json(r, { ...carta, platos });
  });
  await page.goto('/ingresar');
  await page.evaluate(() =>
    localStorage.setItem(
      'scandalo.sesion',
      JSON.stringify({ tokenAcceso: 'a', tokenRenovacion: 'r', vence: '2099-01-01T00:00:00Z' }),
    ),
  );
  await page.goto(ruta);
  return estado;
}

const sinDesborde = async (page: Page) =>
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);

test('CU-24: sube la carta, corrige lo leído y crea los platos', async ({ page }) => {
  const estado = await entrar(page, '/menu');
  await page.getByRole('link', { name: 'Importar desde imagen' }).click();
  await page.getByLabel('Archivo de la carta').setInputFiles(CARTA);
  await sinDesborde(page);
  await page.getByRole('button', { name: 'Subir', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Estamos leyendo tu carta' })).toBeVisible();

  await expect(page.getByText('Ya lo tenés', { exact: true })).toBeVisible({ timeout: 15_000 });
  await sinDesborde(page);
  await page.getByRole('button', { name: 'Quitar Pesca del día' }).click();
  await page.getByLabel('Precio de carta').nth(1).fill('4.800');
  await page.getByRole('button', { name: 'Agregar plato' }).click();
  await expect(page.getByLabel('Plato', { exact: true }).nth(2)).toBeFocused();
  await page.getByLabel('Plato', { exact: true }).nth(2).fill('Café');
  await page.getByLabel('Categoría').nth(2).selectOption('Bebidas');

  await page.getByRole('link', { name: 'Menú' }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Seguir revisando' }).click();
  await page.getByRole('button', { name: 'Crear 2 platos' }).click();

  await expect(page).toHaveURL(/\/menu$/);
  await expect(page.getByText('Creamos 2 platos.')).toBeVisible();
  expect(estado.enviado).toEqual({
    platos: [
      { nombre: 'Flan casero con dulce de leche y crema', categoria: 'POSTRES', precio: '4800' },
      { nombre: 'Café', categoria: 'BEBIDAS', precio: null },
    ],
  });
});

test('CU-24: desde Facturas se importa como carta y se puede descartar', async ({ page }) => {
  await entrar(page, '/facturas');
  await page.locator('.tipos').getByText('Menú').click();
  await page.getByLabel('Archivo de la carta').setInputFiles(CARTA);
  await page.getByRole('button', { name: 'Subir', exact: true }).click();
  await expect(page.getByText('Te avisamos en Menú cuando esté para revisar.')).toBeVisible();
  await sinDesborde(page);
  await page.getByRole('link', { name: 'Ver la carta en curso' }).click();
  await page.getByRole('button', { name: 'Descartar la carta' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Descartar' }).click();
  await expect(page).toHaveURL(/\/menu$/);
  await expect(page.getByText('Todavía no cargaste platos.')).toBeVisible();
});

test('CU-24: el Encargado no importa la carta', async ({ page }) => {
  await entrar(page, '/menu/importar', 'ENCARGADO');
  await expect(page).toHaveURL(/\/menu$/);
  await expect(page.getByText('Nuevo plato').first()).toBeVisible();
  await expect(page.getByText('Importar desde imagen')).toHaveCount(0);
});
