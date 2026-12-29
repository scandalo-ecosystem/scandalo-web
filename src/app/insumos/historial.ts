import { HttpErrorResponse } from '@angular/common/http';
import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { EMPTY, Subject, catchError, switchMap } from 'rxjs';
import { ServicioNegocios } from '../negocios/servicio-negocios';
import { Cargando } from '../cargando/cargando';
import { fallaDe } from './errores';
import { GraficoPrecios } from './grafico-precios';
import { precioEnMoneda } from './numeros';
import { Paginado } from './paginado';
import {
  Historial,
  NOMBRE_UNIDAD,
  RenglonHistorial,
  ServicioInsumos,
  nombreCategoria,
} from './servicio-insumos';
import { StockInsumo } from './stock-insumo';
import { Variacion } from './variacion';

export const NO_EXISTE = 'No encontramos este insumo.';

/** Un insumo: su stock y su historial de precios (Manual 7.2, CU-18, IN-3, IN-4). */
@Component({
  selector: 'app-historial',
  imports: [Cargando, DatePipe, GraficoPrecios, Paginado, RouterLink, StockInsumo, Variacion],
  templateUrl: './historial.html',
  styleUrl: './historial.scss',
})
export class HistorialPage {
  private readonly servicio = inject(ServicioInsumos);
  private readonly negocios = inject(ServicioNegocios);
  readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id')!;
  private readonly consultas = new Subject<number>();

  readonly porPagina = 20;
  readonly pagina = signal(1);
  readonly historial = signal<Historial | null>(null);
  readonly aviso = signal<string | null>(null);
  readonly moneda = computed(() => this.negocios.activo()?.moneda ?? 'ARS');
  readonly detalle = computed(() => {
    const h = this.historial();
    return h ? `${nombreCategoria(h.categoria)} · por ${NOMBRE_UNIDAD[h.unidad]}` : '';
  });

  constructor() {
    this.consultas
      .pipe(
        switchMap((pagina) =>
          this.servicio.historial(this.id, pagina).pipe(
            catchError((e: HttpErrorResponse) => {
              this.aviso.set(e.status === 404 || e.status === 400 ? NO_EXISTE : fallaDe(e).texto);
              return EMPTY;
            }),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((h) => {
        this.aviso.set(null);
        this.historial.set(h);
      });
    this.irA(1);
  }

  irA(pagina: number): void {
    this.pagina.set(pagina);
    this.consultas.next(pagina);
  }

  precio(v: number): string {
    return precioEnMoneda(v, this.moneda());
  }

  origen(r: RenglonHistorial): string {
    return r.proveedor ?? (r.origen === 'AJUSTE_MANUAL' ? 'Ajuste manual' : '—');
  }
}
