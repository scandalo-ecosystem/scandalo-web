import { Page, expect, test } from './base';

/** CP-09 y CP-11.4 (CU-27, AN-2, AN-5): la bandeja, con el backend simulado. Los límites se prueban en el backend. */
const API = 'http://localhost:8080';

interface Alerta {
  id: string;
  tipo: string;
  severidad: string;
  titulo: string;
  mensaje: string;
  entidadId: string;
  estado?: string;
  leida: boolean;
  resuelta: boolean;
  fecha: string;
}

async function entrar(page: Page, rol = 'DUENO') {
  const alertas: Alerta[] = [
    {
      id: 'a1',
      tipo: 'AUMENTO_PRECIO',
      severidad: 'CRITICAL',
      titulo: 'Aceite de girasol aumentó 18,0%',
      mensaje:
        'Distribuidora del Litoral Mayorista S.R.L. lo facturó a $ 2.360 por litro (antes $ 2.000). Afecta el costo de 6 platos.',
      entidadId: 'aceite',
      leida: false,
      resuelta: false,
      fecha: new Date().toISOString(),
    },
    {
      id: 'a2',
      tipo: 'MARGEN_EN_RIESGO',
      severidad: 'WARNING',
      titulo: 'Salmón grillado quedó debajo del margen objetivo',
      mensaje: 'Margen actual 60,0%, objetivo 65,0%.',
      entidadId: 'salmon',
      leida: false,
      resuelta: false,
      fecha: '2026-06-10T12:00:00Z',
    },
    {
      id: 'a3',
      tipo: 'OCR_PENDIENTE',
      severidad: 'INFO',
      titulo: 'Factura MM-002154 lista para revisar',
      mensaje: 'Mayorista Central. 4 ítems leídos, 1 dudoso.',
      entidadId: 'c1',
      estado: 'POR_REVISAR',
      leida: true,
      resuelta: false,
      fecha: '2026-06-10T12:00:00Z',
    },
    {
      id: 'a4',
      tipo: 'STOCK_BAJO',
      severidad: 'WARNING',
      titulo: 'Stock bajo: Queso mozzarella',
      mensaje: 'Quedan 4 kg y el mínimo es 10 kg.',
      entidadId: 'queso',
      leida: true,
      resuelta: false,
      fecha: '2026-06-10T12:00:00Z',
    },
  ].filter((a) => rol === 'DUENO' || a.tipo !== 'MARGEN_EN_RIESGO');
  let configuracion = { umbral: 5, precio: true, margen: true, stock: true, resumen: true };
  await page.route(`${API}/me`, (r) =>
    r.fulfill({ json: { id: 'u1', email: 'a@b.com', nombre: 'Ana' } }),
  );
  await page.route(`${API}/me/negocios`, (r) =>
    r.fulfill({ json: [{ id: 'n1', nombre: 'Donato', moneda: 'ARS', plan: 'BASICO', rol }] }),
  );
  await page.route(/:8080\/platos/, (r) => {
    const url = new URL(r.request().url());
    if (url.pathname.endsWith('/margenes')) {
      return r.fulfill({ json: { menores: [], mayores: [] } });
    }
    const insumo = url.searchParams.get('insumo');
    const plato = (nombre: string) => ({
      id: nombre,
      nombre,
      categoria: 'PRINCIPALES',
      activo: true,
      foto: null,
      costoPorPorcion: 3820,
      conReceta: true,
      precioCarta: 12500,
      margen: { real: 69.44, foodCost: 30.56, nivel: 'EN_RANGO' },
    });
    const platos = insumo ? [plato('Milanesa')] : [plato('Milanesa'), plato('Ensalada')];
    return r.fulfill({
      json: { platos, total: platos.length, insumo: insumo && 'Aceite de girasol' },
    });
  });
  await page.route(/:8080\/alertas/, (r) => {
    const url = new URL(r.request().url());
    const abiertas = alertas.filter((a) => !a.resuelta);
    const sinLeer = abiertas.filter((a) => !a.leida).length;
    if (url.pathname === '/alertas/configuracion') {
      if (r.request().method() === 'GET') return r.fulfill({ json: configuracion });
      configuracion = r.request().postDataJSON();
      return r.fulfill({ status: 204 });
    }
    if (url.pathname === '/alertas/sin-leer') return r.fulfill({ json: { cantidad: sinLeer } });
    if (url.pathname === '/alertas/leidas') {
      abiertas.forEach((a) => (a.leida = true));
      return r.fulfill({ status: 204 });
    }
    if (r.request().method() === 'PATCH') {
      const a = alertas.find((x) => url.pathname.endsWith(x.id))!;
      a.leida = true;
      a.resuelta = (r.request().postDataJSON() as { resuelta: boolean }).resuelta;
      return r.fulfill({ status: 204 });
    }
    const q = url.searchParams;
    const lista = alertas.filter(
      (a) =>
        String(a.resuelta) === q.get('resuelta') &&
        (!q.get('severidad') || a.severidad === q.get('severidad')) &&
        (!q.get('tipo') || a.tipo === q.get('tipo')) &&
        (!q.get('leida') || String(a.leida) === q.get('leida')),
    );
    const de = (s: string) => abiertas.filter((a) => a.severidad === s).length;
    return r.fulfill({
      json: {
        alertas: lista,
        total: lista.length,
        cantidades: {
          todas: abiertas.length,
          sinLeer,
          altas: de('CRITICAL'),
          medias: de('WARNING'),
          bajas: de('INFO'),
        },
      },
    });
  });
  await page.goto('/ingresar');
  await page.evaluate(() =>
    localStorage.setItem(
      'scandalo.sesion',
      JSON.stringify({ tokenAcceso: 'a', tokenRenovacion: 'r', vence: '2099-01-01T00:00:00Z' }),
    ),
  );
  await page.goto('/dashboard');
}

const enlace = (page: Page) =>
  page
    // La pestaña «Alertas» no lleva el contador.
    .locator('a:not(app-pestanas a)')
    .filter({ hasText: /^\s*(Reportes y a|A)lertas/ })
    .filter({ visible: true })
    .last();

const sinDesborde = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);

test('CP-09: ve las alertas, las filtra, las marca y el contador baja', async ({ page }, info) => {
  await entrar(page);
  await expect(enlace(page)).toContainText('2 sin leer');
  await enlace(page).click();
  await expect(page).toHaveURL(/\/reportes$/);
  const filas = page.getByRole('region', { name: 'Alertas' }).getByRole('listitem');
  await expect(filas).toHaveCount(4);
  await expect(page.getByRole('link', { name: 'Ver insumo' })).toHaveAttribute(
    'href',
    '/insumos/queso',
  );
  await expect(page.getByRole('link', { name: 'Revisar' })).toHaveAttribute(
    'href',
    '/facturas/c1/revisar',
  );
  await expect(filas.first()).toContainText('Hoy,');
  expect(await sinDesborde(page)).toBe(true);
  await page.screenshot({ path: info.outputPath('bandeja.png'), fullPage: true });

  await page.getByRole('button', { name: 'Alta (1)' }).click();
  await expect(filas).toHaveCount(1);
  await page.getByRole('button', { name: 'Marcar leída: Aceite' }).click();
  await expect(enlace(page)).toContainText('1 sin leer');
  await page.getByRole('button', { name: 'Marcar resuelta: Aceite' }).click();
  await expect(page.getByText('No hay alertas con ese filtro.')).toBeVisible();
  await page.getByRole('button', { name: 'Resueltas' }).click();
  await expect(filas).toContainText('Aceite de girasol');

  await page.getByRole('button', { name: 'Marcar todas leídas' }).click();
  await expect(enlace(page)).not.toContainText('sin leer');
  await expect(page.getByRole('button', { name: 'Marcar todas leídas' })).toBeHidden();
});

test('CP-09: «Ver platos afectados» muestra solo los platos del insumo', async ({ page }) => {
  await entrar(page);
  await enlace(page).click();
  await page.getByRole('link', { name: 'Ver platos afectados' }).click();
  await expect(page).toHaveURL(/\/menu\?insumo=aceite$/);
  await expect(page.getByText('Platos que usan Aceite de girasol.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Ensalada' })).toBeHidden();
  await page.getByRole('link', { name: 'Ver todos los platos' }).click();
  await expect(page.getByRole('heading', { name: 'Ensalada' })).toBeVisible();
});

test('CP-11.4: el Encargado no ve las de margen y el Cocinero no tiene alertas', async ({
  page,
}) => {
  await entrar(page, 'ENCARGADO');
  await enlace(page).click();
  await expect(page.getByRole('heading', { name: 'Aceite de girasol' })).toBeVisible();
  await expect(page.getByText('Salmón grillado')).toBeHidden();
  await expect(page.getByLabel('Tipo de alerta')).not.toContainText('Margen');

  await page.unrouteAll();
  await entrar(page, 'COCINERO');
  await expect(page).toHaveURL(/\/menu$/);
  await expect(page.getByRole('link', { name: /lertas/ })).toHaveCount(0);
  await page.goto('/reportes');
  await expect(page).toHaveURL(/\/menu$/);
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`AN-4: el Dueño configura las alertas (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await entrar(page);
    await page.goto('/reportes');
    const panel = page.getByRole('region', { name: 'Configurar alertas' });
    await panel.getByLabel('Avisar desde un aumento del').fill('10,5');
    await panel.getByRole('button', { name: 'Guardar' }).click();
    await expect(panel).toContainText('10,5% o más');
    await panel.getByRole('switch', { name: 'Margen debajo del objetivo' }).click();
    // Del plan avanzado: en el básico se ve bloqueado.
    await expect(panel.getByRole('switch', { name: 'Stock debajo' })).toBeDisabled();
    await expect(panel.getByText('Plan avanzado', { exact: true })).toBeVisible();
    await expect(panel.getByRole('switch', { name: 'Resumen diario' })).toBeEnabled();
    await panel.getByRole('switch', { name: 'Resumen diario' }).click();
    await expect(panel.getByRole('status')).toContainText('Guardado');

    await page.reload();
    await expect(panel.getByRole('switch', { name: 'Margen' })).not.toBeChecked();
    await expect(panel.getByRole('switch', { name: 'Resumen diario' })).not.toBeChecked();
    await expect(panel.getByLabel('Avisar desde un aumento del')).toHaveValue('10,5');
    expect(await sinDesborde(page)).toBe(true);
  });
}

test('AN-4: el Encargado no ve la configuración', async ({ page }) => {
  await entrar(page, 'ENCARGADO');
  await page.goto('/reportes');
  await expect(page.getByRole('heading', { name: /Aceite de girasol/ })).toBeVisible();
  await expect(page.getByText('Configurar alertas')).toHaveCount(0);
});
