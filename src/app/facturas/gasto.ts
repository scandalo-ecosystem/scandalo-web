import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { EMPTY, catchError } from 'rxjs';
import { precioEnMoneda } from '../insumos/numeros';
import { NOMBRE_CATEGORIA } from '../insumos/servicio-insumos';
import { Rosca } from '../marco/rosca';
import { ServicioNegocios } from '../negocios/servicio-negocios';
import { ServicioComprobantes } from './servicio-comprobantes';

/** De mayor a menor gasto; validados para daltonismo. El gris queda para «Otros». */
const COLORES = ['var(--grafico-verde)', 'var(--grafico-ambar)', 'var(--grafico-rojo)'];
const GRIS = 'var(--grafico-gris)';

/** Gasto del mes por categoría (Figma 06, ID-5). Si no carga, el panel no aparece. */
@Component({
  selector: 'app-gasto',
  imports: [Rosca],
  template: `
    @if (datos(); as d) {
      <section aria-labelledby="titulo-gasto">
        <h2 id="titulo-gasto">Gasto por categoría (este mes)</h2>
        @if (d.partes.length) {
          <div class="circular">
            <app-rosca [partes]="partes()" />
            <ul>
              @for (p of partes(); track p.nombre) {
                <li>
                  <span class="punto" [style.background]="p.color"></span>
                  <span>{{ p.nombre }}: {{ importe(p.valor) }} ({{ p.porcentaje }}%)</span>
                </li>
              }
            </ul>
          </div>
          <p>Total: {{ importe(d.total) }}. Según los ítems, sin otros impuestos.</p>
        } @else {
          <p>Todavía no hay facturas confirmadas con fecha de este mes.</p>
        }
      </section>
    }
  `,
  styles: `
    section {
      height: 100%;
      padding: 1.4rem;
      background: var(--superficie-suave);
      border-radius: 16px;
    }
    h2 {
      font-size: 1.15rem;
      margin: 0 0 1rem;
    }
    .circular {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 1rem 1.4rem;
      margin-bottom: 1rem;
    }
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    li {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.2rem 0;
      font-size: 0.92rem;
    }
    .punto {
      flex: none;
      width: 0.7rem;
      height: 0.7rem;
      border-radius: 50%;
    }
    p {
      margin: 0;
      font-size: 0.88rem;
      line-height: 1.5;
      color: var(--texto-suave);
    }
  `,
})
export class Gasto {
  private readonly negocios = inject(ServicioNegocios);
  readonly datos = toSignal(
    inject(ServicioComprobantes)
      .gasto()
      .pipe(catchError(() => EMPTY)),
  );

  readonly partes = computed(() =>
    (this.datos()?.partes ?? []).map((p, i) => ({
      nombre: NOMBRE_CATEGORIA[p.categoria],
      color: p.categoria === 'OTROS' ? GRIS : COLORES[i],
      valor: p.monto,
      porcentaje: p.porcentaje,
    })),
  );

  importe(monto: number): string {
    return precioEnMoneda(monto, this.negocios.activo()?.moneda ?? 'ARS');
  }
}
