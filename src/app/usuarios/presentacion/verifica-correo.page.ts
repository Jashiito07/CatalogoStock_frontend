import { ChangeDetectionStrategy, Component, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { IonContent } from '@ionic/angular';
import { MessageService } from 'primeng/api';
import { ButtonDirective } from 'primeng/button';
import { Message } from 'primeng/message';

import { CONECTIVIDAD } from '../../compartido/compartido.providers';
import { LogoComponent } from '../../compartido/presentacion/logo/logo.component';
import { CerrarSesion } from '../aplicacion/casos-uso/cerrar-sesion.caso-uso';
import { GestorSesion } from '../aplicacion/gestor-sesion';
import { VerificarCorreoComponent } from './verificar-correo.component';

/**
 * D-84: «Verifica tu correo». Después de crear la cuenta con correo y clave (o al ingresar
 * con una cuenta sin verificar), el Cliente no puede usar el catálogo hasta escribir el
 * código que le llega al correo (D-50). Al verificarlo, sigue al Inicio.
 */
@Component({
  selector: 'app-verifica-correo',
  imports: [IonContent, ButtonDirective, Message, LogoComponent, VerificarCorreoComponent],
  templateUrl: './verifica-correo.page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VerificaCorreoPage implements OnInit {
  private readonly gestor = inject(GestorSesion);
  private readonly conectividad = inject(CONECTIVIDAD);
  private readonly cerrarSesion = inject(CerrarSesion);
  private readonly router = inject(Router);
  private readonly mensajes = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly correo = signal(this.gestor.actual()?.usuario.correo ?? '');
  protected readonly enLinea = signal(true);
  protected readonly cerrando = signal(false);

  ngOnInit(): void {
    void this.conectividad.estaConectado().then((conectado) => this.enLinea.set(conectado));
    void this.conectividad
      .alCambiar((conectado) => this.enLinea.set(conectado))
      .then((dejarDeOir) => this.destroyRef.onDestroy(dejarDeOir));
  }

  protected async alVerificar(): Promise<void> {
    await this.router.navigateByUrl('/inicio', { replaceUrl: true });
  }

  protected async salir(): Promise<void> {
    if (this.cerrando()) return;
    this.cerrando.set(true);
    try {
      await this.cerrarSesion.ejecutar();
      this.mensajes.add({ severity: 'info', summary: 'Sesión cerrada', detail: 'Vuelve pronto.', life: 3000 });
      await this.router.navigateByUrl('/bienvenida', { replaceUrl: true });
    } finally {
      this.cerrando.set(false);
    }
  }
}
