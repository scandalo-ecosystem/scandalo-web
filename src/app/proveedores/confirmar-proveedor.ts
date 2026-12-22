import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  ElementRef,
  afterNextRender,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { fallaDe } from '../insumos/errores';
import { DetalleProveedor, ServicioProveedores } from './servicio-proveedores';

/** Confirmación para desactivar o eliminar un proveedor (PP-1). */
@Component({
  selector: 'app-confirmar-proveedor',
  template: `
    @let accion = eliminar() ? 'Eliminar' : 'Desactivar';
    <dialog #ventana aria-labelledby="titulo-confirmar" (close)="cerrado.emit()">
      <h2 id="titulo-confirmar">¿{{ accion }} «{{ proveedor().razonSocial }}»?</h2>
      <p class="ayuda">
        @if (eliminar()) {
          Se borra de tu lista. Tus insumos no cambian. No se puede deshacer.
        } @else {
          Deja de aparecer entre los activos. Conserva sus datos, insumos y comprobantes, y podés
          volver a activarlo.
        }
      </p>
      @if (aviso(); as a) {
        <p class="aviso" role="alert">{{ a }}</p>
      }
      <div class="acciones">
        <button type="button" class="secundario" (click)="cerrar()">Cancelar</button>
        <button
          type="button"
          class="principal rojo"
          [disabled]="trabajando()"
          (click)="confirmar()"
        >
          {{ accion }}
        </button>
      </div>
    </dialog>
  `,
  styleUrl: '../insumos/ventana.scss',
})
export class ConfirmarProveedor {
  private readonly servicio = inject(ServicioProveedores);
  private readonly ventana = viewChild.required<ElementRef<HTMLDialogElement>>('ventana');

  readonly proveedor = input.required<DetalleProveedor>();
  readonly eliminar = input(false);
  readonly hecho = output<void>();
  readonly cerrado = output<void>();
  readonly trabajando = signal(false);
  readonly aviso = signal<string | null>(null);

  constructor() {
    afterNextRender(() => this.ventana().nativeElement.showModal());
  }

  cerrar(): void {
    this.ventana().nativeElement.close();
  }

  confirmar(): void {
    this.trabajando.set(true);
    this.aviso.set(null);
    const id = this.proveedor().id;
    const pedido = this.eliminar()
      ? this.servicio.eliminar(id)
      : this.servicio.cambiarEstado(id, false);
    pedido.subscribe({
      next: () => {
        this.hecho.emit();
        this.cerrar();
      },
      error: (e: HttpErrorResponse) => {
        this.trabajando.set(false);
        this.aviso.set(fallaDe(e).texto);
      },
    });
  }
}
