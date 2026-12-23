import { DatePipe } from '@angular/common';
import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { precioEnMoneda } from './numeros';
import { PuntoPrecio } from './servicio-insumos';

const ALTO = 240;
const ARRIBA = 16;
const ABAJO = 28;
const DERECHA = 14;

/** Valores redondos que cubren los datos: de 980 a 1.050 da 960, 980… 1.060. */
export function marcas(min: number, max: number, cuantas = 4): number[] {
  const alcance = max - min || max || 1;
  const bruto = alcance / cuantas;
  const base = 10 ** Math.floor(Math.log10(bruto));
  const paso = [1, 2, 5, 10].map((m) => m * base).find((p) => p >= bruto)!;
  const desde = Math.floor(min / paso) * paso;
  const lista = [desde];
  while (lista.at(-1)! < max) lista.push(Number((desde + lista.length * paso).toPrecision(12)));
  if (lista.length === 1) lista.push(desde + paso);
  return lista;
}

/**
 * Evolución del precio (IN-3). La línea es escalonada porque un precio rige hasta el siguiente, y
 * llega hasta hoy. Con `formato` y `nombre` muestra otro valor, como en el Dashboard (RD-1). Se lee con el mouse, el dedo o las flechas; la tabla de abajo tiene los mismos datos.
 */
@Component({
  selector: 'app-grafico-precios',
  imports: [DatePipe],
  templateUrl: './grafico-precios.html',
  styleUrl: './grafico-precios.scss',
})
export class GraficoPrecios {
  readonly puntos = input.required<PuntoPrecio[]>();
  readonly moneda = input.required<string>();
  readonly hasta = input(Date.now());
  readonly formato = input<((v: number) => string) | null>(null);
  readonly nombre = input('Evolución del precio');

  readonly alto = ALTO;
  readonly base = ALTO - ABAJO;
  readonly ancho = signal(640);
  readonly elegido = signal<number | null>(null);

  readonly ejeY = computed(() => {
    const precios = this.puntos().map((p) => p.precio);
    const lista = marcas(Math.min(...precios), Math.max(...precios));
    const [min, max] = [lista[0], lista.at(-1)!];
    const y = (v: number) => this.base - ((v - min) / (max - min)) * (this.base - ARRIBA);
    return { y, lineas: lista.map((v) => ({ y: y(v), texto: this.precio(v) })) };
  });
  /** Lugar para el texto más largo del eje. */
  readonly izquierda = computed(
    () => Math.max(...this.ejeY().lineas.map((l) => l.texto.length)) * 7.4 + 12,
  );
  readonly final = computed(() => this.ancho() - DERECHA);

  private readonly escalaX = computed(() => {
    const desde = Date.parse(this.puntos()[0].fecha);
    const alcance = Math.max(this.hasta() - desde, 1);
    const largo = this.final() - this.izquierda();
    return {
      x: (t: number) => this.izquierda() + ((t - desde) / alcance) * largo,
      fecha: (x: number) => desde + ((x - this.izquierda()) / largo) * alcance,
    };
  });

  readonly marcasX = computed(() => {
    const largo = this.final() - this.izquierda();
    const n = Math.min(5, Math.max(2, Math.floor(largo / 110)));
    const todas = Array.from({ length: n }, (_, i) => {
      const x = this.izquierda() + (i * largo) / (n - 1);
      const ancla = i === 0 ? 'start' : i === n - 1 ? 'end' : 'middle';
      return { x, ancla, fecha: this.escalaX().fecha(x), dia: '' };
    }).map((m) => ({ ...m, dia: new Date(m.fecha).toDateString() }));
    // Con pocos días de historia, la misma fecha no se repite.
    return todas.filter((m, i) => i === 0 || m.dia !== todas[i - 1].dia);
  });

  readonly dibujados = computed(() =>
    this.puntos().map((p) => ({
      ...p,
      x: this.escalaX().x(Date.parse(p.fecha)),
      y: this.ejeY().y(p.precio),
    })),
  );
  readonly linea = computed(
    () =>
      this.dibujados()
        .map((p, i) =>
          i ? `H${p.x.toFixed(1)}V${p.y.toFixed(1)}` : `M${p.x.toFixed(1)} ${p.y.toFixed(1)}`,
        )
        .join('') + `H${this.final()}`,
  );
  readonly ultimo = computed(() => this.dibujados().at(-1)!);
  readonly marcado = computed(() => {
    const i = this.elegido();
    return i === null ? null : (this.dibujados()[i] ?? null);
  });
  readonly descripcion = computed(() => {
    const p = this.puntos();
    const cuantos = this.formato() ? '' : ` ${p.length} ${p.length === 1 ? 'precio' : 'precios'},`;
    return `${this.nombre()}:${cuantos} de ${this.precio(p[0].precio)} a ${this.precio(p.at(-1)!.precio)}. Con las flechas se recorre uno por uno.`;
  });

  constructor() {
    const el = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const alSalir = inject(DestroyRef);
    afterNextRender(() => {
      const medir = () => el.clientWidth && this.ancho.set(el.clientWidth);
      medir();
      if (typeof ResizeObserver === 'undefined') return;
      const observador = new ResizeObserver(medir);
      observador.observe(el);
      alSalir.onDestroy(() => observador.disconnect());
    });
  }

  precio(v: number): string {
    return this.formato()?.(v) ?? precioEnMoneda(v, this.moneda());
  }

  /** Marca el precio que regía en el lugar que se señala. */
  senalar(e: PointerEvent): void {
    const x = e.clientX - (e.currentTarget as Element).getBoundingClientRect().left;
    const i = this.dibujados().filter((p) => p.x <= x).length - 1;
    this.elegido.set(Math.max(i, 0));
  }

  mover(e: Event, paso: number): void {
    e.preventDefault();
    const fin = this.puntos().length - 1;
    const actual = this.elegido() ?? (paso > 0 ? -1 : fin + 1);
    this.elegido.set(Math.min(Math.max(actual + paso, 0), fin));
  }
}
