import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, effect, inject, signal, viewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { RespuestaError } from '../../cuenta/servicio-cuenta';
import { CUIT_INVALIDO, FALTA_NOMBRE, MONEDAS, NOMBRE_LARGO, RUBROS } from '../alta/alta-negocio';
import { cuitValido } from '../cuit';
import { ServicioNegocios } from '../servicio-negocios';

export const NO_SE_GUARDO = 'No pudimos guardar los cambios. Intentá nuevamente en unos minutos.';
export const NO_SE_DESCARGO =
  'No pudimos preparar la descarga. Intentá nuevamente en unos minutos.';
export const NO_SE_ELIMINO = 'No pudimos eliminar el negocio. Intentá nuevamente en unos minutos.';

interface Aviso {
  tipo: 'exito' | 'error';
  texto: string;
}

/** Pestaña «Datos del negocio»: cambiarlos, descargar todo y eliminar el negocio (SG-2, SG-7). */
@Component({
  selector: 'app-datos-negocio',
  imports: [ReactiveFormsModule],
  templateUrl: './datos.html',
  styleUrls: ['../../insumos/ventana.scss', '../fichas.scss', './seccion.scss'],
})
export class DatosPage {
  private readonly negocios = inject(ServicioNegocios);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder).nonNullable;
  private readonly ventanaMoneda = viewChild.required<ElementRef<HTMLDialogElement>>('moneda');
  private readonly ventanaBaja = viewChild.required<ElementRef<HTMLDialogElement>>('baja');

  readonly negocio = this.negocios.activo;
  readonly rubros = RUBROS;
  readonly monedas = MONEDAS;

  readonly form = this.fb.group({ nombre: '', rubro: '', cuit: '', moneda: '' });
  readonly enviado = signal(false);
  readonly guardando = signal(false);
  readonly aviso = signal<Aviso | null>(null);

  readonly descargando = signal(false);
  readonly errorDescarga = signal<string | null>(null);

  readonly confirmacion = this.fb.control('');
  readonly eliminando = signal(false);
  readonly errorBaja = signal<string | null>(null);

  constructor() {
    let anterior: string | undefined;
    effect(() => {
      const n = this.negocio();
      if (!n || n.id === anterior) return;
      anterior = n.id;
      this.form.reset({ nombre: n.nombre, rubro: n.rubro, cuit: n.cuit ?? '', moneda: n.moneda });
      this.enviado.set(false);
      this.aviso.set(null);
      this.errorDescarga.set(null);
    });
  }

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

  nombreMoneda(valor?: string): string {
    return MONEDAS.find((m) => m.valor === valor)?.texto ?? '';
  }

  guardar(): void {
    this.enviado.set(true);
    this.aviso.set(null);
    if (this.errorNombre() || this.errorCuit() || this.guardando()) return;
    if (this.form.controls.moneda.value !== this.negocio()?.moneda) {
      this.ventanaMoneda().nativeElement.showModal();
    } else this.enviar();
  }

  confirmarMoneda(): void {
    this.cerrarMoneda();
    this.enviar();
  }

  cerrarMoneda(): void {
    this.ventanaMoneda().nativeElement.close();
  }

  private enviar(): void {
    this.guardando.set(true);
    this.negocios.guardar(this.form.getRawValue()).subscribe({
      next: () => {
        this.guardando.set(false);
        this.enviado.set(false);
        this.aviso.set({ tipo: 'exito', texto: 'Guardamos los cambios.' });
      },
      error: (e: HttpErrorResponse) => {
        this.guardando.set(false);
        this.aviso.set({ tipo: 'error', texto: mensaje(e, NO_SE_GUARDO) });
      },
    });
  }

  descargar(): void {
    if (this.descargando()) return;
    const nombre = this.negocio()?.nombre;
    this.descargando.set(true);
    this.errorDescarga.set(null);
    this.negocios.descargar().subscribe({
      next: (zip) => {
        this.descargando.set(false);
        const url = URL.createObjectURL(zip);
        const enlace = document.createElement('a');
        enlace.href = url;
        enlace.download = `Scandalo - ${nombre}.zip`;
        enlace.click();
        setTimeout(() => URL.revokeObjectURL(url));
      },
      error: () => {
        this.descargando.set(false);
        this.errorDescarga.set(NO_SE_DESCARGO);
      },
    });
  }

  abrirBaja(): void {
    this.confirmacion.reset();
    this.errorBaja.set(null);
    this.ventanaBaja().nativeElement.showModal();
  }

  cerrarBaja(): void {
    this.ventanaBaja().nativeElement.close();
  }

  nombreConfirmado(): boolean {
    return this.confirmacion.value.trim() === this.negocio()?.nombre;
  }

  eliminar(): void {
    if (!this.nombreConfirmado() || this.eliminando()) return;
    this.eliminando.set(true);
    this.errorBaja.set(null);
    this.negocios.eliminar(this.confirmacion.value.trim()).subscribe({
      next: () => {
        this.cerrarBaja();
        // Las guardas llevan a otro negocio, a elegir uno o al alta.
        void this.router.navigateByUrl('/dashboard');
      },
      error: (e: HttpErrorResponse) => {
        this.eliminando.set(false);
        this.errorBaja.set(mensaje(e, NO_SE_ELIMINO));
      },
    });
  }
}

function mensaje(e: HttpErrorResponse, porDefecto: string): string {
  return (e.error as RespuestaError | null)?.mensaje ?? porDefecto;
}
