import { HttpErrorResponse } from '@angular/common/http';
import {
  Component,
  ElementRef,
  OnInit,
  afterNextRender,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Falla, fallaDe } from '../insumos/errores';
import { cuitValido } from '../negocios/cuit';
import { DetalleProveedor, ServicioProveedores, telefonoLocal } from './servicio-proveedores';

export const FALTA_RAZON_SOCIAL = 'Escribí la razón social.';
export const CUIT_INVALIDO = 'El CUIT no es válido. Revisá los 11 números.';

/** Alta y edición de un proveedor (Manual 9.1, PP-1). */
@Component({
  selector: 'app-formulario-proveedor',
  imports: [ReactiveFormsModule],
  templateUrl: './formulario-proveedor.html',
  styleUrl: '../insumos/ventana.scss',
})
export class FormularioProveedor implements OnInit {
  private readonly servicio = inject(ServicioProveedores);
  private readonly ventana = viewChild.required<ElementRef<HTMLDialogElement>>('ventana');

  /** null para uno nuevo. */
  readonly proveedor = input<DetalleProveedor | null>(null);
  /** Datos con los que empieza uno nuevo. */
  readonly inicial = input<{ razonSocial: string; cuit: string } | null>(null);
  /** Por qué se abrió, si no fue para editarlo. */
  readonly aviso = input<string | null>(null);
  readonly creado = output<string>();
  readonly modificado = output<void>();
  readonly cerrado = output<void>();

  readonly form = inject(FormBuilder).nonNullable.group({
    razonSocial: '',
    cuit: '',
    telefono: '',
    email: '',
    rubro: '',
    observaciones: '',
  });
  readonly guardando = signal(false);
  readonly falla = signal<Falla | null>(null);

  constructor() {
    afterNextRender(() => this.ventana().nativeElement.showModal());
    // Al corregir, el aviso anterior deja de valer.
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.falla.set(null));
  }

  ngOnInit(): void {
    const p = this.proveedor();
    if (!p) {
      this.form.patchValue(this.inicial() ?? {});
      return;
    }
    this.form.setValue({
      razonSocial: p.razonSocial,
      cuit: p.cuit,
      telefono: telefonoLocal(p.telefono),
      email: p.email ?? '',
      rubro: p.rubro ?? '',
      observaciones: p.observaciones ?? '',
    });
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
    const datos = this.form.getRawValue();
    if (!datos.razonSocial.trim()) {
      this.falla.set({ campo: 'razonSocial', texto: FALTA_RAZON_SOCIAL });
      return;
    }
    if (!cuitValido(datos.cuit)) {
      this.falla.set({ campo: 'cuit', texto: CUIT_INVALIDO });
      return;
    }
    this.falla.set(null);
    this.guardando.set(true);
    const error = (e: HttpErrorResponse) => {
      this.guardando.set(false);
      this.falla.set(fallaDe(e, Object.keys(this.form.controls)));
    };
    const actual = this.proveedor();
    if (actual) {
      this.servicio.modificar(actual.id, datos).subscribe({
        next: () => {
          this.modificado.emit();
          this.cerrar();
        },
        error,
      });
    } else {
      this.servicio.crear(datos).subscribe({
        next: ({ id }) => {
          this.creado.emit(id);
          this.cerrar();
        },
        error,
      });
    }
  }
}
