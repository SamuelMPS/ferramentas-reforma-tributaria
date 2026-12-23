import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Plus, Trash2, Copy, Archive, ArchiveRestore, Pencil, Check } from 'lucide-react';
import { AppShell } from './components/AppShell';
import { InicioPage } from './components/InicioPage';
import { GanchoPage, PORTAS, PortaPublica } from './components/Gancho';
import { CompanyPage } from './components/CompanyPage';
import { TaxPage } from './components/TaxPage';
import { ContractPage } from './components/ContractPage';
import {
  Company,
  CompanyProfile,
  Destination,
  REGIME_LABELS,
  api
} from './lib/api';

// Ferramenta local sem conta: a navegação é direta e a "empresa" é só um
// cenário salvo no SQLite desta máquina (opcional e desligável).
const ROTAS: Record<string, Destination> = {
  '/': 'inicio',
  '/inicio': 'inicio',
  '/tributos': 'tax',
  '/empresa': 'company',
  '/contratos': 'contract'
};
const ROTA_DE: Record<Destination, string> = {
  inicio: '/',
  tax: '/tributos',
  company: '/empresa',
  contract: '/contratos'
};

function rotaInicial(): { destination: Destination; porta: PortaPublica | null; notFound: boolean } {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  const porta = (Object.keys(PORTAS) as PortaPublica[]).find((p) => PORTAS[p].rota === path);
  if (porta) return { destination: 'inicio', porta, notFound: false };
  if (ROTAS[path]) return { destination: ROTAS[path], porta: null, notFound: false };
  return { destination: 'inicio', porta: null, notFound: true };
}

export default function App() {
  const inicial = rotaInicial();
  const [destination, setDestination] = useState<Destination>(inicial.destination);
  const [porta, setPorta] = useState<PortaPublica | null>(inicial.porta);
  const [notFound, setNotFound] = useState(inicial.notFound);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [activeCompany, setActiveCompany] = useState<Company | null>(null);
  const [profile, setProfile] = useState<CompanyProfile | null>(null);
  const [selectorOpen, setSelectorOpen] = useState(false);
  const [newCompanyName, setNewCompanyName] = useState('');
  const [erroEmpresas, setErroEmpresas] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const loadCompaniesAndProfile = useCallback(async () => {
    try {
      const data = await api<{ companies: Company[] }>('/api/companies');
      const lista = data.companies || [];
      setCompanies(lista);
      const ativa = lista.find((c) => c.ativa && !c.archived) || lista.find((c) => !c.archived) || null;
      setActiveCompany(ativa);
      if (ativa) {
        const p = await api<{ profile: CompanyProfile }>(`/api/companies/${ativa.id}/profile`);
        setProfile(p.profile || null);
      } else {
        setProfile(null);
      }
      setErroEmpresas(null);
    } catch (err: any) {
      setErroEmpresas(err.message || 'Não foi possível carregar as empresas locais.');
    }
  }, []);

  useEffect(() => {
    loadCompaniesAndProfile();
  }, [loadCompaniesAndProfile]);

  const navigate = useCallback((d: Destination) => {
    setDestination(d);
    setPorta(null);
    setNotFound(false);
    window.history.pushState({}, '', ROTA_DE[d]);
    document.title = 'Ferramentas da Reforma Tributária — ferramenta educacional local';
  }, []);

  useEffect(() => {
    const onPop = () => {
      const r = rotaInicial();
      setDestination(r.destination);
      setPorta(r.porta);
      setNotFound(r.notFound);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    if (!selectorOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectorOpen(false);
    };
    document.addEventListener('keydown', onKey);
    panelRef.current?.querySelector<HTMLElement>('input, button')?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, [selectorOpen]);

  const selecionar = async (id: number) => {
    await api(`/api/companies/${id}/activate`, { method: 'POST' });
    await loadCompaniesAndProfile();
  };

  const criar = async (e: React.FormEvent) => {
    e.preventDefault();
    const nome = newCompanyName.trim();
    if (nome.length < 2) return;
    await api('/api/companies', {
      method: 'POST',
      body: JSON.stringify({ razaoSocial: nome, nomeFantasia: nome })
    });
    setNewCompanyName('');
    await loadCompaniesAndProfile();
    setSelectorOpen(false);
    navigate('company');
  };

  const duplicar = async (id: number) => {
    await api(`/api/companies/${id}/duplicate`, { method: 'POST' });
    await loadCompaniesAndProfile();
  };

  const arquivar = async (id: number, arquivarEmpresa: boolean) => {
    await api(`/api/companies/${id}/${arquivarEmpresa ? 'archive' : 'unarchive'}`, {
      method: 'POST'
    });
    await loadCompaniesAndProfile();
  };

  const excluir = async (id: number, nome: string) => {
    if (!window.confirm(`Excluir a empresa local "${nome}" e o histórico dela nesta máquina?`)) return;
    await api(`/api/companies/${id}`, { method: 'DELETE' });
    await loadCompaniesAndProfile();
  };

  if (porta) return <GanchoPage porta={porta} />;

  return (
    <AppShell
      destination={destination}
      onNavigate={navigate}
      activeCompany={activeCompany}
      onOpenCompanySelector={() => setSelectorOpen((open) => !open)}
      companySelectorOpen={selectorOpen}
    >
      {erroEmpresas && (
        <div className="alert alert-error" role="alert" style={{ marginBottom: 16 }}>
          {erroEmpresas}
        </div>
      )}
      {notFound ? (
        <div className="card" style={{ textAlign: 'center', padding: 36 }}>
          <h1 style={{ margin: '0 0 8px', fontSize: 28 }}>Página não encontrada (404)</h1>
          <p style={{ margin: '0 0 18px', color: 'var(--on-surface-variant)' }}>
            O endereço acessado não existe nesta ferramenta.
          </p>
          <button type="button" className="btn btn-primary" onClick={() => navigate('inicio')}>
            Voltar ao Início
          </button>
        </div>
      ) : (
        <>
          {destination === 'inicio' && <InicioPage onNavigate={navigate} />}
          {destination === 'company' && (
            <CompanyPage
              activeCompany={activeCompany}
              profile={profile}
              didacticMode
              onCompanyUpdated={loadCompaniesAndProfile}
            />
          )}
          {destination === 'tax' && (
            <TaxPage
              activeCompany={activeCompany}
              profile={profile}
              didacticMode
              explanationLevel="detalhado"
              onProfileSaved={loadCompaniesAndProfile}
            />
          )}
          {destination === 'contract' && (
            <ContractPage activeCompany={activeCompany} profile={profile} didacticMode />
          )}
        </>
      )}

      {selectorOpen &&
        createPortal(
          <>
            <div
              className="company-popover-backdrop"
              onClick={() => setSelectorOpen(false)}
              aria-hidden="true"
            />
            <div
              ref={panelRef}
              id="suas-empresas-painel"
              className="company-popover"
              role="dialog"
              aria-label="Empresas locais"
              style={{
                top: 64,
                right: 16,
                width: 'min(440px, calc(100vw - 32px))',
                maxHeight: 'calc(100vh - 96px)'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2 style={{ margin: 0, fontSize: 18 }}>Empresas locais</h2>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setSelectorOpen(false)}
                  aria-label="Fechar"
                >
                  <X size={18} />
                </button>
              </div>
              <p className="field-hint" style={{ margin: 0 }}>
                Cenários salvos só nesta máquina, sem conta. Os cálculos usam o
                perfil da empresa em uso; confira regime, UF e município em
                Empresa antes de simular — nada é presumido por você.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {companies.map((c) => {
                  const isCurrent = activeCompany?.id === c.id && !c.archived;
                  return (
                    <div
                      key={c.id}
                      style={{
                        border: '1px solid var(--outline-variant)',
                        borderRadius: 12,
                        padding: 12,
                        opacity: c.archived ? 0.65 : 1
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                        <div>
                          <div className="nav-item-title">{c.nomeFantasia || c.razaoSocial}</div>
                          <div className="nav-item-sub">
                            {REGIME_LABELS[c.regime] || c.regime} • {c.municipio}/{c.uf}
                            {isCurrent ? ' • em uso' : ''}
                            {c.archived ? ' • arquivada' : ''}
                          </div>
                        </div>
                        {isCurrent && (
                          <span className="field-hint" style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                            <Check size={15} /> Em uso
                          </span>
                        )}
                      </div>
                      <div className="company-menu-actions" style={{ marginTop: 10 }}>
                        {!isCurrent && (
                          <button type="button" className="btn btn-primary btn-sm" onClick={() => selecionar(c.id)}>
                            {c.archived ? 'Desarquivar e usar' : 'Usar esta empresa'}
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={async () => {
                            if (!isCurrent) await selecionar(c.id);
                            setSelectorOpen(false);
                            navigate('company');
                          }}
                        >
                          <Pencil size={14} /> Editar dados
                        </button>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => duplicar(c.id)}>
                          <Copy size={14} /> Duplicar
                        </button>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => arquivar(c.id, !c.archived)}>
                          {c.archived ? <ArchiveRestore size={14} /> : <Archive size={14} />}
                          {c.archived ? 'Desarquivar' : 'Arquivar'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ color: 'var(--error)' }}
                          onClick={() => excluir(c.id, c.nomeFantasia || c.razaoSocial)}
                        >
                          <Trash2 size={14} /> Excluir
                        </button>
                      </div>
                    </div>
                  );
                })}
                {companies.length === 0 && (
                  <p className="field-hint">Nenhuma empresa criada. Adicione a primeira abaixo.</p>
                )}
              </div>
              <div className="divider" />
              <form onSubmit={criar} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <input
                  placeholder="Nome da nova empresa..."
                  aria-label="Nome da nova empresa"
                  value={newCompanyName}
                  onChange={(e) => setNewCompanyName(e.target.value)}
                  style={{
                    flex: 1,
                    minWidth: 200,
                    padding: '9px 12px',
                    borderRadius: 10,
                    border: '1px solid var(--outline)',
                    background: 'var(--surface-lowest)',
                    color: 'var(--on-surface)'
                  }}
                />
                <button type="submit" className="btn btn-primary btn-sm">
                  <Plus size={15} /> Nova empresa
                </button>
              </form>
              <p className="field-hint" style={{ margin: 0 }}>
                Ao criar, confira e ajuste regime, UF, município e alíquotas na
                tela Empresa: os valores iniciais são só ponto de partida do
                formulário, não uma afirmação sobre a sua empresa.
              </p>
            </div>
          </>,
          document.body
        )}
    </AppShell>
  );
}
