import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { ConversaCompleta, EventoNeoStream } from './neo.model';
import { NEO_FETCH, NeoService, extrairFramesSse } from './neo.service';

const CHAVE_SESSAO = 'neoguide.sessao';
const CHAVE_TOKEN = 'neoguide.token';
const CHAVE_CACHE = 'neoguide.neo.historico.42';

function criarStreamSse(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });
}

describe('extrairFramesSse', () => {
  it('trata chunks fragmentados, quebras CRLF na fronteira e múltiplas linhas data', () => {
    const c1 = extrairFramesSse('event: token\r');
    expect(c1.frames).toEqual([]);

    const c2 = extrairFramesSse(c1.restante + '\ndata: {"token":\ndata: "Olá"}\r\n\r\nevent: done\n');
    expect(c2.frames).toEqual([{ event: 'token', data: '{"token":\n"Olá"}' }]);

    const c3 = extrairFramesSse(c2.restante + 'data: {"session_id":"s-1"}\n\n', true);
    expect(c3.frames).toEqual([{ event: 'done', data: '{"session_id":"s-1"}' }]);
  });
});

describe('NeoService', () => {
  let service: NeoService;
  let http: HttpTestingController;
  let fetchSpy: jasmine.Spy<typeof globalThis.fetch>;

  beforeEach(() => {
    localStorage.removeItem(CHAVE_CACHE);
    sessionStorage.setItem(CHAVE_SESSAO, JSON.stringify({ id: '42', nome: 'Ana', email: 'ana@x.com', perfil: 'projetista' }));
    sessionStorage.setItem(CHAVE_TOKEN, 'jwt-fake');
    fetchSpy = jasmine.createSpy('fetch');

    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), { provide: NEO_FETCH, useValue: fetchSpy }],
    });
    service = TestBed.inject(NeoService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.removeItem(CHAVE_CACHE);
    sessionStorage.removeItem(CHAVE_SESSAO);
    sessionStorage.removeItem(CHAVE_TOKEN);
  });

  it('envia user_id ao criar sessão e registra conversa no cache local', () => {
    let respostaId = '';
    service.enviarMensagem({ mensagem: 'Qual a norma de demanda?' }).subscribe((r) => (respostaId = r.conversaId));

    const reqSessao = http.expectOne('/api/neo/sessions');
    expect(reqSessao.request.method).toBe('POST');
    expect(reqSessao.request.body).toEqual({ user_id: '42' });
    reqSessao.flush({ id: 'sess-1', created_at: '2026-11-28T10:00:00Z' });

    const reqChat = http.expectOne('/api/neo/chat');
    expect(reqChat.request.body).toEqual({ session_id: 'sess-1', message: 'Qual a norma de demanda?', stream: false });
    reqChat.flush({
      session_id: 'sess-1',
      response: 'Conforme **DIS-NOR-053**.',
      sources: [],
      created_at: '2026-11-28T10:00:01Z',
    });

    expect(respostaId).toBe('sess-1');
    const cache = JSON.parse(localStorage.getItem(CHAVE_CACHE) ?? '[]');
    expect(cache.length).toBe(1);
    expect(cache[0].id).toBe('sess-1');
    expect(cache[0].titulo).toBe('Qual a norma de demanda?');
  });

  it('lista conversas via GET /api/neo/sessions?user_id=...', () => {
    let lista: unknown[] = [];
    service.listarConversas().subscribe((res) => (lista = res));

    const req = http.expectOne((r) => r.url === '/api/neo/sessions' && r.params.get('user_id') === '42');
    expect(req.request.method).toBe('GET');
    req.flush([
      { id: 'sess-1', title: 'Cálculo de demanda', created_at: '2026-11-28T10:00:00Z', updated_at: '2026-11-28T10:05:00Z' },
    ]);

    expect(lista).toEqual([
      { id: 'sess-1', titulo: 'Cálculo de demanda', atualizadaEm: '2026-11-28T10:05:00Z', projetoId: undefined },
    ]);
  });

  it('usa fallback em localStorage quando GET /api/neo/sessions falha', () => {
    localStorage.setItem(
      CHAVE_CACHE,
      JSON.stringify([{ id: 'sess-local', titulo: 'Pergunta local', atualizadaEm: '2026-11-28T09:00:00Z' }]),
    );

    let lista: unknown[] = [];
    service.listarConversas().subscribe((res) => (lista = res));

    const req = http.expectOne((r) => r.url === '/api/neo/sessions' && r.params.get('user_id') === '42');
    req.flush('Not Found', { status: 404, statusText: 'Not Found' });

    expect(lista).toEqual([{ id: 'sess-local', titulo: 'Pergunta local', atualizadaEm: '2026-11-28T09:00:00Z' }]);
  });

  it('exclui conversa via DELETE /api/neo/sessions/{id} e remove do cache local', () => {
    localStorage.setItem(
      CHAVE_CACHE,
      JSON.stringify([
        { id: 'sess-1', titulo: 'A', atualizadaEm: '2026-11-28T09:00:00Z' },
        { id: 'sess-2', titulo: 'B', atualizadaEm: '2026-11-28T08:00:00Z' },
      ]),
    );

    let concluiu = false;
    service.excluirConversa('sess-1').subscribe(() => (concluiu = true));

    const req = http.expectOne('/api/neo/sessions/sess-1');
    expect(req.request.method).toBe('DELETE');
    req.flush(null, { status: 204, statusText: 'No Content' });

    expect(concluiu).toBeTrue();
    const cache = JSON.parse(localStorage.getItem(CHAVE_CACHE) ?? '[]');
    expect(cache.map((c: { id: string }) => c.id)).toEqual(['sess-2']);
  });

  it('abre conversa do histórico carregando suas mensagens', () => {
    let conversa: ConversaCompleta | undefined;
    service.abrirConversa('sess-1').subscribe((c) => (conversa = c));

    const req = http.expectOne('/api/neo/sessions/sess-1');
    expect(req.request.method).toBe('GET');
    req.flush({
      id: 'sess-1',
      updated_at: '2026-11-28T10:05:00Z',
      messages: [
        { id: 'm1', role: 'user', content: 'Qual a tabela?', sources: [], created_at: '2026-11-28T10:00:00Z' },
        {
          id: 'm2',
          role: 'assistant',
          content: 'Veja a **Tabela 10**.',
          sources: [{ document_code: 'DIS-NOR-030', revision: '01', section: 'Tabela 10', page: 12, relevance_score: 0.9, snippet: '...' }],
          created_at: '2026-11-28T10:00:05Z',
        },
      ],
    });

    expect(conversa?.id).toBe('sess-1');
    expect(conversa?.titulo).toBe('Qual a tabela?');
    expect(conversa?.mensagens.length).toBe(2);
    expect(conversa?.mensagens[0]).toEqual({ id: 'm1', autor: 'usuario', texto: 'Qual a tabela?' });
    expect(conversa?.mensagens[1].autor).toBe('neo');
  });

  it('envia mensagem em stream criando sessão, processando chunks fragmentados e registrando no cache local', async () => {
    fetchSpy.and.resolveTo(
      new Response(
        criarStreamSse([
          'event: token\nda',
          'ta: {"token":"Conforme "}\n\nevent: token\rdata: {"token":"a norma."}\r\n\r\n',
          'event: sources\ndata: {"sources":[{"document_code":"DIS-NOR-053","revision":"01","section":"Tabela 1","page":5,"relevance_score":0.9,"snippet":"..."}]}\n\n',
          'event: done\ndata: {"session_id":"sess-stream"}\n\n',
        ]),
        { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
      ),
    );

    const eventos: EventoNeoStream[] = [];
    const concluido = new Promise<void>((resolve, reject) => {
      service.enviarMensagemStream({ mensagem: 'Qual a norma?', projetoId: 'p1' }).subscribe({
        next: (e) => eventos.push(e),
        error: reject,
        complete: resolve,
      });
    });

    const reqSessao = http.expectOne('/api/neo/sessions');
    reqSessao.flush({ id: 'sess-stream', created_at: '2026-12-01T10:00:00Z' });

    await concluido;

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.calls.mostRecent().args;
    expect(url).toBe('/api/neo/chat');
    expect(init?.method).toBe('POST');
    expect(JSON.parse(String(init?.body))).toEqual({ session_id: 'sess-stream', message: 'Qual a norma?', stream: true });

    expect(eventos).toEqual([
      { tipo: 'sessao', conversaId: 'sess-stream' },
      { tipo: 'token', texto: 'Conforme ' },
      { tipo: 'token', texto: 'a norma.' },
      { tipo: 'fontes', fontes: [{ documento: 'DIS-NOR-053', secao: 'Tabela 1' }], semFonte: false },
      { tipo: 'concluido', conversaId: 'sess-stream' },
    ]);

    const cache = JSON.parse(localStorage.getItem(CHAVE_CACHE) ?? '[]');
    expect(cache[0].id).toBe('sess-stream');
    expect(cache[0].projetoId).toBe('p1');
  });

  it('renova sessão automaticamente uma vez quando o stream retorna 404 ou 410', async () => {
    fetchSpy.and.returnValues(
      Promise.resolve(new Response('Not Found', { status: 404 })),
      Promise.resolve(
        new Response(
          criarStreamSse([
            'event: token\ndata: {"token":"Ok"}\n\n',
            'event: sources\ndata: {"sources":[]}\n\n',
            'event: done\ndata: {"session_id":"sess-nova"}\n\n',
          ]),
          { status: 200 },
        ),
      ),
    );

    const eventos: EventoNeoStream[] = [];
    const concluido = new Promise<void>((resolve, reject) => {
      service.enviarMensagemStream({ mensagem: 'Oi', conversaId: 'sess-expirada' }).subscribe({
        next: (e) => eventos.push(e),
        error: reject,
        complete: resolve,
      });
    });

    await new Promise((r) => setTimeout(r, 0));
    const reqSessao = http.expectOne('/api/neo/sessions');
    reqSessao.flush({ id: 'sess-nova', created_at: '2026-12-01T10:00:00Z' });

    await concluido;

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(eventos).toEqual([
      { tipo: 'sessao', conversaId: 'sess-nova' },
      { tipo: 'token', texto: 'Ok' },
      { tipo: 'fontes', fontes: [], semFonte: true },
      { tipo: 'concluido', conversaId: 'sess-nova' },
    ]);
  });

  it('propaga erro quando recebe event: error no SSE', async () => {
    fetchSpy.and.resolveTo(
      new Response(
        criarStreamSse(['event: error\ndata: {"error":"Falha no modelo","code":"LLM_ERROR"}\n\n']),
        { status: 200 },
      ),
    );

    const erro = await new Promise<Error>((resolve, reject) => {
      service.enviarMensagemStream({ mensagem: 'Oi', conversaId: 'sess-1' }).subscribe({
        next: () => undefined,
        error: resolve,
        complete: () => reject(new Error('Não deveria completar')),
      });
    });

    expect(erro.message).toBe('Falha no modelo');
  });

  it('aborta o fetch via AbortController quando a inscrição é cancelada', () => {
    let sinalCapturado: AbortSignal | undefined;
    fetchSpy.and.callFake((_input, init) => {
      sinalCapturado = init?.signal ?? undefined;
      return new Promise<Response>(() => undefined);
    });

    const sub = service.enviarMensagemStream({ mensagem: 'Oi', conversaId: 'sess-1' }).subscribe();
    expect(sinalCapturado).toBeDefined();
    expect(sinalCapturado?.aborted).toBeFalse();

    sub.unsubscribe();
    expect(sinalCapturado?.aborted).toBeTrue();
  });
});
