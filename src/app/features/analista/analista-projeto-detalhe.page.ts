import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { AnalistaProjetoDetalhe, AnalistaService, DecisaoAnalista, rotuloTempoNaFila } from '../../core/analista/analista.service';
import { AuthService } from '../../core/auth/auth.service';
import { lerProblema } from '../../core/calculo/calculo.api';
import { dataHora, decimal, kva, soData } from '../../core/calculo/formatos';
import {
  LinhaValor, SecaoAreaComum, aplicaResidencial, gruposResidenciais, linhasEspeciais, secoesAreaComum, smartStudio,
} from '../../core/calculo/resumo-etapas';
import { mascaraCep } from '../../core/projetos/dados-projeto';
import { mensagemDeErro, paraDadosProjeto } from '../../core/projetos/projetos.api';
import { ChaveStatus, chaveDoStatus } from '../../core/projetos/regras-status';
import { SnackbarService } from '../../core/ui/snackbar.service';
import { AlertBannerComponent } from '../../shared/calculo/alert-banner.component';
import { KeyValueListComponent } from '../../shared/calculo/key-value-list.component';
import { SkeletonComponent } from '../../shared/calculo/skeleton.component';
import { StatusBadgeComponent, TipoSelo } from '../../shared/calculo/status-badge.component';
import { SiteFooterComponent } from '../../shared/layout/site-footer.component';
import { LinkNav, SiteHeaderComponent } from '../../shared/layout/site-header.component';
import { SnackbarComponent } from '../../shared/ui/snackbar.component';

const ROTULO_SELO: Record<string, string> = {
  CONFORME: 'Conforme',
  COM_ALERTAS: 'Com alertas normativos',
  ATENDIMENTO_MT: 'Atendimento em média tensão',
};

/** Detalhamento e parecer técnico de um projeto para o perfil ROLE_ANALISTA. */
@Component({
  selector: 'app-analista-projeto-detalhe-page',
  standalone: true,
  imports: [
    FormsModule,
    RouterLink,
    SiteHeaderComponent,
    SiteFooterComponent,
    KeyValueListComponent,
    AlertBannerComponent,
    StatusBadgeComponent,
    SkeletonComponent,
    SnackbarComponent,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './analista-projeto-detalhe.page.html',
  styleUrl: './analista-projeto-detalhe.page.scss',
})
export class AnalistaProjetoDetalhePage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly analistaService = inject(AnalistaService);
  private readonly snackbar = inject(SnackbarService);
  private readonly router = inject(Router);

  readonly id = input.required<string>();
  readonly usuario = this.auth.usuario;
  readonly links: LinkNav[] = [
    { rotulo: 'Fila de análise', rota: '/analista' },
    { rotulo: 'Normas', rota: '/normas' },
  ];

  readonly estado = signal<'carregando' | 'ok' | 'erro' | 'nao-encontrado'>('carregando');
  readonly detalhe = signal<AnalistaProjetoDetalhe | null>(null);
  readonly gerandoPdf = signal(false);
  readonly decisaoPendente = signal<DecisaoAnalista | null>(null);
  readonly observacao = signal('');
  readonly decidindo = signal(false);
  readonly erroDecisao = signal<string | null>(null);

  readonly projeto = computed(() => this.detalhe()?.projeto ?? null);
  readonly calculo = computed(() => this.detalhe()?.calculo ?? null);
  readonly etapas = computed(() => this.detalhe()?.etapas ?? null);
  readonly dados = computed(() => (this.projeto() ? paraDadosProjeto(this.projeto()!) : null));
  readonly chaveStatus = computed<ChaveStatus>(() => chaveDoStatus(this.projeto()?.status));
  readonly seloStatus = computed<TipoSelo>(() => this.chaveStatus());
  readonly podeDecidir = computed(() => {
    const status = this.projeto()?.status;
    return !!status && status !== 'APROVADO' && status !== 'REPROVADO';
  });
  readonly tempoNaFila = computed(() => rotuloTempoNaFila(this.detalhe()?.diasNaFila ?? 0));
  readonly enviadoEm = computed(() => soData(this.projeto()?.dataSubmissao));
  readonly atualizadoEm = computed(() => soData(this.projeto()?.updatedAt));

  readonly mt = computed(() => this.calculo()?.enquadramento.atendimentoMT ?? false);
  readonly desatualizado = computed(() => this.calculo()?.situacaoCalculo === 'DESATUALIZADO');
  readonly memorialHabilitado = computed(
    () => !!this.calculo() && !this.mt() && !this.desatualizado() && !this.gerandoPdf(),
  );
  readonly motivoMemorialIndisponivel = computed(() => {
    if (!this.calculo()) return 'O projetista ainda não executou o cálculo de demanda.';
    if (this.mt()) return 'Projeto em média tensão: o memorial de baixa tensão não se aplica.';
    if (this.desatualizado()) return 'Os dados foram alterados após o último cálculo.';
    return '';
  });

  readonly seloConformidadeTexto = computed(() => {
    const selo = this.calculo()?.seloConformidade;
    return selo ? (ROTULO_SELO[selo] ?? selo) : '—';
  });

  readonly linhasProjeto = computed<LinhaValor[]>(() => {
    const p = this.projeto();
    const d = this.dados();
    const det = this.detalhe();
    if (!p || !d || !det) return [];
    const localidade = d.municipio && d.uf ? `${d.municipio} / ${d.uf}` : d.municipio || d.uf || '—';
    const logradouro = [d.endereco, d.bairro].filter(Boolean).join(' · ');
    const linhas: LinhaValor[] = [
      { rotulo: 'Protocolo', valor: p.protocolo || '—' },
      { rotulo: 'Empreendimento', valor: d.nome || '—' },
      { rotulo: 'Município / UF', valor: localidade },
      { rotulo: 'Endereço', valor: logradouro || '—' },
      { rotulo: 'CEP', valor: d.cep ? mascaraCep(d.cep) : '—' },
      { rotulo: 'Tipo de edificação', valor: d.tipoEdificacao || '—' },
    ];
    if (p.tipoEnquadramento && p.tipoEdificacao && p.tipoEnquadramento !== p.tipoEdificacao) {
      linhas.push({ rotulo: 'Enquadramento', valor: 'Edificação mista — possui espaços comerciais' });
    }
    linhas.push(
      { rotulo: 'Tensão de fornecimento', valor: p.tensaoFornecimento === '380_220V' ? '380 / 220 V (BT)' : (p.tensaoFornecimento || '—') },
      { rotulo: 'Responsável técnico', valor: p.responsavel || 'Não informado' },
      { rotulo: 'CREA / Registro', valor: p.crea || 'Não informado' },
      { rotulo: 'E-mail do projetista', valor: det.emailProjetista || 'Não informado' },
      { rotulo: 'Carregamento de VE', valor: d.temVe ? 'Sim' : 'Não' },
      { rotulo: 'Bomba de incêndio', valor: d.temBomba ? 'Sim' : 'Não' },
    );
    return linhas;
  });

  readonly parcelas = computed<LinhaValor[]>(() => {
    const r = this.calculo()?.resumoDemandas;
    if (!r) return [];
    return [
      { rotulo: 'Residencial (Drf)', valor: kva(r.drf) },
      { rotulo: 'Área comum e serviços (Ds)', valor: kva(r.ds) },
      { rotulo: 'Comercial (Dc)', valor: kva(r.dc) },
      { rotulo: 'Veículos elétricos (Dve)', valor: kva(r.dve) },
      { rotulo: 'Bomba de incêndio (Dmbi)', valor: kva(r.dmbi) },
    ];
  });

  readonly linhasEntrada = computed<LinhaValor[]>(() => {
    const e = this.calculo()?.dimensionamentoEntrada;
    const b = this.calculo()?.barramentoQdg;
    if (!e && !b) return [];
    const linhas: LinhaValor[] = [];
    if (e) {
      linhas.push(
        { rotulo: 'Disjuntor geral', valor: `${e.disjuntorGeralA} A` },
        { rotulo: 'Cabos de fase', valor: `${e.circuitos} ${e.circuitos === 1 ? 'circuito' : 'circuitos'} · ${e.caboFaseMm2}` },
        { rotulo: 'Cabo de neutro', valor: e.caboNeutroMm2 },
        { rotulo: 'Eletroduto', valor: e.eletrodutoEntrada },
        { rotulo: 'Corrente de projeto', valor: e.correnteProjetoA == null ? '—' : `Ip = ${decimal(e.correnteProjetoA)} A` },
      );
    }
    if (b) {
      linhas.push({ rotulo: 'Barramento do QDG', valor: `${b.secao} · ${b.capacidadeA} A` });
    }
    return linhas;
  });

  readonly aplicaResidencial = computed(() => !!this.dados() && aplicaResidencial(this.dados()!));
  readonly grupos = computed(() => gruposResidenciais(this.etapas()));
  readonly smartStudio = computed(() => smartStudio(this.etapas()));
  readonly secoesAreaComum = computed<SecaoAreaComum[]>(() => secoesAreaComum(this.etapas()));
  readonly espacosComerciais = computed(() =>
    (this.projeto()?.espacosComerciais ?? []).map((e) => ({
      rotulo: e.rotulo || 'Finalidade não informada',
      area: e.areaM2 == null ? 'área não informada' : `${decimal(e.areaM2, 0)} m²`,
      carga: e.cargaInstaladaKw == null ? null : `${decimal(e.cargaInstaladaKw)} kW`,
    })),
  );
  readonly linhasEspeciais = computed(() => (this.dados() ? linhasEspeciais(this.dados()!, this.etapas()) : []));

  readonly kva = kva;
  readonly decimal = decimal;
  readonly dataHora = dataHora;

  ngOnInit(): void {
    this.carregar();
  }

  carregar(): void {
    this.estado.set('carregando');
    this.decisaoPendente.set(null);
    this.erroDecisao.set(null);
    this.analistaService.detalhar(this.id()).subscribe({
      next: (dados) => {
        this.detalhe.set(dados);
        this.estado.set('ok');
      },
      error: (erro: unknown) => {
        const status = (erro as { status?: number })?.status;
        this.estado.set(status === 404 || status === 403 ? 'nao-encontrado' : 'erro');
      },
    });
  }

  iniciarDecisao(decisao: DecisaoAnalista): void {
    this.erroDecisao.set(null);
    this.decisaoPendente.set(decisao);
  }

  cancelarDecisao(): void {
    this.decisaoPendente.set(null);
    this.erroDecisao.set(null);
  }

  confirmarDecisao(): void {
    const decisao = this.decisaoPendente();
    if (!decisao || this.decidindo()) return;
    this.decidindo.set(true);
    this.erroDecisao.set(null);

    this.analistaService.decidir(this.id(), decisao, this.observacao()).subscribe({
      next: (atualizado) => {
        this.decidindo.set(false);
        this.decisaoPendente.set(null);
        this.observacao.set('');
        this.detalhe.update((atual) =>
          atual
            ? {
                ...atual,
                projeto: {
                  ...atual.projeto,
                  status: atualizado.status,
                  statusDescricao: atualizado.statusDescricao,
                  updatedAt: atualizado.updatedAt ?? atual.projeto.updatedAt,
                },
              }
            : null,
        );
        this.snackbar.mostrar(
          decisao === 'APROVADO' ? 'Projeto aprovado com sucesso.' : 'Projeto reprovado com sucesso.',
        );
      },
      error: (erro: unknown) => {
        this.decidindo.set(false);
        this.erroDecisao.set(mensagemDeErro(erro, 'Não foi possível registrar a decisão. Tente novamente.'));
      },
    });
  }

  baixarMemorial(): void {
    if (!this.memorialHabilitado()) return;
    this.gerandoPdf.set(true);
    this.analistaService.memorialPdf(this.id()).subscribe({
      next: (blob) => {
        this.gerandoPdf.set(false);
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `memorial-${this.projeto()?.protocolo ?? this.id()}.pdf`;
        link.click();
        URL.revokeObjectURL(url);
        this.snackbar.mostrar('Memorial em PDF baixado.');
      },
      error: (erro: unknown) => {
        this.gerandoPdf.set(false);
        const problema = lerProblema(erro);
        this.snackbar.mostrar(problema.detalhe || 'Não foi possível baixar o memorial PDF.');
      },
    });
  }

  sair(): void {
    this.auth.sair();
    void this.router.navigateByUrl('/login/neoenergia');
  }
}
