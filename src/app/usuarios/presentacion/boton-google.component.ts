import { ChangeDetectionStrategy, Component, inject, InjectionToken, input, signal } from '@angular/core';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonDirective } from 'primeng/button';

import { environment } from '../../../environments/environment';
import { ErrorApi } from '../../compartido/dominio/error-api';
import { IngresarConGoogle } from '../aplicacion/casos-uso/ingresar-con-google.caso-uso';
import { ErrorGoogleCancelado, ErrorGoogleNoDisponible } from '../dominio/errores';
import { mensajeDeError } from '../dominio/mensajes-error';
import { primerNombre } from '../dominio/sesion';
import { MOTIVO_CLAVE_PROPIA } from './motivos-ingreso';
import { RegistroGoogleEnCurso } from './registro-google-en-curso';

/**
 * En las compilaciones de prueba (APK por Wi-Fi, BlueStacks) el aviso de error agrega el
 * motivo técnico, para diagnosticar la configuración de Google sin cable. La versión de
 * publicación muestra solo el mensaje en español.
 */
export const MOSTRAR_DETALLE_TECNICO = new InjectionToken<boolean>('MOSTRAR_DETALLE_TECNICO', {
  providedIn: 'root',
  factory: () => !environment.produccion,
});

/** Motivo técnico de un error, sin datos personales ni tokens. */
function detalleTecnico(error: unknown): string | null {
  if (error instanceof ErrorGoogleNoDisponible) return error.detalle;
  if (error instanceof ErrorApi) return `${error.estado} ${error.codigo}`;
  return null;
}

/**
 * «Continuar con Google» (D-83). Se muestra en Android y en la web con `https` (D-136).
 * Si la cuenta existe, entra; si es nueva, lleva a completar el registro.
 * El correo de Google ya viene verificado: no pasa por «Verifica tu correo» (D-84).
 */
@Component({
  selector: 'app-boton-google',
  imports: [ButtonDirective],
  template: `
    @if (disponible) {
      <div class="boton-google">
        @if (separador()) {
          <p class="boton-google__separador cs-ayuda" aria-hidden="true">o</p>
        }
        <button
          pButton
          type="button"
          id="continuar-con-google"
          severity="secondary"
          [outlined]="true"
          [rounded]="true"
          [fluid]="true"
          [loading]="cargando()"
          (click)="continuar()"
        >
          <i class="pi pi-google" aria-hidden="true"></i>
          Continuar con Google
        </button>
      </div>
    }
  `,
  styles: `
    .boton-google {
      display: flex;
      flex-direction: column;
      gap: var(--cs-espacio-2);
    }
    .boton-google__separador {
      margin: 0;
      text-align: center;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BotonGoogleComponent {
  /** «o» encima del botón, cuando va debajo de un formulario. */
  readonly separador = input(true);

  private readonly ingresar = inject(IngresarConGoogle);
  private readonly enCurso = inject(RegistroGoogleEnCurso);
  private readonly router = inject(Router);
  private readonly mensajes = inject(MessageService);
  private readonly mostrarDetalle = inject(MOSTRAR_DETALLE_TECNICO);

  protected readonly disponible = this.ingresar.disponible;
  protected readonly cargando = signal(false);

  constructor() {
    // D-207: en la web se vuelve de Google a esta misma pantalla; el ingreso termina solo.
    if (this.disponible && this.ingresar.vuelveDeGoogle) void this.continuar();
  }

  protected async continuar(): Promise<void> {
    if (this.cargando()) return;
    this.cargando.set(true);
    try {
      const resultado = await this.ingresar.ejecutar();
      if (resultado.tipo === 'completar') {
        this.enCurso.pendiente.set(resultado.pendiente);
        await this.router.navigateByUrl('/completar-registro');
        return;
      }
      if (resultado.tipo === 'clavePropia') {
        this.enCurso.correoConClave.set(resultado.correo);
        await this.router.navigate(['/ingreso'], { queryParams: { motivo: MOTIVO_CLAVE_PROPIA } });
        return;
      }
      this.mensajes.add({
        severity: 'success',
        summary: `¡Hola, ${primerNombre(resultado.sesion.usuario)}!`,
        detail: 'Ingresaste con tu cuenta de Google.',
        life: 3000,
      });
      await this.router.navigateByUrl('/inicio', { replaceUrl: true });
    } catch (error) {
      if (error instanceof ErrorGoogleCancelado) return;
      const detalle = this.mostrarDetalle ? detalleTecnico(error) : null;
      const mensaje = mensajeDeError(error, 'google');
      this.mensajes.add({
        severity: 'error',
        summary: 'No se pudo continuar con Google',
        detail: detalle ? `${mensaje} (Detalle técnico: ${detalle})` : mensaje,
        life: detalle ? 20000 : 6000,
      });
    } finally {
      this.cargando.set(false);
    }
  }
}
