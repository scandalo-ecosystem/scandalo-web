import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { EMPTY, catchError, switchMap } from 'rxjs';
import { fallaDe } from '../insumos/errores';
import { NOMBRE_UNIDAD, Unidad } from '../insumos/servicio-insumos';
import { Icono } from '../marco/icono';
import { Cargando } from '../cargando/cargando';
import { NOMBRE_CATEGORIA, Receta, ServicioPlatos } from './servicio-platos';

const enteros = new Intl.NumberFormat('es-AR');
const decimales = new Intl.NumberFormat('es-AR', { minimumFractionDigits: 3 });

/** Ficha de un plato para la cocina, sin costos ni precios (Manual 8.6, CU-25, PC-7). */
@Component({
  selector: 'app-receta',
  imports: [Cargando, Icono, RouterLink],
  templateUrl: './receta.html',
  styleUrl: './receta.scss',
})
export class RecetaPage {
  private readonly servicio = inject(ServicioPlatos);

  readonly receta = signal<Receta | null>(null);
  readonly aviso = signal<string | null>(null);
  readonly sinFoto = signal(false);
  readonly nombreCategoria = NOMBRE_CATEGORIA;

  constructor() {
    inject(ActivatedRoute)
      .paramMap.pipe(
        switchMap((p) => {
          this.receta.set(null);
          this.aviso.set(null);
          this.sinFoto.set(false);
          return this.servicio.receta(p.get('id')!).pipe(
            catchError((e: HttpErrorResponse) => {
              this.aviso.set(
                e.status === 404 || e.status === 400
                  ? 'No encontramos este plato.'
                  : fallaDe(e).texto,
              );
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(),
      )
      .subscribe((r) => this.receta.set(r));
  }

  /** «0,250 kg», «200 g», «3 unidades». */
  medida(valor: number, unidad: Unidad): string {
    const numero = (Number.isInteger(valor) ? enteros : decimales).format(valor);
    return `${numero} ${unidad === 'UNIDAD' && valor !== 1 ? 'unidades' : NOMBRE_UNIDAD[unidad]}`;
  }
}
