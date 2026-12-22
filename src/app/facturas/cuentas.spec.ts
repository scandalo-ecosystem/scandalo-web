import { Unidad } from '../insumos/servicio-insumos';
import { Compra, diferenciaTotal, entero, importe, noCierra, preciosNuevos } from './cuentas';

/** Mismos casos que PreciosDeFacturaTest, para que el aviso previo coincida con lo que se guarda. */
describe('cuentas de la revisión', () => {
  const precio = (unidad: Unidad, ...compras: [string, Unidad, string][]) =>
    preciosNuevos(
      compras.map(([cantidad, u, subtotal]): Compra => ({
        ingredienteId: 'i',
        cantidad,
        unidad: u,
        subtotal,
      })),
      new Map([['i', unidad]]),
    ).get('i');

  it('divide el importe por la cantidad en la unidad del insumo (IN-7)', () => {
    expect(precio('KG', ['25', 'KG', '24500.00'])).toBe(980);
    expect(precio('G', ['0.5', 'KG', '890'])).toBe(1.78);
    expect(precio('L', ['500', 'ML', '2060'])).toBe(4120);
    expect(precio('KG', ['3', 'KG', '100'])).toBe(33.33);
    expect(precio('KG', ['8', 'KG', '1'])).toBe(0.13);
  });

  it('promedia según la cantidad si el insumo se repite', () => {
    expect(precio('KG', ['10', 'KG', '9000'], ['30', 'KG', '30000'])).toBe(975);
    expect(precio('KG', ['1', 'KG', '1000'], ['500', 'G', '800'])).toBe(1200);
  });

  it('lee y multiplica sin perder centavos', () => {
    expect(entero('1.5', 2)).toBe(150n);
    expect(entero('0.005', 2)).toBe(1n);
    expect(entero('-1', 2)).toBeNull();
    expect(importe('0.5', '1780')).toBe('890.00');
    expect(importe('3', '0.05')).toBe('0.15');
    expect(importe(null, '1')).toBeNull();
  });

  it('avisa si cantidad por precio no da el subtotal, sin contar el redondeo', () => {
    expect(noCierra('2', '1320', '2640.00')).toBe(false);
    expect(noCierra('3', '1320', '2640.00')).toBe(true);
    expect(noCierra('1000', '0.33', '333.33')).toBe(false);
    expect(noCierra('2', null, '2640.00')).toBe(false);
  });

  it('CP-05.3: compara el total con los ítems, con o sin impuestos', () => {
    expect(diferenciaTotal(['24500.00', '7650.00'], null, '32150')).toBeNull();
    expect(diferenciaTotal(['1000.00'], '210.00', '1210')).toBeNull();
    expect(diferenciaTotal(['1000.00'], '210.00', '1000.50')).toBeNull();
    expect(diferenciaTotal(['31000.00'], null, '32150')).toEqual({ suma: 31000, diferencia: 1150 });
    expect(diferenciaTotal(['1000.00'], '210.00', '1300')).toEqual({ suma: 1210, diferencia: 90 });
    expect(diferenciaTotal([null], null, '32150')).toBeNull();
    expect(diferenciaTotal(['1.00'], null, null)).toBeNull();
  });
});
