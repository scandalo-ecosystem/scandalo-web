import { Page, Route, expect, test } from './base';

/** CU-05 y SG-6. Usuarios del negocio: invitar, aceptar, cambiar el rol y quitar el acceso. */
const API = 'http://localhost:8080';
const NEGOCIO = { id: 'n1', nombre: 'Donato Resto', rol: 'DUENO', plan: 'AVANZADO' };
const YO = { id: 'u1', nombre: 'Ana Pérez', email: 'ana@ejemplo.com', rol: 'DUENO', vos: true };
const PABLO = {
  id: 'u2',
  nombre: 'Pablo Gómez',
  email: 'pablo@ejemplo.com',
  rol: 'ENCARGADO',
  vos: false,
};

const json = (r: Route, body: unknown, status = 200) => r.fulfill({ status, json: body });

async function conSesion(page: Page, negocios: object[]): Promise<void> {
  await page.route(`${API}/me`, (r) => json(r, { id: 'u1', email: YO.email, nombre: YO.nombre }));
  await page.route(`${API}/me/negocios`, (r) => json(r, negocios));
  await page.goto('/terminos');
  await page.evaluate(() =>
    localStorage.setItem(
      'scandalo.sesion',
      JSON.stringify({
        tokenAcceso: 'a',
        tokenRenovacion: 'r',
        vence: new Date(Date.now() + 3_600_000).toISOString(),
      }),
    ),
  );
}

async function abrir(page: Page, plan = 'AVANZADO') {
  const equipo = {
    personas: [{ ...YO }, { ...PABLO }],
    invitaciones: [] as object[],
    get ocupados() {
      return this.personas.length + this.invitaciones.length;
    },
    maximo: 5,
  };
  const pedidos: string[] = [];
  await conSesion(page, [{ ...NEGOCIO, plan }]);
  await page.route(`${API}/negocios/n1/**`, (r) => {
    const req = r.request();
    const ruta = new URL(req.url()).pathname.replace('/negocios/n1', '');
    if (req.method() === 'GET') return json(r, equipo);
    const cuerpo = req.postDataJSON() as { email: string; rol: string } | null;
    pedidos.push(`${req.method()} ${ruta} ${JSON.stringify(cuerpo)}`);
    if (ruta === '/invitaciones') {
      if (cuerpo!.email === PABLO.email)
        return json(r, { mensaje: 'Esa persona ya pertenece al negocio.', detalles: [] }, 409);
      equipo.invitaciones.push({ id: 'i1', email: cuerpo!.email, rol: cuerpo!.rol, dias: 7 });
      return json(r, { enviado: true }, 201);
    }
    if (ruta.endsWith('/reenviar')) return json(r, { enviado: false });
    if (ruta === '/invitaciones/i1' && req.method() === 'DELETE') equipo.invitaciones = [];
    if (ruta === '/usuarios/u2' && req.method() === 'PUT') equipo.personas[1].rol = cuerpo!.rol;
    if (ruta === '/usuarios/u2' && req.method() === 'DELETE') equipo.personas.pop();
    return r.fulfill({ status: 204 });
  });
  await page.goto('/negocio/usuarios');
  return { equipo, pedidos };
}

test('SG-6: invita, avisa si el correo no salió y cancela', async ({ page }) => {
  const { pedidos } = await abrir(page);
  await expect(page.getByText('2 de 5 usuarios del plan')).toBeVisible();
  await page.getByLabel('Correo electrónico').fill('lu@ejemplo.com');
  await page.getByLabel('Cocinero', { exact: true }).check();
  await page.getByRole('button', { name: 'Enviar invitación' }).click();

  await expect(page.getByRole('status')).toContainText('Enviamos la invitación a lu@ejemplo.com');
  await expect(page.getByText('Vence en 7 días')).toBeVisible();
  await expect(page.getByText('3 de 5 usuarios del plan')).toBeVisible();
  expect(pedidos).toEqual(['POST /invitaciones {"email":"lu@ejemplo.com","rol":"COCINERO"}']);

  await page.getByRole('button', { name: 'Reenviar la invitación de lu@ejemplo.com' }).click();
  await expect(page.getByRole('alert')).toContainText('no pudimos enviar el correo');
  await page.getByRole('button', { name: 'Cancelar la invitación de lu@ejemplo.com' }).click();
  await expect(page.getByText('2 de 5 usuarios del plan')).toBeVisible();

  await page.getByLabel('Correo electrónico').fill(PABLO.email);
  await page.getByRole('button', { name: 'Enviar invitación' }).click();
  await expect(page.getByRole('alert')).toHaveText('Esa persona ya pertenece al negocio.');
});

test('SG-6: cambia el rol y quita el acceso, siempre con confirmación', async ({ page }) => {
  const { pedidos } = await abrir(page);
  const rol = page.getByLabel('Rol de Pablo Gómez', { exact: true });
  await rol.selectOption('DUENO');
  await expect(page.getByRole('dialog')).toContainText('quitarte el acceso');
  await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click();
  await expect(rol).toHaveValue('ENCARGADO');
  expect(pedidos).toEqual([]);

  await rol.selectOption('COCINERO');
  await page.getByRole('button', { name: 'Cambiar el rol' }).click();
  await expect(page.getByRole('status')).toHaveText('Pablo Gómez ahora es Cocinero.');
  await expect(rol).toHaveValue('COCINERO');

  await page.getByRole('button', { name: 'Quitar acceso a Pablo Gómez' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Quitar acceso' }).click();
  await expect(page.getByText('1 de 5 usuarios del plan')).toBeVisible();
  // E-4: el único Dueño no puede cambiarse el rol ni irse.
  await expect(page.getByLabel('Rol de Ana Pérez')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Dejar el negocio' })).toHaveCount(0);
});

test('E-1: con 5 lugares ocupados no deja invitar', async ({ page }) => {
  const { equipo } = await abrir(page);
  equipo.personas.push(...['u3', 'u4', 'u5'].map((id) => ({ ...PABLO, id, nombre: id })));
  await page.reload();
  await expect(page.getByText('5 de 5 usuarios del plan')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Enviar invitación' })).toBeDisabled();
});

test('CP-11.3: con plan básico muestra el aviso', async ({ page }) => {
  await abrir(page, 'BASICO');
  await expect(page.getByRole('note')).toContainText('Esta función es del plan avanzado');
  await expect(page.getByLabel('Correo electrónico')).toHaveCount(0);
});

test('se ve entera, sin desplazarse de costado', async ({ page }) => {
  await abrir(page);
  await expect(page.getByText('2 de 5 usuarios del plan')).toBeVisible();
  const sobra = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(sobra).toBeLessThanOrEqual(0);
});

async function conOferta(page: Page): Promise<string[]> {
  const claves: string[] = [];
  await page.route(`${API}/invitaciones/ver`, (r) => {
    claves.push((r.request().postDataJSON() as { token: string }).token);
    return json(r, { negocio: 'Donato Resto', rol: 'COCINERO', correo: 'lu•••@ejemplo.com' });
  });
  return claves;
}

test('CU-05: sin sesión, ingresa y acepta sin pasar por el alta de un negocio', async ({
  page,
}) => {
  const claves = await conOferta(page);
  const negocios: object[] = [];
  await page.route(`${API}/me`, (r) =>
    json(r, { id: 'u9', email: 'lu@ejemplo.com', nombre: 'Lu' }),
  );
  await page.route(`${API}/me/negocios`, (r) => json(r, negocios));
  await page.route(`${API}/auth/ingresar`, (r) =>
    json(r, {
      tokenAcceso: 'a',
      tokenRenovacion: 'r',
      vence: new Date(Date.now() + 3_600_000).toISOString(),
    }),
  );
  await page.route(`${API}/invitaciones/aceptar`, (r) => {
    negocios.push({ ...NEGOCIO, rol: 'COCINERO' });
    return json(r, { negocioId: 'n1' });
  });

  await page.goto('/invitacion#clave-secreta');
  await expect(page.getByRole('heading', { name: 'Te invitaron a Donato Resto' })).toBeVisible();
  await expect(page).toHaveURL(/\/invitacion$/);
  expect(claves).toEqual(['clave-secreta']);

  await page.getByRole('link', { name: 'Ya tengo cuenta' }).click();
  await page.getByLabel('Correo electrónico').fill('lu@ejemplo.com');
  await page.getByLabel('Contraseña', { exact: true }).fill('Cocina2026');
  await page.getByRole('button', { name: 'Ingresar', exact: true }).click();
  await expect(page.getByText('Ingresaste con lu@ejemplo.com')).toBeVisible();
  await page.getByRole('button', { name: 'Aceptar la invitación' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  expect(await page.evaluate(() => localStorage.getItem('scandalo.invitacion'))).toBeNull();
});

test('CU-05: con otra cuenta no se acepta, y se puede cambiar', async ({ page }) => {
  await conOferta(page);
  await conSesion(page, [NEGOCIO]);
  await page.route(`${API}/auth/salir`, (r) => r.fulfill({ status: 204 }));
  await page.route(`${API}/invitaciones/aceptar`, (r) =>
    json(r, { mensaje: 'Esta invitación es para otro correo.', detalles: [] }, 403),
  );
  await page.goto('/invitacion#clave');
  await page.getByRole('button', { name: 'Aceptar la invitación' }).click();
  await expect(page.getByRole('alert')).toHaveText('Esta invitación es para otro correo.');
  await page.getByRole('button', { name: 'Usar otra cuenta' }).click();
  await expect(page).toHaveURL(/\/ingresar$/);
  expect(await page.evaluate(() => localStorage.getItem('scandalo.invitacion'))).toBe('clave');
});

test('E-2: una invitación que ya no sirve lo dice y no vuelve a aparecer', async ({ page }) => {
  await conSesion(page, [NEGOCIO]);
  await page.route(`${API}/invitaciones/ver`, (r) =>
    json(r, { mensaje: 'La invitación ya no está disponible.', detalles: [] }, 404),
  );
  await page.goto('/invitacion#vieja');
  await expect(page.getByRole('alert')).toHaveText('La invitación ya no está disponible.');
  await page.getByRole('button', { name: 'Ir a Scandalo' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test('S-2: a quien le quitan el acceso mientras trabaja, pasa a su otro negocio', async ({
  page,
}) => {
  const negocios: object[] = [
    { ...NEGOCIO, id: 'n2', nombre: 'Donato Bar' },
    { ...NEGOCIO, rol: 'ENCARGADO' },
  ];
  await conSesion(page, negocios);
  await page.evaluate(() => localStorage.setItem('scandalo.negocio', 'n1'));
  await page.goto('/dashboard');
  await expect(page.getByText('Resumen financiero de Donato Resto')).toBeVisible();

  negocios.pop();
  await page.route(`${API}/platos**`, (r) =>
    r.request().headers()['x-negocio-id'] === 'n1'
      ? json(r, { mensaje: 'No tenés acceso a este negocio.', detalles: ['sin_acceso'] }, 403)
      : json(r, []),
  );
  await page.getByRole('link', { name: 'Menú', exact: true }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText('Resumen financiero de Donato Bar')).toBeVisible();
  const aviso = page.getByRole('alert');
  await expect(aviso).toContainText('Ya no tenés acceso a Donato Resto.');
  await page.getByRole('button', { name: 'Entendido' }).click();
  await expect(aviso).toHaveCount(0);
});

test('S-2: si era su único negocio, el alta explica por qué llegó ahí', async ({ page }) => {
  const negocios: object[] = [{ ...NEGOCIO, rol: 'ENCARGADO' }];
  await conSesion(page, negocios);
  await page.goto('/dashboard');
  await expect(page.getByText('Resumen financiero de Donato Resto')).toBeVisible();
  negocios.pop();
  await page.route(`${API}/platos**`, (r) =>
    json(r, { mensaje: 'No tenés acceso a este negocio.', detalles: ['sin_acceso'] }, 403),
  );
  await page.getByRole('link', { name: 'Menú', exact: true }).click();
  await expect(page).toHaveURL(/\/alta-negocio$/);
  await expect(page.getByRole('alert')).toContainText('Ya no tenés acceso a Donato Resto.');
});
