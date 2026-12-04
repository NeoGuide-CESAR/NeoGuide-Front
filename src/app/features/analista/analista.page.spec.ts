import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';

import { AnalistaProjetoDetalhePage } from './analista-projeto-detalhe.page';
import { AnalistaPage } from './analista.page';

describe('Área do Analista (FEAT-R5-02)', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    sessionStorage.clear();
    sessionStorage.setItem(
      'neoguide.sessao',
      JSON.stringify({ id: '1', nome: 'Administrador', email: 'admin@neoguide.com', perfil: 'analista' }),
    );
    sessionStorage.setItem('neoguide.token', 'jwt-analista');

    await TestBed.configureTestingModule({
      imports: [AnalistaPage, AnalistaProjetoDetalhePage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    sessionStorage.clear();
  });

  it('lista projetos pendentes da concessão com dias na fila e destaque âmbar >= 5 dias', () => {
    const fixture: ComponentFixture<AnalistaPage> = TestBed.createComponent(AnalistaPage);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.carregamento')).not.toBeNull();

    const req = http.expectOne((r) => r.url.endsWith('/analista/projects') && !r.params.has('status'));
    req.flush([
      {
        id: 10,
        protocolo: 'PRJ-2026-000104',
        titulo: 'Residencial Serra Verde',
        municipio: 'Pedras de Fogo',
        uf: 'PB',
        tipoEdificacao: 'RESIDENCIAL_MULTIFAMILIAR',
        tipoEdificacaoDescricao: 'Residencial multifamiliar',
        tensaoFornecimento: '380_220V',
        responsavel: 'Eng. Rafael Torres',
        crea: 'CREA 223344',
        emailProjetista: 'rafael@teste.com',
        status: 'EM_ANALISE',
        statusDescricao: 'Em análise',
        dataSubmissao: '2026-11-28T10:00:00',
        updatedAt: null,
        diasNaFila: 6,
        demandaTotalKva: 142.5,
        seloConformidade: 'CONFORME',
      },
      {
        id: 11,
        protocolo: 'PRJ-2026-000106',
        titulo: 'Residencial Novo',
        municipio: 'Recife',
        uf: 'PE',
        tipoEdificacao: 'COMERCIAL',
        tipoEdificacaoDescricao: 'Comercial',
        tensaoFornecimento: '380_220V',
        responsavel: 'Eng. Maria Silva',
        crea: null,
        emailProjetista: 'maria@teste.com',
        status: 'RASCUNHO',
        statusDescricao: 'Rascunho',
        dataSubmissao: '2026-12-04T09:00:00',
        updatedAt: null,
        diasNaFila: 0,
        demandaTotalKva: null,
        seloConformidade: null,
      },
    ]);
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('.contagem')?.textContent).toContain('2 projetos pendentes na fila');
    expect(root.querySelector('thead th.col-acao')?.textContent?.trim()).toBe('Ação');

    const linhas = root.querySelectorAll('tbody tr');
    expect(linhas.length).toBe(2);
    expect(linhas[0].textContent).toContain('PRJ-2026-000104');
    expect(linhas[0].textContent).toContain('Pedras de Fogo / PB');
    expect(linhas[0].textContent).toContain('6 dias na fila');
    expect(linhas[0].querySelector('.selo-fila--atencao')).not.toBeNull();
    expect(linhas[0].querySelector('a')?.getAttribute('href')).toBe('/analista/projetos/10');

    expect(linhas[1].textContent).toContain('Rascunho');
    expect(linhas[1].textContent).toContain('Hoje');
    expect(linhas[1].querySelector('.selo-fila--atencao')).toBeNull();
    fixture.destroy();
  });

  it('exibe erro e permite tentar novamente ao falhar carregamento da fila', () => {
    const fixture = TestBed.createComponent(AnalistaPage);
    fixture.detectChanges();

    const req1 = http.expectOne((r) => r.url.endsWith('/analista/projects'));
    req1.flush({ message: 'Falha' }, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('.estado-vazio')?.textContent).toContain('Não foi possível carregar a fila');
    const btnRetry = root.querySelector<HTMLButtonElement>('.estado-vazio button')!;
    btnRetry.click();
    fixture.detectChanges();

    const req2 = http.expectOne((r) => r.url.endsWith('/analista/projects'));
    req2.flush([]);
    fixture.detectChanges();

    expect(root.querySelector('.estado-vazio')?.textContent).toContain('Fila de análise em dia');
    fixture.destroy();
  });

  it('renderiza detalhe do projeto, baixa memorial e aprova projeto atualizando status', () => {
    const fixture = TestBed.createComponent(AnalistaProjetoDetalhePage);
    fixture.componentRef.setInput('id', '10');
    fixture.detectChanges();

    const reqDetalhe = http.expectOne((r) => r.url.endsWith('/analista/projects/10'));
    reqDetalhe.flush({
      projeto: {
        id: 10,
        protocolo: 'NEO-2026-000104',
        nome: 'Residencial Boa Vista',
        status: 'EM_ANALISE',
        statusDescricao: 'Em análise',
        tipoEdificacao: 'RESIDENCIAL_MULTIFAMILIAR',
        tipoEdificacaoDescricao: 'Residencial multifamiliar',
        uf: 'PE',
        municipio: 'Recife',
        endereco: 'Rua do Exemplo, 120',
        bairro: 'Boa Vista',
        cep: '50050000',
        tensaoFornecimento: '380_220V',
        responsavel: 'Eng. Maria Silva',
        crea: 'CREA-PE 12345',
        possuiComercial: false,
        possuiVe: false,
        possuiIncendio: false,
        dataSubmissao: '2026-11-30T10:00:00',
        updatedAt: '2026-11-30T10:00:00',
        espacosComerciais: [],
      },
      emailProjetista: 'maria@neoguide.com',
      diasNaFila: 4,
      calculo: {
        projectId: 10,
        protocolo: 'NEO-2026-000104',
        status: 'CONCLUIDO',
        situacaoCalculo: 'CALCULADO',
        calculadoEm: '2026-11-30T09:50:00',
        resumoDemandas: { drf: 80.5, ds: 12.0, dc: 0, dve: 0, dmbi: 0, ded: 92.5, dqdg: 92.5 },
        enquadramento: {
          tipoFornecimento: 'BT_380_220V',
          limiteKva: 300,
          atendimentoMT: false,
          tipoEdificacao: 'RESIDENCIAL_MULTIFAMILIAR',
          tipoEnquadramento: 'RESIDENCIAL_MULTIFAMILIAR',
          motivoEnquadramento: null,
        },
        dimensionamentoEntrada: {
          disjuntorGeralA: 150,
          circuitos: 1,
          caboFaseMm2: '3 x 70 mm²',
          caboNeutroMm2: '1 x 35 mm²',
          eletrodutoEntrada: '2 1/2"',
          tabelaReferencia: 'Tabela 2',
          correnteProjetoA: 140.5,
        },
        barramentoQdg: { secao: '25 x 5 mm', capacidadeA: 250, tabelaReferencia: 'Tabela 3' },
        alertas: [],
        seloConformidade: 'CONFORME',
      },
      etapas: {
        residencial: { tipologias: [{ areaUtilM2: 65, quantidadeUnidades: 16, smartStudio: false }] },
        areaComum: { cargas: [] },
        cargasEspeciais: null,
      },
    });
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('h1')?.textContent).toContain('Residencial Boa Vista');
    expect(root.querySelector('.metadados')?.textContent).toContain('Na fila há 4 dias');
    expect(root.querySelector('.resumo-principal__valor')?.textContent).toContain('92,5 kVA');

    const botoes = Array.from(root.querySelectorAll<HTMLButtonElement>('button'));
    const btnAprovar = botoes.find((b) => b.textContent?.includes('Aprovar projeto'))!;
    btnAprovar.click();
    fixture.detectChanges();

    const btnConfirmar = Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent?.includes('Confirmar aprovação'),
    )!;
    btnConfirmar.click();
    fixture.detectChanges();

    const reqDecisao = http.expectOne((r) => r.url.endsWith('/analista/projects/10/decisao') && r.method === 'PATCH');
    expect(reqDecisao.request.body).toEqual({ decisao: 'APROVADO' });
    reqDecisao.flush({
      id: 10,
      protocolo: 'NEO-2026-000104',
      titulo: 'Residencial Boa Vista',
      status: 'APROVADO',
      statusDescricao: 'Aprovado',
      updatedAt: '2026-12-04T20:00:00',
    });
    fixture.detectChanges();

    expect(root.querySelector('app-status-badge')?.textContent).toContain('Aprovado');
    expect(root.querySelector('.painel-decisao')).toBeNull();
    fixture.destroy();
  });

  it('habilita botões de decisão para projeto pendente em RASCUNHO', () => {
    const fixture = TestBed.createComponent(AnalistaProjetoDetalhePage);
    fixture.componentRef.setInput('id', '22');
    fixture.detectChanges();

    const reqDetalhe = http.expectOne((r) => r.url.endsWith('/analista/projects/22'));
    reqDetalhe.flush({
      projeto: {
        id: 22,
        protocolo: 'PRJ-2026-000220',
        nome: 'Edifício Caruaru',
        status: 'RASCUNHO',
        statusDescricao: 'Rascunho',
        tipoEdificacao: 'RESIDENCIAL_MULTIFAMILIAR',
        tipoEdificacaoDescricao: 'Residencial multifamiliar',
        uf: 'PE',
        municipio: 'Caruaru',
        endereco: 'Av. Agamenon, 50',
        bairro: 'Centro',
        cep: '55000000',
        tensaoFornecimento: '380_220V',
        responsavel: 'Eng. João Souza',
        crea: 'CREA-PE 99999',
        possuiComercial: false,
        possuiVe: false,
        possuiIncendio: false,
        dataSubmissao: null,
        updatedAt: '2026-12-04T10:00:00',
        espacosComerciais: [],
      },
      emailProjetista: 'joao@neoguide.com',
      diasNaFila: 1,
      calculo: null,
      etapas: null,
    });
    fixture.detectChanges();

    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('.painel-decisao')).not.toBeNull();
    const botoes = Array.from(root.querySelectorAll<HTMLButtonElement>('.painel-decisao button')).map((b) =>
      b.textContent?.trim(),
    );
    expect(botoes.some((t) => t?.includes('Aprovar projeto'))).toBeTrue();
    expect(botoes.some((t) => t?.includes('Reprovar projeto'))).toBeTrue();
    fixture.destroy();
  });
});
