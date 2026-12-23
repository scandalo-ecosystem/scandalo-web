import { HttpClient, HttpEvent } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { EMPTY, Observable, catchError, expand, switchMap, timer } from 'rxjs';
import { environment } from '../../environments/environment';

/** Cada cuánto se fija si terminó la lectura. */
export const ESPERA_MS = 5000;

export interface PlatoLeido {
  nombre: string;
  categoria: string;
  precio: number | null;
  /** Sin precio, con uno que no se encontró en el papel o con el nombre repetido. */
  dudoso: boolean;
  /** El negocio ya tiene un plato con ese nombre. */
  existente: boolean;
}

export interface CartaEnCurso {
  id: string;
  estado: 'LEYENDO' | 'POR_REVISAR' | 'CON_ERROR';
  /** Por qué no se pudo leer. */
  motivo: string | null;
  cargada: string;
  platos: PlatoLeido[];
}

/** El precio va como texto con punto decimal; null si no tiene. */
export interface PlatoRevisado {
  nombre: string;
  categoria: string;
  precio: string | null;
}

/** Importación de la carta, solo para el Dueño y de a una por negocio (CU-24, PC-6). */
@Injectable({ providedIn: 'root' })
export class ServicioCartas {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/cartas`;

  /** Informa el avance de la subida. */
  importar(archivo: File): Observable<HttpEvent<{ id: string }>> {
    const datos = new FormData();
    datos.set('archivo', archivo, archivo.name);
    return this.http.post<{ id: string }>(`${this.url}/importar`, datos, {
      reportProgress: true,
      observe: 'events',
    });
  }

  /** La carta en curso, o null; mientras se lee, vuelve a preguntar hasta que termina. */
  seguir(): Observable<CartaEnCurso | null> {
    return this.actual().pipe(
      expand((c) => (c?.estado === 'LEYENDO' ? this.volverAPreguntar() : EMPTY)),
    );
  }

  confirmar(id: string, platos: PlatoRevisado[]): Observable<{ creados: number }> {
    return this.http.post<{ creados: number }>(`${this.url}/${id}/confirmar`, { platos });
  }

  descartar(id: string): Observable<void> {
    return this.http.delete<void>(`${this.url}/${id}`);
  }

  private actual(): Observable<CartaEnCurso | null> {
    return this.http.get<CartaEnCurso | null>(`${this.url}/actual`);
  }

  /** Con la pestaña oculta o sin conexión, prueba en la vuelta siguiente. */
  private volverAPreguntar(): Observable<CartaEnCurso | null> {
    return timer(ESPERA_MS).pipe(
      switchMap(() =>
        document.hidden
          ? this.volverAPreguntar()
          : this.actual().pipe(catchError(() => this.volverAPreguntar())),
      ),
    );
  }
}
