import { Page, Route, expect, test } from './base';

/** CP-01.7 y SG-5. Elegir el negocio al ingresar, cambiarlo y agregar otro. */
const API = 'http://localhost:8080';

interface Negocio {
  id: string;
  nombre: string;
  rol: string;
  plan: string;
}

/** Backend simulado que guarda la cabecera X-Negocio-Id de cada solicitud. */
async function simularBackend(page: Page, negocios: Negocio[], cabeceras: string[]): Promise<void> {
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
  await page.route(`${API}/me`, (route) => {
    cabeceras.push(route.request().headers()['x-negocio-id'] ?? '');
    return json(route, 200, { id: 'u1', email: 'ana@ejemplo.com', nombre: 'Ana Pérez' });
  });
  await page.route(`${API}/me/negocios`, (route) => json(route, 200, negocios));
  await page.route(`${API}/negocios`, (route) => {
    const cuerpo = route.request().postDataJSON() as { nombre: string; plan: string };
    const nuevo = {
      id: `n${negocios.length + 1}`,
      nombre: cuerpo.nombre,
      rol: 'DUENO',
      plan: cuerpo.plan,
    };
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

const DOS: Negocio[] = [
  { id: 'n1', nombre: 'Donato Resto', rol: 'DUENO', plan: 'AVANZADO' },
  { id: 'n2', nombre: 'Donato Delivery', rol: 'ENCARGADO', plan: 'BASICO' },
];

test('CP-01.7: con dos negocios muestra la lista, y recargar no vuelve a preguntar', async ({
  page,
}) => {
  await simularBackend(page, [...DOS], []);
  await ingresar(page);

  await expect(page).toHaveURL(/\/elegir-negocio$/);
  await expect(page.getByRole('heading', { name: 'Elegí el negocio' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Donato Delivery/ })).toContainText(
    'Encargado · Plan básico',
  );
  await page.getByRole('button', { name: /Donato Delivery/ }).click();

  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText('Resumen financiero de Donato Delivery')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Resumen financiero de Donato Delivery')).toBeVisible();
});

test('SG-5: cambia de negocio desde el menú o el selector y manda X-Negocio-Id', async ({
  page,
  isMobile,
}) => {
  const cabeceras: string[] = [];
  await simularBackend(page, [...DOS], cabeceras);
  await ingresar(page);
  await page.getByRole('button', { name: /Donato Resto/ }).click();
  await expect(page.getByText('Resumen financiero de Donato Resto')).toBeVisible();

  if (isMobile) {
    await page.getByRole('button', { name: /Donato Resto ▾/ }).click();
    await page.getByRole('button', { name: 'Donato Delivery' }).click();
    // El nombre se lee entero en 360 px: los dos negocios empiezan igual.
    const nombre = page.locator('.superior .texto');
    await expect(nombre).toHaveText('Donato Delivery');
    expect(
      await nombre.evaluate(
        (n) => n.scrollWidth <= n.clientWidth && n.scrollHeight <= n.clientHeight + 1,
      ),
    ).toBe(true);
  } else {
    const menu = page.getByRole('navigation', { name: 'Menú principal' });
    await menu.getByRole('link', { name: 'Donato Delivery' }).click();
    await expect(menu.getByText('Encargado')).toBeVisible();
  }
  await expect(page.getByText('Resumen financiero de Donato Delivery')).toBeVisible();
  await page.reload();
  await expect.poll(() => cabeceras.at(-1)).toBe('n2');
});

test('agregar un segundo negocio desde el menú', async ({ page, isMobile }) => {
  await simularBackend(
    page,
    [{ id: 'n1', nombre: 'Donato Resto', rol: 'DUENO', plan: 'BASICO' }],
    [],
  );
  await ingresar(page);
  await expect(page).toHaveURL(/\/dashboard$/);

  if (isMobile) {
    await page.getByRole('button', { name: /Donato Resto ▾/ }).click();
    await page.getByRole('link', { name: 'Agregar negocio' }).filter({ visible: true }).click();
  } else {
    await page
      .getByRole('navigation', { name: 'Menú principal' })
      .getByRole('link', { name: 'Agregar negocio' })
      .click();
  }
  await expect(page.getByRole('heading', { name: 'Agregá un negocio' })).toBeVisible();
  await expect(page.getByText('Paso 2 de 2')).toHaveCount(0);
  await page.getByLabel('Nombre del negocio').fill('Donato Delivery');
  await page.getByRole('button', { name: 'Crear negocio' }).click();

  await expect(page.getByText('Resumen financiero de Donato Delivery')).toBeVisible();
});
