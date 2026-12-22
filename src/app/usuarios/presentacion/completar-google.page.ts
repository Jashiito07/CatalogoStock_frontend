import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { IonContent } from '@ionic/angular';
import { MessageService } from 'primeng/api';
import { ButtonDirective } from 'primeng/button';
import { Card } from 'primeng/card';
import { Checkbox } from 'primeng/checkbox';
import { InputMask } from 'primeng/inputmask';
import { InputText } from 'primeng/inputtext';
import { Message } from 'primeng/message';

import { URLS_POLITICAS } from '../../compartido/compartido.providers';
import { CODIGOS_ERROR, ErrorApi } from '../../compartido/dominio/error-api';
import { LogoComponent } from '../../compartido/presentacion/logo/logo.component';
import { ConsultarAvisoPrivacidad } from '../aplicacion/casos-uso/consultar-aviso-privacidad.caso-uso';
import { IngresarConGoogle } from '../aplicacion/casos-uso/ingresar-con-google.caso-uso';
import { ErrorDatosFormulario } from '../dominio/errores';
import { mensajeDeError } from '../dominio/mensajes-error';
import { primerNombre } from '../dominio/sesion';
import {
  desdeFechaEscrita,
  esNombreValido,
  esTelefonoValido,
  MENSAJES_VALIDACION,
  problemaFechaNacimiento,
} from '../dominio/validaciones-usuario';
import { RegistroGoogleEnCurso } from './registro-google-en-curso';
import { CampoCelularComponent } from './campo-celular.component';
import {
  casillaMarcada,
  marcarErrorServidor,
  mensajeDeControl,
  reglaDominio,
} from './validadores-formulario';

type CampoCompletar = 'nombre' | 'telefono' | 'fechaNacimiento' | 'declaraMayorEdad' | 'aceptaPrivacidad';

/**
 * D-83: completar la cuenta nueva creada con Google. El nombre y el correo vienen de
 * Google (el correo ya está verificado); faltan el celular (D-14), la fecha de nacimiento
 * de un mayor de 18 años (D-72), la declaración de mayoría de edad (D-85) y el aviso de
 * privacidad (RNF-16). Valida igual que la API.
 */
@Component({
  selector: 'app-completar-google',
  imports: [
    CampoCelularComponent,
    IonContent,
    LogoComponent,
    ReactiveFormsModule,
    RouterLink,
    Card,
    ButtonDirective,
    InputText,
    InputMask,
    Checkbox,
    Message,
  ],
  templateUrl: './completar-google.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CompletarGooglePage implements OnInit {
  private readonly ingresar = inject(IngresarConGoogle);
  private readonly consultarAviso = inject(ConsultarAvisoPrivacidad);
  private readonly enCurso = inject(RegistroGoogleEnCurso);
  private readonly router = inject(Router);
  private readonly mensajes = inject(MessageService);
  private readonly cdr = inject(ChangeDetectorRef);
  protected readonly urlsPoliticas = inject(URLS_POLITICAS);

  protected readonly pendiente = this.enCurso.pendiente;
  protected readonly versionAviso = signal<string | null>(null);
  protected readonly errorAviso = signal<string | null>(null);
  protected readonly enviando = signal(false);
  protected readonly enviado = signal(false);
  protected readonly errorGeneral = signal<string | null>(null);

  protected readonly formulario = inject(FormBuilder).nonNullable.group({
    nombre: [this.pendiente()?.nombre ?? '', [reglaDominio(esNombreValido, MENSAJES_VALIDACION.nombre)]],
    telefono: ['', [reglaDominio(esTelefonoValido, MENSAJES_VALIDACION.telefono)]],
    fechaNacimiento: [
      '',
      [
        reglaDominio(
          (texto) => problemaFechaNacimiento(desdeFechaEscrita(texto), new Date()) === null,
          MENSAJES_VALIDACION.fechaNacimiento,
        ),
      ],
    ],
    declaraMayorEdad: [false, [casillaMarcada(MENSAJES_VALIDACION.declaraMayorEdad)]],
    aceptaPrivacidad: [false, [casillaMarcada(MENSAJES_VALIDACION.aceptaPrivacidad)]],
  });

  ngOnInit(): void {
    if (this.pendiente() === null) {
      void this.router.navigateByUrl('/ingreso', { replaceUrl: true });
      return;
    }
    void this.cargarAviso();
  }

  protected refrescarVista(): void {
    this.cdr.markForCheck();
  }

  protected errorDe(campo: CampoCompletar): string | null {
    const control = this.formulario.controls[campo];
    if (campo === 'fechaNacimiento' && (control.touched || this.enviado())) {
      // El mensaje exacto (vacía, inválida o menor de edad) sale del dominio.
      const texto = typeof control.value === 'string' ? control.value : '';
      const problema = problemaFechaNacimiento(desdeFechaEscrita(texto), new Date());
      if (problema !== null) return problema;
    }
    return control.touched || this.enviado() ? mensajeDeControl(control) : null;
  }

  protected async cargarAviso(): Promise<void> {
    this.errorAviso.set(null);
    try {
      this.versionAviso.set((await this.consultarAviso.ejecutar()).aviso.version);
    } catch (error) {
      this.errorAviso.set(mensajeDeError(error, 'aviso'));
    }
  }

  protected async completar(): Promise<void> {
    const pendiente = this.pendiente();
    const version = this.versionAviso();
    this.enviado.set(true);
    this.errorGeneral.set(null);
    this.formulario.markAllAsTouched();
    if (pendiente === null || this.formulario.invalid || this.enviando()) return;
    if (version === null) {
      this.errorGeneral.set(this.errorAviso() ?? mensajeDeError(null, 'aviso'));
      return;
    }
    this.enviando.set(true);
    try {
      const datos = this.formulario.getRawValue();
      const sesion = await this.ingresar.completar(
        pendiente,
        { ...datos, fechaNacimiento: desdeFechaEscrita(datos.fechaNacimiento) },
        version,
      );
      this.enCurso.pendiente.set(null);
      this.mensajes.add({
        severity: 'success',
        summary: '¡Cuenta creada!',
        detail: `Hola, ${primerNombre(sesion.usuario)}. Ya iniciaste sesión con Google.`,
        life: 3000,
      });
      await this.router.navigateByUrl('/inicio', { replaceUrl: true });
    } catch (error) {
      this.mostrarError(error);
    } finally {
      this.enviando.set(false);
    }
  }

  private mostrarError(error: unknown): void {
    if (error instanceof ErrorDatosFormulario) {
      for (const [campo, mensaje] of Object.entries(error.errores)) {
        marcarErrorServidor(this.formulario, campo, mensaje);
      }
      return;
    }
    if (error instanceof ErrorApi && error.codigo === CODIGOS_ERROR.datosInvalidos) {
      let marcados = false;
      for (const campo of error.erroresDeCampo) {
        marcados =
          marcarErrorServidor(this.formulario, campo.campo, campo.errores[0] ?? '') || marcados;
      }
      if (marcados) return;
    }
    if (error instanceof ErrorApi && error.codigo === CODIGOS_ERROR.tokenGoogleInvalido) {
      // El comprobante de Google venció (dura una hora): hay que volver a empezar.
      this.enCurso.pendiente.set(null);
    }
    this.errorGeneral.set(mensajeDeError(error, 'google'));
  }
}
