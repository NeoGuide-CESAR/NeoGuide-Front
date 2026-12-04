import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { API_BASE } from '../api/api.config';
import { CalculoApi, EtapasApi } from '../calculo/calculo.api';
import { ProjetoApi } from '../projetos/projetos.api';

const RECURSO = `${API_BASE}/analista/projects`;

export type DecisaoAnalista = 'APROVADO' | 'REPROVADO';

export interface AnalistaProjetoResumo {
  id: number;
  protocolo: string;
  titulo: string;
  municipio: string;
  uf: string | null;
  tipoEdificacao: string | null;
  tipoEdificacaoDescricao: string | null;
  tensaoFornecimento: string | null;
  responsavel: string | null;
  crea: string | null;
  emailProjetista: string | null;
  status: string;
  statusDescricao: string;
  dataSubmissao: string | null;
  updatedAt: string | null;
  diasNaFila: number;
  demandaTotalKva: number | null;
  seloConformidade: string | null;
}

export interface AnalistaProjetoDetalhe {
  projeto: ProjetoApi;
  emailProjetista: string | null;
  diasNaFila: number;
  calculo: CalculoApi | null;
  etapas: EtapasApi | null;
}

export function rotuloDiasNaFila(dias: number): string {
  if (dias <= 0) return 'Hoje';
  if (dias === 1) return '1 dia na fila';
  return `${dias} dias na fila`;
}

export function rotuloTempoNaFila(dias: number): string {
  if (dias <= 0) return 'Enviado hoje';
  if (dias === 1) return 'Na fila há 1 dia';
  return `Na fila há ${dias} dias`;
}

/** Operações da fila de análise técnica para o perfil ROLE_ANALISTA. */
@Injectable({ providedIn: 'root' })
export class AnalistaService {
  private readonly http = inject(HttpClient);

  listar(status = 'EM_ANALISE'): Observable<AnalistaProjetoResumo[]> {
    const params = status ? new HttpParams().set('status', status) : undefined;
    return this.http.get<AnalistaProjetoResumo[]>(RECURSO, { params });
  }

  detalhar(id: string | number): Observable<AnalistaProjetoDetalhe> {
    return this.http.get<AnalistaProjetoDetalhe>(`${RECURSO}/${id}`);
  }

  decidir(id: string | number, decisao: DecisaoAnalista, observacao?: string): Observable<AnalistaProjetoResumo> {
    const obs = observacao?.trim();
    return this.http.patch<AnalistaProjetoResumo>(`${RECURSO}/${id}/decisao`, {
      decisao,
      ...(obs ? { observacao: obs } : {}),
    });
  }

  memorialPdf(id: string | number): Observable<Blob> {
    return this.http.get(`${RECURSO}/${id}/memorial-pdf`, { responseType: 'blob' });
  }
}
