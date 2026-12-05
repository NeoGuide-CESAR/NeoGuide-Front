import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, InjectionToken, inject } from '@angular/core';
import { Observable, Subscription, of, throwError } from 'rxjs';
import { catchError, map, switchMap, tap } from 'rxjs/operators';

import { AuthService } from '../auth/auth.service';
import { ConversaCompleta, ConversaResumo, EventoNeoStream, FonteNeo, Mensagem, PedidoNeo, RespostaNeo } from './neo.model';

/** Prefixo do proxy (ng serve) que encaminha para a API Lumi. A chave X-API-Key fica no proxy, não aqui. */
const BASE = '/api/neo';
const PREFIXO_CACHE_HISTORICO = 'neoguide.neo.historico';

export type FetchFn = typeof globalThis.fetch;

export const NEO_FETCH = new InjectionToken<FetchFn>('NEO_FETCH', {
  providedIn: 'root',
  factory: () => globalThis.fetch.bind(globalThis),
});

export interface FrameSse {
  event: string;
  data: string;
}

/**
 * Parser incremental de frames SSE W3C (`event: <tipo>\ndata: <payload>\n\n`).
 * Trata chunks fragmentados, múltiplas linhas `data:` e quebras `\r\n` ou `\n` (inclusive `\r` na fronteira de chunks).
 */
export function extrairFramesSse(acumulado: string, finalizar = false): { frames: FrameSse[]; restante: string } {
  if (!acumulado) return { frames: [], restante: '' };

  let sufixo = '';
  let texto = acumulado;
  if (!finalizar && texto.endsWith('\r')) {
    sufixo = '\r';
    texto = texto.slice(0, -1);
  }

  texto = texto.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  const partes = texto.split('\n\n');
  let restante = '';
  if (!finalizar) {
    restante = (partes.pop() ?? '') + sufixo;
  }

  const frames: FrameSse[] = [];
  for (const bloco of partes) {
    if (!bloco.trim()) continue;

    let event = 'message';
    const dataLines: string[] = [];

    for (const linha of bloco.split('\n')) {
      if (!linha || linha.startsWith(':')) continue;
      const sep = linha.indexOf(':');
      const campo = sep === -1 ? linha : linha.slice(0, sep);
      let valor = sep === -1 ? '' : linha.slice(sep + 1);
      if (valor.startsWith(' ')) valor = valor.slice(1);

      if (campo === 'event') event = valor;
      else if (campo === 'data') dataLines.push(valor);
    }

    if (dataLines.length > 0) {
      frames.push({ event, data: dataLines.join('\n') });
    }
  }

  return { frames, restante };
}

/** Formato da API Lumi (NeoGuide-NeoChat, docs/05-ARQUITETURA.md). */
interface FonteLumi {
  document_code: string;
  revision: string;
  section: string;
  page: number;
  relevance_score: number;
  snippet: string;
}

interface SessaoCriadaLumi {
  id: string;
  created_at: string;
}

interface SessaoResumoLumi {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

interface RespostaChatLumi {
  session_id: string;
  response: string;
  sources: FonteLumi[];
  created_at: string;
}

interface MensagemLumi {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  sources: FonteLumi[];
  created_at: string;
}

interface SessaoDetalheLumi {
  id: string;
  updated_at: string;
  messages: MensagemLumi[];
}

/**
 * Cliente da API Lumi para o Neo.
 * Sessões e mensagens vêm do back-end, com fallback seguro para cache local em localStorage
 * indexado por usuário caso o ambiente ainda não exponha listagem/exclusão de sessões.
 */
@Injectable({ providedIn: 'root' })
export class NeoService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly fetchFn = inject(NEO_FETCH);

  /**
   * Envia a pergunta em streaming SSE W3C (`POST /api/neo/chat` com `stream: true`).
   * Cria sessão se não houver uma e renova uma vez em 404/410 (sessão expirada).
   */
  enviarMensagemStream(pedido: PedidoNeo): Observable<EventoNeoStream> {
    return new Observable<EventoNeoStream>((observer) => {
      const abortController = new AbortController();
      let cancelado = false;
      let sessaoSub: Subscription | undefined;
      let readerAtivo: ReadableStreamDefaultReader<Uint8Array> | undefined;

      const executarChat = async (sessionId: string, podeRenovarSessao: boolean): Promise<void> => {
        let resposta: Response;
        try {
          resposta = await this.fetchFn(`${BASE}/chat`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
            body: JSON.stringify({ session_id: sessionId, message: pedido.mensagem, stream: true }),
            signal: abortController.signal,
          });
        } catch (erro) {
          if (!cancelado) observer.error(erro);
          return;
        }

        if (cancelado) return;

        if ((resposta.status === 404 || resposta.status === 410) && podeRenovarSessao) {
          iniciarComNovaSessao(false);
          return;
        }

        if (!resposta.ok || !resposta.body) {
          observer.error(new Error(`Erro HTTP ${resposta.status} ao iniciar streaming do Neo.`));
          return;
        }

        const reader = resposta.body.getReader();
        readerAtivo = reader;
        const decoder = new TextDecoder('utf-8');
        let acumulado = '';
        let concluido = false;

        const processarFrames = (frames: FrameSse[]): boolean => {
          for (const frame of frames) {
            if (cancelado) return true;
            const payload = JSON.parse(frame.data) as Record<string, unknown>;

            if (frame.event === 'token') {
              observer.next({ tipo: 'token', texto: String(payload['token'] ?? '') });
            } else if (frame.event === 'sources') {
              const sources = Array.isArray(payload['sources']) ? (payload['sources'] as FonteLumi[]) : [];
              observer.next({ tipo: 'fontes', fontes: this.paraFontes(sources), semFonte: sources.length === 0 });
            } else if (frame.event === 'done') {
              const finalSessionId =
                typeof payload['session_id'] === 'string' && payload['session_id'] ? payload['session_id'] : sessionId;
              this.registrarNoCacheLocal(finalSessionId, pedido.mensagem, pedido.projetoId);
              observer.next({ tipo: 'concluido', conversaId: finalSessionId });
              concluido = true;
              observer.complete();
              return true;
            } else if (frame.event === 'error') {
              const msg = typeof payload['error'] === 'string' && payload['error'] ? payload['error'] : 'Erro no streaming';
              observer.error(new Error(msg));
              return true;
            }
          }
          return false;
        };

        try {
          while (!cancelado) {
            const { done, value } = await reader.read();
            if (cancelado) break;

            if (value) {
              acumulado += decoder.decode(value, { stream: true });
            }

            if (done) {
              acumulado += decoder.decode();
              const { frames } = extrairFramesSse(acumulado, true);
              if (processarFrames(frames)) return;
              if (!concluido && !cancelado) {
                observer.error(new Error('Stream encerrado antes da conclusão.'));
              }
              return;
            }

            const { frames, restante } = extrairFramesSse(acumulado, false);
            acumulado = restante;
            if (processarFrames(frames)) return;
          }
        } catch (erro) {
          if (!cancelado) observer.error(erro);
        } finally {
          readerAtivo = undefined;
          reader.releaseLock();
        }
      };

      const iniciarComNovaSessao = (podeRenovarSessao: boolean): void => {
        sessaoSub?.unsubscribe();
        sessaoSub = this.criarSessao().subscribe({
          next: (novaSessaoId) => {
            if (cancelado) return;
            observer.next({ tipo: 'sessao', conversaId: novaSessaoId });
            void executarChat(novaSessaoId, podeRenovarSessao);
          },
          error: (erro) => {
            if (!cancelado) observer.error(erro);
          },
        });
      };

      if (!pedido.conversaId) {
        iniciarComNovaSessao(false);
      } else {
        void executarChat(pedido.conversaId, true);
      }

      return () => {
        cancelado = true;
        sessaoSub?.unsubscribe();
        abortController.abort();
        void readerAtivo?.cancel().catch(() => undefined);
      };
    });
  }

  /**
   * Envia a pergunta. Se não houver sessão, cria uma antes.
   * Se a sessão tiver expirado (404/410, TTL de inatividade), abre outra e reenvia uma vez.
   */
  enviarMensagem(pedido: PedidoNeo): Observable<RespostaNeo> {
    const enviar = (sessionId: string) =>
      this.http
        .post<RespostaChatLumi>(`${BASE}/chat`, { session_id: sessionId, message: pedido.mensagem, stream: false })
        .pipe(
          map((r) => this.paraResposta(r)),
          tap((r) => this.registrarNoCacheLocal(r.conversaId, pedido.mensagem, pedido.projetoId)),
        );

    if (!pedido.conversaId) {
      return this.criarSessao().pipe(switchMap((id) => enviar(id)));
    }

    return enviar(pedido.conversaId).pipe(
      catchError((erro: unknown) => {
        if (erro instanceof HttpErrorResponse && (erro.status === 404 || erro.status === 410)) {
          return this.criarSessao().pipe(switchMap((id) => enviar(id)));
        }
        return throwError(() => erro);
      }),
    );
  }

  /** Lista sessões do usuário via API Lumi, com fallback para cache local indexado por usuário. */
  listarConversas(): Observable<ConversaResumo[]> {
    const userId = this.userIdAtual();
    const params = userId ? new HttpParams().set('user_id', userId) : undefined;
    return this.http.get<SessaoResumoLumi[]>(`${BASE}/sessions`, { params }).pipe(
      map((lista) => {
        const localPorId = new Map(this.lerCacheLocal().map((c) => [c.id, c]));
        const conversas: ConversaResumo[] = lista.map((s) => ({
          id: s.id,
          titulo: s.title || localPorId.get(s.id)?.titulo || 'Conversa',
          atualizadaEm: s.updated_at,
          projetoId: localPorId.get(s.id)?.projetoId,
        }));
        this.salvarCacheLocal(conversas);
        return conversas;
      }),
      catchError(() => of(this.lerCacheLocal())),
    );
  }

  abrirConversa(id: string): Observable<ConversaCompleta> {
    return this.http.get<SessaoDetalheLumi>(`${BASE}/sessions/${id}`).pipe(
      map((s) => {
        const mensagens = s.messages.map((m): Mensagem => this.paraMensagem(m));
        const primeira = mensagens.find((m) => m.autor === 'usuario');
        return {
          id: s.id,
          titulo: primeira ? primeira.texto.slice(0, 60) : 'Conversa',
          atualizadaEm: s.updated_at,
          mensagens,
        };
      }),
    );
  }

  /** Exclui a sessão no back-end e remove do cache local. */
  excluirConversa(id: string): Observable<void> {
    this.removerDoCacheLocal(id);
    return this.http.delete<void>(`${BASE}/sessions/${id}`).pipe(catchError(() => of(undefined)));
  }

  private criarSessao(): Observable<string> {
    const userId = this.userIdAtual();
    const payload = userId ? { user_id: userId } : {};
    return this.http.post<SessaoCriadaLumi>(`${BASE}/sessions`, payload).pipe(map((s) => s.id));
  }

  private userIdAtual(): string | null {
    return this.auth.usuario()?.id ?? null;
  }

  private chaveCacheLocal(): string {
    return `${PREFIXO_CACHE_HISTORICO}.${this.userIdAtual() ?? 'anon'}`;
  }

  private lerCacheLocal(): ConversaResumo[] {
    try {
      const bruto = localStorage.getItem(this.chaveCacheLocal());
      if (!bruto) return [];
      const lista = JSON.parse(bruto) as ConversaResumo[];
      return Array.isArray(lista) ? lista : [];
    } catch {
      return [];
    }
  }

  private salvarCacheLocal(conversas: ConversaResumo[]): void {
    try {
      localStorage.setItem(this.chaveCacheLocal(), JSON.stringify(conversas));
    } catch {
      /* sem storage */
    }
  }

  private registrarNoCacheLocal(id: string, mensagem: string, projetoId?: string): void {
    const atual = this.lerCacheLocal();
    const existente = atual.find((c) => c.id === id);
    const resumo: ConversaResumo = {
      id,
      titulo: existente?.titulo || mensagem.trim().slice(0, 60) || 'Conversa',
      atualizadaEm: new Date().toISOString(),
      projetoId: projetoId ?? existente?.projetoId,
    };
    this.salvarCacheLocal([resumo, ...atual.filter((c) => c.id !== id)]);
  }

  private removerDoCacheLocal(id: string): void {
    const atual = this.lerCacheLocal();
    this.salvarCacheLocal(atual.filter((c) => c.id !== id));
  }

  private paraResposta(r: RespostaChatLumi): RespostaNeo {
    return {
      conversaId: r.session_id,
      resposta: r.response,
      fontes: this.paraFontes(r.sources),
      semFonte: r.sources.length === 0,
    };
  }

  private paraMensagem(m: MensagemLumi): Mensagem {
    if (m.role === 'user') return { id: m.id, autor: 'usuario', texto: m.content };
    if (m.role === 'system') return { id: m.id, autor: 'sistema', texto: m.content };
    return {
      id: m.id,
      autor: 'neo',
      texto: m.content,
      fontes: this.paraFontes(m.sources),
      semFonte: m.sources.length === 0,
    };
  }

  private paraFontes(fontes: FonteLumi[]): FonteNeo[] {
    return fontes.map((f) => ({ documento: f.document_code, secao: f.section }));
  }
}
