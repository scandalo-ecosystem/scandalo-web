import { Page, Route, expect, test } from './base';

/** Puerta de la versión de prueba, con el backend simulado (acceso-desarrolladores). */
const API = 'http://localhost:8080';
const NO_AUTORIZADO = {
  mensaje: 'Este correo no está autorizado para usar la versión de prueba.',
  detalles: ['desarrollador_no_autorizado'],
};

async function preparar(page: Page) {
  const lista = new Set(['dev@ejemplo.com']);
  const json = (route: Route, status: number, body: unknown) =>
    route.fulfill({
      status,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify(body),
    });
  await page.route(`${API}/acceso-desarrolladores`, (route) => {
    if (route.request().method() === 'GET') return json(route, 200, { activo: true });
    const { email } = route.request().postDataJSON() as { email: string };
    return lista.has(email) ? route.fulfill({ status: 204 }) : json(route, 403, NO_AUTORIZADO);
  });
  await page.route(`${API}/auth/ingresar`, (route) =>
    json(route, 200, {
      tokenAcceso: 'a',
      tokenRenovacion: 'r',
      vence: '2099-01-01T00:00:00Z',
    }),
  );
  await page.route(`${API}/me/negocios`, (route) =>
    lista.size ? json(route, 200, []) : json(route, 403, NO_AUTORIZADO),
  );
  return lista;
}

test('pide el correo, rechaza al ajeno y el autorizado todavía tiene que ingresar', async ({
  page,
}) => {
  const lista = await preparar(page);
  await page.goto('/registro');
  await expect(page.getByRole('heading', { name: 'Acceso de desarrolladores' })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);

  await page.getByLabel('Correo electrónico').fill('otro@ejemplo.com');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('alert')).toHaveText(NO_AUTORIZADO.mensaje);

  await page.getByLabel('Correo electrónico').fill('dev@ejemplo.com');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('heading', { name: 'Ingresá a tu cuenta' })).toBeVisible();

  await page.getByLabel('Correo electrónico').fill('dev@ejemplo.com');
  await page.getByLabel('Contraseña', { exact: true }).fill('clave1234');
  await page.getByRole('button', { name: 'Ingresar', exact: true }).click();
  await expect(page).toHaveURL(/\/alta-negocio$/);

  // Lo sacan de la lista con la sesión abierta.
  lista.clear();
  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { name: 'Acceso de desarrolladores' })).toBeVisible();
  await expect(page.getByRole('alert')).toHaveText(NO_AUTORIZADO.mensaje);
});

test('pasar con un correo autorizado no sirve si la sesión abierta es de otra cuenta', async ({
  page,
}) => {
  await preparar(page);
  await page.route(`${API}/me/negocios`, (route) =>
    route.fulfill({
      status: 403,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify(NO_AUTORIZADO),
    }),
  );
  await page.goto('/ingresar');
  await page.evaluate(() =>
    localStorage.setItem(
      'scandalo.sesion',
      JSON.stringify({ tokenAcceso: 'a', tokenRenovacion: 'r', vence: '2099-01-01T00:00:00Z' }),
    ),
  );
  await page.goto('/dashboard');
  await page.getByLabel('Correo electrónico').fill('dev@ejemplo.com');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('alert')).toHaveText(NO_AUTORIZADO.mensaje);
  await expect(page.getByRole('button', { name: 'Continuar' })).toBeEnabled();

  // Ya sin la otra sesión, el correo autorizado llega al ingreso.
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('heading', { name: 'Ingresá a tu cuenta' })).toBeVisible();
});

test('después de 10 minutos sin uso vuelve a pedir el correo y conserva la sesión', async ({
  page,
}) => {
  await preparar(page);
  await page.goto('/ingresar');
  const usadoHace = (minutos: number) =>
    page.evaluate((m) => {
      localStorage.setItem('scandalo.acceso', String(Date.now() - m * 60_000));
      localStorage.setItem(
        'scandalo.sesion',
        JSON.stringify({ tokenAcceso: 'a', tokenRenovacion: 'r', vence: '2099-01-01T00:00:00Z' }),
      );
    }, minutos);
  await usadoHace(9);
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/alta-negocio$/);

  await usadoHace(11);
  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { name: 'Acceso de desarrolladores' })).toBeVisible();
  await page.getByLabel('Correo electrónico').fill('dev@ejemplo.com');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page).toHaveURL(/\/alta-negocio$/);
});
