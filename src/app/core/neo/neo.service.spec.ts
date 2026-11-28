import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { ConversaCompleta } from './neo.model';
import { NeoService } from './neo.service';

const CHAVE_SESSAO = 'neoguide.sessao';
const CHAVE_TOKEN = 'neoguide.token';
const CHAVE_CACHE = 'neoguide.neo.historico.42';

describe('NeoService', () => {
  let service: NeoService;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.removeItem(CHAVE_CACHE);
    sessionStorage.setItem(CHAVE_SESSAO, JSON.stringify({ id: '42', nome: 'Ana', email: 'ana@x.com', perfil: 'projetista' }));
    sessionStorage.setItem(CHAVE_TOKEN, 'jwt-fake');

    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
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
});
