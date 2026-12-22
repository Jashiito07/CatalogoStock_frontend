import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { IonContent, IonFooter, IonRefresher } from '@ionic/angular';
import { ConfirmationService, MessageService } from 'primeng/api';
import { Avatar } from 'primeng/avatar';
import { ButtonDirective } from 'primeng/button';
import { ConfirmDialog } from 'primeng/confirmdialog';
import { Dialog } from 'primeng/dialog';
import { InputPassword } from 'primeng/inputpassword';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';
import { SelectButton } from 'primeng/selectbutton';

import { CONECTIVIDAD } from '../../compartido/compartido.providers';
import { PreferenciaTema } from '../../compartido/dominio/tema';
import { BarraPestanasComponent } from '../../compartido/presentacion/barra-pestanas/barra-pestanas.component';
import { EtiquetaEstadoComponent } from '../../compartido/presentacion/etiqueta-estado/etiqueta-estado.component';
import { ServicioTema } from '../../compartido/presentacion/tema/servicio-tema';
import { ActualizarMisDatos } from '../aplicacion/casos-uso/actualizar-mis-datos.caso-uso';
import { EliminarMiCuenta } from '../aplicacion/casos-uso/eliminar-mi-cuenta.caso-uso';
import { EnlacesPoliticasComponent } from '../../compartido/presentacion/enlaces-politicas/enlaces-politicas.component';
import { ActualizarUsuarioActual } from '../aplicacion/casos-uso/actualizar-usuario-actual.caso-uso';
import { CerrarSesion } from '../aplicacion/casos-uso/cerrar-sesion.caso-uso';
import { GestorSesion } from '../aplicacion/gestor-sesion';
import { CODIGOS_ERROR, ErrorApi } from '../../compartido/dominio/error-api';
import { ErrorDatosFormulario } from '../dominio/errores';
import { mensajeCodigoIncorrecto, mensajeDeError } from '../dominio/mensajes-error';
import { correoVerificado, diasParaVerificar, Usuario } from '../dominio/sesion';
import {
  esNombreValido,
  esTelefonoValido,
  MENSAJES_VALIDACION,
} from '../dominio/validaciones-usuario';
import { CuentaRegresiva, ESPERA_REENVIO_SEGUNDOS, formatearEspera } from './cuenta-regresiva';
import { marcarErrorServidor, mensajeDeControl, reglaDominio } from './validadores-formulario';
import { VerificarCorreoComponent } from './verificar-correo.component';
import { RecargarDirective } from '../../compartido/presentacion/recargar/recargar.directive';
import { CampoCelularComponent } from './campo-celular.component';
import { SenalRecargarComponent } from '../../compartido/presentacion/recargar/senal-recargar.component';

interface OpcionTema {
  readonly etiqueta: string;
  readonly valor: PreferenciaTema;
  readonly icono: string;
}

/** Iniciales del nombre para el avatar: «María Zambrano» → «MZ». */
function inicialesDe(nombre: string): string {
  const palabras = nombre.split(/\s+/).filter((p) => p.length > 0);
  const letras = palabras.length >= 2 ? [palabras[0], palabras[palabras.length - 1]] : [palabras[0]];
  return letras.map((p) => (p ?? '').charAt(0)).join('').toUpperCase() || '?';
}

/**
 * Cuenta del Cliente (RF-USU-05, N2): perfil, aviso «Verifica tu correo», selector de tema,
 * datos, «Cambiar mi clave» y cerrar sesión. Funciona sin conexión con la sesión guardada
 * (D-10) y, al recuperar la conexión, refresca los datos y renueva la sesión si hace falta.
 * Ofrece «Eliminar mi cuenta» con confirmación por clave (RF-USU-06) y los enlaces a la
 * política de privacidad y los términos (RF-USU-07), requisitos de Google Play.
 */
@Component({
  selector: 'app-cuenta',
  imports: [
    CampoCelularComponent,
    IonContent,
    IonRefresher,
    RecargarDirective, SenalRecargarComponent,
    IonFooter,
    RouterLink,
    FormsModule,
    ReactiveFormsModule,
    Dialog,
    InputText,
    InputPassword,
    EnlacesPoliticasComponent,
    Avatar,
    ButtonDirective,
    ConfirmDialog,
    Message,
    SelectButton,
    BarraPestanasComponent,
    EtiquetaEstadoComponent,
    VerificarCorreoComponent,
  ],
  providers: [ConfirmationService],
  templateUrl: './cuenta.page.html',
  styleUrl: './cuenta.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CuentaPage implements OnInit {
  private readonly gestor = inject(GestorSesion);
  private readonly actualizarUsuario = inject(ActualizarUsuarioActual);
  private readonly actualizarMisDatos = inject(ActualizarMisDatos);
  private readonly eliminarMiCuenta = inject(EliminarMiCuenta);
  private readonly cerrarSesion = inject(CerrarSesion);
  private readonly conectividad = inject(CONECTIVIDAD);
  private readonly confirmacion = inject(ConfirmationService);
  private readonly mensajes = inject(MessageService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  private readonly tema = inject(ServicioTema);

  /** Tema: Automático (18:40 a 06:45 oscuro) / Claro / Oscuro (N2). */
  protected readonly opcionesTema: OpcionTema[] = [
    { etiqueta: 'Automático', valor: 'automatico', icono: 'pi pi-desktop' },
    { etiqueta: 'Claro', valor: 'claro', icono: 'pi pi-sun' },
    { etiqueta: 'Oscuro', valor: 'oscuro', icono: 'pi pi-moon' },
  ];
  protected readonly preferenciaTema = this.tema.preferencia;

  protected readonly usuario = signal<Usuario | null>(this.gestor.actual()?.usuario ?? null);
  protected readonly enLinea = signal(true);
  protected readonly cerrando = signal(false);
  /** RF-USU-05: se avisa mientras `correoVerificadoEn` sea nulo (no bloquea el acceso). */
  protected readonly sinVerificar = computed(() => {
    const usuario = this.usuario();
    return usuario !== null && !correoVerificado(usuario);
  });
  /** D-73: días que le quedan para verificar el correo, o `null` si no aplica. */
  protected readonly diasParaVerificar = computed(() => {
    const usuario = this.usuario();
    return usuario === null ? null : diasParaVerificar(usuario, new Date());
  });
  protected readonly textoPlazo = computed(() => {
    const dias = this.diasParaVerificar();
    return dias === 1 ? 'Te queda 1 día para verificar tu correo.' : `Te quedan ${dias} días para verificar tu correo.`;
  });

  /** D-71: edición de nombre y celular. */
  protected readonly formularioDatos = inject(FormBuilder).nonNullable.group({
    nombre: ['', [reglaDominio(esNombreValido, MENSAJES_VALIDACION.nombre)]],
    telefono: ['', [reglaDominio(esTelefonoValido, MENSAJES_VALIDACION.telefono)]],
  });
  protected readonly edicionVisible = signal(false);
  protected readonly guardando = signal(false);
  protected readonly intentoGuardar = signal(false);
  protected readonly errorEdicion = signal<string | null>(null);

  /** RF-USU-06: diálogo para eliminar la cuenta con la clave. */
  protected readonly eliminacionVisible = signal(false);
  protected readonly eliminando = signal(false);
  protected readonly claveEliminacion = signal('');
  protected readonly errorClaveEliminacion = signal<string | null>(null);
  protected readonly errorEliminacion = signal<string | null>(null);

  /** D-178: la cuenta nació con Google y no tiene una clave conocida. */
  protected readonly conGoogle = computed(() => this.usuario()?.registradoConGoogle === true);
  protected readonly eliminarConCodigo = signal(false);
  protected readonly codigoEliminacionEnviado = signal(false);
  protected readonly enviandoCodigo = signal(false);
  protected readonly codigoEliminacion = signal('');
  protected readonly errorCodigoEliminacion = signal<string | null>(null);
  protected readonly esperaCodigo = new CuentaRegresiva(this.destroyRef);
  protected readonly formatearEspera = formatearEspera;
  private intentosCodigo = 0;

  protected readonly iniciales = computed(() => {
    const usuario = this.usuario();
    return usuario ? inicialesDe(usuario.nombre) : '?';
  });

  ngOnInit(): void {
    const dejarDeOirSesion = this.gestor.suscribir((sesion) =>
      this.usuario.set(sesion?.usuario ?? null),
    );
    this.destroyRef.onDestroy(dejarDeOirSesion);

    void this.conectividad
      .alCambiar((conectado) => {
        this.enLinea.set(conectado);
        if (conectado) void this.refrescar();
      })
      .then((dejarDeOir) => this.destroyRef.onDestroy(dejarDeOir));

    void this.iniciar();
  }

  private async iniciar(): Promise<void> {
    this.enLinea.set(await this.conectividad.estaConectado());
    await this.refrescar();
  }

  /** Refresca los datos del Cliente; si la sesión terminó, el interceptor lleva al ingreso. */
  private async refrescar(): Promise<boolean> {
    try {
      await this.actualizarUsuario.ejecutar();
      return true;
    } catch {
      // Error temporal o sesión terminada (ya gestionada por el interceptor): se
      // conservan los datos guardados.
      return false;
    }
  }

  protected abrirEdicion(): void {
    const usuario = this.usuario();
    if (usuario === null) return;
    this.formularioDatos.reset({ nombre: usuario.nombre, telefono: usuario.telefono });
    this.intentoGuardar.set(false);
    this.errorEdicion.set(null);
    this.edicionVisible.set(true);
  }

  protected errorDato(campo: 'nombre' | 'telefono'): string | null {
    const control = this.formularioDatos.controls[campo];
    return control.touched || this.intentoGuardar() ? mensajeDeControl(control) : null;
  }

  protected async guardarDatos(): Promise<void> {
    if (this.guardando()) return;
    this.intentoGuardar.set(true);
    this.errorEdicion.set(null);
    this.formularioDatos.markAllAsTouched();
    if (this.formularioDatos.invalid) return;

    this.guardando.set(true);
    try {
      await this.actualizarMisDatos.ejecutar(this.formularioDatos.getRawValue());
      this.edicionVisible.set(false);
      // RNF-12: retroalimentación al guardar.
      this.mensajes.add({
        severity: 'success',
        summary: 'Datos actualizados',
        detail: 'Tu nombre y tu celular quedaron guardados.',
        life: 3000,
      });
    } catch (error) {
      this.mostrarErrorEdicion(error);
    } finally {
      this.guardando.set(false);
    }
  }

  private mostrarErrorEdicion(error: unknown): void {
    if (error instanceof ErrorDatosFormulario) {
      for (const [campo, mensaje] of Object.entries(error.errores)) {
        marcarErrorServidor(this.formularioDatos, campo, mensaje);
      }
      return;
    }
    if (error instanceof ErrorApi && error.codigo === CODIGOS_ERROR.datosInvalidos) {
      for (const { campo, errores } of error.erroresDeCampo) {
        if (errores[0]) marcarErrorServidor(this.formularioDatos, campo, errores[0]);
      }
    }
    this.errorEdicion.set(mensajeDeError(error));
  }

  protected abrirEliminacion(): void {
    this.claveEliminacion.set('');
    this.errorClaveEliminacion.set(null);
    this.errorEliminacion.set(null);
    this.codigoEliminacion.set('');
    this.errorCodigoEliminacion.set(null);
    this.eliminarConCodigo.set(this.conGoogle() && !this.sinVerificar());
    this.eliminacionVisible.set(true);
  }

  protected alternarModoEliminacion(): void {
    this.eliminarConCodigo.update((conCodigo) => !conCodigo);
    this.errorEliminacion.set(null);
  }

  protected async enviarCodigoEliminacion(): Promise<void> {
    if (this.enviandoCodigo() || this.esperaCodigo.segundos() > 0) return;
    this.errorEliminacion.set(null);
    this.errorCodigoEliminacion.set(null);
    this.enviandoCodigo.set(true);
    try {
      await this.eliminarMiCuenta.solicitarCodigo();
      this.codigoEliminacionEnviado.set(true);
      this.intentosCodigo = 0;
      this.esperaCodigo.iniciar(ESPERA_REENVIO_SEGUNDOS);
    } catch (error) {
      this.errorEliminacion.set(mensajeDeError(error));
      if (error instanceof ErrorApi && error.codigo === CODIGOS_ERROR.demasiadasSolicitudes) {
        this.esperaCodigo.iniciar(error.reintentarEnSegundos ?? ESPERA_REENVIO_SEGUNDOS);
      }
    } finally {
      this.enviandoCodigo.set(false);
    }
  }

  protected async confirmarEliminacion(): Promise<void> {
    const conCodigo = this.eliminarConCodigo();
    if (this.eliminando() || (conCodigo && !this.codigoEliminacionEnviado())) return;
    this.errorClaveEliminacion.set(null);
    this.errorCodigoEliminacion.set(null);
    this.errorEliminacion.set(null);
    this.eliminando.set(true);
    try {
      if (conCodigo) await this.eliminarMiCuenta.ejecutarConCodigo(this.codigoEliminacion());
      else await this.eliminarMiCuenta.ejecutar(this.claveEliminacion());
      this.eliminacionVisible.set(false);
      this.mensajes.add({
        severity: 'success',
        summary: 'Cuenta eliminada',
        detail: 'Tus datos personales se anonimizaron. Gracias por usar CatálogoStock.',
        life: 4000,
      });
      await this.router.navigateByUrl('/bienvenida', { replaceUrl: true });
    } catch (error) {
      if (error instanceof ErrorDatosFormulario) {
        this.errorClaveEliminacion.set(error.errores['clave'] ?? null);
        this.errorCodigoEliminacion.set(error.errores['codigo'] ?? null);
      } else if (error instanceof ErrorApi && error.codigo === CODIGOS_ERROR.claveActualIncorrecta) {
        this.errorClaveEliminacion.set('La clave no es correcta.');
      } else if (error instanceof ErrorApi && error.codigo === CODIGOS_ERROR.codigoInvalido) {
        this.intentosCodigo += 1;
        this.errorCodigoEliminacion.set(mensajeCodigoIncorrecto(this.intentosCodigo));
      } else {
        this.errorEliminacion.set(mensajeDeError(error));
      }
    } finally {
      this.eliminando.set(false);
    }
  }

  protected elegirTema(preferencia: PreferenciaTema | null): void {
    // El selector no permite dejar el valor vacío (allowEmpty = false), pero se protege.
    if (preferencia) void this.tema.seleccionar(preferencia);
  }

  protected confirmarCierre(): void {
    this.confirmacion.confirm({
      header: '¿Cerrar sesión?',
      message: this.enLinea()
        ? this.conGoogle()
          ? 'Podrás volver a entrar con tu cuenta de Google.'
          : 'Tendrás que ingresar de nuevo con tu correo y tu clave.'
        : 'No tienes conexión: para volver a ingresar necesitarás conexión a internet.',
      icon: 'pi pi-sign-out',
      acceptLabel: 'Cerrar sesión',
      rejectLabel: 'Cancelar',
      rejectButtonProps: { severity: 'secondary', outlined: true },
      accept: () => void this.salir(),
    });
  }

  private async salir(): Promise<void> {
    this.cerrando.set(true);
    try {
      await this.cerrarSesion.ejecutar();
      this.mensajes.add({
        severity: 'info',
        summary: 'Sesión cerrada',
        detail: 'Vuelve pronto.',
        life: 3000,
      });
      await this.router.navigateByUrl('/bienvenida', { replaceUrl: true });
    } finally {
      this.cerrando.set(false);
    }
  }

  /** D-176: deslizar hacia abajo recarga la pantalla. */
  protected readonly recargarPantalla = (): Promise<boolean> => this.refrescar();
}
