import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, effect, inject, signal, viewChild } from '@angular/core';
import { RespuestaError } from '../../cuenta/servicio-cuenta';
import { PLANES } from '../alta/alta-negocio';
import { NOMBRE_PLAN, Plan, ServicioNegocios } from '../servicio-negocios';
import { Equipo, ServicioEquipo } from '../usuarios/servicio-equipo';

export const NO_SE_CAMBIO = 'No pudimos cambiar el plan. Intentá nuevamente en unos minutos.';

/** Pestaña «Plan»: el vigente y pasar al otro (SG-8, Manual 11.3). */
@Component({
  selector: 'app-plan-negocio',
  templateUrl: './plan.html',
  styleUrls: ['../../insumos/ventana.scss', '../fichas.scss', './seccion.scss'],
})
export class PlanPage {
  private readonly negocios = inject(ServicioNegocios);
  private readonly servicioEquipo = inject(ServicioEquipo);
  private readonly ventana = viewChild.required<ElementRef<HTMLDialogElement>>('ventana');

  readonly negocio = this.negocios.activo;
  readonly planes = PLANES;
  readonly nombrePlan = NOMBRE_PLAN;
  readonly trabajando = signal(false);
  readonly aviso = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  /** Plan que se está por confirmar. */
  readonly nuevo = signal<Plan>('BASICO');
  /** Quiénes pierden el acceso al pasar al básico, y los correos invitados. */
  readonly personas = signal<{ id: string; nombre: string }[]>([]);
  readonly invitados = signal<{ id: string; nombre: string }[]>([]);

  constructor() {
    let anterior: string | undefined;
    effect(() => {
      const id = this.negocio()?.id;
      if (id === anterior) return;
      anterior = id;
      this.aviso.set(null);
      this.error.set(null);
    });
  }

  /** Para pasar al básico primero se mira quiénes hay, y se los nombra. */
  elegir(plan: Plan): void {
    if (this.trabajando()) return;
    this.aviso.set(null);
    this.error.set(null);
    this.nuevo.set(plan);
    this.mostrar(null);
    if (plan === 'AVANZADO') {
      this.ventana().nativeElement.showModal();
      return;
    }
    this.pedirEquipo(() => this.ventana().nativeElement.showModal());
  }

  cerrar(): void {
    this.ventana().nativeElement.close();
  }

  confirmar(): void {
    if (this.trabajando()) return;
    const plan = this.nuevo();
    const quitar = [...this.personas(), ...this.invitados()].map((x) => x.id);
    this.trabajando.set(true);
    this.error.set(null);
    this.negocios.cambiarPlan(plan, quitar).subscribe({
      next: () => {
        this.trabajando.set(false);
        this.cerrar();
        this.aviso.set(`Listo: el negocio ahora tiene el ${NOMBRE_PLAN[plan].toLowerCase()}.`);
      },
      error: (e: HttpErrorResponse) => {
        this.trabajando.set(false);
        const texto = (e.error as RespuestaError | null)?.mensaje ?? NO_SE_CAMBIO;
        // Alguien entró o salió mientras confirmaba: se muestra la lista nueva.
        if (e.status === 409) this.pedirEquipo(() => this.error.set(texto));
        else this.error.set(texto);
      },
    });
  }

  private pedirEquipo(listo: () => void): void {
    this.trabajando.set(true);
    this.servicioEquipo.ver().subscribe({
      next: (e) => {
        this.trabajando.set(false);
        this.mostrar(e);
        listo();
      },
      error: () => {
        this.trabajando.set(false);
        this.error.set(NO_SE_CAMBIO);
      },
    });
  }

  private mostrar(e: Equipo | null): void {
    this.personas.set((e?.personas ?? []).filter((p) => !p.vos));
    this.invitados.set((e?.invitaciones ?? []).map((i) => ({ id: i.id, nombre: i.email })));
  }
}
