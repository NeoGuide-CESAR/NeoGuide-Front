import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, of, throwError } from 'rxjs';
import { catchError, map, switchMap, tap } from 'rxjs/operators';

import { AuthService } from '../auth/auth.service';
import { ConversaCompleta, ConversaResumo, FonteNeo, Mensagem, PedidoNeo, RespostaNeo } from './neo.model';

/** Prefixo do proxy (ng serve) que encaminha para a API Lumi. A chave X-API-Key fica no proxy, não aqui. */
const BASE = '/api/neo';
const PREFIXO_CACHE_HISTORICO = 'neoguide.neo.historico';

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
