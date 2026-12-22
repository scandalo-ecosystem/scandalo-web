import { FALTA_LARGO, FALTA_LETRA, FALTA_NUMERO, faltantesContrasena } from './regla-contrasena';

/** Misma regla que el backend (SG-1, CU-01 E-2). */
describe('faltantesContrasena', () => {
  it('acepta Cocina2026', () => expect(faltantesContrasena('Cocina2026')).toEqual([]));
  it('Coc2026 tiene 7 caracteres', () =>
    expect(faltantesContrasena('Coc2026')).toEqual([FALTA_LARGO]));
  it('CocinaRica no tiene números', () =>
    expect(faltantesContrasena('CocinaRica')).toEqual([FALTA_NUMERO]));
  it('12345678 no tiene letras', () =>
    expect(faltantesContrasena('12345678')).toEqual([FALTA_LETRA]));
  it('vacía indica todo', () => expect(faltantesContrasena(null)).toHaveLength(3));
});
