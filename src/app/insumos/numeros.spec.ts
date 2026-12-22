import { escribirNumero, leerNumero, precioEnMoneda } from './numeros';

/** Números a la argentina, sin perder centavos (RNF-11). */
describe('números', () => {
  it.each([
    ['8.400', '8400'],
    ['1.234,56', '1234.56'],
    ['6330', '6330'],
    ['$ 0,5', '0.5'],
    ['12.5', '12.5'],
    ['999.999.999.999,99', '999999999999.99'],
    ['7,', '7'],
    ['0.125', '0.125'],
  ])('lee «%s»', (texto, esperado) => expect(leerNumero(texto)).toBe(esperado));

  it.each(['', 'abc', '-5', '1,2,3', '1.23.4', '1e5', ','])('rechaza «%s»', (texto) =>
    expect(leerNumero(texto)).toBeNull(),
  );

  it('lo que escribe se vuelve a leer igual', () => {
    expect(escribirNumero(null)).toBe('');
    for (const n of [0.5, 980, 1234.5, 8400, 1234567.89]) {
      expect(Number(leerNumero(escribirNumero(n)))).toBe(n);
    }
    expect(escribirNumero(2.125, 3)).toBe('2,125');
  });

  it('muestra los centavos solo si hay', () => {
    expect(precioEnMoneda(8400, 'ARS')).toMatch(/^\$\s8\.400$/);
    expect(precioEnMoneda(1400.5, 'ARS')).toMatch(/^\$\s1\.400,50$/);
    expect(precioEnMoneda(10, 'USD')).toMatch(/^US\$\s10$/);
  });
});
