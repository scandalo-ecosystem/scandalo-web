import { Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Rosca } from '../marco/rosca';
import { ResumenInsumos, nombreCategoria } from './servicio-insumos';
import { Variacion } from './variacion';

/** Panel derecho de Insumos: variación de 30 días y mayores aumentos (Figma 08, IN-3). */
@Component({
  selector: 'app-resumen-insumos',
  imports: [RouterLink, Rosca, Variacion],
  template: `
    <section aria-labelledby="titulo-variacion">
      <h2 id="titulo-variacion">Variación de precios (30 días)</h2>
      <div class="circular">
        <div class="rosca">
          <app-rosca [partes]="partes()" />
          <p class="centro" aria-hidden="true">
            <strong>{{ datos().variaciones.total }}</strong> Total
          </p>
        </div>
        <ul>
          @for (p of partes(); track p.nombre) {
            <li>
              <span class="punto" [style.background]="p.color"></span>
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
                <small>{{ nombreCategoria(i.categoria) }}</small>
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
  readonly nombreCategoria = nombreCategoria;

  /** Naranja y petróleo de la marca; validados para daltonismo. */
  readonly partes = computed(() => {
    const v = this.datos().variaciones;
    return [
      {
        color: 'var(--serie-1)',
        nombre: 'Aumentaron',
        valor: v.aumentaron.cantidad,
        ...v.aumentaron,
      },
      {
        color: 'var(--serie-2)',
        nombre: 'Disminuyeron',
        valor: v.disminuyeron.cantidad,
        ...v.disminuyeron,
      },
      {
        color: 'var(--serie-3)',
        nombre: 'Sin cambios',
        valor: v.sinCambios.cantidad,
        ...v.sinCambios,
      },
      {
        color: 'var(--grafico-gris)',
        nombre: 'Sin actualizar',
        valor: v.sinActualizar.cantidad,
        ...v.sinActualizar,
      },
    ];
  });
}
