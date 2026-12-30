import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { EMPTY, catchError, combineLatest, switchMap, tap } from 'rxjs';
import { ServicioNegocios } from '../negocios/servicio-negocios';
import { cantidadConUnidad } from './numeros';
import { Paginado } from './paginado';
import {
  MovimientoStock,
  ServicioInsumos,
  StockDeInsumo,
  TipoMovimiento,
} from './servicio-insumos';

const TIPOS: Record<TipoMovimiento, string> = {
  ENTRADA_COMPRA: 'Compra',
  SALIDA_VENTA: 'Venta',
  AJUSTE_MERMA: 'Merma',
  AJUSTE_RECUENTO: 'Recuento',
  REVERSION_COMPRA: 'Compra anulada',
};

/** Motivos que pone el sistema en un recuento. */
const PROPIOS = ['Stock inicial', 'Recuento físico'];

/** Stock de un insumo y de dónde salió cada cambio (IN-4, RNF-12). Con el plan básico, solo si tuvo. */
@Component({
  selector: 'app-stock-insumo',
  imports: [DatePipe, Paginado, RouterLink],
  template: `
    @if (error()) {
      <section>
        <h2>Stock</h2>
        <p role="alert">
          No pudimos cargar el stock.
          <button type="button" (click)="reintentar()">Reintentar</button>
        </p>
      </section>
    } @else if (visible(); as d) {
      <section aria-labelledby="titulo-stock">
        <div class="cabecera">
          <h2 id="titulo-stock">Stock</h2>
          @if (!avanzado()) {
            <span class="etiqueta">Plan avanzado</span>
          }
        </div>
        @if (d.stock; as s) {
          <p class="hay" [class.mal]="s.bajo || s.cantidad < 0">
            <strong>{{ cantidad(s.cantidad) }}</strong>
            @if (s.bajo) {
              <span>Stock bajo</span>
            }
          </p>
          @if (s.cantidad < 0) {
            <p class="mal" role="note">Revisá el stock: quedó en negativo.</p>
          }
          @if (!avanzado()) {
            <p class="suave">
              Sin actualizar desde el {{ s.movido | date: 'dd/MM/yyyy' }}: las compras suman stock
              únicamente con el plan avanzado.
            </p>
          } @else if (d.minimo !== null) {
            <p class="suave">Mínimo: {{ cantidad(d.minimo) }}</p>
          }
          <h3 id="titulo-movimientos">Movimientos</h3>
          <ul aria-labelledby="titulo-movimientos">
            @for (m of d.movimientos; track $index) {
              <li>
                <span class="que">
                  <strong>{{ nombre(m) }}</strong>
                  @if (motivo(m); as texto) {
                    <span>{{ texto }}</span>
                  }
                  @if (m.comprobante; as c) {
                    <a [routerLink]="['/facturas', c.id]"
                      >{{ c.tipo === 'FACTURA' ? 'Factura' : 'Remito' }} {{ c.numero
                      }}{{ c.proveedor ? ' · ' + c.proveedor : '' }}</a
                    >
                  }
                  @if (m.venta; as v) {
                    <a routerLink="/menu/ventas" [queryParams]="{ fecha: v.fecha }"
                      >{{ v.plato }} · {{ v.fecha | date: 'dd/MM/yyyy' }}</a
                    >
                  }
                  <small
                    >{{ m.fecha | date: 'dd/MM/yyyy HH:mm'
                    }}{{ m.usuario ? ' · ' + m.usuario : '' }}</small
                  >
                </span>
                <span class="cuanto">
                  <strong [class.sale]="m.cantidad < 0"
                    >{{ m.cantidad > 0 ? '+' : '' }}{{ cantidad(m.cantidad) }}</strong
                  >
                  <small>Quedó en {{ cantidad(m.resultante) }}</small>
                </span>
              </li>
            }
          </ul>
          <app-paginado
            [pagina]="pagina()"
            [total]="d.total"
            [porPagina]="porPagina"
            [nombres]="['movimiento', 'movimientos']"
            (ir)="pagina.set($event)"
          />
        } @else {
          <p class="hay"><strong>Sin registrar</strong></p>
          <p class="suave">
            Cargá lo que tenés hoy en «Editar», o confirmá una compra: desde ahí se actualiza solo.
          </p>
        }
      </section>
    }
  `,
  styles: `
    section {
      background: var(--superficie-suave);
      border-radius: 16px;
      padding: 1.4rem;
      margin-bottom: 1.2rem;
    }
    .cabecera,
    .hay {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.4rem 0.8rem;
    }
    h2 {
      font-size: 1.15rem;
      margin: 0;
    }
    h3 {
      font-size: 1rem;
      margin: 1.2rem 0 0;
    }
    p {
      margin: 0.5rem 0 0;
    }
    .hay strong {
      font-size: 1.7rem;
    }
    .hay span {
      font-weight: 600;
    }
    .mal {
      color: var(--error-texto);
    }
    .suave,
    small {
      color: var(--texto-suave);
    }
    .etiqueta {
      background: var(--petroleo);
      color: #fff;
      font-size: max(0.75rem, var(--letra-minima));
      font-weight: 600;
      border-radius: 999px;
      padding: 0.2rem 0.7rem;
    }
    ul {
      list-style: none;
      margin: 0;
      padding: 0;
    }
    li {
      display: flex;
      justify-content: space-between;
      gap: 1rem;
      padding: 0.8rem 0;
      border-bottom: 1px solid var(--separador);
    }
    .que,
    .cuanto {
      display: grid;
      align-content: start;
      gap: 0.2rem;
      min-width: 0;
      overflow-wrap: anywhere;
    }
    .que a {
      color: var(--naranja-texto);
    }
    .cuanto {
      flex: none;
      max-width: 45%;
      text-align: right;
      font-variant-numeric: tabular-nums;
    }
    button {
      font: inherit;
      font-weight: 600;
      color: var(--naranja-texto);
      cursor: pointer;
      background: none;
      border: none;
    }
  `,
})
export class StockInsumo {
  private readonly servicio = inject(ServicioInsumos);
  private readonly negocios = inject(ServicioNegocios);

  readonly id = input.required<string>();

  readonly porPagina = 10;
  readonly pagina = signal(1);
  private readonly intentos = signal(0);
  readonly datos = signal<StockDeInsumo | null>(null);
  readonly error = signal(false);
  readonly avanzado = computed(() => this.negocios.activo()?.plan === 'AVANZADO');
  readonly visible = computed(() => {
    const d = this.datos();
    return d && (d.stock || this.avanzado()) ? d : null;
  });

  constructor() {
    combineLatest([toObservable(this.id), toObservable(this.pagina), toObservable(this.intentos)])
      .pipe(
        tap(() => this.error.set(false)),
        switchMap(([id, pagina]) =>
          this.servicio.movimientos(id, pagina).pipe(
            catchError(() => {
              this.error.set(true);
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((d) => this.datos.set(d));
  }

  reintentar(): void {
    this.intentos.update((n) => n + 1);
  }

  cantidad(valor: number): string {
    return cantidadConUnidad(valor, this.datos()!.unidad);
  }

  nombre(m: MovimientoStock): string {
    // Se bajó el total del día y volvió lo que había descontado.
    if (m.tipo === 'SALIDA_VENTA' && m.cantidad > 0) return 'Venta corregida';
    return this.motivo(m) ? TIPOS[m.tipo] : (m.motivo ?? TIPOS[m.tipo]);
  }

  /** El que escribió o eligió el usuario; los que pone el sistema ya son el nombre. */
  motivo(m: MovimientoStock): string | null {
    return m.motivo && !PROPIOS.includes(m.motivo) ? m.motivo : null;
  }
}
