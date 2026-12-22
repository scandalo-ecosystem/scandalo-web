import { test as base } from '@playwright/test';

export { expect } from '@playwright/test';
export type { Page, Route } from '@playwright/test';

/**
 * Lo que una prueba no simula se corta: el resultado no depende de que haya un backend corriendo en la
 * computadora. Las rutas que define cada prueba tienen prioridad.
 */
export const test = base.extend({
  page: async ({ page }, use) => {
    await page.route('http://localhost:8080/**', (route) => route.abort());
    await use(page);
  },
});
