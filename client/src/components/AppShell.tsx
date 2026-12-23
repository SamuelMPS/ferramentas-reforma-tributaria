import React, { useState } from 'react';
import {
  Home,
  Building2,
  Calculator,
  FileText,
  Menu,
  X,
  ChevronDown,
  Moon,
  Sun,
  PanelLeftClose,
  PanelLeftOpen,
  Landmark,
  type LucideIcon
} from 'lucide-react';
import { Company, Destination, REGIME_LABELS } from '../lib/api';


// Casca da ferramenta local: navegação, empresa ativa e tema.
// Sem conta, sem sessão, sem configurações de perfil.
interface AppShellProps {
  destination: Destination;
  onNavigate: (d: Destination) => void;
  activeCompany: Company | null;
  onOpenCompanySelector: () => void;
  companySelectorOpen?: boolean;
  children: React.ReactNode;
}

const DESTINATIONS: Array<{
  id: Destination;
  label: string;
  subtitle: string;
  icon: LucideIcon;
}> = [
  { id: 'inicio', label: 'Início', subtitle: 'O que é, fontes e consultas', icon: Home },
  { id: 'tax', label: 'Motor tributário', subtitle: 'Atual × Reforma, imóveis e consulta', icon: Calculator },
  { id: 'company', label: 'Empresa', subtitle: 'Dados locais e 12 meses', icon: Building2 },
  { id: 'contract', label: 'Contratos públicos', subtitle: 'Reequilíbrio Lei 14.133/2021', icon: FileText }
];

export const AppShell: React.FC<AppShellProps> = ({
  destination,
  onNavigate,
  activeCompany,
  onOpenCompanySelector,
  companySelectorOpen = false,
  children
}) => {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem('ferramentas_reforma_sidebar_collapsed') === '1';
    } catch {
      return false;
    }
  });
  const [dark, setDark] = useState(
    () => document.documentElement.getAttribute('data-theme') === 'dark'
  );

  const toggleCollapsed = () => {
    const next = !collapsed;
    setCollapsed(next);
    try {
      localStorage.setItem('ferramentas_reforma_sidebar_collapsed', next ? '1' : '0');
    } catch {
      // ignora
    }
  };

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.setAttribute('data-theme', next ? 'dark' : 'light');
    try {
      localStorage.setItem('ferramentas_reforma_theme_preference', next ? 'dark' : 'light');
    } catch {
      // ignora
    }
  };

  const currentMeta = DESTINATIONS.find((d) => d.id === destination) || DESTINATIONS[0];
  const companyDisplayName =
    activeCompany?.nomeFantasia || activeCompany?.razaoSocial || 'Nenhuma empresa';
  const companyRegimeLabel = activeCompany
    ? REGIME_LABELS[activeCompany.regime] || activeCompany.regime
    : 'crie uma no botão acima';

  const handleNav = (d: Destination) => {
    setDrawerOpen(false);
    onNavigate(d);
  };

  return (
    <div className="app-shell">
      <div
        className={`drawer-backdrop ${drawerOpen ? 'open' : ''}`}
        onClick={() => setDrawerOpen(false)}
      />

      <aside
        className={`sidebar ${drawerOpen ? 'open' : ''} ${collapsed ? 'collapsed' : ''}`}
        aria-label="Menu principal"
      >
        <div className="sidebar-header">
          <div className="sidebar-brand-row">
            <span className="sidebar-brand-icon" aria-hidden="true"><Landmark size={26} /></span>
            {!collapsed && (
              <div style={{ minWidth: 0, flex: 1 }}>
                <div className="sidebar-company-name" title={companyDisplayName}>
                  {companyDisplayName}
                </div>
                <div className="sidebar-company-regime">{companyRegimeLabel}</div>
              </div>
            )}
            <button
              type="button"
              className="sidebar-collapse-btn"
              onClick={toggleCollapsed}
              title={collapsed ? 'Expandir menu' : 'Recolher menu'}
              aria-label={collapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
            >
              {collapsed ? <PanelLeftOpen size={15} /> : <PanelLeftClose size={15} />}
            </button>
            <button
              type="button"
              className="menu-btn sidebar-close-btn"
              onClick={() => setDrawerOpen(false)}
              aria-label="Fechar menu"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <nav className="sidebar-nav">
          {!collapsed && <div className="sidebar-section-label">Navegação</div>}
          {DESTINATIONS.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                className={`nav-item ${destination === item.id ? 'active' : ''}`}
                onClick={() => handleNav(item.id)}
                title={collapsed ? item.label : undefined}
              >
                <Icon size={19} />
                {!collapsed && (
                  <span>
                    <span className="nav-item-title">{item.label}</span>
                    <span className="nav-item-sub">{item.subtitle}</span>
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div className="divider" style={{ width: '100%' }} />
          {!collapsed && (
            <p className="field-hint" style={{ margin: 0 }}>
              Ferramenta educacional local, de código aberto. Roda só nesta
              máquina: sem conta, sem enviar dado para fora.
            </p>
          )}
        </div>
      </aside>

      <div className="main-area">
        <header className={`topbar ${destination === 'inicio' ? '' : 'elevated'}`}>
          <div className="topbar-left">
            <button
              type="button"
              className="menu-btn"
              onClick={() => setDrawerOpen(true)}
              aria-label="Abrir menu lateral"
            >
              <Menu size={20} />
            </button>
            {destination !== 'inicio' && (
              <div className="topbar-heading">
                <h1 className="topbar-title">{currentMeta.label}</h1>
                <div className="topbar-subtitle">{currentMeta.subtitle}</div>
              </div>
            )}
          </div>

          <div className="topbar-actions">
            <button
              type="button"
              id="company-selector-button"
              className="company-pill"
              aria-haspopup="dialog"
              aria-expanded={companySelectorOpen}
              aria-controls="suas-empresas-painel"
              onClick={onOpenCompanySelector}
              title="Empresas locais: trocar, editar, criar, duplicar, arquivar ou excluir"
            >
              <Building2 size={15} color="var(--primary)" />
              <span>{companyDisplayName}</span>
              <ChevronDown size={15} />
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={toggleTheme}
              title={dark ? 'Tema claro' : 'Tema escuro'}
              aria-label={dark ? 'Usar tema claro' : 'Usar tema escuro'}
            >
              {dark ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
        </header>

        <main className="content-container anim-page-enter" key={destination}>
          {children}
        </main>

        <footer className="nova-footer" aria-label="Rodapé">
          <div className="nova-footer-inner">
            <div>
              <div style={{ fontWeight: 700, fontSize: 14 }}>Ferramentas da Reforma Tributária</div>
              <div style={{ fontSize: 12, color: 'var(--footer-muted)' }}>
                Ferramenta educacional gratuita e de código aberto. Não é
                parecer fiscal e não substitui contador ou advogado.
              </div>
            </div>
          </div>
        </footer>
      </div>
    </div>
  );
};
