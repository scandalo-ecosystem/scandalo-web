import { Page, expect, test } from './base';

/** CU-16 y PP-5. Recibir un pedido al confirmar su remito, con el backend simulado. */
const API = 'http://localhost:8080';
const QUESO = 'Queso mozzarella en barra para pizzas y milanesas';
const SUR = {
  id: 's',
  razonSocial: 'Lácteos del Sur S.R.L.',
  telefono: null,
  email: null,
  observaciones: null,
  activo: true,
};
const insumo = (id: string, nombre: string, unidad = 'KG') => ({
  id,
  nombre,
  unidad,
  precio: 6330,
  ultimaFactura: null,
});
const REMITO = {
  tipo: 'REMITO',
  origen: 'MANUAL',
  cargado: '2026-12-24T15:00:00Z',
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
  insumos: [insumo('q', QUESO), insumo('c', 'Crema', 'L')],
  aMano: true,
  pedidoId: null,
};
const fila = (id: string, nombre: string, cantidad: number, recibida: number) => ({
  id,
  nombre,
  unidad: 'KG',
  stock: 4,
  minimo: 10,
  elegido: true,
  cantidad,
  precio: 6330,
  subtotal: 75960,
  recibida,
  diferencia: recibida - cantidad,
});
const RECIBIDO = {
  id: 'p1',
  estado: 'COMPLETADO',
  canal: 'WHATSAPP',
  proveedor: SUR,
  entrega: null,
  pago: null,
  observaciones: null,
  creado: '2026-12-22T12:00:00Z',
  enviado: '2026-12-22T12:00:00Z',
  recibido: '2026-12-24T15:00:00Z',
  total: 98000,
  insumos: [
    fila('q', QUESO, 12, 10),
    fila('m', 'Manteca', 5, 7.5),
    fila('r', 'Ricota', 3, 0),
    fila('y', 'Yogur', 2, 2),
  ],
  agregados: [{ id: 'c', nombre: 'Crema', unidad: 'L', cantidad: 1.5 }],
  comprobante: { id: 'c9', tipo: 'REMITO', numero: 'R-0001', fecha: '2026-12-24' },
  mensaje: 'Hola, Lácteos del Sur S.R.L.',
  enlace: null,
};

async function entrar(page: Page) {
  const confirmados: { pedidoId: string | null }[] = [];
  await page.route(`${API}/me`, (r) =>
    r.fulfill({ json: { id: 'u1', email: 'a@b.com', nombre: 'Ana' } }),
  );
  await page.route(`${API}/me/negocios`, (r) =>
    r.fulfill({
      json: [{ id: 'n1', nombre: 'Donato', moneda: 'ARS', plan: 'AVANZADO', rol: 'ENCARGADO' }],
    }),
  );
  await page.route(/:8080\/alertas/, (r) => r.fulfill({ json: { cantidad: 0 } }));
  await page.route(/:8080\/proveedores/, (r) => r.fulfill({ json: [{ ...SUR, cuit: '1' }] }));
  await page.route(/:8080\/comprobantes/, (r) => {
    if (r.request().method() === 'POST') {
      confirmados.push(r.request().postDataJSON() as (typeof confirmados)[0]);
      return r.fulfill({ status: 204 });
    }
    return r.fulfill({ json: REMITO });
  });
  await page.route(/:8080\/pedidos/, (r) => {
    const camino = new URL(r.request().url()).pathname;
    if (camino.endsWith('/pendientes')) {
      return r.fulfill({
        json: [
          { id: 'p1', enviado: '2026-12-22T12:00:00Z', total: 98000, insumos: ['q', 'm', 'r'] },
        ],
      });
    }
    return r.fulfill({ json: camino.endsWith('/p1') ? RECIBIDO : [] });
  });
  await page.goto('/ingresar');
  await page.evaluate(() =>
    localStorage.setItem(
      'scandalo.sesion',
      JSON.stringify({ tokenAcceso: 'a', tokenRenovacion: 'r', vence: '2099-01-01T00:00:00Z' }),
    ),
  );
  await page.goto('/facturas/nueva?tipo=REMITO');
  return confirmados;
}

const sinDesborde = async (page: Page) =>
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);

test('CU-16: el remito completa el pedido y muestra qué faltó', async ({
  page,
  isMobile,
}, info) => {
  const confirmados = await entrar(page);
  const pedido = page.getByLabel('¿Es de un pedido?');
  await expect(page.getByRole('heading', { name: 'Cargar remito' })).toBeVisible();
  await expect(pedido).toBeHidden();
  await page.getByLabel('Proveedor', { exact: true }).selectOption({ label: SUR.razonSocial });
  await expect(pedido.locator('option:checked')).toHaveText('Sin indicar');
  await page.getByLabel('Número', { exact: true }).fill('R-0001');
  await page.getByLabel('Fecha', { exact: true }).fill('2026-12-22');
  // Con el primer insumo en común, el pedido queda elegido.
  await page
    .getByRole('combobox', { name: 'Insumo de ítem 1' })
    .selectOption({ label: `${QUESO} (kg)` });
  await expect(pedido).toHaveValue('p1');
  await page.getByRole('textbox', { name: 'Cantidad de ítem 1' }).fill('10');
  if (isMobile) await page.setViewportSize({ width: 360, height: 800 });
  await sinDesborde(page);
  await page.screenshot({ path: info.outputPath('revision.png'), fullPage: true });
  await page.getByRole('button', { name: 'Confirmar remito' }).click();

  await expect(page.getByRole('heading', { name: 'Pedido del 22/12/2026' })).toBeVisible();
  expect(confirmados[0].pedidoId).toBe('p1');
  await expect(page.getByText('Remito confirmado.')).toBeVisible();
  for (const t of ['Faltaron 2 kg', 'Vinieron 2,5 kg de más', 'No vino', 'No lo habías pedido']) {
    await expect(page.getByText(t)).toBeVisible();
  }
  await expect(page.getByRole('link', { name: 'el remito R-0001' })).toHaveAttribute(
    'href',
    '/facturas/c9',
  );
  for (const width of isMobile ? [360] : [1440, 1340, 1100, 920]) {
    await page.setViewportSize({ width, height: 900 });
    await sinDesborde(page);
    await page.screenshot({ path: info.outputPath(`recibido-${width}.png`), fullPage: true });
  }
});
