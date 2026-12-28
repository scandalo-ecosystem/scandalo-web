import { Page, Route, expect, test } from './base';

/** CU-17. Gestionar ingredientes, con el backend simulado (IN-1, IN-2). */
const API = 'http://localhost:8080';

interface Insumo {
  id: string;
  nombre: string;
  categoria: string;
  unidad: string;
  precio: number | null;
  actualizado: string | null;
  unidadFija: boolean;
  stockMinimo: number | null;
  stockDeseado: number | null;
}

async function abrir(page: Page, cantidad: number, rol = 'DUENO') {
  const insumos: Insumo[] = Array.from({ length: cantidad }, (_, i) => ({
    id: `i${i + 1}`,
    nombre: `Insumo ${String(i + 1).padStart(2, '0')}`,
    categoria: 'DESPENSA',
    unidad: 'KG',
    precio: 1000 + i,
    actualizado: '2026-12-20T15:00:00Z',
    unidadFija: true,
    stockMinimo: null,
    stockDeseado: null,
  }));
  const json = (route: Route, body: unknown, status = 200) =>
    route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  await page.route(`${API}/me`, (r) => json(r, { id: 'u1', email: 'a@b.com', nombre: 'Ana' }));
  await page.route(`${API}/me/negocios`, (r) =>
    json(r, [{ id: 'n1', nombre: 'Donato Resto', moneda: 'ARS', plan: 'AVANZADO', rol }]),
  );
  await page.route(/\/ingredientes(\/|\?|$)/, (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const id = url.pathname.split('/')[2];
    if (id === 'resumen') {
      const nada = { cantidad: 0, porcentaje: 0 };
      return json(route, {
        variaciones: {
          aumentaron: nada,
          disminuyeron: nada,
          sinCambios: { cantidad: insumos.length, porcentaje: 100 },
          sinActualizar: nada,
          total: insumos.length,
        },
        mayores: [],
      });
    }
    if (id === 'categorias') {
      const base = /^[A-Z]+$/;
      return json(route, [
        ...new Set(insumos.map((i) => i.categoria).filter((c) => !base.test(c))),
      ]);
    }
    if (req.method() === 'GET') {
      const q = url.searchParams;
      const tamano = Number(q.get('tamano'));
      const desde = (Number(q.get('pagina')) - 1) * tamano;
      const hallados = insumos.filter((i) =>
        i.nombre.toLowerCase().includes(q.get('buscar')!.toLowerCase()),
      );
      return json(route, {
        insumos: hallados.slice(desde, desde + tamano),
        total: hallados.length,
      });
    }
    if (req.method() === 'DELETE') {
      insumos.splice(
        insumos.findIndex((i) => i.id === id),
        1,
      );
    } else if (id === 'precios') {
      for (const c of req.postDataJSON() as { id: string; precio: string }[]) {
        insumos.find((i) => i.id === c.id)!.precio = Number(c.precio);
      }
    } else {
      const d = req.postDataJSON() as Omit<Insumo, 'precio'> & { precio: string | null };
      const datos = { ...d, precio: d.precio === null ? null : Number(d.precio) };
      const actual = insumos.find((i) => i.id === id);
      if (actual) Object.assign(actual, datos);
      else {
        insumos.unshift({ ...datos, id: 'nuevo', actualizado: null, unidadFija: false });
        return json(route, { id: 'nuevo' }, 201);
      }
    }
    return route.fulfill({ status: 204 });
  });
  await page.goto('/ingresar');
  await page.evaluate(() =>
    localStorage.setItem(
      'scandalo.sesion',
      JSON.stringify({ tokenAcceso: 'a', tokenRenovacion: 'r', vence: '2099-01-01T00:00:00Z' }),
    ),
  );
  await page.goto('/insumos');
  await expect(page.getByRole('heading', { name: 'Insumos', exact: true })).toBeVisible();
}

const desborde = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test('CU-17: crea, edita, actualiza precios y elimina', async ({ page }) => {
  await abrir(page, 0);
  await expect(page.getByText('Todavía no cargaste insumos.')).toBeVisible();

  await page.getByRole('button', { name: 'Nuevo insumo' }).first().click();
  const ventana = page.getByRole('dialog');
  await ventana.getByLabel('Nombre').fill('Queso mozzarella');
  await ventana.getByLabel('Categoría').selectOption('Lácteos');
  await ventana.getByLabel('Unidad').selectOption('kg');
  await ventana.getByLabel('Precio por kg').fill('6.330');
  expect(await desborde(page)).toBeLessThanOrEqual(0);
  await ventana.getByRole('button', { name: 'Guardar' }).click();
  await expect(ventana).toBeHidden();
  const fila = page.getByRole('row', { name: /Queso mozzarella/ });
  await expect(fila).toContainText(/\$\s6\.330/);

  await fila.getByRole('button', { name: 'Acciones de Queso mozzarella' }).click();
  await fila.getByRole('button', { name: 'Editar' }).click();
  await ventana.getByLabel('Nombre').fill('Queso cremoso');
  await ventana.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('row', { name: /Queso cremoso/ })).toBeVisible();

  await page.getByRole('button', { name: 'Actualizar', exact: true }).click();
  await ventana.getByLabel(/Queso cremoso/).fill('7.120,50');
  // Enter en el buscador no guarda lo que ya se escribió.
  await ventana.getByLabel('Buscar insumo').press('Enter');
  await expect(ventana.getByRole('button', { name: 'Guardar 1 precio' })).toBeEnabled();
  await ventana.getByRole('button', { name: 'Guardar 1 precio' }).click();
  await expect(page.getByRole('row', { name: /Queso cremoso/ })).toContainText(/\$\s7\.120,50/);

  await page.getByRole('button', { name: 'Acciones de Queso cremoso' }).click();
  await page.getByRole('button', { name: 'Eliminar' }).click();
  await ventana.getByRole('button', { name: 'Eliminar' }).click();
  await expect(page.getByText('Todavía no cargaste insumos.')).toBeVisible();
});

test('CU-17: busca, pagina y no desborda la pantalla', async ({ page, isMobile }) => {
  await abrir(page, 20);
  await expect(page.getByText('Mostrando 1-8 de 20 insumos')).toBeVisible();
  // Tipografía ancha, como la de algunos celulares y la de la integración continua.
  await page.addStyleTag({ content: '* { font-family: Verdana, sans-serif !important }' });
  if (isMobile) await page.setViewportSize({ width: 360, height: 740 });
  expect(await desborde(page)).toBeLessThanOrEqual(0);
  // Una categoría de varias palabras no parte su recuadro en pedazos.
  const recuadros = await page
    .locator('.etiqueta')
    .first()
    .evaluate((e) => {
      e.textContent = 'Frutas y verduras';
      return e.getClientRects().length;
    });
  expect(recuadros).toBe(1);

  await page.getByRole('button', { name: 'Página 3' }).click();
  await expect(page.getByText('Mostrando 17-20 de 20 insumos')).toBeVisible();
  await page.getByRole('searchbox', { name: 'Buscar insumo' }).fill('insumo 07');
  await expect(page.getByText('Mostrando 1-1 de 1 insumo')).toBeVisible();
  await page.getByRole('searchbox', { name: 'Buscar insumo' }).fill('pescado');
  await expect(page.getByText('No encontramos insumos con esa búsqueda.')).toBeVisible();

  if (!isMobile) {
    await page.getByRole('searchbox', { name: 'Buscar insumo' }).fill('');
    await page.getByRole('button', { name: 'Ver como cuadrícula' }).click();
    await expect(page.getByRole('row', { name: /Insumo 01/ })).toBeVisible();
    expect(await desborde(page)).toBeLessThanOrEqual(0);
  }
});

test('CU-17: Escape cierra la ventana y devuelve el foco', async ({ page }) => {
  await abrir(page, 1);
  const puntos = page.getByRole('button', { name: 'Acciones de Insumo 01' });
  await puntos.click();
  await page.getByRole('button', { name: 'Editar' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(puntos).toBeFocused();
});
