import { Page, Route, expect, test } from './base';

/** CU-04. Alta del negocio en el primer ingreso (SG-2) y menú lateral (Manual 4). */
const API = 'http://localhost:8080';

interface Negocio {
  id: string;
  nombre: string;
  rol: string;
  plan: string;
}

/** Backend simulado: un usuario sin negocios que se loguea y crea el suyo. */
async function simularBackend(page: Page, negocios: Negocio[], creados: unknown[]): Promise<void> {
  const json = (route: Route, status: number, body: unknown) =>
    route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  await page.route(`${API}/auth/ingresar`, (route) =>
    json(route, 200, {
      tokenAcceso: 'acceso',
      tokenRenovacion: 'renovar',
      vence: new Date(Date.now() + 3_600_000).toISOString(),
    }),
  );
  await page.route(`${API}/auth/salir`, (route) => route.fulfill({ status: 204 }));
  await page.route(`${API}/me`, (route) =>
    json(route, 200, { id: 'u1', email: 'ana@ejemplo.com', nombre: 'Ana Pérez' }),
  );
  await page.route(`${API}/me/negocios`, (route) => json(route, 200, negocios));
  await page.route(`${API}/negocios`, (route) => {
    const cuerpo = route.request().postDataJSON() as { nombre: string; plan: string };
    creados.push(cuerpo);
    const nuevo = { id: 'n1', nombre: cuerpo.nombre, rol: 'DUENO', plan: cuerpo.plan };
    negocios.push(nuevo);
    return json(route, 201, nuevo);
  });
}

async function ingresar(page: Page): Promise<void> {
  await page.goto('/ingresar');
  await page.getByLabel('Correo electrónico').fill('ana@ejemplo.com');
  await page.getByLabel('Contraseña', { exact: true }).fill('Cocina2026');
  await page.getByRole('button', { name: 'Ingresar' }).click();
}

test('SG-2: el primer ingreso pide el negocio y lo crea con su Dueño', async ({ page }) => {
  const creados: unknown[] = [];
  await simularBackend(page, [], creados);
  await ingresar(page);
  await expect(page).toHaveURL(/\/alta-negocio$/);
  await expect(page.getByRole('heading', { name: 'Contanos de tu negocio' })).toBeVisible();

  await page.getByRole('button', { name: 'Crear negocio' }).click();
  await expect(page.getByText('Escribí el nombre del negocio.')).toBeVisible();

  await page.getByLabel('Nombre del negocio').fill('Donato Resto');
  await page.getByLabel('CUIT (opcional)').fill('30-71234567-9');
  await page.getByRole('button', { name: 'Crear negocio' }).click();
  await expect(page.getByText('El CUIT no es válido. Revisá los 11 números.')).toBeVisible();
  expect(creados).toHaveLength(0);

  await page.getByLabel('CUIT (opcional)').fill('30-71234567-1');
  await page.getByText('Food truck').click();
  await page.getByText('Avanzado', { exact: true }).click();
  await page.getByRole('button', { name: 'Crear negocio' }).click();

  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText('Resumen financiero de Donato Resto')).toBeVisible();
  expect(creados).toEqual([
    {
      nombre: 'Donato Resto',
      rubro: 'FOOD_TRUCK',
      cuit: '30-71234567-1',
      moneda: 'ARS',
      plan: 'AVANZADO',
    },
  ]);

  await page.goto('/alta-negocio');
  await expect(page).toHaveURL(/\/dashboard$/);
});

test('el menú muestra el negocio, las secciones y el rol', async ({ page, isMobile }) => {
  await simularBackend(
    page,
    [{ id: 'n1', nombre: 'Donato Resto', rol: 'DUENO', plan: 'BASICO' }],
    [],
  );
  await ingresar(page);
  await expect(page).toHaveURL(/\/dashboard$/);

  if (isMobile) {
    const barra = page.getByRole('navigation', { name: 'Secciones' });
    await expect(barra.getByRole('link')).toHaveText(['Inicio', 'Facturas', 'Menú', 'Alertas']);
    await expect(page.getByRole('navigation', { name: 'Menú principal' })).toBeHidden();
    await barra.getByRole('link', { name: 'Facturas' }).click();
    await expect(page).toHaveURL(/\/facturas$/);
    await barra.getByRole('link', { name: 'Alertas' }).click();
  } else {
    const menu = page.getByRole('navigation', { name: 'Menú principal' });
    await expect(menu.getByRole('link', { name: 'Donato Resto' })).toHaveAttribute(
      'aria-current',
      'true',
    );
    await expect(menu.getByText('Ana Pérez')).toBeVisible();
    await expect(menu.getByText('Dueño')).toBeVisible();
    await menu.getByRole('link', { name: 'Facturas' }).click();
    await expect(page).toHaveURL(/\/facturas$/);
    await menu.getByRole('link', { name: 'Reportes y alertas' }).click();
  }
  await expect(page.getByText('Esta sección todavía no está disponible.')).toBeVisible();
});
