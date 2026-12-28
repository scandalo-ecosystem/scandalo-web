import { Component, inject, signal } from '@angular/core';
import { Icono } from '../marco/icono';
import { PlanAvanzado } from '../plan/plan-avanzado';
import {
  NOMBRE_PERIODO,
  NOMBRE_REPORTE,
  NO_SE_DESCARGO,
  Periodo,
  ServicioReportes,
  TipoReporte,
} from './servicio-reportes';

/** «Reportes en Excel»: una flecha por reporte, con el período que le fija Figma 13 (CU-31, RD-4). */
@Component({
  selector: 'app-reportes-excel',
  imports: [Icono, PlanAvanzado],
  template: `
    <h2 id="excel">Reportes en Excel</h2>
    <app-plan-avanzado>
      @for (r of reportes; track r.tipo) {
        <button
          type="button"
          [attr.aria-label]="'Descargar en Excel: ' + r.nombre + ', ' + r.cuando"
          [attr.aria-disabled]="!!bajando()"
          (click)="descargar(r.tipo, r.periodo)"
        >
          <span>
            <strong>{{ r.nombre }}</strong>
            <small>{{ bajando() === r.tipo ? 'Descargando…' : r.cuando }}</small>
          </span>
          <app-icono nombre="baja" />
        </button>
      }
      @if (error()) {
        <p role="alert">{{ noSeDescargo }}</p>
      }
    </app-plan-avanzado>
  `,
  styles: `
    h2 {
      font-size: 1.15rem;
      margin: 0 0 1rem;
    }
    button {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.8rem;
      width: 100%;
      min-height: 3.4rem;
      margin-top: 0.6rem;
      padding: 0.6rem 0.9rem;
      font: inherit;
      color: var(--texto);
      text-align: left;
      background: var(--superficie);
      border: 1px solid var(--borde);
      border-radius: var(--radio);
      cursor: pointer;

      &:hover {
        background: var(--superficie-hover);
      }
      &[aria-disabled='true'] {
        cursor: default;
        opacity: 0.7;
      }
    }
    strong,
    small {
      display: block;
    }
    strong {
      font-size: 0.95rem;
      font-weight: 600;
    }
    small {
      margin-top: 0.15rem;
      color: var(--texto-suave);
    }
    app-icono {
      color: var(--naranja-texto);
    }
    p {
      margin: 0.8rem 0 0;
      color: var(--error-texto);
    }
  `,
})
export class ReportesExcel {
  private readonly servicio = inject(ServicioReportes);

  readonly noSeDescargo = NO_SE_DESCARGO;
  readonly reportes = (
    [
      ['costos-margenes', 'mes-actual'],
      ['precios-insumos', '6-meses'],
      ['compras-proveedor', 'mes-actual'],
    ] as [TipoReporte, Periodo][]
  ).map(([tipo, periodo]) => ({
    tipo,
    periodo,
    nombre: NOMBRE_REPORTE[tipo],
    cuando: NOMBRE_PERIODO[periodo],
  }));
  readonly bajando = signal<TipoReporte | null>(null);
  readonly error = signal(false);

  descargar(tipo: TipoReporte, periodo: Periodo): void {
    if (this.bajando()) return;
    this.bajando.set(tipo);
    this.error.set(false);
    this.servicio.descargar(tipo, periodo).subscribe({
      next: () => this.bajando.set(null),
      error: () => {
        this.bajando.set(null);
        this.error.set(true);
      },
    });
  }
}
