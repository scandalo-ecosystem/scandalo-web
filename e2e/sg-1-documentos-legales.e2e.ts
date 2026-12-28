import { expect, test } from './base';

for (const [ruta, titulo] of [
  ['/terminos', 'Términos y Condiciones'],
  ['/privacidad', 'Política de Privacidad'],
]) {
  test(`SG-1: ${titulo} se lee sin cuenta y entra en la pantalla`, async ({ page }) => {
    await page.goto(ruta);
    await expect(page.getByRole('heading', { level: 1, name: titulo })).toBeVisible();
    await expect(page.getByText('No subas comprobantes reales.')).toBeVisible();
    const sobra = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(sobra).toBeLessThanOrEqual(0);
  });
}
