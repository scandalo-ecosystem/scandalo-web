import { Page, expect, test } from './base';

/** CP-06 y CU-12. Detalle, anulación, filtros y gasto del mes, con el backend simulado (ID-5, RNF-12). */
const API = 'http://localhost:8080';
const FACTURA = {
  id: 'c1',
  tipo: 'FACTURA',
  numero: '0003-00012345',
  proveedor: 'Distribuidora Mayorista Central de Alimentos S.A.',
  cuit: '30-71234567-1',
  rubro: 'Alimentos y bebidas',
  fecha: '2026-01-10',
  total: 1275960.5,
  estado: 'CONFIRMADO',
  motivo: null,
  origen: 'MANUAL',
  cargado: '2026-01-10T15:00:00Z',
};
const item = (insumo: string | null, descripcion: string) => ({
  descripcion,
  cantidad: 12.5,
  unidad: 'KG',
  precio: 101234.56,
  subtotal: 1265432,
  excluido: !insumo,
  insumo,
});
const precio = (insumo: string, vigente: number, alAnular: number | null) => ({
  insumoId: insumo,
  insumo,
  unidad: 'KG',
  registrado: 980,
  vigente,
  alAnular,
});

async function entrar(page: Page) {
  const estado = { anulado: false, consultas: [] as string[] };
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
  await page.route(`${API}/proveedores/activos`, (r) => r.fulfill({ json: [] }));
  await page.route(`${API}/alertas/sin-leer`, (r) =>
    r.fulfill({ json: { cantidad: estado.anulado ? 0 : 2 } }),
  );
  await page.route(/:8080\/comprobantes/, (r) => {
    const url = new URL(r.request().url());
    const firma = { nombre: 'Ana', momento: '2026-01-10T15:00:00Z' };
    switch (url.pathname.replace('/comprobantes', '')) {
      case '/gasto':
        return r.fulfill({
          json: {
            total: 2890000,
            partes: [
              { categoria: 'DESPENSA', monto: 1284000, porcentaje: 44 },
              { categoria: 'LACTEOS', monto: 458000, porcentaje: 16 },
              { categoria: 'CARNES', monto: 320000, porcentaje: 11 },
              { categoria: 'OTROS', monto: 396000, porcentaje: 14 },
            ],
            otrosConceptos: 432000,
            porcentajeOtrosConceptos: 15,
          },
        });
      case '/proveedores':
        return r.fulfill({ json: [{ id: 'p1', razonSocial: FACTURA.proveedor }] });
      case '/c1/anular':
        estado.anulado = true;
        return r.fulfill({ status: 204 });
      case '/c1/detalle':
        return r.fulfill({
          json: {
            ...FACTURA,
            estado: estado.anulado ? 'ANULADO' : 'CONFIRMADO',
            confirmado: firma,
            anulado: estado.anulado ? firma : null,
            items: [
              item('Harina 000', 'HARINA DE TRIGO TIPO 000 BOLSA POR 25 KG'),
              item('Sal', 'Sal'),
              item(null, 'Lavandina'),
            ],
            precios: [
              precio('Harina 000', 980, 960),
              precio('Arroz', 1000, 1000),
              precio('Sal', 980, null),
            ],
            stock: [],
          },
        });
      default:
        estado.consultas.push(url.search);
        return r.fulfill({
          json: {
            comprobantes: [{ ...FACTURA, estado: estado.anulado ? 'ANULADO' : 'CONFIRMADO' }],
            encontrados: 1,
          },
        });
    }
  });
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

async function sinDesborde(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
}

test('CP-06.1: desde la lista, avisa los precios, anula y queda «Anulado»', async ({ page }) => {
  await entrar(page);
  await page.getByRole('link', { name: 'Ver detalle de Factura 0003-00012345' }).click();
  await expect(page.getByRole('heading', { name: 'Factura 0003-00012345' })).toBeVisible();
  await expect(page.getByText('Quedó afuera')).toBeVisible();
  await sinDesborde(page);

  await page.getByRole('button', { name: 'Más opciones' }).click();
  await page.getByRole('button', { name: 'Anular' }).click();
  const ventana = page.getByRole('dialog');
  await expect(ventana.getByText(/Harina 000 vuelve de \$\s?980 a \$\s?960 por kg/)).toBeVisible();
  await expect(ventana.getByText(/Arroz sigue en \$\s?1\.000 por kg: su precio es/)).toBeVisible();
  await expect(ventana.getByText('Sal queda sin precio')).toBeVisible();
  await expect(ventana.getByText('Se recalculan 2 platos: Milanesa')).toBeVisible();
  const avisos = page.getByText('2 sin leer');
  await expect(avisos).not.toHaveCount(0);
  await ventana.getByRole('button', { name: 'Anular' }).click();

  await expect(page.getByText('Comprobante anulado.')).toBeVisible();
  // El número del menú baja sin cambiar de pantalla (AN-2).
  await expect(avisos).toHaveCount(0);
  await expect(ventana).toBeHidden();
  await expect(page.getByRole('button', { name: 'Más opciones' })).toBeHidden();
  await page.getByLabel('Ubicación').getByRole('link', { name: 'Facturas' }).click();
  await expect(page.getByRole('table').getByText('Anulado')).toBeVisible();
});

test('ID-5: cancelar no anula, y Escape cierra el menú', async ({ page }) => {
  const estado = await entrar(page);
  await page.goto('/facturas/c1');
  const menu = page.getByRole('button', { name: 'Más opciones' });
  await menu.click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Anular' })).toBeHidden();
  await expect(menu).toBeFocused();
  await menu.click();
  await page.getByRole('button', { name: 'Anular' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  expect(estado.anulado).toBe(false);
});

test('ID-5: filtra por fecha y proveedor sin desbordar la pantalla', async ({ page }) => {
  const estado = await entrar(page);
  await page.getByRole('button', { name: 'Filtros' }).click();
  await page.getByLabel('Desde').fill('2026-01-31');
  await page.getByLabel('Hasta').fill('2026-01-01');
  await expect(page.getByText('La fecha «desde» no puede ser posterior a «hasta».')).toBeVisible();
  await page.getByLabel('Desde').fill('2026-01-01');
  await page.getByLabel('Proveedor', { exact: true }).selectOption({ label: FACTURA.proveedor });
  await expect(page.getByRole('button', { name: 'Filtros (3)' })).toBeVisible();
  await expect
    .poll(() => estado.consultas.at(-1))
    .toContain('desde=2026-01-01&hasta=2026-01-01&proveedorId=p1');
  await sinDesborde(page);
});

test('ID-5: el gasto del mes se ve en la computadora', async ({ page, isMobile }) => {
  await entrar(page);
  const panel = page.getByRole('region', { name: 'Gasto por categoría (este mes)' });
  if (isMobile) {
    await expect(panel).toBeHidden();
    return;
  }
  await expect(panel.getByText(/Almacén: \$\s?1\.284\.000 \(44%\)/)).toBeVisible();
  expect((await panel.locator('app-rosca').boundingBox())!.width).toBeGreaterThan(100);
  await expect(panel.getByText(/Otros: \$\s?396\.000 \(14%\)/)).toBeVisible();
  await expect(panel.getByText(/IVA y otros conceptos: \$\s?432\.000 \(15%\)/)).toBeVisible();
  await expect(panel.getByText(/Total facturado: \$\s?2\.890\.000/)).toBeVisible();
  await sinDesborde(page);
});
