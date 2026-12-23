import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { EMPTY, Observable, expand, map, reduce } from 'rxjs';
import { environment } from '../../environments/environment';

export type Unidad = 'KG' | 'G' | 'L' | 'ML' | 'UNIDAD';

/** El Cocinero recibe solo los cuatro primeros datos. */
export interface Insumo {
  id: string;
  nombre: string;
  categoria: string;
  unidad: Unidad;
  precio?: number | null;
  actualizado?: string | null;
  unidadFija?: boolean;
  stockMinimo?: number | null;
  stockDeseado?: number | null;
  /** Porcentaje de 30 días; null si está sin actualizar (IN-3). */
  variacion?: number | null;
  evolucion?: number[];
}

export interface PuntoPrecio {
  fecha: string;
  precio: number;
}

export interface RenglonHistorial extends PuntoPrecio {
  variacion: number | null;
  origen: 'FACTURA' | 'AJUSTE_MANUAL';
  proveedor: string | null;
}

export interface Historial {
  nombre: string;
  categoria: string;
  unidad: Unidad;
  precio: number | null;
  renglones: RenglonHistorial[];
  total: number;
  puntos: PuntoPrecio[];
}

export interface ParteResumen {
  cantidad: number;
  porcentaje: number;
}

export interface ResumenInsumos {
  variaciones: {
    aumentaron: ParteResumen;
    disminuyeron: ParteResumen;
    sinCambios: ParteResumen;
    sinActualizar: ParteResumen;
    total: number;
  };
  mayores: { id: string; nombre: string; categoria: string; variacion: number }[];
}

export interface PaginaInsumos {
  insumos: Insumo[];
  total: number;
}

export interface ConsultaInsumos {
  buscar: string;
  categoria: string;
  pagina: number;
  /** «aumento»: solo los que aumentaron en 30 días, de mayor a menor. */
  orden?: 'aumento';
}

/** Los números van como texto con punto decimal. */
export interface DatosInsumo {
  nombre: string;
  categoria: string;
  unidad: string;
  precio: string | null;
  stockMinimo: string | null;
  stockDeseado: string | null;
}

export const POR_PAGINA = 8;
const MAXIMO = 200;

/** Categorías de base, con los nombres que usa el backend. Cada negocio puede sumar las suyas. */
export const CATEGORIAS: { valor: string; texto: string }[] = [
  { valor: 'CARNES', texto: 'Carnes' },
  { valor: 'PESCADOS', texto: 'Pescados y mariscos' },
  { valor: 'FIAMBRES', texto: 'Fiambres' },
  { valor: 'LACTEOS', texto: 'Lácteos' },
  { valor: 'HUEVOS', texto: 'Huevos' },
  { valor: 'VERDURAS', texto: 'Frutas y verduras' },
  { valor: 'HARINAS', texto: 'Harinas y pastas' },
  { valor: 'ESPECIAS', texto: 'Especias y condimentos' },
  { valor: 'ACEITES', texto: 'Aceites' },
  { valor: 'DESPENSA', texto: 'Almacén' },
  { valor: 'BEBIDAS', texto: 'Bebidas' },
  { valor: 'OTROS', texto: 'Otros' },
];

/** Las propias del negocio llegan con el nombre que les pusieron. */
export function nombreCategoria(categoria: string): string {
  return CATEGORIAS.find((c) => c.valor === categoria)?.texto ?? categoria;
}

/** Las de base y las propias, con «Otros» al final. */
export function conPropias(propias: string[]): { valor: string; texto: string }[] {
  const otros = CATEGORIAS.at(-1)!;
  return [
    ...CATEGORIAS.slice(0, -1),
    ...propias.map((nombre) => ({ valor: nombre, texto: nombre })),
    otros,
  ];
}

export const NOMBRE_UNIDAD: Record<Unidad, string> = {
  KG: 'kg',
  G: 'g',
  L: 'L',
  ML: 'ml',
  UNIDAD: 'unidad',
};

/** Insumos del negocio activo (CU-17, IN-1, IN-2). */
@Injectable({ providedIn: 'root' })
export class ServicioInsumos {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/ingredientes`;

  listar(consulta: ConsultaInsumos, tamano = POR_PAGINA): Observable<PaginaInsumos> {
    return this.http.get<PaginaInsumos>(this.url, { params: { ...consulta, tamano } });
  }

  /** Todos los insumos, para la lista de precios. */
  todos(): Observable<Insumo[]> {
    const pedir = (pagina: number) =>
      this.listar({ buscar: '', categoria: '', pagina }, MAXIMO).pipe(
        map((p) => ({ ...p, pagina })),
      );
    return pedir(1).pipe(
      expand((p) => (p.pagina * MAXIMO < p.total ? pedir(p.pagina + 1) : EMPTY)),
      reduce((todos, p) => [...todos, ...p.insumos], [] as Insumo[]),
    );
  }

  /** Categorías que creó el negocio. */
  categoriasPropias(): Observable<string[]> {
    return this.http.get<string[]>(`${this.url}/categorias`);
  }

  resumen(): Observable<ResumenInsumos> {
    return this.http.get<ResumenInsumos>(`${this.url}/resumen`);
  }

  historial(id: string, pagina: number): Observable<Historial> {
    return this.http.get<Historial>(`${this.url}/${id}/historial`, { params: { pagina } });
  }

  guardar(id: string | null, datos: DatosInsumo): Observable<unknown> {
    return id
      ? this.http.put<void>(`${this.url}/${id}`, datos)
      : this.http.post<{ id: string }>(this.url, datos);
  }

  eliminar(id: string): Observable<void> {
    return this.http.delete<void>(`${this.url}/${id}`);
  }

  actualizarPrecios(cambios: { id: string; precio: string }[]): Observable<void> {
    return this.http.put<void>(`${this.url}/precios`, cambios);
  }
}
