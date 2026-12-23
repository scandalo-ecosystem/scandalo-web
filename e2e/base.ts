import { Page, test as base } from '@playwright/test';

export { expect } from '@playwright/test';
export type { Page, Route } from '@playwright/test';

/** Gasto y proveedores de Facturas, para las pruebas que no los miran. Va después de la ruta general. */
export async function sinGasto(page: Page): Promise<void> {
  await page.route(/:8080\/comprobantes\/gasto$/, (r) =>
    r.fulfill({ json: { total: 0, partes: [], otrosConceptos: 0, porcentajeOtrosConceptos: 0 } }),
  );
  await page.route(/:8080\/comprobantes\/proveedores$/, (r) => r.fulfill({ json: [] }));
}

/**
 * Lo que una prueba no simula se corta: el resultado no depende de que haya un backend corriendo en la
 * computadora. Las rutas que define cada prueba tienen prioridad.
 */
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.route('http://localhost:8080/**', (route) => route.abort());
    // Lo consulta el marco en todas las pantallas.
    await page.route(/:8080\/alertas\/sin-leer$/, (r) => r.fulfill({ json: { cantidad: 0 } }));
    await use(page);
  },
});
