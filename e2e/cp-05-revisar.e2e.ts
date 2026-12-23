import { Page, expect, sinGasto, test } from './base';

/** CP-05 y CP-05.4. Revisar y confirmar una factura, con el backend simulado. */
const API = 'http://localhost:8080';
const FOTO =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="900"><rect width="600" height="900" fill="white"/><text x="40" y="80" font-size="36">MAYORISTA CENTRAL</text></svg>',
  );
const item = (descripcion: string, cantidad: number, precio: number, sugerido: string | null) => ({
  descripcion,
  cantidad,
  unidad: 'KG',
  precio,
  subtotal: cantidad * precio,
  dudoso: false,
  excluido: false,
  ingredienteId: null,
  sugerido,
});
const REVISION = {
  tipo: 'FACTURA',
  origen: 'IMAGEN',
  cargado: '2026-01-10T15:00:00Z',
  proveedorId: 'p1',
  proveedorLeido: 'MAYORISTA CENTRAL',
  cuitLeido: '30-71234567-1',
  inactivo: null,
  numero: 'MM-002154',
  fecha: '2026-01-10',
  total: 30000,
  impuestos: null,
  dudas: ['total'],
  repetido: null,
  items: [
    item('HARINA 000 X 25 KG', 25, 980, 'harina'),
    { ...item('ARROZ LARGO FINO DOBLE CAROLINA PREMIUM 1 KG', 2, 1320, 'arroz'), dudoso: true },
    item('SAL FINA 500 G', 0.5, 1780, null),
  ],
  insumos: [
    { id: 'arroz', nombre: 'Arroz', unidad: 'KG', precio: 1320, ultimaFactura: null },
    { id: 'harina', nombre: 'Harina 000', unidad: 'KG', precio: 960, ultimaFactura: null },
    { id: 'sal', nombre: 'Sal', unidad: 'KG', precio: null, ultimaFactura: null },
  ],
};

async function entrar(page: Page) {
  const pedidos: { items: { ingredienteId: string }[] }[] = [];
  let estado = 'POR_REVISAR';
  await page.route(`${API}/me`, (r) =>
    r.fulfill({ json: { id: 'u1', email: 'a@b.com', nombre: 'Ana' } }),
  );
  await page.route(`${API}/platos/afectados`, (r) =>
    r.fulfill({ json: { total: 2, nombres: ['Milanesa napolitana', 'Pizza mozzarella'] } }),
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
    const camino = new URL(r.request().url()).pathname;
    if (camino.endsWith('/archivo')) return r.fulfill({ json: { url: FOTO } });
    if (camino.endsWith('/confirmar')) {
      pedidos.push(r.request().postDataJSON());
      estado = 'CONFIRMADO';
      return r.fulfill({ status: 204 });
    }
    if (camino.endsWith('/c1')) return r.fulfill({ json: REVISION });
    const c = {
      id: 'c1',
      tipo: 'FACTURA',
      numero: 'MM-002154',
      proveedor: 'Mayorista Central',
      cuit: '30-71234567-1',
      rubro: null,
      fecha: '2026-01-10',
      total: 30000,
      estado,
      motivo: null,
      origen: 'IMAGEN',
      cargado: '2026-01-10T15:00:00Z',
    };
    return r.fulfill({ json: { comprobantes: [c], encontrados: 1 } });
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
  await page.getByRole('link', { name: 'Revisar Factura MM-002154' }).click();
  await expect(page.getByRole('heading', { name: 'Revisar factura' })).toBeVisible();
  return pedidos;
}

const sinDesborde = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

test('CP-05.4 y CP-05.1: vincula el ítem que falta y confirma', async ({ page }) => {
  const pedidos = await entrar(page);
  await expect(page.getByRole('img', { name: 'Foto del comprobante' })).toBeVisible();
  expect(await sinDesborde(page)).toBe(true);
  await expect(page.getByText('Harina 000 pasa de')).toContainText('(+2,1%)');
  await expect(
    page.getByText('Se recalculan 2 platos: Milanesa napolitana y Pizza mozzarella.'),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Confirmar factura' }).click();
  await expect(page.getByText('Hay ítems para completar')).toBeVisible();
  const sal = page.getByRole('combobox', { name: 'Insumo de SAL FINA 500 G' });
  await expect(sal).toBeFocused();
  expect(pedidos).toHaveLength(0);

  await sal.selectOption({ label: 'Sal (kg)' });
  await page.getByRole('button', { name: 'Confirmar factura' }).click();
  await expect(page.getByText('Se actualizaron los precios de 2 insumos.')).toBeVisible();
  await expect(page.getByRole('table').getByText('Confirmado')).toBeVisible();
  expect(pedidos[0].items.map((i) => i.ingredienteId)).toEqual(['harina', 'arroz', 'sal']);
});

test('CP-05.3: avisa la diferencia, rota la imagen y cuida los cambios', async ({ page }) => {
  await entrar(page);
  await page.getByRole('button', { name: 'Rotar imagen' }).click();
  await expect(page.getByRole('img', { name: 'Foto del comprobante' })).toHaveClass(/acostada/);

  await page.getByRole('textbox', { name: 'Total' }).fill('32000');
  await expect(page.getByText('El total no coincide')).toBeVisible();
  expect(await sinDesborde(page)).toBe(true);

  const volver = page.getByRole('navigation', { name: 'Ubicación' }).getByRole('link');
  await volver.click();
  const ventana = page.getByRole('dialog');
  await expect(ventana).toContainText('¿Salir sin guardar?');
  await ventana.getByRole('button', { name: 'Seguir revisando' }).click();
  await expect(page.getByRole('textbox', { name: 'Total' })).toHaveValue('32000');
  await volver.click();
  await ventana.getByRole('button', { name: 'Salir sin guardar' }).click();
  await expect(page).toHaveURL(/\/facturas$/);
});
