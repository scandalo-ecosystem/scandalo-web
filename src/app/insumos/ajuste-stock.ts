import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  ElementRef,
  OnInit,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RespuestaError } from '../cuenta/servicio-cuenta';
import {
  CANTIDAD_INVALIDA,
  FALTA_CANTIDAD,
  FALTA_CUAL,
  FALTA_MOTIVO,
  Falla,
  fallaDe,
} from './errores';
import { cantidadConUnidad, leerNumero } from './numeros';
import { Insumo, NOMBRE_UNIDAD, ServicioInsumos, TipoAjuste, Unidad } from './servicio-insumos';

/** Unidades en las que se puede cargar cada una (IN-7), con cuántas entran en la del insumo. */
const COMPATIBLES: Record<Unidad, { unidad: Unidad; entran: number }[]> = {
  KG: [
    { unidad: 'KG', entran: 1 },
    { unidad: 'G', entran: 1000 },
  ],
  G: [
    { unidad: 'G', entran: 1 },
    { unidad: 'KG', entran: 0.001 },
  ],
  L: [
    { unidad: 'L', entran: 1 },
    { unidad: 'ML', entran: 1000 },
  ],
  ML: [
    { unidad: 'ML', entran: 1 },
    { unidad: 'L', entran: 0.001 },
  ],
  UNIDAD: [{ unidad: 'UNIDAD', entran: 1 }],
};
const OTRA = 'Otra';

/**
 * Merma o recuento de un insumo (CU-20, IN-6). Muestra cómo quedaría, pero el stock lo calcula el
 * backend. `guardado` trae el texto para avisar.
 */
@Component({
  selector: 'app-ajuste-stock',
  imports: [ReactiveFormsModule],
  template: `
    <dialog #ventana aria-labelledby="titulo-ajuste" (close)="cerrado.emit()">
      <h2 id="titulo-ajuste">{{ merma() ? 'Registrar merma' : 'Hacer recuento' }}</h2>
      <p class="insumo">
        <strong>{{ insumo().nombre }}</strong> · {{ actual() }}
      </p>
      @if (merma() && stock() === null) {
        <p class="aviso" role="status">
          Todavía no sabemos cuánto hay de este insumo. Primero hacé un recuento.
        </p>
        <div class="acciones">
          <button type="button" class="secundario" (click)="cerrar()">Cancelar</button>
          <button type="button" class="principal" (click)="merma.set(false)">Hacer recuento</button>
        </div>
      } @else {
        <form [formGroup]="form" (ngSubmit)="guardar()" novalidate>
          @if (merma()) {
            <p class="ayuda">
              Las cáscaras y los recortes de las recetas no van acá: ya se cuentan en cada plato.
            </p>
          }
          @if (error(null); as e) {
            <p class="aviso" role="alert">{{ e }}</p>
          }
          <div class="fila cantidad">
            <div>
              <label for="cantidad">{{
                merma() ? '¿Cuánto se perdió?' : '¿Cuánto hay en realidad?'
              }}</label>
              <input
                id="cantidad"
                formControlName="cantidad"
                inputmode="decimal"
                autocomplete="off"
                [attr.aria-invalid]="!!error('cantidad')"
                aria-describedby="error-cantidad"
              />
            </div>
            <div>
              <label for="unidad-ajuste">Unidad</label>
              <select id="unidad-ajuste" formControlName="unidad">
                @for (u of unidades(); track u.unidad) {
                  <option [value]="u.unidad">{{ nombreUnidad[u.unidad] }}</option>
                }
              </select>
            </div>
          </div>
          <p class="error-campo" id="error-cantidad" role="alert">{{ error('cantidad') }}</p>

          @if (merma()) {
            <label for="motivo">Motivo</label>
            <select
              id="motivo"
              formControlName="motivo"
              [attr.aria-invalid]="!!error('motivo')"
              aria-describedby="error-motivo"
            >
              <option value="" disabled>Elegí uno</option>
              @for (m of motivos; track m) {
                <option [value]="m">{{ m }}</option>
              }
            </select>
            <p class="error-campo" id="error-motivo" role="alert">{{ error('motivo') }}</p>
          }
          @if (pideDetalle()) {
            <label for="detalle">{{ merma() ? '¿Cuál?' : 'Motivo (opcional)' }}</label>
            <input
              id="detalle"
              formControlName="detalle"
              maxlength="120"
              autocomplete="off"
              [attr.aria-invalid]="!!error('detalle')"
              aria-describedby="error-detalle"
            />
            <p class="error-campo" id="error-detalle" role="alert">{{ error('detalle') }}</p>
          }

          @if (resultado(); as r) {
            <p [class]="negativo() ? 'aviso' : 'ayuda'" role="status">{{ r }}</p>
          }
          <div class="acciones">
            <button type="button" class="secundario" (click)="cerrar()">Cancelar</button>
            <button type="submit" class="principal" [disabled]="guardando()">
              {{ guardando() ? 'Guardando…' : negativo() ? 'Guardar igual' : 'Guardar' }}
            </button>
          </div>
        </form>
      }
    </dialog>
  `,
  styleUrl: './ventana.scss',
  styles: `
    .insumo {
      margin: 0;
      overflow-wrap: anywhere;
    }
    .cantidad {
      grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
      align-items: end;
    }
  `,
})
export class AjusteStock implements OnInit {
  private readonly servicio = inject(ServicioInsumos);
  private readonly ventana = viewChild.required<ElementRef<HTMLDialogElement>>('ventana');

  readonly insumo = input.required<Insumo>();
  readonly tipo = input.required<TipoAjuste>();
  readonly guardado = output<string>();
  /** El stock cambió mientras la ventana estaba abierta. */
  readonly desactualizado = output<void>();
  readonly cerrado = output<void>();

  readonly motivos = ['Vencimiento', 'Rotura', OTRA];
  readonly nombreUnidad = NOMBRE_UNIDAD;
  readonly form = inject(FormBuilder).nonNullable.group({
    cantidad: '',
    unidad: 'KG' as Unidad,
    motivo: '',
    detalle: '',
  });
  private readonly valores = toSignal(this.form.valueChanges, { initialValue: this.form.value });

  readonly merma = signal(true);
  /** El que se ve en la ventana; null sin registrar. */
  readonly stock = signal<number | null>(null);
  readonly guardando = signal(false);
  readonly falla = signal<Falla | null>(null);

  readonly unidades = computed(() => COMPATIBLES[this.insumo().unidad]);
  readonly actual = computed(() => {
    const s = this.stock();
    return s === null ? 'Sin registrar' : `figuran ${cantidadConUnidad(s, this.insumo().unidad)}`;
  });
  readonly pideDetalle = computed(() =>
    this.merma() ? this.valores().motivo === OTRA : this.stock() !== null,
  );
  /** Cuánto cambiaría el stock, en la unidad del insumo; null si todavía no se puede saber. */
  private readonly cambio = computed(() => {
    const v = this.valores();
    const cantidad = leerNumero(v.cantidad ?? '');
    const stock = this.stock();
    if (cantidad === null || stock === null) return null;
    const entran = this.unidades().find((u) => u.unidad === v.unidad)?.entran ?? 1;
    const propia = Number(cantidad) / entran;
    return Math.round((this.merma() ? -propia : propia - stock) * 1000) / 1000;
  });
  readonly negativo = computed(() => {
    const cambio = this.cambio();
    return this.merma() && !!cambio && this.stock()! + cambio < 0;
  });
  readonly resultado = computed(() => {
    const cambio = this.cambio();
    if (cambio === null) return null;
    const escribir = (n: number) => cantidadConUnidad(n, this.insumo().unidad);
    if (this.merma()) {
      const queda = escribir(this.stock()! + cambio);
      if (!cambio) return null;
      return this.negativo()
        ? `Es más de lo que figura: el stock queda en ${queda}. Podés guardarlo igual y corregirlo con un recuento.`
        : `El stock queda en ${queda}.`;
    }
    if (!cambio) return 'Coincide con lo que figura.';
    return `Diferencia: ${cambio > 0 ? '+' : ''}${escribir(cambio)}.`;
  });

  constructor() {
    afterNextRender(() => this.ventana().nativeElement.showModal());
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.falla.set(null));
  }

  ngOnInit(): void {
    this.merma.set(this.tipo() === 'MERMA');
    this.stock.set(this.insumo().stock?.cantidad ?? null);
    this.form.controls.unidad.setValue(this.insumo().unidad);
  }

  error(campo: string | null): string | null {
    const f = this.falla();
    return f?.campo === campo ? f.texto : null;
  }

  cerrar(): void {
    this.ventana().nativeElement.close();
  }

  guardar(): void {
    if (this.guardando()) return;
    const v = this.form.getRawValue();
    const fallar = (campo: string, texto: string) => this.falla.set({ campo, texto });
    const cantidad = leerNumero(v.cantidad);
    if (cantidad === null) return fallar('cantidad', FALTA_CANTIDAD);
    if (!Number(cantidad) && (this.merma() || this.stock() === null)) {
      return fallar('cantidad', CANTIDAD_INVALIDA);
    }
    const detalle = v.detalle.trim();
    if (this.merma() && !v.motivo) return fallar('motivo', FALTA_MOTIVO);
    if (this.merma() && v.motivo === OTRA && !detalle) return fallar('detalle', FALTA_CUAL);

    this.falla.set(null);
    this.guardando.set(true);
    this.servicio
      .ajustar({
        ingredienteId: this.insumo().id,
        tipo: this.merma() ? 'MERMA' : 'RECUENTO',
        cantidad,
        unidad: v.unidad,
        motivo: this.merma() && v.motivo !== OTRA ? v.motivo : detalle || null,
        stockVisto: this.stock(),
      })
      .subscribe({
        next: (r) => {
          const { nombre, unidad } = this.insumo();
          const queda = `${nombre} queda en ${cantidadConUnidad(r.stock, unidad)}.`;
          this.guardado.emit(
            this.merma()
              ? `Merma registrada: ${queda}`
              : r.cambio
                ? `Recuento guardado: ${queda}`
                : `El recuento de ${nombre} coincide con el stock.`,
          );
          this.cerrar();
        },
        error: (e: HttpErrorResponse) => {
          this.guardando.set(false);
          this.falla.set(fallaDe(e, ['cantidad', this.merma() ? 'motivo' : 'detalle']));
          const detalles = (e.error as RespuestaError | null)?.detalles;
          if (e.status === 409 && detalles?.[0] === 'stockVisto') {
            this.stock.set(detalles[1] ? Number(detalles[1]) : null);
            this.desactualizado.emit();
          }
        },
      });
  }
}
