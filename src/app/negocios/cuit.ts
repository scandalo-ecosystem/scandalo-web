/** Mismo control que el backend (Cuit.java): 11 números con dígito verificador (SG-2). */
const PESOS = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];

export function cuitValido(texto: string): boolean {
  if (!/^[\d\s-]+$/.test(texto)) return false;
  const n = texto.replace(/\D/g, '');
  if (n.length !== 11) return false;
  const suma = PESOS.reduce((t, p, i) => t + p * Number(n[i]), 0);
  const resto = 11 - (suma % 11);
  return resto !== 10 && (resto === 11 ? 0 : resto) === Number(n[10]);
}
