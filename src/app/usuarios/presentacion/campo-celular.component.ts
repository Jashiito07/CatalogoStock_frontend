import { ChangeDetectionStrategy, Component, computed, forwardRef, input, signal } from '@angular/core';
import { ControlValueAccessor, FormsModule, NG_VALUE_ACCESSOR } from '@angular/forms';
import { InputGroup } from 'primeng/inputgroup';
import { InputText } from 'primeng/inputtext';
import { Select } from 'primeng/select';

import { PAIS_ECUADOR, PAISES_CELULAR, paisPorIso, separarCelular, unirCelular } from '../dominio/paises-celular';

/**
 * Celular con su país (D-190): el Cliente elige el país en una lista con buscador y escribe solo su
 * número. El formulario recibe el número internacional (`+34612345678`). Si pega o el celular
 * autocompleta un número con `+`, el país se elige solo.
 */
@Component({
  selector: 'app-campo-celular',
  imports: [FormsModule, InputGroup, InputText, Select],
  template: `
    <p-inputgroup>
      <p-select
        style="flex: 0 0 8rem"
        [options]="paises"
        optionValue="iso"
        [filter]="true"
        filterBy="nombre,codigo"
        filterPlaceholder="Busca tu país"
        emptyFilterMessage="No encontramos ese país"
        scrollHeight="16rem"
        appendTo="body"
        ariaLabel="País del celular"
        [ngModel]="iso()"
        [ngModelOptions]="{ standalone: true }"
        (ngModelChange)="elegirPais($event)"
        [disabled]="desactivado()"
        [invalid]="invalid()"
      >
        <ng-template #selectedItem let-pais>
          <span class="elegido"><span aria-hidden="true">{{ pais?.bandera }}</span>+{{ pais?.codigo }}</span>
        </ng-template>
        <ng-template #item let-pais>
          <span class="opcion">
            <span aria-hidden="true">{{ pais.bandera }}</span>
            <span class="opcion__nombre">{{ pais.nombre }}</span>
            <span>+{{ pais.codigo }}</span>
          </span>
        </ng-template>
      </p-select>
      <input
        #campo
        pInputText
        type="tel"
        inputmode="tel"
        autocomplete="tel"
        maxlength="24"
        [id]="idCampo()"
        [placeholder]="ejemplo()"
        [value]="numero()"
        [disabled]="desactivado()"
        [invalid]="invalid()"
        [attr.aria-describedby]="descritoPor()"
        (input)="escribir(campo)"
        (blur)="tocado()"
      />
    </p-inputgroup>
  `,
  styles: `
    :host {
      display: block;
    }
    .elegido {
      display: flex;
      gap: var(--cs-espacio-1);
      align-items: center;
      height: 100%;
    }
    input {
      min-width: 0;
    }
    .opcion {
      display: flex;
      gap: var(--cs-espacio-2);
      width: 100%;
    }
    .opcion__nombre {
      flex: 1;
      white-space: normal;
    }
  `,
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => CampoCelularComponent), multi: true }],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CampoCelularComponent implements ControlValueAccessor {
  readonly idCampo = input.required<string>();
  readonly invalid = input(false);
  readonly descritoPor = input<string | null>(null);

  protected readonly paises = [...PAISES_CELULAR];
  protected readonly iso = signal(PAIS_ECUADOR);
  protected readonly numero = signal('');
  protected readonly desactivado = signal(false);
  protected readonly ejemplo = computed(() => (this.iso() === PAIS_ECUADOR ? '0991234567' : 'Número sin el código'));

  private avisar: (valor: string) => void = () => undefined;
  protected tocado: () => void = () => undefined;

  protected elegirPais(iso: string): void {
    if (!paisPorIso(iso)) return;
    this.iso.set(iso);
    this.avisar(unirCelular(iso, this.numero()));
  }

  protected escribir(campo: HTMLInputElement): void {
    const separado = separarCelular(campo.value);
    if (separado) {
      this.iso.set(separado.iso);
      campo.value = separado.numero;
    }
    this.numero.set(campo.value);
    // Con «+» y sin un código conocido todavía no hay número.
    this.avisar(campo.value.includes('+') ? campo.value : unirCelular(this.iso(), campo.value));
  }

  writeValue(valor: string | null): void {
    const separado = separarCelular(valor ?? '');
    this.iso.set(separado?.iso ?? PAIS_ECUADOR);
    this.numero.set(separado?.numero ?? valor ?? '');
  }

  registerOnChange(avisar: (valor: string) => void): void {
    this.avisar = avisar;
  }

  registerOnTouched(tocado: () => void): void {
    this.tocado = tocado;
  }

  setDisabledState(desactivado: boolean): void {
    this.desactivado.set(desactivado);
  }
}
