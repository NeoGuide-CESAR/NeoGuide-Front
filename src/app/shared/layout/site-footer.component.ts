import { ChangeDetectionStrategy, Component, ElementRef, input, signal, viewChild } from '@angular/core';

const INFO_RODAPE: Record<string, string> = {
  'Contato': 'Para suporte técnico ao NeoGuide ou dúvidas sobre projetos de entrada de serviço, utilize os canais oficiais de atendimento ao projetista da Neoenergia Pernambuco.',
  'Dúvidas frequentes': 'Consulte a seção Documentos no menu superior para acessar a DIS-NOR-053 e a DIS-NOR-030, ou utilize o assistente Neo para tirar dúvidas normativas durante o preenchimento.',
  'Políticas e Avisos de Privacidade': 'Os dados cadastrais e técnicos informados no NeoGuide são utilizados exclusivamente para cálculo de demanda e gestão dos seus projetos elétricos, conforme a LGPD.',
};

@Component({
  selector: 'app-site-footer',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <footer class="rodape">
      <ul class="ng-container rodape__lista">
        @for (item of links(); track item) {
          <li><button type="button" class="rodape__btn" (click)="abrirInfo(item)">{{ item }}</button></li>
        }
      </ul>
    </footer>

    <dialog
      #dialogoInfo
      class="rodape__dialogo"
      aria-labelledby="titulo-info-rodape"
      (close)="itemAberto.set(null)"
      (click)="cliqueNoFundo($event)"
    >
      <div class="rodape__dialogo-corpo">
        <h2 id="titulo-info-rodape">{{ itemAberto() }}</h2>
        <p>{{ textoInfo() }}</p>
        <div class="rodape__dialogo-acoes">
          <button type="button" class="rodape__fechar" (click)="fecharInfo()">Fechar</button>
        </div>
      </div>
    </dialog>
  `,
  styles: `
    :host { display: block; margin-top: auto; }
    .rodape { background: var(--ng-verde-escuro); }
    .rodape__lista {
      list-style: none;
      margin: 0 auto;
      min-height: 45px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      column-gap: 40px;
      row-gap: 4px;
      padding-block: 10px;
    }
    .rodape__btn {
      padding: 0;
      border: 0;
      background: transparent;
      color: var(--ng-branco);
      font: 500 16px var(--ng-fonte);
      cursor: pointer;
    }
    .rodape__btn:hover { color: var(--ng-branco); text-decoration: underline; }
    .rodape__btn:focus-visible { outline: 2px solid var(--ng-branco); outline-offset: 2px; border-radius: 2px; }
    .rodape__dialogo {
      padding: 0;
      border: 1px solid var(--ng-borda);
      border-radius: 8px;
      max-width: 480px;
      width: calc(100% - 32px);
      box-shadow: 0 12px 32px rgba(0, 16, 11, 0.2);
    }
    .rodape__dialogo::backdrop { background: rgba(0, 16, 11, 0.45); }
    .rodape__dialogo-corpo { padding: 24px; display: flex; flex-direction: column; gap: 12px; }
    .rodape__dialogo-corpo h2 { margin: 0; font-size: 20px; color: var(--ng-verde-profundo); }
    .rodape__dialogo-corpo p { margin: 0; font-size: 15px; line-height: 1.5; color: var(--ng-texto-2); }
    .rodape__dialogo-acoes { display: flex; justify-content: flex-end; margin-top: 8px; }
    .rodape__fechar {
      min-height: 40px;
      padding: 0 16px;
      border: 1px solid var(--ng-verde-escuro);
      border-radius: 4px;
      background: var(--ng-verde-escuro);
      color: var(--ng-branco);
      font: 500 14px var(--ng-fonte);
      cursor: pointer;
    }
    .rodape__fechar:hover { background: var(--ng-verde-profundo); }
  `,
})
export class SiteFooterComponent {
  readonly links = input<string[]>(['Contato', 'Dúvidas frequentes', 'Políticas e Avisos de Privacidade']);
  readonly itemAberto = signal<string | null>(null);
  private readonly dialogoInfo = viewChild<ElementRef<HTMLDialogElement>>('dialogoInfo');

  textoInfo(): string {
    const item = this.itemAberto();
    return item ? (INFO_RODAPE[item] ?? 'Informação disponível nos canais oficiais da Neoenergia Pernambuco.') : '';
  }

  abrirInfo(item: string): void {
    this.itemAberto.set(item);
    const el = this.dialogoInfo()?.nativeElement;
    if (!el) return;
    if (typeof el.showModal === 'function' && !el.open) el.showModal();
    else el.setAttribute('open', '');
  }

  fecharInfo(): void {
    const el = this.dialogoInfo()?.nativeElement;
    if (el && typeof el.close === 'function' && el.open) el.close();
    else el?.removeAttribute('open');
    this.itemAberto.set(null);
  }

  cliqueNoFundo(evento: MouseEvent): void {
    if (evento.target === this.dialogoInfo()?.nativeElement) this.fecharInfo();
  }
}
