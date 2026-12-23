import { Component, OnInit, inject, input, linkedSignal, output, signal } from '@angular/core';
import { Filtros, ServicioComprobantes } from './servicio-comprobantes';

export const SIN_FILTROS: Filtros = { desde: '', hasta: '', proveedorId: '' };
export const AL_REVES = 'La fecha «desde» no puede ser posterior a «hasta».';

/** «Filtros» de la lista: fecha del comprobante y proveedor (ID-5, Manual 6.2). */
@Component({
  selector: 'app-filtros',
  template: `
    <div class="campos">
      <div>
        <label for="filtro-desde">Desde</label>
        <input
          #desde
          id="filtro-desde"
          type="date"
          [value]="actual().desde"
          [attr.aria-invalid]="!!aviso()"
          aria-describedby="aviso-filtros"
          (input)="fechar({ desde: desde.value })"
        />
      </div>
      <div>
        <label for="filtro-hasta">Hasta</label>
        <input
          #hasta
          id="filtro-hasta"
          type="date"
          [value]="actual().hasta"
          [attr.aria-invalid]="!!aviso()"
          aria-describedby="aviso-filtros"
          (input)="fechar({ hasta: hasta.value })"
        />
      </div>
      <div class="proveedor">
        <label for="filtro-proveedor">Proveedor</label>
        <select #prov id="filtro-proveedor" (change)="cambiar({ proveedorId: prov.value })">
          <option value="" [selected]="!actual().proveedorId">Todos</option>
          @for (p of proveedores(); track p.id) {
            <option [value]="p.id" [selected]="p.id === actual().proveedorId">
              {{ p.razonSocial }}
            </option>
          }
        </select>
      </div>
      <button type="button" (click)="quitar()">Quitar filtros</button>
    </div>
    <p id="aviso-filtros" role="alert">{{ aviso() }}</p>
  `,
  styles: `
    .campos {
      display: grid;
      grid-template-columns: 10.5rem 10.5rem minmax(0, 20rem) auto;
      align-items: end;
      justify-content: start;
      gap: 0.8rem;
      margin-top: 1rem;
    }
    label {
      display: block;
      font-weight: 600;
      font-size: 0.92rem;
      margin-bottom: 0.35rem;
    }
    input,
    select {
      width: 100%;
      min-width: 0;
      height: 2.8rem;
      padding: 0 0.7rem;
      font: inherit;
      color: inherit;
      background: var(--superficie);
      border: 1px solid var(--borde);
      border-radius: var(--radio);
    }
    input:focus,
    select:focus {
      outline: 2px solid var(--naranja);
      outline-offset: -1px;
    }
    [aria-invalid='true'] {
      border-color: var(--error);
    }
    button {
      min-height: 2.8rem;
      padding: 0 0.5rem;
      font: inherit;
      color: var(--naranja-texto);
      text-decoration: underline;
      background: none;
      border: none;
      cursor: pointer;
    }
    p {
      margin: 0.6rem 0 0;
      color: var(--error);
    }
    p:empty {
      display: none;
    }
    @media (max-width: 1100px) {
      .campos {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }
    @media (max-width: 767px) {
      .proveedor {
        grid-column: 1 / -1;
      }
      button {
        justify-self: start;
      }
    }
  `,
})
export class FiltrosLista implements OnInit {
  private readonly servicio = inject(ServicioComprobantes);

  readonly valor = input.required<Filtros>();
  readonly cambio = output<Filtros>();
  /** Lo que se ve, aunque todavía no sirva para filtrar. */
  readonly actual = linkedSignal(() => this.valor());
  readonly proveedores = signal<{ id: string; razonSocial: string }[]>([]);
  readonly aviso = signal('');

  ngOnInit(): void {
    this.servicio.proveedoresConComprobantes().subscribe({
      next: (p) => this.proveedores.set(p),
      error: () => this.aviso.set('No pudimos cargar tus proveedores.'),
    });
  }

  /** Al escribir el año, el navegador avisa con cada cifra («0002», «0020»…): esas no se usan. */
  fechar(parte: { desde?: string; hasta?: string }): void {
    const fecha = parte.desde ?? parte.hasta;
    if (!fecha || fecha >= '2000') this.cambiar(parte);
  }

  cambiar(parte: Partial<Filtros>): void {
    const f = { ...this.actual(), ...parte };
    this.actual.set(f);
    const alReves = !!f.desde && !!f.hasta && f.desde > f.hasta;
    this.aviso.set(alReves ? AL_REVES : '');
    if (!alReves) this.cambio.emit(f);
  }

  quitar(): void {
    this.cambiar(SIN_FILTROS);
  }
}
