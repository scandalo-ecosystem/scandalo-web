import { Page, Route, expect, test } from './base';

/** CU-13. Proveedores, con el backend simulado (PP-1, PP-2). */
const API = 'http://localhost:8080';

async function abrir(page: Page, rol = 'ENCARGADO') {
  const json = (route: Route, body: unknown, status = 200) =>
    route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  const insumos = ['Crema de leche', 'Manteca', 'Ricota'].map((nombre, i) => ({
    id: `i${i}`,
    nombre,
    categoria: 'LACTEOS',
    unidad: 'KG',
  }));
  const base = { telefono: null, email: null, rubro: null, observaciones: null, comprobantes: [] };
  const lista = [
    {
      ...base,
      id: 'p1',
      razonSocial: 'Distribuidora Mayorista Central de Alimentos S.A.',
      cuit: '30-71234567-1',
      telefono: '+54 3489 55-0101',
      email: 'pedidos.mayoristacentral@correo.com',
      observaciones: 'Reparte martes y jueves, antes de las 11 h.',
      activo: true,
      insumos: [insumos[0]],
      comprobantes: [
        { tipo: 'FACTURA', numero: '0003-00012345', fecha: '2026-12-13', total: 1275960.5 },
        { tipo: 'REMITO', numero: '0001-00004520', fecha: '2026-12-01', total: 0 },
      ],
      eliminable: false,
    },
  ];
  await page.route(`${API}/me`, (r) => json(r, { id: 'u1', email: 'a@b.com', nombre: 'Ana' }));
  await page.route(`${API}/me/negocios`, (r) =>
    json(r, [{ id: 'n1', nombre: 'Donato', moneda: 'ARS', plan: 'BASICO', rol }]),
  );
  await page.route(/\/ingredientes(\?|$|\/resumen)/, (r) => json(r, { insumos, total: 3 }));
  await page.route(/:8080\/pedidos/, (r) => json(r, []));
  await page.route(/:8080\/proveedores/, async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const [, , id, accion] = url.pathname.split('/');
    const p = lista.find((x) => x.id === id);
    if (id === 'compras') {
      return json(route, [{ id: 'p1', razonSocial: lista[0].razonSocial, total: 1275960.5 }]);
    }
    if (req.method() === 'POST') {
      lista.push({
        ...base,
        ...(req.postDataJSON() as object),
        id: 'p2',
        activo: true,
        insumos: [],
        eliminable: true,
      } as never);
      return json(route, { id: 'p2' }, 201);
    }
    if (p && accion === 'estado') {
      p.activo = (req.postDataJSON() as { activo: boolean }).activo;
      return route.fulfill({ status: 204 });
    }
    if (p && accion === 'ingredientes') {
      const ids = req.postDataJSON() as string[];
      p.insumos = insumos.filter((i) => ids.includes(i.id));
      return route.fulfill({ status: 204 });
    }
    if (p) return json(route, p);
    const estado = url.searchParams.get('estado');
    const visibles = lista.filter((x) => !estado || x.activo === (estado === 'ACTIVOS'));
    return json(route, {
      proveedores: visibles.map((x) => ({
        ...x,
        insumos: x.insumos.length,
        ultimaCompra: x.comprobantes[0]?.fecha ?? null,
      })),
      encontrados: visibles.length,
      total: lista.length,
      activos: lista.filter((x) => x.activo).length,
    });
  });
  await page.goto('/ingresar');
  await page.evaluate(() =>
    localStorage.setItem(
      'scandalo.sesion',
      JSON.stringify({ tokenAcceso: 'a', tokenRenovacion: 'r', vence: '2099-01-01T00:00:00Z' }),
    ),
  );
  await page.goto('/proveedores');
}

const desborde = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('CU-13: alta, insumos y desactivación', async ({ page, isMobile }) => {
  await page.setViewportSize(isMobile ? { width: 360, height: 740 } : { width: 1440, height: 900 });
  await abrir(page);
  await page.getByRole('button', { name: '+ Nuevo proveedor' }).click();
  await page.getByLabel('Razón social', { exact: true }).fill('Lácteos del Sur');
  await page.getByLabel('CUIT', { exact: true }).fill('20123456786');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('heading', { name: 'Lácteos del Sur' })).toBeVisible();

  await page.getByRole('button', { name: 'Editar insumos' }).click();
  await page.getByLabel('Manteca').check();
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Manteca' })).toBeVisible();

  await page.getByRole('button', { name: 'Desactivar' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Desactivar' }).click();
  await expect(page.getByRole('button', { name: 'Activar', exact: true })).toBeVisible();
  if (isMobile) await page.getByRole('link', { name: '‹ Proveedores' }).click();
  await expect(page.getByRole('row', { name: /Mayorista/ })).toBeVisible();
  await expect(page.getByRole('row', { name: /Lácteos/ })).toHaveCount(0);
  await expect(page.getByText('2 proveedores · 1 activo')).toBeVisible();
});

test('CU-13: en el celular el CUIT se lee en un renglón', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Solo cambia en 360 px');
  await abrir(page);
  const cuit = page.locator('.renglones .cuit').first();
  await expect(cuit).toHaveText('30-71234567-1');
  expect(
    await cuit.evaluate((c) => {
      const texto = document.createRange();
      texto.selectNodeContents(c);
      return texto.getClientRects().length;
    }),
  ).toBe(1);
});

test('CU-13: cada dato entra en su lugar', async ({ page, isMobile }) => {
  await abrir(page);
  await expect(page.getByRole('row', { name: /Mayorista/ })).toBeVisible();
  await page.addStyleTag({ content: '* { font-family: Verdana, sans-serif !important }' });
  for (const width of isMobile ? [360] : [1440, 1366, 1340, 1200, 1024, 920]) {
    await page.setViewportSize({ width, height: 900 });
    // El detalle va al costado solo si entran los dos.
    await expect(page.locator('.lado')).toHaveCount(width >= 1340 ? 1 : 0);
    expect(await desborde(page)).toBeLessThanOrEqual(0);
    // Ningún dato se sale de su celda ni pisa al de al lado.
    const pisados = await page.evaluate(() =>
      [...document.querySelectorAll('.renglones [role=cell], .titulos [role=columnheader]')]
        .filter((c) => c.scrollWidth > c.clientWidth + 1 && c.clientWidth > 0)
        .map((c) => c.textContent?.trim()),
    );
    expect(pisados, `ancho ${width}`).toEqual([]);
  }
  await page.getByRole('link', { name: /Mayorista/ }).click();
  await expect(page.getByText('Factura 0003-00012345')).toBeVisible();
  expect(await desborde(page)).toBeLessThanOrEqual(0);
  if (!isMobile) return;
  await page.goBack();
  await expect(page.getByRole('row', { name: /Mayorista/ })).toBeVisible();
});

test('CU-13: el Cocinero no entra y el celular tiene los accesos', async ({ page, isMobile }) => {
  await abrir(page, 'COCINERO');
  await expect(page).toHaveURL(/\/menu$/);
  if (!isMobile) return;
  await page.unrouteAll();
  await abrir(page);
  await page.getByRole('button', { name: /Donato/ }).click();
  await page.getByRole('link', { name: 'Insumos' }).click();
  await expect(page).toHaveURL(/insumos/);
});
