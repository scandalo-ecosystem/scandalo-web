import { Page, expect, sinGasto, test } from './base';

/** CU-11, ID-4 y CP-04.4. Cargar a mano, sin archivo o después de una lectura fallida, con el backend simulado. */
const API = 'http://localhost:8080';
const FOTO =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="900"><rect width="600" height="900" fill="gray"/></svg>',
  );
const VACIO = {
  tipo: 'FACTURA',
  origen: 'MANUAL',
  cargado: '2026-01-10T15:00:00Z',
  proveedorId: null,
  proveedorLeido: null,
  cuitLeido: null,
  inactivo: null,
  numero: null,
  fecha: null,
  total: null,
  impuestos: null,
  dudas: [],
  repetido: null,
  items: [],
  insumos: [{ id: 'harina', nombre: 'Harina 000', unidad: 'KG', precio: 960, ultimaFactura: null }],
  aMano: true,
};
const CON_ERROR = {
  id: 'c1',
  tipo: 'FACTURA',
  numero: null,
  proveedor: null,
  cuit: null,
  rubro: null,
  fecha: null,
  total: null,
  estado: 'CON_ERROR',
  motivo: 'No parece una factura ni un remito',
  origen: 'IMAGEN',
  cargado: '2026-01-10T15:00:00Z',
};

async function entrar(page: Page) {
  const enviados: string[] = [];
  await page.route(`${API}/me`, (r) =>
    r.fulfill({ json: { id: 'u1', email: 'a@b.com', nombre: 'Ana' } }),
  );
  await page.route(`${API}/me/negocios`, (r) =>
    r.fulfill({
      json: [{ id: 'n1', nombre: 'Donato', moneda: 'ARS', plan: 'BASICO', rol: 'ENCARGADO' }],
    }),
  );
  await page.route(`${API}/proveedores/activos`, (r) =>
    r.fulfill({ json: [{ id: 'p1', razonSocial: 'Mayorista Central', cuit: '30-71234567-1' }] }),
  );
  await page.route(/:8080\/comprobantes/, (r) => {
    const camino = new URL(r.request().url()).pathname.replace('/comprobantes', '');
    if (r.request().method() === 'POST') {
      enviados.push(camino);
      return r.fulfill({ status: 204 });
    }
    if (camino === '/c1/archivo') return r.fulfill({ json: { url: FOTO } });
    if (camino === '/c1') return r.fulfill({ json: { ...VACIO, origen: 'IMAGEN' } });
    if (camino === '/nuevo') return r.fulfill({ json: VACIO });
    return r.fulfill({ json: { comprobantes: [CON_ERROR], encontrados: 1 } });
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
  return enviados;
}

async function completar(page: Page) {
  await page.getByLabel('Proveedor', { exact: true }).selectOption({ label: 'Mayorista Central' });
  await page.getByLabel('Número', { exact: true }).fill('A-0001');
  await page.getByLabel('Fecha', { exact: true }).fill('2026-01-10');
  await page.getByLabel('Total', { exact: true }).fill('24.500');
  await page
    .getByRole('combobox', { name: 'Insumo de ítem 1' })
    .selectOption({ label: 'Harina 000 (kg)' });
  await page.getByRole('textbox', { name: 'Cantidad de ítem 1' }).fill('25');
  await page.getByRole('textbox', { name: 'Precio unitario de ítem 1' }).fill('980');
}

const sinDesborde = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

test('ID-4: carga una factura sin archivo y la confirma', async ({ page }) => {
  const enviados = await entrar(page);
  await page.getByRole('link', { name: 'Cargar a mano', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Cargar factura' })).toBeVisible();
  await completar(page);
  await expect(page.getByText('Harina 000 pasa de')).toContainText('(+2,1%)');
  expect(await sinDesborde(page)).toBe(true);
  await page.getByRole('button', { name: 'Confirmar factura' }).click();
  await expect(page.getByText('Factura confirmada.')).toBeVisible();
  expect(enviados).toEqual(['/manuales/confirmar']);
});

test('ID-4: salir sin guardar pregunta y no crea nada', async ({ page }) => {
  const enviados = await entrar(page);
  await page.getByText('Remito', { exact: true }).click();
  await page.getByRole('link', { name: 'Cargar a mano', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Cargar remito' })).toBeVisible();
  await page.getByLabel('Número', { exact: true }).fill('R-1');
  await page.getByRole('link', { name: 'Cancelar' }).click();
  await page.getByRole('button', { name: 'Seguir cargando' }).click();
  await expect(page.getByLabel('Número', { exact: true })).toHaveValue('R-1');
  await page.getByRole('link', { name: 'Cancelar' }).click();
  await page.getByRole('button', { name: 'Salir sin guardar' }).click();
  await expect(page).toHaveURL(/\/facturas$/);
  expect(enviados).toEqual([]);
});

test('CP-04.4: completa uno con error mirando su foto', async ({ page }) => {
  const enviados = await entrar(page);
  await page.getByRole('link', { name: 'Cargar a mano Factura sin número' }).click();
  await expect(page.getByRole('img', { name: 'Foto del comprobante' })).toBeVisible();
  await completar(page);
  expect(await sinDesborde(page)).toBe(true);
  await page.getByRole('button', { name: 'Confirmar factura' }).click();
  await expect(page.getByText('Factura confirmada.')).toBeVisible();
  expect(enviados).toEqual(['/c1/confirmar']);
});
