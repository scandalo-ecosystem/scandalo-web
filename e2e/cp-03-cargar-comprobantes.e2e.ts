import { Page, Route, expect, sinGasto, test } from './base';

/** CP-03 y CU-08. Carga de comprobantes, con el backend simulado (ID-1, ID-5). */
const API = 'http://localhost:8080';
const FOTO = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
const foto = (name: string) => ({ name, mimeType: 'image/png', buffer: FOTO });

async function abrir(page: Page, rol = 'ENCARGADO') {
  const json = (route: Route, body: unknown, status = 200) =>
    route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  const estado = { subidas: 0, falla: false };
  const vacio = {
    numero: null,
    proveedor: null,
    cuit: null,
    rubro: null,
    fecha: null,
    total: null,
  };
  const lista: unknown[] = [
    {
      id: 'c1',
      tipo: 'FACTURA',
      numero: '0003-00012345',
      proveedor: 'Distribuidora Mayorista Central de Alimentos S.A.',
      cuit: '30-71234567-1',
      rubro: 'Alimentos y bebidas',
      fecha: '2026-12-13',
      total: 1275960.5,
      estado: 'POR_REVISAR',
      origen: 'PDF',
      cargado: '2026-12-20T15:00:00Z',
    },
  ];
  await page.route(`${API}/me`, (r) => json(r, { id: 'u1', email: 'a@b.com', nombre: 'Ana' }));
  await page.route(`${API}/me/negocios`, (r) =>
    json(r, [{ id: 'n1', nombre: 'Donato', moneda: 'ARS', plan: 'BASICO', rol }]),
  );
  await page.route(`${API}/proveedores/activos`, (r) =>
    json(r, [{ id: 'p1', razonSocial: 'Distribuidora Mayorista Central de Alimentos S.A.' }]),
  );
  await page.route(/:8080\/comprobantes/, (route) => {
    if (route.request().method() === 'POST') {
      if (estado.falla) return route.abort();
      estado.subidas++;
      const cuerpo = route.request().postDataBuffer()?.toString('latin1') ?? '';
      const n = cuerpo.split('name="archivos"').length - 1;
      for (let i = 0; i < n; i++) {
        lista.unshift({
          ...vacio,
          id: `n${lista.length}`,
          tipo: 'FACTURA',
          estado: 'EN_PROCESO',
          origen: 'IMAGEN',
          cargado: '2026-12-22T15:30:00Z',
        });
      }
      return json(route, { ids: [] }, 202);
    }
    return json(route, { comprobantes: lista.slice(0, 8), encontrados: lista.length });
  });
  await sinGasto(page);
  await page.goto('/ingresar');
  await page.evaluate(() =>
    localStorage.setItem(
      'scandalo.sesion',
      JSON.stringify({ tokenAcceso: 'a', tokenRenovacion: 'r', vence: '2099-01-01T00:00:00Z' }),
    ),
  );
  await page.goto('/facturas');
  return estado;
}

const sinDesborde = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );

test('CP-03: carga diez archivos, rechaza once y los formatos que no sirven', async ({ page }) => {
  const estado = await abrir(page);
  const archivos = page.locator('input[multiple]');
  const error = page.getByRole('alert');

  await archivos.setInputFiles({
    name: 'remito.docx',
    mimeType: 'application/msword',
    buffer: Buffer.from('x'),
  });
  await expect(error).toContainText('El archivo debe ser JPG, PNG o PDF de hasta 10 MB.');
  await archivos.setInputFiles(Array.from({ length: 11 }, (_, i) => foto(`f${i}.png`)));
  await expect(error).toContainText('Podés subir hasta 10 archivos por vez.');

  await archivos.setInputFiles(Array.from({ length: 10 }, (_, i) => foto(`f${i}.png`)));
  await expect(page.getByLabel('Archivos elegidos').getByRole('listitem')).toHaveCount(10);
  await sinDesborde(page);
  expect(estado.subidas).toBe(0);

  await page.getByRole('button', { name: 'Subir', exact: true }).click();
  await expect(page.getByText('Subimos 10 comprobantes.')).toBeVisible();
  await expect(page.getByText('Mostrando 1-8 de 11 comprobantes')).toBeVisible();
  await expect(page.getByText('Factura sin número').first()).toBeVisible();
  expect(estado.subidas).toBe(1);
  await sinDesborde(page);
});

test('ID-1: si se corta la conexión, los archivos siguen elegidos', async ({ page }) => {
  const estado = await abrir(page);
  estado.falla = true;
  await page.locator('input[multiple]').setInputFiles([foto('a.png'), foto('b.png')]);
  await page.getByRole('button', { name: 'Quitar b.png' }).click();
  await page.getByRole('button', { name: 'Subir', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('No pudimos subir los archivos.');
  estado.falla = false;
  await page.getByRole('button', { name: 'Subir', exact: true }).click();
  await expect(page.getByText('Subimos tu comprobante.')).toBeVisible();
});

test('Figma 05: en el celular aparece la cámara y en la computadora «Nueva factura»', async ({
  page,
}, info) => {
  await abrir(page);
  const celular = info.project.name === 'celular';
  await expect(page.getByRole('button', { name: 'Sacar foto' })).toBeVisible({ visible: celular });
  await expect(page.getByRole('button', { name: '+ Nueva factura' })).toBeVisible({
    visible: !celular,
  });
  await expect(
    page.getByRole('heading', { name: celular ? 'Últimas cargas' : 'Comprobantes', exact: true }),
  ).toBeVisible();
  if (!celular) {
    const selector = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: '+ Nueva factura' }).click();
    expect((await selector).isMultiple()).toBe(true);
  }
  await sinDesborde(page);
});

test('Tabla 6.1: el Cocinero no entra a Facturas', async ({ page }) => {
  await abrir(page, 'COCINERO');
  await expect(page).toHaveURL(/dashboard/);
  await expect(page.getByRole('link', { name: 'Facturas' })).toHaveCount(0);
});
