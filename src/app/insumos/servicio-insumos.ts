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
}

export interface PaginaInsumos {
  insumos: Insumo[];
  total: number;
}

export interface ConsultaInsumos {
  buscar: string;
  categoria: string;
  pagina: number;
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

export const CATEGORIAS: { valor: string; texto: string }[] = [
  { valor: 'CARNES', texto: 'Carnes' },
  { valor: 'PESCADOS', texto: 'Pescados' },
  { valor: 'LACTEOS', texto: 'Lácteos' },
  { valor: 'VERDURAS', texto: 'Verduras' },
  { valor: 'HUEVOS', texto: 'Huevos' },
  { valor: 'ACEITES', texto: 'Aceites' },
  { valor: 'DESPENSA', texto: 'Despensa' },
  { valor: 'BEBIDAS', texto: 'Bebidas' },
  { valor: 'OTROS', texto: 'Otros' },
];

export const NOMBRE_CATEGORIA: Record<string, string> = Object.fromEntries(
  CATEGORIAS.map((c) => [c.valor, c.texto]),
);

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
