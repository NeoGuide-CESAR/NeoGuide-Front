import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { Router } from '@angular/router';
import { rotaDaFonte } from '../../core/normas/rotas-normas';
import { Mensagem } from '../../core/neo/neo.model';

function escaparHtml(texto: string): string {
  return texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatarFormula(conteudo: string): string {
  return conteudo
    .replace(/_\{([^{}]+)\}/g, '<sub>$1</sub>')
    .replace(/_([A-Za-z0-9])/g, '<sub>$1</sub>')
    .replace(/\^\{([^{}]+)\}/g, '<sup>$1</sup>')
    .replace(/\^([A-Za-z0-9])/g, '<sup>$1</sup>');
}

function formatarInline(linhaEscapada: string): string {
  const protegidos: string[] = [];
  const guardar = (html: string) => {
    const idx = protegidos.push(html) - 1;
    return `\u0000TOK${idx}\u0000`;
  };

  const semCodigo = linhaEscapada.replace(/`([^`]+)`/g, (_m, trecho: string) => guardar(`<code>${trecho}</code>`));
  const semFormula = semCodigo.replace(/\$([^\s$](?:[^$\n]*[^\s$])?)\$/g, (match, conteudo: string, offset: number) => {
    if (/^[\d.,\s]+$/.test(conteudo)) return match;
    if (offset > 0 && semCodigo[offset - 1] === 'R' && /^\d/.test(conteudo)) return match;
    return guardar(`<span class="formula">${formatarFormula(conteudo)}</span>`);
  });

  const formatado = semFormula
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>');
  return formatado.replace(/\u0000TOK(\d+)\u0000/g, (_m, idx: string) => protegidos[Number(idx)] ?? '');
}

/** Converte Markdown básico em HTML seguro (escapa HTML antes de aplicar formatação contra XSS). */
export function renderizarMarkdownSeguro(texto: string): string {
  if (!texto) return '';
  const linhas = escaparHtml(texto).replace(/\r\n?/g, '\n').split('\n');
  const blocos: string[] = [];
  let paragrafo: string[] = [];
  let listaTipo: 'ul' | 'ol' | null = null;
  let listaItens: string[] = [];

  const fecharParagrafo = () => {
    if (!paragrafo.length) return;
    blocos.push(`<p>${paragrafo.join('<br>')}</p>`);
    paragrafo = [];
  };
  const fecharLista = () => {
    if (!listaTipo || !listaItens.length) return;
    blocos.push(`<${listaTipo}>${listaItens.map((item) => `<li>${item}</li>`).join('')}</${listaTipo}>`);
    listaTipo = null;
    listaItens = [];
  };

  for (const linha of linhas) {
    const cabecalho = /^\s*#{1,6}\s+(.+)$/.exec(linha);
    const itemUl = /^\s*[-*]\s+(.+)$/.exec(linha);
    const itemOl = /^\s*\d+\.\s+(.+)$/.exec(linha);

    if (/^\s*---+\s*$/.test(linha)) {
      fecharLista();
      fecharParagrafo();
      blocos.push('<hr>');
    } else if (cabecalho) {
      fecharLista();
      fecharParagrafo();
      blocos.push(`<h4>${formatarInline(cabecalho[1])}</h4>`);
    } else if (itemUl) {
      fecharParagrafo();
      if (listaTipo && listaTipo !== 'ul') fecharLista();
      listaTipo = 'ul';
      listaItens.push(formatarInline(itemUl[1]));
    } else if (itemOl) {
      fecharParagrafo();
      if (listaTipo && listaTipo !== 'ol') fecharLista();
      listaTipo = 'ol';
      listaItens.push(formatarInline(itemOl[1]));
    } else if (!linha.trim()) {
      fecharLista();
      fecharParagrafo();
    } else {
      fecharLista();
      paragrafo.push(formatarInline(linha));
    }
  }

  fecharLista();
  fecharParagrafo();
  return blocos.join('');
}

/** Uma mensagem do chat: do usuário, do Neo (com fonte ou aviso de falta de fonte), do sistema ou de erro. */
@Component({
  selector: 'app-neo-mensagem',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @switch (mensagem().autor) {
      @case ('sistema') {
        <p class="sistema">{{ mensagem().texto }}</p>
      }
      @case ('usuario') {
        <div class="linha linha--usuario">
          <p class="bolha bolha--usuario">{{ mensagem().texto }}</p>
        </div>
      }
      @default {
        <div class="linha">
          <span class="avatar ms" aria-hidden="true">bolt</span>
          <div class="bolha" [class.bolha--erro]="mensagem().falhou">
            @if (mensagem().falhou) {
              <p>Não foi possível responder agora. Tente de novo.</p>
              <button type="button" class="acao" (click)="tentar.emit()">TENTAR NOVAMENTE</button>
            } @else {
              <div class="conteudo-md" [innerHTML]="htmlSeguro()"></div>
              @for (fonte of mensagem().fontes ?? []; track fonte.documento + fonte.secao) {
                <button type="button" class="cartao-fonte" (click)="abrirFonte(fonte.documento, fonte.secao)">
                  <span class="cartao-fonte__rotulo">SEÇÃO CONSULTADA</span>
                  <span class="cartao-fonte__ref"><span class="ms" aria-hidden="true">menu_book</span>{{ fonte.documento }} · {{ fonte.secao }}</span>
                </button>
              }
              @if (mensagem().semFonte) {
                <span class="aviso"><span class="ms" aria-hidden="true">info</span>Sem fonte na base de documentos</span>
              }
            }
          </div>
        </div>
      }
    }
  `,
  styles: `
    :host { display: block; }
    p { margin: 0; }
    .conteudo-md :is(p, ul, ol, h4) { margin: 0; }
    .conteudo-md :is(p, ul, ol, h4, hr) + :is(p, ul, ol, h4, hr) { margin-top: 8px; }
    .conteudo-md :is(p, ul, ol, hr) + h4 { margin-top: 12px; }
    .conteudo-md h4 {
      font-size: 14px;
      font-weight: 700;
      line-height: 20px;
      color: var(--ng-verde-profundo);
    }
    .conteudo-md hr {
      border: 0;
      border-top: 1px solid var(--ng-borda);
      margin: 10px 0;
    }
    .conteudo-md :is(ul, ol) { padding-left: 20px; }
    .conteudo-md li + li { margin-top: 4px; }
    .conteudo-md .formula {
      font-family: 'Cambria Math', 'STIX Two Math', Georgia, serif;
      font-style: italic;
    }
    .conteudo-md .formula :is(sub, sup) {
      font-size: 0.75em;
      line-height: 0;
      font-style: normal;
    }
    .conteudo-md code {
      padding: 1px 5px;
      border-radius: 4px;
      background: var(--ng-creme);
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 13px;
    }
    .sistema { text-align: center; font-size: 12px; line-height: 16px; color: var(--ng-texto-3); }

    .linha { display: flex; align-items: flex-end; gap: 8px; }
    .linha--usuario { justify-content: flex-end; }

    .avatar {
      width: 28px; height: 28px; flex-shrink: 0;
      border-radius: 50%;
      display: flex; align-items: center; justify-content: center;
      background: var(--ng-verde);
      color: var(--ng-branco);
      font-size: 16px;
    }

    .bolha {
      max-width: 85%;
      padding: 12px 16px;
      border: 1px solid var(--ng-borda);
      border-radius: 16px 16px 16px 4px;
      background: var(--ng-branco);
      color: var(--ng-texto);
      font-size: 14px;
      line-height: 20px;
    }
    .bolha--usuario {
      max-width: 80%;
      border: 0;
      border-radius: 16px 16px 4px 16px;
      background: var(--ng-verde-profundo);
      color: var(--ng-branco);
    }
    .bolha--erro {
      background: var(--ng-danger-bg);
      border-color: transparent;
      color: var(--ng-danger);
      display: flex; flex-direction: column; align-items: flex-start; gap: 8px;
    }

    .cartao-fonte {
      width: 100%;
      margin-top: 8px;
      padding: 8px 12px;
      display: flex; flex-direction: column; align-items: flex-start; gap: 2px;
      border: 1px solid var(--ng-borda);
      border-radius: var(--ng-raio-card);
      background: var(--ng-creme);
      text-align: left;
      cursor: pointer;
      &:focus-visible { outline: 3px solid var(--ng-link); outline-offset: 2px; }
    }
    .cartao-fonte__rotulo { font-size: 11px; font-weight: 500; text-transform: uppercase; color: var(--ng-texto-3); }
    .cartao-fonte__ref {
      display: inline-flex; align-items: center; gap: 4px;
      font-size: 13px; font-weight: 500; color: var(--ng-verde-escuro);
      .ms { font-size: 16px; }
    }

    .aviso {
      margin-top: 8px;
      align-self: flex-start;
      padding: 2px 10px;
      display: inline-flex; align-items: center; gap: 4px;
      border-radius: var(--ng-raio-pill);
      background: var(--ng-laranja-claro);
      font-size: 12px;
      color: var(--ng-texto);
      .ms { font-size: 16px; color: var(--ng-laranja); }
    }

    .acao {
      min-height: 32px;
      padding: 0 16px;
      border: 1px solid var(--ng-danger);
      border-radius: var(--ng-raio-pill);
      background: transparent;
      color: var(--ng-danger);
      font: 500 13px var(--ng-fonte);
      text-transform: uppercase;
      cursor: pointer;
      &:focus-visible { outline: 3px solid var(--ng-link); outline-offset: 2px; }
    }
  `,
})
export class NeoMensagemComponent {
  private readonly router = inject(Router);

  /** Abre a norma na seção citada (ex.: DIS-NOR-030 · Tabela 10 leva à âncora da tabela). */
  abrirFonte(documento: string, secao: string): void {
    const destino = rotaDaFonte(documento, secao);
    void this.router.navigate(destino.commands, destino.fragment ? { fragment: destino.fragment } : {});
  }

  readonly mensagem = input.required<Mensagem>();
  readonly tentar = output<void>();
  readonly htmlSeguro = computed(() => renderizarMarkdownSeguro(this.mensagem().texto));
}
