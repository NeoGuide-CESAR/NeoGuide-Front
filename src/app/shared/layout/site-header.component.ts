import { ChangeDetectionStrategy, Component, ElementRef, inject, input, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';

import { AuthService } from '../../core/auth/auth.service';

export interface LinkNav {
  rotulo: string;
  rota?: string;      // rota interna do Angular
  href?: string;      // link externo / ainda sem rota
  submenu?: boolean;  // mostra a setinha expand_more
}

/**
 * Cabeçalho padrão Neoenergia: barra verde (marca + slot à direita)
 * e barra de navegação com a borda inferior de 5px.
 * Use <ng-content> para colocar o botão de Login ou o menu do usuário.
 */
@Component({
  selector: 'app-site-header',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:click)': 'fecharMenuSeFora($event)',
    '(document:keydown.escape)': 'menuAberto.set(false)',
  },
  template: `
    <header class="topo">
      <div class="ng-container topo__inner">
        <a routerLink="/" class="marca" aria-label="NeoGuide — página inicial">
          <span class="marca__logo" aria-hidden="true">
            <svg width="22" height="25" viewBox="0 0 30 34" aria-hidden="true"><path d="M4 30C0 20 6 8 16 4c-2 8 0 14 6 18-4 6-12 9-18 8z" fill="#00a443"/><path d="M18 2c8 6 10 16 4 24-5-5-6-14-4-24z" fill="#f7931e"/></svg>
            <span>Neoenergia</span>
          </span>
          <span class="marca__div" aria-hidden="true"></span>
          <span class="marca__nome">NeoGuide</span>
          @if (usoInterno()) { <span class="marca__interno">USO INTERNO</span> }
        </a>
        <div class="topo__acoes">
          <ng-content />
          @if (auth.autenticado() && !usoInterno()) {
            <div class="usuario">
              <button
                type="button"
                class="usuario__btn"
                aria-haspopup="menu"
                [attr.aria-expanded]="menuAberto()"
                aria-controls="menu-usuario"
                (click)="alternarMenu()"
              >
                <span class="ms usuario__avatar" aria-hidden="true">account_circle</span>
                <span class="usuario__nome">{{ auth.usuario()?.nome || 'Meu perfil' }}</span>
                <span class="ms" aria-hidden="true">{{ menuAberto() ? 'expand_less' : 'expand_more' }}</span>
              </button>

              @if (menuAberto()) {
                <ul id="menu-usuario" class="usuario__menu" role="menu">
                  <li role="none">
                    <a role="menuitem" routerLink="/perfil" (click)="menuAberto.set(false)">
                      <span class="ms" aria-hidden="true">person</span>Meu perfil
                    </a>
                  </li>
                  <li role="none">
                    <button role="menuitem" type="button" (click)="sair()">
                      <span class="ms" aria-hidden="true">logout</span>Sair
                    </button>
                  </li>
                </ul>
              }
            </div>
          }
        </div>
      </div>
    </header>

    @if (links().length) {
      <nav class="nav" aria-label="Navegação principal">
        <ul class="ng-container nav__lista">
          @for (link of links(); track link.rotulo; let primeiro = $first) {
            <li>
              @if (link.rota) {
                <a
                  class="nav__link"
                  [routerLink]="link.rota"
                  routerLinkActive="nav__link--ativo"
                  ariaCurrentWhenActive="page"
                >
                  {{ link.rotulo }}
                  @if (link.submenu) { <span class="ms" aria-hidden="true">expand_more</span> }
                </a>
              } @else {
                <a class="nav__link" [class.nav__link--ativo]="primeiro && destacarPrimeiro()" [href]="link.href ?? '#'">
                  {{ link.rotulo }}
                  @if (link.submenu) { <span class="ms" aria-hidden="true">expand_more</span> }
                </a>
              }
            </li>
          }
        </ul>
      </nav>
    }
  `,
  styles: `
    :host { display: block; }

    .topo { background: var(--ng-verde); }
    .topo__inner {
      min-height: 64px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 16px;
    }

    .marca {
      display: flex;
      align-items: center;
      gap: 16px;
      text-decoration: none;
      color: var(--ng-branco);
    }
    .marca:hover { color: var(--ng-branco); }
    .marca:focus-visible { outline: 3px solid var(--ng-branco); outline-offset: 4px; border-radius: 4px; }
    .marca__logo {
      height: 36px;
      padding: 0 12px;
      border-radius: 4px;
      background: var(--ng-branco);
      color: var(--ng-verde-profundo);
      font-size: 16px;
      font-weight: 600;
      letter-spacing: -0.02em;
      display: flex;
      align-items: center;
      gap: 6px;
      white-space: nowrap;
    }
    .marca__div { width: 1px; height: 24px; background: var(--ng-branco); opacity: .6; }
    .marca__nome { font-size: 20px; font-weight: 700; }
    .marca__interno { padding: 7px 12px; border-radius: 24px; background: var(--ng-verde-profundo); font-size: 12px; font-weight: 700; white-space: nowrap; }

    .topo__acoes { display: flex; align-items: center; gap: 12px; }

    .usuario { position: relative; }
    .usuario__btn {
      min-height: 40px;
      padding: 0 10px 0 6px;
      border: 0;
      border-radius: 4px;
      background: var(--ng-verde-escuro);
      color: var(--ng-branco);
      font: 500 16px var(--ng-fonte);
      display: inline-flex;
      align-items: center;
      gap: 8px;
      cursor: pointer;
    }
    .usuario__btn .ms { font-size: 22px; }
    .usuario__btn .usuario__avatar { font-size: 26px; }
    .usuario__btn:hover { background: var(--ng-verde-profundo); }
    .usuario__btn:focus-visible { outline: 3px solid var(--ng-branco); outline-offset: 2px; }
    .usuario__menu {
      position: absolute;
      right: 0;
      top: calc(100% + 8px);
      z-index: 20;
      min-width: 200px;
      margin: 0;
      padding: 6px;
      list-style: none;
      background: var(--ng-branco);
      border: 1px solid var(--ng-borda);
      border-radius: 8px;
      box-shadow: 0 8px 24px rgba(0, 16, 11, 0.16);
    }
    .usuario__menu a, .usuario__menu button {
      width: 100%;
      min-height: 44px;
      padding: 0 12px;
      border: 0;
      border-radius: 4px;
      background: transparent;
      color: var(--ng-texto);
      font: 500 15px var(--ng-fonte);
      text-decoration: none;
      display: flex;
      align-items: center;
      gap: 10px;
      cursor: pointer;
    }
    .usuario__menu a .ms, .usuario__menu button .ms { font-size: 20px; color: var(--ng-verde-escuro); }
    .usuario__menu a:hover, .usuario__menu a:focus-visible,
    .usuario__menu button:hover, .usuario__menu button:focus-visible { background: var(--ng-verde-claro); outline: 0; }

    .nav { border-bottom: 5px solid var(--ng-verde-escuro); }
    .nav__lista {
      list-style: none;
      margin: 0 auto;
      min-height: 61px;
      display: flex;
      align-items: center;
      gap: 8px;
      overflow-x: auto;
      scrollbar-width: none;
      /* compensa o padding interno dos links para alinhar com a marca */
      padding-inline: max(0px, calc(var(--ng-gutter) - 16px));
    }
    .nav__lista::-webkit-scrollbar { display: none; }

    .nav__link {
      min-height: 44px;
      padding: 0 16px;
      display: flex;
      align-items: center;
      gap: 2px;
      color: var(--ng-verde-escuro);
      font-size: 16px;
      font-weight: 500;
      text-decoration: none;
      white-space: nowrap;
      border-radius: 4px;
    }
    .nav__link .ms { font-size: 22px; }
    .nav__link:hover { background: var(--ng-verde-claro); color: var(--ng-verde-profundo); }
    .nav__link:focus-visible { outline: 3px solid var(--ng-link); outline-offset: -3px; }
    .nav__link--ativo { font-weight: 700; }

    @media (max-width: 600px) {
      .marca__logo, .marca__div { display: none; }
    }
  `,
})
export class SiteHeaderComponent {
  readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly el = inject(ElementRef<HTMLElement>);

  readonly usoInterno = input(false);
  readonly links = input<LinkNav[]>([]);
  /** Marca o primeiro link como ativo quando não há rotas (página pública). */
  readonly destacarPrimeiro = input(false);
  readonly menuAberto = signal(false);

  alternarMenu(): void {
    this.menuAberto.update((v) => !v);
  }

  fecharMenuSeFora(evento: MouseEvent): void {
    if (!this.menuAberto()) return;
    const menu = (this.el.nativeElement as HTMLElement).querySelector('.usuario');
    if (menu && !menu.contains(evento.target as Node)) this.menuAberto.set(false);
  }

  sair(): void {
    this.menuAberto.set(false);
    this.auth.sair();
    void this.router.navigateByUrl('/login');
  }
}
