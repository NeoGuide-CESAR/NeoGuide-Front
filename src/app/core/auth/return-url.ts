import { Usuario } from './auth.service';

/** Rota padrão depois do login de projetista quando não há URL de retorno válida. */
export const ROTA_INICIAL = '/inicio';

/** Rota dedicada ao perfil ROLE_ANALISTA. */
export const ROTA_ANALISTA = '/analista';

/** Define a rota inicial coerente com o perfil autenticado. */
export function rotaInicialDoPerfil(perfil: Usuario['perfil'] | null | undefined): string {
  return perfil === 'analista' ? ROTA_ANALISTA : ROTA_INICIAL;
}

/**
 * Aceita só caminhos internos (ex.: /meus-projetos). Bloqueia URLs absolutas e
 * caminhos de protocolo relativo (//dominio), para o parâmetro não virar redirecionamento externo.
 */
export function sanitizarRetorno(url: string | null | undefined): string | null {
  if (!url || !url.startsWith('/') || url.startsWith('//') || url.includes('\\')) return null;
  return url;
}
