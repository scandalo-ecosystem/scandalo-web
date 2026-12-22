import { Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { NOMBRE_CATEGORIA, ResumenInsumos } from './servicio-insumos';
import { Variacion } from './variacion';

const RADIO = 42;
const LARGO = 2 * Math.PI * RADIO;
/** Separación entre partes, en unidades del dibujo. */
const HUECO = 1.5;

/** Panel derecho de Insumos: variación de 30 días y mayores aumentos (Figma 08, IN-3). */
@Component({
  selector: 'app-resumen-insumos',
  imports: [RouterLink, Variacion],
  template: `
    <section aria-labelledby="titulo-variacion">
      <h2 id="titulo-variacion">Variación de precios (30 días)</h2>
      <div class="circular">
        <svg viewBox="0 0 110 110" aria-hidden="true">
          @for (a of arcos(); track a.clase) {
            <circle
              cx="55"
              cy="55"
              r="42"
              fill="none"
              stroke-width="17"
              transform="rotate(-90 55 55)"
              [attr.class]="a.clase"
              [attr.stroke-dasharray]="a.largo + ' ' + a.resto"
              [attr.stroke-dashoffset]="a.inicio"
            />
          }
          <text x="55" y="58" class="numero">{{ datos().variaciones.total }}</text>
          <text x="55" y="70" class="total">Total</text>
        </svg>
        <ul>
          @for (p of partes(); track p.clase) {
            <li>
              <span class="punto" [class]="p.clase"></span>
              {{ p.nombre }}: {{ p.cantidad }} ({{ p.porcentaje }}%)
            </li>
          }
        </ul>
      </div>
    </section>

    <section aria-labelledby="titulo-aumentos">
      <h2 id="titulo-aumentos">Insumos con mayor aumento</h2>
      @if (datos().mayores.length) {
        <ol>
          @for (i of datos().mayores; track i.id) {
            <li>
              <span>
                <a [routerLink]="['/insumos', i.id]">{{ i.nombre }}</a>
                <small>{{ nombreCategoria[i.categoria] }}</small>
              </span>
              <app-variacion [valor]="i.variacion" />
            </li>
          }
        </ol>
        <button type="button" (click)="verAumentos.emit()">Ver todos los aumentos</button>
      } @else {
        <p>Ningún insumo aumentó en los últimos 30 días.</p>
      }
    </section>
  `,
  styleUrl: './resumen.scss',
})
export class ResumenDeInsumos {
  readonly datos = input.required<ResumenInsumos>();
  readonly verAumentos = output<void>();
  readonly nombreCategoria = NOMBRE_CATEGORIA;

  readonly partes = computed(() => {
    const v = this.datos().variaciones;
    return [
      { clase: 'sube', nombre: 'Aumentaron', ...v.aumentaron },
      { clase: 'baja', nombre: 'Disminuyeron', ...v.disminuyeron },
      { clase: 'igual', nombre: 'Sin cambios', ...v.sinCambios },
      { clase: 'viejo', nombre: 'Sin actualizar', ...v.sinActualizar },
    ];
  });

  readonly arcos = computed(() => {
    const total = this.datos().variaciones.total;
    const conDatos = this.partes().filter((p) => p.cantidad);
    const hueco = conDatos.length > 1 ? HUECO : 0;
    let recorrido = 0;
    return conDatos.map((p) => {
      const tramo = (p.cantidad / total) * LARGO;
      const largo = Math.max(tramo - hueco, 0.5);
      const arco = { clase: p.clase, largo, resto: LARGO - largo, inicio: -recorrido };
      recorrido += tramo;
      return arco;
    });
  });
}
