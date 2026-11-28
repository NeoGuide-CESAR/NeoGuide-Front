import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { LoginDialogComponent } from './login-dialog.component';
import { PublicHeaderComponent } from './public-header.component';

interface Conteudo { titulo: string; texto: string; }

@Component({
  selector: 'app-login-page',
  standalone: true,
  imports: [LoginDialogComponent, RouterLink, PublicHeaderComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './login.page.html',
  styleUrl: './login.page.scss',
  host: {
    '(document:keydown.escape)': 'aoEscape($event)',
  },
})
export class LoginPage implements AfterViewInit {
  private readonly router = inject(Router);
  private readonly dialog = viewChild.required(LoginDialogComponent);
  private readonly conteudoDialog = viewChild.required<ElementRef<HTMLDialogElement>>('conteudoDialog');
  private readonly chatInput = viewChild.required<ElementRef<HTMLInputElement>>('chatInput');
  private readonly chatBody = viewChild.required<ElementRef<HTMLElement>>('chatBody');
  private readonly chatFab = viewChild.required<ElementRef<HTMLButtonElement>>('chatFab');
  readonly entrar = input<string | undefined>();
  /** Rota a abrir depois do login, vinda de ?returnUrl= (ex.: sessão expirada). */
  readonly returnUrl = input<string>();
  readonly chatAberto = signal(false);
  readonly conteudo = signal<Conteudo>({ titulo: '', texto: '' });
  readonly mensagens = signal([{ autor: 'bot', texto: 'Olá! Sou o Neo. Posso tirar dúvidas sobre a norma DIS-NOR-053. Como posso ajudar?' }]);

  private readonly conteudos: Record<string, Conteudo> = {
    'primeiro-acesso': {
      titulo: 'Primeiro acesso',
      texto: 'Veja como se cadastrar e começar seu primeiro projeto.\n\nClique em Cadastre-se, preencha seus dados profissionais (incluindo CREA ou CFT) e crie sua conta. Depois disso, você entra direto na Área do Projetista. Se já possui acesso, use o botão Login.',
    },
    norma: {
      titulo: 'Conheça a DIS-NOR-053',
      texto: 'A norma técnica DIS-NOR-053 define os critérios da Neoenergia Pernambuco para cálculo de demanda e dimensionamento de entradas de serviço em edificações com múltiplas unidades consumidoras.\n\nAo entrar na Área do Projetista, você tem acesso ao guia interativo da norma, tabelas de fatores de demanda e validações automáticas aplicadas em cada etapa do projeto.',
    },
    'norma-pontos': {
      titulo: 'Principais pontos da norma',
      texto: 'A DIS-NOR-053 orienta o enquadramento de edificações (especialmente acima de 50 kVA), o cálculo das parcelas de demanda (iluminação, tomadas, condicionamento, motores e cargas especiais), a aplicação dos fatores de diversidade e a emissão do memorial técnico padronizado.\n\nTodas as tabelas e critérios oficiais podem ser consultados na seção Documentos após o login.',
    },
    'norma-download': {
      titulo: 'Baixar norma vigente',
      texto: 'Após fazer login na Área do Projetista, acesse o menu Documentos > Norma DIS-NOR-053 para consultar as tabelas técnicas e referências vigentes.\n\nPara obter o PDF integral publicado pela distribuidora, consulte também o portal oficial de normas técnicas da Neoenergia Pernambuco.',
    },
    'passo-a-passo': {
      titulo: 'Passo a passo do cálculo',
      texto: '1. Entre na Área do Projetista e clique em Novo projeto.\n2. Informe os dados da edificação e das unidades consumidoras.\n3. Preencha as cargas e confira as validações normativas em tempo real conforme a DIS-NOR-053.\n4. Revise o resumo do cálculo, gere o memorial técnico e envie o projeto para análise da Neoenergia.',
    },
    contato: {
      titulo: 'Contato',
      texto: 'Em caso de dúvidas sobre a norma DIS-NOR-053, utilize o assistente Neo no canto inferior da tela ou dentro da Área do Projetista.\n\nPara suporte técnico, análise de projetos ou assuntos cadastrais, utilize os canais oficiais de atendimento ao projetista da Neoenergia Pernambuco.',
    },
    faq: {
      titulo: 'Dúvidas frequentes',
      texto: 'Como entrar?\nUse Login na Área do Projetista. Para a equipe Neoenergia, selecione Acesso Neoenergia ou Entrar como analista.\n\nComo tirar dúvidas?\nAbra o chat do Neo no canto inferior da página. Após o login, o assistente responde com foco na DIS-NOR-053 e no seu projeto.\n\nComo criar uma conta?\nClique em Cadastre-se e preencha seus dados profissionais.',
    },
    privacidade: {
      titulo: 'Políticas e Avisos de Privacidade',
      texto: 'Os dados cadastrais e técnicos informados no NeoGuide são tratados exclusivamente para a elaboração do cálculo de demanda, geração do memorial técnico e análise de projetos de entrada de serviço pela Neoenergia Pernambuco, em conformidade com a Lei Geral de Proteção de Dados (LGPD — Lei nº 13.709/2018).',
    },
  };

  ngAfterViewInit(): void {
    if (this.entrar()) queueMicrotask(() => this.abrirLogin());
  }

  abrirLogin(evento?: Event): void {
    evento?.preventDefault();
    this.dialog().abrir();
  }

  limparQuery(): void {
    if (this.entrar()) this.router.navigate([], { queryParams: {}, replaceUrl: true });
  }

  aoEscape(evento: Event): void {
    if (this.conteudoDialog().nativeElement.open) {
      evento.preventDefault();
      this.fecharConteudo();
      return;
    }
    if (this.chatAberto() && !(evento.target as HTMLElement)?.closest('dialog')) this.fecharChat();
  }

  abrirConteudo(id: string, evento: Event): void {
    evento.preventDefault();
    this.conteudo.set(this.conteudos[id]);
    this.conteudoDialog().nativeElement.showModal();
  }

  fecharConteudo(): void { this.conteudoDialog().nativeElement.close(); }

  fecharNoFundo(evento: MouseEvent): void {
    if (evento.target === this.conteudoDialog().nativeElement) this.fecharConteudo();
  }

  abrirChat(evento?: Event): void {
    evento?.preventDefault();
    this.chatAberto.set(true);
    queueMicrotask(() => this.chatInput().nativeElement.focus());
  }

  alternarChat(): void {
    if (this.chatAberto()) this.fecharChat();
    else this.abrirChat();
  }

  fecharChat(): void {
    this.chatAberto.set(false);
    this.chatFab().nativeElement.focus();
  }

  enviarMensagem(evento: Event, campo: HTMLInputElement): void {
    evento.preventDefault();
    const texto = campo.value.trim();
    if (!texto) return;
    this.mensagens.update((mensagens) => [...mensagens,
      { autor: 'me', texto },
      { autor: 'bot', texto: 'Obrigado pela pergunta! Faça login na Área do Projetista para que eu possa responder com base no seu projeto.' },
    ]);
    campo.value = '';
    // Aguarda a atualização da lista antes de rolar até a última mensagem.
    requestAnimationFrame(() => {
      const corpo = this.chatBody().nativeElement;
      corpo.scrollTop = corpo.scrollHeight;
    });
    campo.focus();
  }
}
