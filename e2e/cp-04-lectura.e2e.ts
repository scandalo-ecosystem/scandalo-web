import { expect, sinGasto, test } from './base';

/** CP-04.3, CP-04.4 e ID-2.1. Motivo del error y descarte, con el backend simulado. */
const API = 'http://localhost:8080';
const base = {
  numero: null,
  proveedor: null,
  cuit: null,
  rubro: null,
  fecha: null,
  total: null,
  motivo: null,
  origen: 'IMAGEN',
  cargado: '2026-12-22T15:30:00Z',
};

test('muestra por qué no se pudo leer y lo descarta', async ({ page }) => {
  let lista = [
    { ...base, id: 'c1', tipo: 'FACTURA', estado: 'EN_PROCESO' },
    {
      ...base,
      id: 'c2',
      tipo: 'FACTURA',
      estado: 'CON_ERROR',
      motivo: 'No parece una factura ni un remito',
    },
    { ...base, id: 'c3', tipo: 'REMITO', estado: 'CON_ERROR', motivo: 'No pudimos leerlo' },
  ];
  await page.route(`${API}/me`, (r) =>
    r.fulfill({ json: { id: 'u1', email: 'a@b.com', nombre: 'Ana' } }),
  );
  await page.route(`${API}/me/negocios`, (r) =>
    r.fulfill({
      json: [{ id: 'n1', nombre: 'Donato', moneda: 'ARS', plan: 'BASICO', rol: 'ENCARGADO' }],
    }),
  );
  await page.route(`${API}/proveedores/activos`, (r) => r.fulfill({ json: [] }));
  await page.route(/:8080\/comprobantes/, (r) => {
    if (r.request().method() === 'DELETE') {
      const id = r.request().url().split('/').pop();
      lista = lista.filter((c) => c.id !== id);
      return r.fulfill({ status: 204 });
    }
    return r.fulfill({ json: { comprobantes: lista, encontrados: lista.length } });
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

  await expect(page.getByText('No pudimos leerlo')).toBeVisible();
  const motivo = page.getByText('No parece una factura ni un remito');
  await expect(motivo).toBeVisible();
  const botones = page.getByRole('button', { name: /^Descartar/ });
  await expect(botones).toHaveCount(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  await page.getByRole('button', { name: 'Descartar Factura sin número' }).click();
  const ventana = page.getByRole('dialog');
  await expect(ventana).toContainText('¿Descartar «Factura sin número»?');
  await ventana.getByRole('button', { name: 'Cancelar' }).click();
  await expect(motivo).toBeVisible();

  await page.getByRole('button', { name: 'Descartar Factura sin número' }).click();
  await ventana.getByRole('button', { name: 'Descartar' }).click();
  await expect(ventana).toBeHidden();
  await expect(motivo).toBeHidden();
  await expect(page.getByText('No pudimos leerlo')).toBeVisible();
});
