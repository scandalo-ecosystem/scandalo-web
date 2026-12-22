import { expect, test } from '@playwright/test';

/** CU-03 y SG-4. Recuperar la contraseña con el enlace del correo. */
const API = 'http://localhost:8080';

test('SG-4: pide el enlace desde el ingreso', async ({ page }) => {
  let pedido: unknown = null;
  await page.route(`${API}/auth/recuperar`, (route) => {
    pedido = route.request().postDataJSON();
    return route.fulfill({ status: 204 });
  });

  await page.goto('/ingresar');
  await page.getByRole('link', { name: '¿Olvidaste tu contraseña?' }).click();
  await expect(page.getByRole('heading', { name: 'Recuperá tu contraseña' })).toBeVisible();
  await page.getByLabel('Correo electrónico').fill('ana@ejemplo.com');
  await page.getByRole('button', { name: 'Enviar enlace' }).click();

  await expect(
    page.getByText('Si hay una cuenta con ese correo, te enviamos un enlace. Vale por una hora.'),
  ).toBeVisible();
  expect(pedido).toEqual({ email: 'ana@ejemplo.com' });
  await page.getByRole('link', { name: 'Volver a ingresar' }).click();
  await expect(page).toHaveURL(/\/ingresar$/);
});

test('SG-4: el enlace abre la pantalla, guarda la contraseña y vuelve al ingreso', async ({
  page,
}) => {
  let pedido: unknown = null;
  await page.route(`${API}/auth/nueva-contrasena`, (route) => {
    pedido = route.request().postDataJSON();
    return route.fulfill({ status: 204 });
  });

  await page.goto(
    '/nueva-contrasena#access_token=tok&refresh_token=r&expires_in=3600&type=recovery',
  );
  await expect(page.getByRole('heading', { name: 'Creá una contraseña nueva' })).toBeVisible();
  expect(page.url()).not.toContain('access_token');

  await page.getByLabel('Contraseña nueva').fill('cocina');
  await page.getByRole('button', { name: 'Guardar contraseña' }).click();
  await expect(page.getByText('Falta al menos un número.')).toBeVisible();
  expect(pedido).toBeNull();

  await page.getByLabel('Contraseña nueva').fill('Cocina2027');
  await page.getByRole('button', { name: 'Guardar contraseña' }).click();
  await expect(page).toHaveURL(/\/ingresar\?cambiada=1$/);
  await expect(page.getByText('Tu contraseña quedó cambiada. Ya podés ingresar.')).toBeVisible();
  expect(pedido).toEqual({ tokenAcceso: 'tok', contrasena: 'Cocina2027' });
});

test('SG-4: el enlace vencido ofrece pedir otro', async ({ page }) => {
  await page.goto(
    '/nueva-contrasena#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired',
  );
  await expect(page.getByText('El enlace venció o ya se usó. Pedí uno nuevo.')).toBeVisible();
  await page.getByRole('link', { name: 'Pedir un enlace nuevo' }).click();
  await expect(page.getByRole('heading', { name: 'Recuperá tu contraseña' })).toBeVisible();
});
