import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, linkedSignal, output, signal } from '@angular/core';
import { fallaDe } from '../insumos/errores';
import { escribirNumero, leerNumero } from '../insumos/numeros';
import { MargenReal } from './margen';
import { porcentaje } from './porcentaje';
import { Calculo, Plato, ServicioPlatos } from './servicio-platos';

export const PRECIO_INVALIDO = 'El precio tiene que ser mayor que cero.';
export const GUARDAR_RECETA_ANTES = 'Guardá los cambios del plato antes de aplicar el precio.';

const puntos = new Intl.NumberFormat('es-AR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
  signDisplay: 'exceptZero',
});

/** Prueba otro precio de carta y lo aplica (Figma 10, Manual 8.3, CU-23, PC-5). Solo para el Dueño. */
@Component({
  selector: 'app-simulador',
  imports: [MargenReal],
  template: `
    <h2 id="t-simular">Simular precio</h2>
    <p class="suave">Probá un precio de carta y mirá cómo cambia el margen antes de guardarlo.</p>
    <label for="precio-nuevo">Nuevo precio de carta</label>
    <input
      #p
      id="precio-nuevo"
      type="text"
      inputmode="decimal"
      autocomplete="off"
      maxlength="18"
      [value]="texto()"
      [attr.aria-invalid]="!!error()"
      aria-describedby="e-precio"
      (input)="escribir(p.value)"
    />
    <p id="e-precio" class="error">{{ error() }}</p>
    @if (cuenta()?.precioSugerido; as sugerido) {
      <button type="button" class="enlace" (click)="escribir(escribirNumero(sugerido))">
        Usar el sugerido
      </button>
    }
    @if (valor()) {
      @if (cuenta()?.simulado; as s) {
        <div class="resultado" [class.viejo]="calculando()">
          <span>Margen con el nuevo precio</span>
          <strong><app-margen [margen]="s" /></strong>
          @if (cuenta()!.diferencia !== null) {
            <span class="puntos">{{ puntos(cuenta()!.diferencia!) }} pts</span>
          }
        </div>
        <div class="resultado" [class.viejo]="calculando()">
          <span>Food cost</span>
          <span class="puntos">
            <b>{{ porcentaje(s.foodCost) }}</b>
            @if (cuenta()!.margen; as hoy) {
              (hoy {{ porcentaje(hoy.foodCost) }})
            }
          </span>
        </div>
      } @else if (!calculando() && cuenta()?.costoPorPorcion === null) {
        <p class="suave">Vas a ver el margen cuando el plato tenga su costo completo.</p>
      }
    }
    @if (falla(); as f) {
      <p class="error" role="alert">{{ f }}</p>
    }
    <p class="listo" role="status">{{ listo() }}</p>
    <button type="button" class="aplicar" [disabled]="aplicando()" (click)="aplicar()">
      {{ aplicando() ? 'Aplicando…' : 'Aplicar precio de carta' }}
    </button>
  `,
  styleUrl: './simulador.scss',
})
export class Simulador {
  private readonly servicio = inject(ServicioPlatos);

  readonly id = input.required<string>();
  /** La última cuenta, con el precio que se está probando. */
  readonly cuenta = input.required<Calculo | null>();
  readonly calculando = input(false);
  /** Precio con el que se abre, por una recomendación (RD-1). */
  readonly inicial = input<number | null>(null);
  /** El plato tiene cambios sin guardar. */
  readonly sucio = input(false);
  /** Precio que hay que simular; null si está vacío o mal escrito. */
  readonly probar = output<string | null>();
  readonly aplicado = output<Plato>();

  /** Al pasar a otro plato vuelve a empezar. */
  readonly texto = linkedSignal({
    source: () => [this.id(), this.inicial()] as const,
    computation: ([, precio]) => escribirNumero(precio),
  });
  readonly aplicando = signal(false);
  readonly falla = signal<string | null>(null);
  readonly listo = signal<string | null>(null);
  private readonly intentado = signal(false);

  readonly valor = computed(() => {
    const n = leerNumero(this.texto());
    return n !== null && Number(n) >= 0.005 ? n : null;
  });
  readonly error = computed(() =>
    this.valor() || (!this.texto().trim() && !this.intentado()) ? null : PRECIO_INVALIDO,
  );

  readonly escribirNumero = escribirNumero;
  readonly porcentaje = porcentaje;
  readonly puntos = (valor: number) => puntos.format(valor);

  escribir(texto: string): void {
    this.texto.set(texto);
    this.intentado.set(false);
    this.falla.set(null);
    this.listo.set(null);
    this.probar.emit(this.valor());
  }

  aplicar(): void {
    this.intentado.set(true);
    this.falla.set(null);
    this.listo.set(null);
    const precio = this.valor();
    if (!precio) return;
    if (this.sucio()) {
      this.falla.set(GUARDAR_RECETA_ANTES);
      return;
    }
    const id = this.id();
    this.aplicando.set(true);
    this.servicio.cambiarPrecio(id, precio).subscribe({
      next: (plato) => {
        this.aplicando.set(false);
        // Ya está en otro plato: ese precio quedó guardado y no hay nada que mostrar.
        if (this.id() !== id) return;
        this.escribir('');
        this.listo.set('Precio de carta actualizado.');
        this.aplicado.emit(plato);
      },
      error: (e: HttpErrorResponse) => {
        this.aplicando.set(false);
        this.falla.set(e.status === 404 ? 'Este plato ya no existe.' : fallaDe(e).texto);
      },
    });
  }
}
