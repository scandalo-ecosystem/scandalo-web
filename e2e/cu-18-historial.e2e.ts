import { Page, Route, expect, test } from './base';

/** CU-18. Historial de precios, con el backend simulado (IN-3). */
const API = 'http://localhost:8080';
const dia = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
const parte = (cantidad: number, porcentaje: number) => ({ cantidad, porcentaje });

async function abrir(page: Page) {
  const json = (route: Route, body: unknown) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
  const insumo = (id: string, nombre: string, variacion: number, evolucion: number[]) => ({
    id,
    nombre,
    categoria: 'DESPENSA',
    unidad: 'KG',
    precio: evolucion.at(-1),
    actualizado: dia(1),
    unidadFija: true,
    variacion,
    evolucion,
  });
  const harina = insumo('i1', 'Harina 000', 20, [1000, 1100, 1200]);
  const arroz = insumo('i2', 'Arroz largo fino', -3.1, [2000, 1938]);
  await page.route(`${API}/me`, (r) => json(r, { id: 'u1', email: 'a@b.com', nombre: 'Ana' }));
  await page.route(`${API}/me/negocios`, (r) =>
    json(r, [{ id: 'n1', nombre: 'Donato', moneda: 'ARS', plan: 'BASICO', rol: 'DUENO' }]),
  );
  await page.route(/\/ingredientes/, (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/resumen')) {
      return json(route, {
        variaciones: {
          aumentaron: parte(1, 50),
          disminuyeron: parte(1, 50),
          sinCambios: parte(0, 0),
          sinActualizar: parte(0, 0),
          total: 2,
        },
        mayores: [{ id: 'i1', nombre: 'Harina 000', categoria: 'DESPENSA', variacion: 20 }],
      });
    }
    if (url.pathname.endsWith('/categorias')) return json(route, []);
    if (url.pathname.endsWith('/historial')) {
      const precios = [1200, 1100, 1000];
      const dias = [1, 20, 40];
      return json(route, {
        ...harina,
        total: 3,
        renglones: precios.map((precio, i) => ({
          precio,
          fecha: dia(dias[i]),
          variacion: [9.1, 10, null][i],
          origen: 'AJUSTE_MANUAL',
          proveedor: null,
        })),
        puntos: precios.map((precio, i) => ({ precio, fecha: dia(dias[i]) })).reverse(),
      });
    }
    const insumos = url.searchParams.get('orden') ? [harina] : [arroz, harina];
    return json(route, { insumos, total: insumos.length });
  });
  await page.goto('/ingresar');
  await page.evaluate(() =>
    localStorage.setItem(
      'scandalo.sesion',
      JSON.stringify({ tokenAcceso: 'a', tokenRenovacion: 'r', vence: '2099-01-01T00:00:00Z' }),
    ),
  );
  await page.goto('/insumos');
}

const desborde = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('CU-18: de la lista al historial, con gráfico y tabla', async ({ page, isMobile }) => {
  await abrir(page);
  if (isMobile) await page.setViewportSize({ width: 360, height: 740 });
  const fila = page.getByRole('row', { name: /Harina 000/ });
  await expect(fila).toContainText('+20,0%');
  await page.addStyleTag({ content: '* { font-family: Verdana, sans-serif !important }' });
  expect(await desborde(page)).toBeLessThanOrEqual(0);

  await fila.getByRole('link', { name: 'Harina 000' }).click();
  await expect(page.getByRole('heading', { name: 'Harina 000' })).toBeVisible();
  await expect(page.getByRole('row')).toHaveCount(4);
  await expect(page.getByRole('row').nth(1)).toContainText('+9,1%');
  await expect(page.getByRole('row').nth(1)).toContainText('Ajuste manual');

  const grafico = page.getByRole('img', { name: /Evolución del precio: 3 precios/ });
  const caja = (await grafico.boundingBox())!;
  await grafico.click({ position: { x: caja.width - 100, y: 60 } });
  await expect(page.getByText(/\$\s1\.100 desde el/)).toBeVisible();
  expect(await desborde(page)).toBeLessThanOrEqual(0);

  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Insumos', exact: true })).toBeVisible();
});

test('CU-18: resumen de 30 días y todos los aumentos', async ({ page }) => {
  await abrir(page);
  await expect(page.getByText('Aumentaron: 1 (50%)')).toBeVisible();
  expect((await page.locator('app-rosca').boundingBox())!.width).toBeGreaterThan(100);
  await page.getByRole('button', { name: 'Ver todos los aumentos' }).click();
  await expect(page.getByRole('heading', { name: 'Insumos que aumentaron' })).toBeVisible();
  await expect(page.getByRole('row', { name: /Arroz/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Ver todos los insumos' }).click();
  await expect(page.getByRole('row', { name: /Arroz/ })).toBeVisible();
});

test('CU-18: cada insumo entra en su renglón o tarjeta', async ({ page, isMobile }) => {
  await abrir(page);
  const fila = page.getByRole('row', { name: /Harina 000/ });
  const caja = async (selector: string) => (await fila.locator(selector).boundingBox())!;
  const adentro = async () => {
    const f = (await fila.boundingBox())!;
    for (const s of ['.nombre', '.categoria', '.precio', '.variacion', '.fecha', '.menu-fila']) {
      const c = await caja(s);
      expect(c.x + c.width, s).toBeLessThanOrEqual(f.x + f.width + 1);
    }
    // El menú queda en la misma línea que el nombre, y el nombre no se parte letra por letra.
    const [nombre, menu] = [await caja('.nombre'), await caja('.menu-fila')];
    expect(menu.y).toBeLessThan(nombre.y + nombre.height);
    expect(menu.x).toBeGreaterThan(nombre.x + 80);
    expect(nombre.height).toBeLessThan(60);
  };
  await expect(fila).toBeVisible();
  await adentro();
  if (isMobile) return;
  for (const width of [1440, 1360, 1024]) {
    await page.setViewportSize({ width, height: 900 });
    await adentro();
  }
  await page.getByRole('button', { name: 'Ver como cuadrícula' }).click();
  await adentro();
});
