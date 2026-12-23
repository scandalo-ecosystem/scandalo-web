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
import { ServicioNegocios } from '../negocios/servicio-negocios';
import {
  DATOS_INVALIDOS,
  FALTA_NOMBRE,
  FALTA_UNIDAD,
  Falla,
  PRECIO_INVALIDO,
  STOCK_ACTUAL_INVALIDO,
  STOCK_INVALIDO,
  fallaDe,
} from './errores';
import { cantidadConUnidad, escribirNumero, leerNumero } from './numeros';
import {
  DatosInsumo,
  Insumo,
  NOMBRE_UNIDAD,
  ServicioInsumos,
  Unidad,
  conPropias,
} from './servicio-insumos';

/** Opción «Nueva categoría…» de la lista. */
const NUEVA = '+';
export const FALTA_CATEGORIA = 'Escribí el nombre de la categoría.';

export interface InsumoGuardado {
  id: string;
  nombre: string;
  unidad: Unidad;
  precio: number | null;
}

/** Alta y edición de un insumo (Manual 7.1, IN-1). Avisa con `guardado` y con `cerrado`. */
@Component({
  selector: 'app-formulario-insumo',
  imports: [ReactiveFormsModule],
  templateUrl: './formulario-insumo.html',
  styleUrl: './ventana.scss',
})
export class FormularioInsumo implements OnInit {
  private readonly servicio = inject(ServicioInsumos);
  private readonly negocios = inject(ServicioNegocios);
  private readonly ventana = viewChild.required<ElementRef<HTMLDialogElement>>('ventana');

  /** null para uno nuevo. */
  readonly insumo = input<Insumo | null>(null);
  /** Datos con los que empieza uno nuevo. */
  readonly inicial = input<{ nombre: string; unidad: string } | null>(null);
  readonly guardado = output<InsumoGuardado>();
  readonly cerrado = output<void>();

  private readonly propias = signal<string[]>([]);
  /** La del insumo está siempre, aunque la lista de propias todavía no haya llegado. */
  readonly categorias = computed(() => {
    const todas = conPropias(this.propias());
    const actual = this.insumo()?.categoria;
    return !actual || todas.some((c) => c.valor === actual)
      ? todas
      : conPropias([...this.propias(), actual]);
  });
  readonly nueva = NUEVA;
  readonly unidades = Object.entries(NOMBRE_UNIDAD).map(([valor, texto]) => ({ valor, texto }));
  readonly conStock = computed(() => this.negocios.activo()?.plan === 'AVANZADO');

  readonly form = inject(FormBuilder).nonNullable.group({
    nombre: '',
    categoria: 'OTROS',
    nuevaCategoria: '',
    unidad: '',
    precio: '',
    stockMinimo: '',
    stockDeseado: '',
    stockActual: '',
  });
  /** Con movimientos ya no se escribe: cambia con cada compra (IN-4). */
  readonly stock = computed(() => {
    const i = this.insumo();
    return i?.stock ? cantidadConUnidad(i.stock.cantidad, i.unidad) : null;
  });
  readonly guardando = signal(false);
  readonly falla = signal<Falla | null>(null);

  private readonly unidad = toSignal(this.form.controls.unidad.valueChanges, { initialValue: '' });
  readonly nombreUnidad = computed(() => NOMBRE_UNIDAD[this.unidad() as Unidad] ?? '');
  /** Con dos decimales, el precio por gramo o por mililitro pierde exactitud. */
  readonly sugerencia = computed(() => {
    if (this.insumo()?.unidadFija) return null;
    if (this.unidad() === 'G') {
      return 'Si lo comprás por kilo, elegí kg: el precio queda más exacto.';
    }
    if (this.unidad() === 'ML') {
      return 'Si lo comprás por litro, elegí L: el precio queda más exacto.';
    }
    return null;
  });

  constructor() {
    afterNextRender(() => this.ventana().nativeElement.showModal());
    // Al corregir, el aviso anterior deja de valer.
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.falla.set(null));
  }

  ngOnInit(): void {
    this.servicio.categoriasPropias().subscribe({
      next: (propias) => this.propias.set(propias),
      // Sin las propias se puede guardar igual.
      error: () => undefined,
    });
    const i = this.insumo();
    if (!i) {
      this.form.patchValue(this.inicial() ?? {});
      return;
    }
    this.form.setValue({
      nombre: i.nombre,
      categoria: i.categoria,
      nuevaCategoria: '',
      unidad: i.unidad,
      precio: escribirNumero(i.precio ?? null),
      stockMinimo: escribirNumero(i.stockMinimo ?? null, 3),
      stockDeseado: escribirNumero(i.stockDeseado ?? null, 3),
      stockActual: '',
    });
    if (i.unidadFija) this.form.controls.unidad.disable();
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
    const datos = this.leer();
    if (!datos) return;
    this.falla.set(null);
    this.guardando.set(true);
    this.servicio.guardar(this.insumo()?.id ?? null, datos).subscribe({
      next: (r) => {
        this.guardado.emit({
          id: this.insumo()?.id ?? (r as { id: string }).id,
          nombre: datos.nombre,
          unidad: datos.unidad as Unidad,
          precio: datos.precio === null ? null : Number(datos.precio),
        });
        this.cerrar();
      },
      error: (e: HttpErrorResponse) => {
        this.guardando.set(false);
        this.falla.set(fallaDe(e, Object.keys(this.form.controls)));
      },
    });
  }

  /** Datos para la API, o null si falta algo. */
  private leer(): DatosInsumo | null {
    const v = this.form.getRawValue();
    const fallar = (campo: string, texto: string) => {
      this.falla.set({ campo, texto });
      return null;
    };
    const numero = (texto: string) => (texto.trim() ? leerNumero(texto) : null);

    if (!v.nombre.trim()) return fallar('nombre', FALTA_NOMBRE);
    const crear = v.categoria === NUEVA;
    if (crear && !v.nuevaCategoria.trim()) return fallar('categoria', FALTA_CATEGORIA);
    if (!v.unidad) return fallar('unidad', FALTA_UNIDAD);
    const precio = numero(v.precio);
    const debeTenerPrecio = v.precio.trim() !== '' || (this.insumo()?.precio ?? null) !== null;
    if (debeTenerPrecio && !Number(precio)) return fallar('precio', PRECIO_INVALIDO);
    const minimo = numero(v.stockMinimo);
    const deseado = numero(v.stockDeseado);
    if (v.stockMinimo.trim() && minimo === null) return fallar('stockMinimo', DATOS_INVALIDOS);
    if (v.stockDeseado.trim() && deseado === null) return fallar('stockDeseado', DATOS_INVALIDOS);
    if (minimo !== null && deseado !== null && Number(deseado) < Number(minimo)) {
      return fallar('stockDeseado', STOCK_INVALIDO);
    }
    const actual = numero(v.stockActual);
    if (v.stockActual.trim() && !Number(actual)) {
      return fallar('stockActual', STOCK_ACTUAL_INVALIDO);
    }
    return {
      nombre: v.nombre.trim(),
      categoria: crear ? v.nuevaCategoria.trim() : v.categoria,
      unidad: v.unidad,
      precio,
      stockMinimo: minimo,
      stockDeseado: deseado,
      stockActual: actual,
    };
  }
}
