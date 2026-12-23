import { Location } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DisenoCuenta } from '../../cuenta/diseno/diseno-cuenta';
import { RespuestaError } from '../../cuenta/servicio-cuenta';
import { ServicioSesion } from '../../sesion/sesion';
import { cuitValido } from '../cuit';
import { Plan, ServicioNegocios } from '../servicio-negocios';

export const FALTA_NOMBRE = 'Escribí el nombre del negocio.';
export const NOMBRE_LARGO = 'El nombre puede tener hasta 120 caracteres.';
export const CUIT_INVALIDO = 'El CUIT no es válido. Revisá los 11 números.';
export const ERROR_ALTA = 'No pudimos crear el negocio. Intentá nuevamente en unos minutos.';

export const RUBROS = [
  { valor: 'RESTAURANTE', texto: 'Restaurante' },
  { valor: 'BAR', texto: 'Bar' },
  { valor: 'CAFETERIA', texto: 'Cafetería' },
  { valor: 'ROTISERIA', texto: 'Rotisería' },
  { valor: 'FOOD_TRUCK', texto: 'Food truck' },
  { valor: 'VIANDAS', texto: 'Viandas' },
  { valor: 'OTRO', texto: 'Otro' },
];

export const MONEDAS = [
  { valor: 'ARS', texto: 'Pesos argentinos (ARS)' },
  { valor: 'USD', texto: 'Dólares estadounidenses (USD)' },
];

export const PLANES: { valor: Plan; nombre: string; precio: string; incluye: string[] }[] = [
  {
    valor: 'BASICO',
    nombre: 'Básico',
    precio: 'USD 20',
    incluye: [
      'Comprobantes con OCR e IA',
      'Insumos, platos y costos',
      'Alertas y dashboard',
      '1 usuario (Dueño)',
    ],
  },
  {
    valor: 'AVANZADO',
    nombre: 'Avanzado',
    precio: 'USD 40',
    incluye: [
      'Todo lo del plan básico',
      'Pedidos y stock',
      'Reportes históricos y Excel',
      'Hasta 5 usuarios',
    ],
  },
];

/** Contanos de tu negocio (CU-04, SG-2; Figma 02) y Agregá un negocio. */
@Component({
  selector: 'app-alta-negocio',
  imports: [DisenoCuenta, ReactiveFormsModule, RouterLink],
  templateUrl: './alta-negocio.html',
  styleUrl: './alta-negocio.scss',
})
export class AltaNegocioPage {
  private readonly negocios = inject(ServicioNegocios);
  private readonly router = inject(Router);
  private readonly sesion = inject(ServicioSesion);
  private readonly historia = inject(Location);

  /** Agregá un negocio: el mismo formulario para quien ya tiene uno. */
  readonly agregar = inject(ActivatedRoute).snapshot.data['agregar'] === true;

  readonly rubros = RUBROS;
  readonly monedas = MONEDAS;
  readonly planes = PLANES;

  readonly form = inject(FormBuilder).nonNullable.group({
    nombre: [''],
    rubro: ['RESTAURANTE'],
    cuit: [''],
    moneda: ['ARS'],
    plan: ['BASICO' as Plan],
  });

  readonly enviado = signal(false);
  readonly enviando = signal(false);
  readonly error = signal<string | null>(null);

  errorNombre(): string | null {
    const nombre = this.form.controls.nombre.value.trim();
    if (!this.enviado()) return null;
    if (!nombre) return FALTA_NOMBRE;
    return nombre.length > 120 ? NOMBRE_LARGO : null;
  }

  errorCuit(): string | null {
    const cuit = this.form.controls.cuit.value.trim();
    return this.enviado() && cuit && !cuitValido(cuit) ? CUIT_INVALIDO : null;
  }

  /** Vuelve a la pantalla anterior; sin ningún negocio todavía, no hay otra que el ingreso. */
  volver(): void {
    if (!this.agregar) {
      this.sesion.salir();
      return;
    }
    const estado = this.historia.getState() as { navigationId?: number } | null;
    if ((estado?.navigationId ?? 1) > 1) this.historia.back();
    else void this.router.navigateByUrl('/dashboard');
  }

  crear(): void {
    this.enviado.set(true);
    this.error.set(null);
    if (this.errorNombre() || this.errorCuit() || this.enviando()) return;
    this.enviando.set(true);
    this.negocios.crear(this.form.getRawValue()).subscribe({
      next: () => void this.router.navigateByUrl('/dashboard'),
      error: (e: HttpErrorResponse) => {
        this.enviando.set(false);
        const cuerpo = (e.error ?? {}) as RespuestaError;
        this.error.set(e.status === 400 && cuerpo.mensaje ? cuerpo.mensaje : ERROR_ALTA);
      },
    });
  }
}
