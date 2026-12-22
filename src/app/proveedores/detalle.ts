import { DatePipe } from '@angular/common';
import { Component, input, output } from '@angular/core';
import { precioEnMoneda } from '../insumos/numeros';
import { DetalleProveedor } from './servicio-proveedores';

/** Panel del proveedor elegido: contacto, insumos y últimos comprobantes (Figma 11). */
@Component({
  selector: 'app-detalle-proveedor',
  imports: [DatePipe],
  template: `
    @let p = proveedor();
    <section aria-labelledby="titulo-proveedor">
      <h2 id="titulo-proveedor">{{ p.razonSocial }}</h2>
      <span class="etiqueta" [class.gris]="!p.activo">{{ p.activo ? 'Activo' : 'Inactivo' }}</span>

      <dl>
        <dt>CUIT</dt>
        <dd>{{ p.cuit }}</dd>
        <dt>WhatsApp</dt>
        <dd>{{ p.telefono ?? '—' }}</dd>
        <dt>Correo para pedidos</dt>
        <dd>{{ p.email ?? 'Sin correo' }}</dd>
        @if (p.rubro) {
          <dt>Rubro</dt>
          <dd>{{ p.rubro }}</dd>
        }
        @if (p.observaciones) {
          <dt>Observaciones</dt>
          <dd>{{ p.observaciones }}</dd>
        }
      </dl>

      <div class="titulo">
        <h3>Insumos que le comprás</h3>
        <button type="button" class="enlace" (click)="editarInsumos.emit()">Editar insumos</button>
      </div>
      @if (p.insumos.length) {
        <ul class="insumos" aria-label="Insumos que le comprás">
          @for (i of p.insumos; track i.id) {
            <li>{{ i.nombre }}</li>
          }
        </ul>
      }
      <p class="suave">Se completa sola al confirmar facturas.</p>

      <h3>Últimos comprobantes</h3>
      @if (p.comprobantes.length) {
        <ul class="comprobantes" aria-label="Últimos comprobantes">
          @for (c of p.comprobantes; track $index) {
            <li>
              <span>
                <strong>{{ c.tipo === 'FACTURA' ? 'Factura' : 'Remito' }} {{ c.numero }}</strong>
                <small>{{ c.fecha | date: 'dd/MM/yyyy' }}</small>
              </span>
              @if (c.total) {
                <strong>{{ importe(c.total) }}</strong>
              } @else {
                <span class="suave">Sin importe</span>
              }
            </li>
          }
        </ul>
      } @else {
        <p class="suave">Todavía no hay comprobantes confirmados.</p>
      }

      <div class="acciones">
        <button type="button" (click)="editar.emit()">Editar</button>
        @if (p.activo) {
          <button type="button" class="rojo" (click)="desactivar.emit()">Desactivar</button>
        } @else {
          <button type="button" (click)="activar.emit()">Activar</button>
        }
      </div>
      @if (p.eliminable) {
        <button type="button" class="enlace rojo eliminar" (click)="eliminar.emit()">
          Eliminar proveedor
        </button>
      }
    </section>
  `,
  styleUrl: './detalle.scss',
})
export class Detalle {
  readonly proveedor = input.required<DetalleProveedor>();
  readonly moneda = input.required<string>();
  readonly editar = output<void>();
  readonly editarInsumos = output<void>();
  readonly desactivar = output<void>();
  readonly activar = output<void>();
  readonly eliminar = output<void>();

  importe(total: number): string {
    return precioEnMoneda(total, this.moneda());
  }
}
