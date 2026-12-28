import type { Locator } from '@playwright/test';
import { Page, expect, test } from './base';

/** CU-19, IN-5. Ventas del día con el backend simulado. */
const API = 'http://localhost:8080';
const PIZZA = {
  id: 'p1',
  nombre: 'Pizza napolitana a la piedra con doble muzzarella',
  categoria: 'PRINCIPALES',
  activo: true,
  conReceta: true,
  total: 10,
};
const FLAN = {
  ...PIZZA,
  id: 'p2',
  nombre: 'Flan',
  categoria: 'POSTRES',
  conReceta: false,
  total: 0,
};

async function entrar(page: Page, plan: string, rol: string, camino = '/menu') {
  const enviados: unknown[] = [];
  let platos = [PIZZA, FLAN];
  await page.route(`${API}/me`, (r) =>
    r.fulfill({ json: { id: 'u1', email: 'a@b.com', nombre: 'Ana' } }),
  );
  await page.route(`${API}/me/negocios`, (r) =>
    r.fulfill({ json: [{ id: 'n1', nombre: 'Donato', moneda: 'ARS', plan, rol }] }),
  );
  await page.route(/:8080\/platos/, (r) =>
    r.fulfill({
      json: r.request().url().endsWith('/margenes')
        ? { menores: [], mayores: [] }
        : { platos: [], total: 0 },
    }),
  );
  await page.route(/:8080\/ventas/, (r) => {
    if (r.request().method() === 'POST') {
      const datos = r.request().postDataJSON() as { platos: { total: number }[] };
      enviados.push(datos);
      platos = [{ ...PIZZA, total: datos.platos[0].total }, FLAN];
      return r.fulfill({ json: { enNegativo: ['Queso'], sinRegistrar: [] } });
    }
    const editable = plan === 'AVANZADO';
    return r.fulfill({
      json: {
        fecha: '2026-12-23',
        hoy: '2026-12-23',
        editable,
        platos: platos.filter((p) => editable || p.total),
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
  await page.goto(camino);
  return enviados;
}

const sinDesborde = async (page: Page) =>
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);

test('CU-19: el Encargado anota las ventas desde Menú', async ({ page, isMobile }, info) => {
  const enviados = await entrar(page, 'AVANZADO', 'ENCARGADO');
  if (isMobile) await page.setViewportSize({ width: 360, height: 740 });
  const acceso = page.getByRole('link', { name: 'Ventas del día' });
  await expect(acceso).toBeVisible();
  await sinDesborde(page);
  await page.screenshot({ path: info.outputPath('menu.png') });
  await acceso.click();
  await expect(page.getByRole('heading', { name: 'Ventas del día' })).toBeVisible();
  const pizza = page.getByLabel(PIZZA.nombre);
  await expect(pizza).toHaveValue('10');
  await expect(page.getByText('Sin receta: no descuenta stock.')).toBeVisible();
  if (isMobile) {
    // «Guardar» queda por encima de la barra de abajo aunque la lista siga.
    await page.setViewportSize({ width: 360, height: 600 });
    await page.evaluate(() => scrollTo(0, 0));
    const abajo = async (l: Locator) => {
      const c = (await l.boundingBox())!;
      return c.y + c.height;
    };

    await expect(async () => {
      const barra = (await page.locator('.barra').boundingBox())!;
      const fin = await abajo(page.getByRole('button', { name: 'Guardar' }));
      expect(fin).toBeLessThanOrEqual(barra.y);
      expect(fin).toBeGreaterThan(barra.y - 40);
      // Entre el botón y la barra no asoma la lista.
      const encima = await page.evaluate(
        (y) => !!document.elementFromPoint(180, y)?.closest('.pie'),
        barra.y - 2,
      );
      expect(encima).toBe(true);
    }).toPass({ timeout: 5000 });
    await page.setViewportSize({ width: 360, height: 740 });
  }
  await pizza.fill('2,5');
  await page.getByRole('button', { name: 'Guardar 1 plato' }).click();
  await expect(page.getByText('Escribí un número entero, de 0 a 99.999.')).toBeVisible();
  await expect(pizza).toBeFocused();
  await sinDesborde(page);
  await page.screenshot({ path: info.outputPath('ventas.png') });
  await pizza.fill('25');
  await page.getByRole('link', { name: '‹ Menú' }).click();
  await page.getByRole('button', { name: 'Seguir cargando' }).click();
  await page.getByRole('button', { name: 'Guardar 1 plato' }).click();
  await expect(page.getByText('Quedó en negativo: Queso.')).toBeVisible();
  await expect(pizza).toHaveValue('25');
  expect(enviados).toEqual([
    { fecha: '2026-12-23', platos: [{ platoId: 'p1', total: 25, visto: 10 }] },
  ]);
  await page.getByRole('link', { name: '‹ Menú' }).click();
  await expect(page).toHaveURL(/\/menu$/);
});

test('SG-8: con el plan básico las ventas solo se consultan', async ({ page }) => {
  await entrar(page, 'BASICO', 'DUENO');
  await expect(page.getByRole('link', { name: 'Nuevo plato' }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ventas del día' })).toHaveCount(0);
  await page.goto('/menu/ventas');
  await expect(page.getByText(PIZZA.nombre)).toBeVisible();
  await expect(page.getByRole('button', { name: /Guardar/ })).toHaveCount(0);
  await sinDesborde(page);
});

test('CP-11: el Cocinero no llega a las ventas', async ({ page }) => {
  await entrar(page, 'AVANZADO', 'COCINERO');
  await expect(page.getByRole('heading', { name: 'Menú', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ventas del día' })).toHaveCount(0);
  await page.goto('/menu/ventas');
  await expect(page).toHaveURL(/\/menu$/);
});
