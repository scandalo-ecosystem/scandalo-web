export const FOTO_INVALIDA = 'La foto debe ser JPG o PNG de hasta 10 MB.';

const MAXIMO = 10 * 1024 * 1024;
/** Alcanza para la tarjeta y el escandallo, y carga rápido (RNF-01). */
const LADO = 1200;

/** Pasa la foto a un JPG de hasta 1.200 píxeles. Falla si no es una imagen JPG o PNG de hasta 10 MB. */
export async function achicar(archivo: File): Promise<Blob> {
  if (!['image/jpeg', 'image/png'].includes(archivo.type) || archivo.size > MAXIMO) {
    throw new Error(FOTO_INVALIDA);
  }
  const imagen = await createImageBitmap(archivo);
  const escala = Math.min(1, LADO / Math.max(imagen.width, imagen.height));
  const lienzo = document.createElement('canvas');
  lienzo.width = Math.max(1, Math.round(imagen.width * escala));
  lienzo.height = Math.max(1, Math.round(imagen.height * escala));
  const dibujo = lienzo.getContext('2d')!;
  // El JPG no tiene transparencia: sin esto quedaría en negro.
  dibujo.fillStyle = '#fff';
  dibujo.fillRect(0, 0, lienzo.width, lienzo.height);
  dibujo.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
  imagen.close();
  return new Promise((listo, fallo) =>
    lienzo.toBlob((b) => (b ? listo(b) : fallo(new Error(FOTO_INVALIDA))), 'image/jpeg', 0.85),
  );
}
