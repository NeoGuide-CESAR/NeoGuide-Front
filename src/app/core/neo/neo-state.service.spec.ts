import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { Observable, Subject, of, throwError } from 'rxjs';
import { signal } from '@angular/core';

import { NeoStateService } from './neo-state.service';
import { NeoService } from './neo.service';
import { EventoNeoStream, PedidoNeo } from './neo.model';
import { ProjetosService } from '../projetos/projetos.service';
import { Projeto } from '../projetos/projeto.model';

const SESSAO = 'neoguide.sessao';

/** Projetos já carregados da API (o Neo usa o nome e a etapa do projeto da rota). */
const PROJETOS_CARREGADOS: Projeto[] = [
  { id: 'p2', nome: 'Condomínio Aurora', status: 'em_analise', atualizadoEm: '2026-10-22' },
  { id: 'p3', nome: 'Residencial Boa Viagem', status: 'aprovado', atualizadoEm: '2026-09-30' },
];

describe('NeoStateService', () => {
  let estado: NeoStateService;
  let enviarMensagemStream: jasmine.Spy<(pedido: PedidoNeo) => ReturnType<NeoService['enviarMensagemStream']>>;

  const streamCompleto = (semFonte = false) => {
    const eventos: EventoNeoStream[] = [
      { tipo: 'sessao', conversaId: 'c-1' },
      { tipo: 'token', texto: semFonte ? 'Não encontrei.' : 'Resposta com fonte.' },
      {
        tipo: 'fontes',
        fontes: semFonte ? [] : [{ documento: 'DIS-NOR-030', secao: 'Tabela 10' }],
        semFonte,
      },
      { tipo: 'concluido', conversaId: 'c-1' },
    ];
    return of(...eventos);
  };

  beforeEach(() => {
    // Com sessão válida antes de criar o serviço: sem ela, o efeito de sessão limpa as mensagens.
    sessionStorage.setItem(SESSAO, JSON.stringify({ id: '1', nome: 'Maria Souza', email: 'm@x.com', perfil: 'projetista' }));
    enviarMensagemStream = jasmine.createSpy('enviarMensagemStream').and.returnValue(streamCompleto());
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ProjetosService, useValue: { projetos: signal(PROJETOS_CARREGADOS) } },
        {
          provide: NeoService,
          useValue: {
            enviarMensagemStream,
            listarConversas: () => of([]),
            abrirConversa: () => of(),
            excluirConversa: () => of(undefined),
          },
        },
      ],
    });
    estado = TestBed.inject(NeoStateService);
  });

  afterEach(() => sessionStorage.removeItem(SESSAO));

  it('envia a pergunta e acrescenta a resposta com fonte', () => {
    estado.enviar('  Carga reserva?  ');
    const [usuario, neo] = estado.mensagens();
    expect(usuario.autor).toBe('usuario');
    expect(usuario.texto).toBe('Carga reserva?');
    expect(neo.autor).toBe('neo');
    expect(neo.fontes).toEqual([{ documento: 'DIS-NOR-030', secao: 'Tabela 10' }]);
    expect(estado.emAndamento()).toBeFalse();
    expect(estado.aguardandoPrimeiroToken()).toBeFalse();
  });

  it('atualiza tokens progressivamente e desliga aguardandoPrimeiroToken no 1º token', () => {
    const fluxo = new Subject<EventoNeoStream>();
    enviarMensagemStream.and.returnValue(fluxo.asObservable());

    estado.enviar('Como calcular demanda?');
    expect(estado.emAndamento()).toBeTrue();
    expect(estado.aguardandoPrimeiroToken()).toBeTrue();
    expect(estado.mensagens().length).toBe(1);

    fluxo.next({ tipo: 'sessao', conversaId: 'sess-stream' });
    expect(estado.conversaId()).toBe('sess-stream');
    expect(estado.aguardandoPrimeiroToken()).toBeTrue();

    fluxo.next({ tipo: 'token', texto: 'Use a ' });
    expect(estado.aguardandoPrimeiroToken()).toBeFalse();
    expect(estado.emAndamento()).toBeTrue();
    const listaAposPrimeiro = estado.mensagens();
    expect(listaAposPrimeiro.length).toBe(2);
    expect(listaAposPrimeiro[1].texto).toBe('Use a ');

    fluxo.next({ tipo: 'token', texto: 'DIS-NOR-053.' });
    const listaAposSegundo = estado.mensagens();
    expect(listaAposSegundo).not.toBe(listaAposPrimeiro);
    expect(listaAposSegundo[1]).not.toBe(listaAposPrimeiro[1]);
    expect(listaAposSegundo[1].texto).toBe('Use a DIS-NOR-053.');

    fluxo.next({ tipo: 'fontes', fontes: [{ documento: 'DIS-NOR-053', secao: 'Seção 4' }], semFonte: false });
    expect(estado.mensagens()[1].fontes).toEqual([{ documento: 'DIS-NOR-053', secao: 'Seção 4' }]);

    fluxo.next({ tipo: 'concluido', conversaId: 'sess-stream' });
    fluxo.complete();
    expect(estado.emAndamento()).toBeFalse();
    expect(estado.aguardandoPrimeiroToken()).toBeFalse();
    expect(estado.naoLidas()).toBe(1);
  });

  it('conta respostas não lidas quando o painel está minimizado', () => {
    estado.enviar('Pergunta');
    expect(estado.naoLidas()).toBe(1);
    estado.abrirPainel();
    expect(estado.naoLidas()).toBe(0);
  });

  it('marca resposta sem fonte', () => {
    enviarMensagemStream.and.returnValue(streamCompleto(true));
    estado.enviar('Algo fora da norma');
    expect(estado.mensagens().at(-1)?.semFonte).toBeTrue();
  });

  it('mostra erro com tentativa e reenvia sem duplicar a pergunta', () => {
    enviarMensagemStream.and.returnValue(throwError(() => new Error('falhou')));
    estado.enviar('Pergunta');
    expect(estado.mensagens().at(-1)?.falhou).toBeTrue();

    enviarMensagemStream.and.returnValue(streamCompleto());
    estado.tentarNovamente();
    const autores = estado.mensagens().map((m) => m.autor);
    expect(autores).toEqual(['usuario', 'neo']);
    expect(estado.mensagens().some((m) => m.falhou)).toBeFalse();
  });

  it('marca mensagem parcial como falha se o stream cair no meio e permite tentar novamente', () => {
    const fluxo = new Subject<EventoNeoStream>();
    enviarMensagemStream.and.returnValue(fluxo.asObservable());

    estado.enviar('Pergunta');
    fluxo.next({ tipo: 'token', texto: 'Início parcial' });
    fluxo.error(new Error('queda de rede'));

    expect(estado.emAndamento()).toBeFalse();
    expect(estado.aguardandoPrimeiroToken()).toBeFalse();
    expect(estado.mensagens().length).toBe(2);
    expect(estado.mensagens()[1].falhou).toBeTrue();

    enviarMensagemStream.and.returnValue(streamCompleto());
    estado.tentarNovamente();
    expect(estado.mensagens().map((m) => m.autor)).toEqual(['usuario', 'neo']);
    expect(estado.mensagens()[1].texto).toBe('Resposta com fonte.');
  });

  it('cancela o stream ativo ao iniciar novaConversa', () => {
    let desinscrito = false;
    enviarMensagemStream.and.returnValue(new Observable<EventoNeoStream>(() => () => { desinscrito = true; }));

    estado.enviar('Pergunta longa');
    expect(estado.emAndamento()).toBeTrue();
    estado.novaConversa();

    expect(desinscrito).toBeTrue();
    expect(estado.emAndamento()).toBeFalse();
    expect(estado.aguardandoPrimeiroToken()).toBeFalse();
    expect(estado.mensagens()).toEqual([]);
    expect(estado.conversaId()).toBeNull();
  });

  it('ignora perguntas vazias e acima do limite', () => {
    estado.enviar('   ');
    estado.enviar('x'.repeat(501));
    expect(enviarMensagemStream).not.toHaveBeenCalled();
  });

  it('usa o projeto da rota como contexto e avisa quando muda de projeto', () => {
    estado.aoNavegar('/projetos/p2/calculo');
    expect(estado.contextoAtivo()?.id).toBe('p2');

    estado.enviar('Pergunta');
    expect(enviarMensagemStream.calls.mostRecent().args[0].projetoId).toBe('p2');

    estado.aoNavegar('/projetos/p3/calculo');
    expect(estado.mensagens().at(-1)).toEqual(jasmine.objectContaining({ autor: 'sistema' }));
    expect(estado.mensagens().at(-1)?.texto).toContain('Residencial Boa Viagem');
  });

  it('sem projeto na rota não há contexto nem aviso', () => {
    estado.aoNavegar('/projetos/p2/calculo');
    estado.aoNavegar('/meus-projetos');
    expect(estado.contextoAtivo()).toBeNull();
    expect(estado.mensagens().some((m) => m.autor === 'sistema')).toBeFalse();
  });

  it('remover o contexto tira o projeto do envio', () => {
    estado.aoNavegar('/projetos/p2/calculo');
    estado.removerContexto();
    estado.enviar('Pergunta');
    expect(enviarMensagemStream.calls.mostRecent().args[0].projetoId).toBeUndefined();
    expect(estado.contextoRemovidoVisivel()).toBeTrue();
  });
});
