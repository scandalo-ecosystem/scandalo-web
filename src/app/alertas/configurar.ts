import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { escribirNumero, leerNumero } from '../insumos/numeros';
import { ServicioNegocios } from '../negocios/servicio-negocios';
import { Cargando } from '../cargando/cargando';
import { Configuracion, ServicioAlertas } from './servicio-alertas';

export const UMBRAL_INVALIDO = 'Ingresá un porcentaje entre 1 y 100, con hasta 2 decimales.';
const FALLO = 'No pudimos guardar el cambio. Probá de nuevo.';

/** «Configurar alertas», solo para el Dueño (Figma 13, Manual 10.1, CU-28, AN-4). */
@Component({
  imports: [Cargando],
  selector: 'app-configurar-alertas',
  templateUrl: './configurar.html',
  styleUrl: './configurar.scss',
})
export class ConfigurarAlertas {
  private readonly servicio = inject(ServicioAlertas);
  private readonly negocios = inject(ServicioNegocios);

  readonly avanzado = computed(() => this.negocios.activo()?.plan === 'AVANZADO');
  readonly escribir = escribirNumero;
  readonly invalido = UMBRAL_INVALIDO;
  /** Lo guardado. */
  readonly datos = signal<Configuracion | null>(null);
  readonly error = signal(false);
  readonly guardando = signal(false);
  readonly listo = signal(false);
  readonly umbralMal = signal(false);
  readonly aviso = signal<string | null>(null);

  constructor() {
    this.cargar();
  }

  cargar(): void {
    this.error.set(false);
    this.servicio.configuracion().subscribe({
      next: (c) => this.datos.set(c),
      error: () => this.error.set(true),
    });
  }

  alternar(cual: 'precio' | 'margen' | 'stock' | 'resumen', casilla: HTMLInputElement): void {
    const prendido = casilla.checked;
    this.guardar({ [cual]: prendido }, () => (casilla.checked = !prendido));
  }

  cambiarUmbral(texto: string): void {
    const umbral = leerNumero(texto);
    if (!umbral || +umbral < 1 || +umbral > 100 || !/^\d+(\.\d{1,2})?$/.test(umbral)) {
      this.listo.set(false);
      this.umbralMal.set(true);
      this.aviso.set(null);
      return;
    }
    this.guardar({ umbral: +umbral }, () => undefined);
  }

  private guardar(cambio: Partial<Configuracion>, deshacer: () => void): void {
    const nuevo = { ...this.datos()!, ...cambio };
    this.aviso.set(null);
    this.umbralMal.set(false);
    this.listo.set(false);
    // Van todos los valores: de a un cambio por vez, para que uno no pise al otro.
    this.guardando.set(true);
    this.servicio.configurar(nuevo).subscribe({
      next: () => {
        this.guardando.set(false);
        this.datos.set(nuevo);
        this.listo.set(true);
      },
      error: (e: HttpErrorResponse) => {
        this.guardando.set(false);
        deshacer();
        this.aviso.set(e.status === 400 || e.status === 403 ? (e.error?.mensaje ?? FALLO) : FALLO);
      },
    });
  }
}
