import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { Observable } from 'rxjs';
import { RespuestaError } from '../../cuenta/servicio-cuenta';
import { PlanAvanzado } from '../../plan/plan-avanzado';
import { NOMBRE_PLAN, NOMBRE_ROL, Rol, ServicioNegocios } from '../servicio-negocios';
import { Equipo, Invitacion, Persona, ServicioEquipo } from './servicio-equipo';

export const ERROR_EQUIPO = 'No pudimos completar la acción. Intentá nuevamente en unos minutos.';
export const SIN_CORREO =
  'La invitación quedó guardada, pero no pudimos enviar el correo. Probá con «Reenviar» en unos minutos.';

interface Aviso {
  tipo: 'exito' | 'error';
  texto: string;
}

interface Pregunta {
  titulo: string;
  texto: string;
  boton: string;
  peligro: boolean;
  hacer: () => void;
}

/** Configuración del negocio, «Usuarios» (Figma 15, CU-05, SG-6). */
@Component({
  selector: 'app-usuarios',
  imports: [PlanAvanzado, ReactiveFormsModule],
  templateUrl: './usuarios.html',
  styleUrls: ['../../insumos/ventana.scss', './usuarios.scss'],
})
export class UsuariosPage {
  private readonly servicio = inject(ServicioEquipo);
  private readonly negocios = inject(ServicioNegocios);
  private readonly router = inject(Router);
  private readonly ventana = viewChild<ElementRef<HTMLDialogElement>>('ventana');

  readonly nombreRol = NOMBRE_ROL;
  readonly nombrePlan = NOMBRE_PLAN;
  readonly negocio = this.negocios.activo;
  readonly equipo = signal<Equipo | null>(null);
  readonly aviso = signal<Aviso | null>(null);
  readonly trabajando = signal(false);
  readonly pregunta = signal<Pregunta | null>(null);
  readonly lleno = computed(() => {
    const e = this.equipo();
    return !!e && e.ocupados >= e.maximo;
  });

  /** Con un solo Dueño, su fila es fija: el negocio no puede quedar sin ninguno (E-4). */
  readonly unicoDueno = computed(
    () => this.equipo()?.personas.filter((p) => p.rol === 'DUENO').length === 1,
  );

  readonly form = inject(FormBuilder).nonNullable.group({
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    rol: ['ENCARGADO' as Rol],
  });

  readonly roles: { rol: Rol; texto: string }[] = [
    {
      rol: 'DUENO',
      texto:
        'Todo: datos del negocio, plan, usuarios, márgenes objetivo, precios de carta, alertas y reportes.',
    },
    {
      rol: 'ENCARGADO',
      texto:
        'El trabajo diario: comprobantes, proveedores, insumos, recetas, stock y pedidos. No cambia precios de carta ni márgenes, ni administra usuarios.',
    },
    {
      rol: 'COCINERO',
      texto: 'Consulta las recetas, sin costos ni precios, y registra mermas y ajustes de stock.',
    },
  ];

  constructor() {
    let anterior: string | null = null;
    effect(() => {
      const n = this.negocio();
      const id = n?.plan === 'AVANZADO' && n.rol === 'DUENO' ? n.id : null;
      if (id === anterior) return;
      anterior = id;
      this.equipo.set(null);
      this.aviso.set(null);
      if (id) this.cargar();
      // Al cambiar de negocio en el menú, esta pantalla puede no ser para quien la mira.
      else if (n && n.rol !== 'DUENO') void this.router.navigateByUrl('/dashboard');
    });
  }

  vence(i: Invitacion): string {
    if (i.dias === 0) return 'Se puede reenviar';
    return i.dias === 1 ? 'Vence en 1 día' : `Vence en ${i.dias} días`;
  }

  invitar(): void {
    if (this.form.invalid || this.trabajando()) {
      this.form.markAllAsTouched();
      return;
    }
    const { email, rol } = this.form.getRawValue();
    this.hacer(this.servicio.invitar(email.trim(), rol), (enviado) => {
      this.form.controls.email.reset();
      this.avisarEnvio(enviado, email.trim());
    });
  }

  reenviar(i: Invitacion): void {
    this.hacer(this.servicio.reenviar(i.id), (enviado) => this.avisarEnvio(enviado, i.email));
  }

  cancelar(i: Invitacion): void {
    this.hacer(this.servicio.cancelar(i.id), () => this.exito('Cancelamos la invitación.'));
  }

  cambiarRolOfrecido(i: Invitacion, rol: string): void {
    this.hacer(this.servicio.cambiarRolOfrecido(i.id, rol as Rol), () =>
      this.exito(`${i.email} va a entrar como ${NOMBRE_ROL[rol as Rol]}.`),
    );
  }

  /** Hasta confirmar, el selector vuelve al rol que tiene. */
  cambiarRol(p: Persona, selector: HTMLSelectElement): void {
    const rol = selector.value as Rol;
    selector.value = p.rol;
    const quien = p.vos ? 'Vas a dejar de ser Dueño' : `${p.nombre} pasa a ser ${NOMBRE_ROL[rol]}`;
    this.preguntar({
      titulo: p.vos ? '¿Cambiar tu rol?' : `¿Cambiar el rol de ${p.nombre}?`,
      texto:
        rol === 'DUENO'
          ? `${quien}: va a poder hacer lo mismo que vos, también cambiar los usuarios y quitarte el acceso.`
          : `${quien}. ${this.roles.find((r) => r.rol === rol)?.texto}`,
      boton: 'Cambiar el rol',
      peligro: false,
      hacer: () =>
        this.hacer(this.servicio.cambiarRol(p.id, rol), () =>
          p.vos ? this.irme() : this.exito(`${p.nombre} ahora es ${NOMBRE_ROL[rol]}.`),
        ),
    });
  }

  quitar(p: Persona): void {
    this.preguntar({
      titulo: p.vos ? '¿Dejar el negocio?' : `¿Quitarle el acceso a ${p.nombre}?`,
      texto: `${p.vos ? 'Dejás' : 'Deja'} de ver ${this.negocio()?.nombre} en el momento. Lo que ${p.vos ? 'cargaste' : 'cargó'} queda guardado.`,
      boton: p.vos ? 'Dejar el negocio' : 'Quitar acceso',
      peligro: true,
      hacer: () =>
        this.hacer(this.servicio.quitar(p.id), () =>
          p.vos ? this.irme() : this.exito(`${p.nombre} ya no tiene acceso.`),
        ),
    });
  }

  confirmar(): void {
    const p = this.pregunta();
    this.cerrar();
    p?.hacer();
  }

  cerrar(): void {
    this.ventana()?.nativeElement.close();
  }

  private preguntar(p: Pregunta): void {
    this.pregunta.set(p);
    this.ventana()?.nativeElement.showModal();
  }

  private avisarEnvio(enviado: boolean, email: string): void {
    if (enviado) this.exito(`Enviamos la invitación a ${email}. Si no llega, que revise el spam.`);
    else this.aviso.set({ tipo: 'error', texto: SIN_CORREO });
  }

  private exito(texto: string): void {
    this.aviso.set({ tipo: 'exito', texto });
  }

  /** El propio rol o acceso cambió: se vuelve a pedir la lista de negocios y se sale de acá. */
  private irme(): void {
    this.negocios.lista.set(null);
    void this.router.navigateByUrl('/dashboard');
  }

  private hacer<T>(pedido: Observable<T>, listo: (r: T) => void): void {
    if (this.trabajando()) return;
    this.trabajando.set(true);
    this.aviso.set(null);
    pedido.subscribe({
      next: (r) => {
        this.trabajando.set(false);
        listo(r);
        if (this.negocio()) this.cargar();
      },
      error: (e: HttpErrorResponse) => {
        this.trabajando.set(false);
        this.fallar(e);
        // Otra persona pudo cambiar el equipo mientras tanto.
        this.cargar();
      },
    });
  }

  private cargar(): void {
    const id = this.negocio()?.id;
    this.servicio.ver().subscribe({
      next: (e) => {
        if (this.negocio()?.id === id) this.equipo.set(e);
      },
      error: (e: HttpErrorResponse) => {
        if (!this.aviso()) this.fallar(e);
      },
    });
  }

  private fallar(e: HttpErrorResponse): void {
    this.aviso.set({
      tipo: 'error',
      texto: (e.error as RespuestaError | null)?.mensaje ?? ERROR_EQUIPO,
    });
  }
}
