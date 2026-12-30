import React, { useEffect, useRef, useState } from 'react';
import { ResultadoNcm } from './Gancho';
import { Calculator, Search, Building, Sparkles, Printer, Save, History, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { Company, CompanyProfile, EspecieServico, ExplanationLevel, REGIME_LABELS, TipoServico, api, brl, parseCompanyTaxProfile, pct } from '../lib/api';
import { parseMoney, parsePercent, sanitizeMoneyInput } from '../lib/money.mjs';

type TaxTab = 'operacoes' | 'imoveis' | 'consulta';

interface TaxPageProps {
  activeCompany: Company | null;
  profile?: CompanyProfile | null;
  didacticMode: boolean;
  explanationLevel?: ExplanationLevel;
  onProfileSaved?: () => void;
}

// Explicacao de jargao somente sob demanda: fechada por padrao, um "?" discreto
// junto do campo visivel. Nenhum glossario/bloco de explicacoes visivel na tela.
let helpEnabled = true;
const Help: React.FC<{ term: string; children: React.ReactNode }> = ({ term, children }) => (
  !helpEnabled ? null : (
  <details className="term-help" style={{ display: 'inline-block', marginLeft: 6 }}>
    <summary
      aria-label={`O que é ${term}? Toque para ver a explicação`}
      title={`O que é ${term}?`}
      style={{ cursor: 'pointer', listStyle: 'none', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 18, height: 18, borderRadius: '50%', border: '1px solid var(--outline)', fontSize: 11, fontWeight: 700 }}
    >
      ?
    </summary>
    <p style={{ margin: '6px 0 0', fontSize: 12.5 }}>{children}</p>
  </details>
  )
);

export const TaxPage: React.FC<TaxPageProps> = ({ activeCompany, profile, didacticMode, explanationLevel = 'detalhado', onProfileSaved }) => {
  helpEnabled = explanationLevel !== 'desligado';
  const taxProfile = parseCompanyTaxProfile(activeCompany);
  const profileRbt12 = (profile && profile.rbt12 > 0 ? profile.rbt12 : taxProfile.rbt12Estimado) || 0;
  const profileFolha = (profile && profile.fs12 > 0 ? profile.fs12 : taxProfile.folha12mEstimada) || 0;
  const profileOperationType = taxProfile.atividadePrincipal === 'COMERCIO' || taxProfile.atividadePrincipal === 'INDUSTRIA' ? 'MERCADORIA' : 'SERVICO';
  const [tab, setTab] = useState<TaxTab>('operacoes');

  // Catálogos regionais reais (UF + Município + ISS + Benefícios + DIFAL)
  const [states, setStates] = useState<any[]>([]);
  const [municipalities, setMunicipalities] = useState<any[]>([]);

  // Comparativo
  const [compInput, setCompInput] = useState({
    regime: activeCompany?.regime || 'LUCRO_PRESUMIDO',
    operationType: profileOperationType,
    valor: '',
    ano: '2027',
    mes: '3',
    aplicarTrava265: false,
    exportacaoImune: false,
    mercadoriaReducaoPercent: '',
    receitaAnualPf: '',
    transporteEntregaApp: false,
    tipoEntidade: '',
    requisitosArt14Ctn: '',
    isCebas: false,
    folhaSalariosMensal: '',
    insumos: '',
    rbt12: profileRbt12 ? String(profileRbt12) : '',
    folhaSalarios12m: profileFolha ? String(profileFolha) : '',
    anexoSimples: activeCompany?.anexoPadrao || 'ANEXO_III',
    sujeitoFatorR: false,
    lairMensal: '',
    creditosPisCofins: '',
    creditosIcms: '',
    issRetidoNaFonte: false,
    excluirIssBasePisCofins: false,
    ufOrigem: activeCompany?.uf || 'ES',
    ufDestino: activeCompany?.uf || 'ES',
    municipio: activeCompany?.municipio || 'Vitória',
    issOptionId: '',
    beneficioId: '',
    isImportado: false,
    consumidorFinalNaoContribuinte: false,
    aliquotaIss: activeCompany?.issAliquotaPadrao || '',
    aliquotaIcms: activeCompany?.aliquotaIcmsInterna || ''
  });
  const [compResult, setCompResult] = useState<any>(null);

  useEffect(() => {
    Promise.all([
      api<{ estados: any[] }>('/api/catalogs/states'),
      api<{ municipios: any[] }>('/api/catalogs/municipalities-es')
    ])
      .then(([st, mn]) => {
        setStates(st.estados || []);
        setMunicipalities(mn.municipios || []);
      })
      .catch(() => {});
  }, []);

  const origState = states.find((s) => s.uf === compInput.ufOrigem) || null;
  const destState = states.find((s) => s.uf === compInput.ufDestino) || origState;
  const ufMuns = municipalities.filter((m) => m.uf === compInput.ufOrigem);
  // D12: sem fallback para outra cidade; fora do catálogo pede a alíquota.
  const selectedMun = ufMuns.find((m) => m.nome.toLowerCase() === compInput.municipio.toLowerCase()) || null;
  const municipioForaCatalogo = Boolean(compInput.municipio && municipalities.length > 0 && !selectedMun);
  const isInter = compInput.ufOrigem !== compInput.ufDestino;

  const handleOrigUfChange = (uf: string) => {
    const st = states.find((s) => s.uf === uf);
    const firstMun = municipalities.find((m) => m.uf === uf);
    const sameDest = compInput.ufOrigem === compInput.ufDestino;
    setCompInput((prev) => ({
      ...prev,
      ufOrigem: uf,
      ufDestino: sameDest ? uf : prev.ufDestino,
      municipio: firstMun ? firstMun.nome : prev.municipio,
      issOptionId: '',
      beneficioId: '',
      aliquotaIcms: st ? String(st.aliquotaInternaPercent + (st.fecopPercent || 0)) : prev.aliquotaIcms,
      aliquotaIss: firstMun ? String(firstMun.aliquotaPadraoPercent) : prev.aliquotaIss
    }));
  };

  const handleCompMunChange = (nome: string) => {
    const mun = ufMuns.find((m) => m.nome === nome);
    setCompInput((prev) => ({
      ...prev,
      municipio: nome,
      issOptionId: '',
      aliquotaIss: mun ? String(mun.aliquotaPadraoPercent) : prev.aliquotaIss
    }));
  };

  const handleCompIssOption = (optId: string) => {
    const opt = selectedMun?.opcoes?.find((o: any) => o.id === optId);
    setCompInput((prev) => ({
      ...prev,
      issOptionId: optId,
      aliquotaIss: opt ? String(opt.aliquotaPercent) : String(selectedMun?.aliquotaPadraoPercent ?? prev.aliquotaIss)
    }));
  };

  // Simples 2027
  const [s27, setS27] = useState({
    faturamentoMensal: '',
    anexoSimples: activeCompany?.anexoPadrao || 'ANEXO_III',
    faixaSimples: '',
    aliquotaEfetivaDasPercent: '',
    percentualVendasB2B: '',
    insumosComCreditoPercent: '0',
    aliquotaCreditoInsumosPercent: '10.5',
    descontoComercialSemCreditoPercent: ''
  });
  const [s27Result, setS27Result] = useState<any>(null);

  // Imóveis
  const [reInput, setReInput] = useState({
    operationType: 'VENDA',
    taxpayerProfile: activeCompany?.regime === 'PESSOA_FISICA' ? 'PF_CONTRIBUINTE' : 'PJ_CONTRIBUINTE',
    propertyType: 'RESIDENCIAL_NOVO',
    retOption: 'NENHUM',
    valorOperacao: '',
    redutorAjuste: '',
    creditosInsumos: '',
    aliquotaItbiPercent: '',
    ano: '2027',
    mes: '3',
    aplicarTrava265: false
  });
  const [reResult, setReResult] = useState<any>(null);

  // Crédito presumido 2027: enquadramento começa vazio (não declarado —
  // não calcula); nenhuma pré-seleção.
  const [cpInput, setCpInput] = useState({ valorOperacao: '', enquadramentoDeclarado: '' });
  const [cpResult, setCpResult] = useState<any>(null);

  // Catálogos
  const [catType, setCatType] = useState<'nbs' | 'ncm' | 'lc116'>('nbs');
  const [catQuery, setCatQuery] = useState('');
  const [catItems, setCatItems] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [showHibrido, setShowHibrido] = useState(false);
  const [temCredito, setTemCredito] = useState(false);
  const [temCreditoImovel, setTemCreditoImovel] = useState(false);
  const [temRedutorAjuste, setTemRedutorAjuste] = useState(false);
  const [showAdjust, setShowAdjust] = useState(false);
  const [saveToProfile, setSaveToProfile] = useState(false);
  const [premissas, setPremissas] = useState<string[]>([]);
  const [premissasImovel, setPremissasImovel] = useState<string[]>([]);
  const [loading, setLoading] = useState<string | null>(null);
  const [history, setHistory] = useState<any[] | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [ncm8, setNcm8] = useState('');
  const [ncmConsulta, setNcmConsulta] = useState<any>(null);
  const [ncmItemSel, setNcmItemSel] = useState('');
  const [ncmConfirmado, setNcmConfirmado] = useState(false);
  const [ncmComprador, setNcmComprador] = useState('');
  const [ncmDestinacaoAgro, setNcmDestinacaoAgro] = useState('');
  const [ncmRegistro, setNcmRegistro] = useState('');
  const [ncmMedicamento, setNcmMedicamento] = useState('');
  const [ncmSaudeMenstrual, setNcmSaudeMenstrual] = useState('');
  const consultarNcmProduto = async (itemSel = ncmItemSel) => {
    if (ncm8.length !== 8) return;
    const params = new URLSearchParams();
    if (itemSel) params.set('confirmadoItem', itemSel);
    if (ncmComprador) params.set('comprador', ncmComprador);
    if (ncmDestinacaoAgro) params.set('destinacaoAgro', ncmDestinacaoAgro);
    if (ncmRegistro) params.set('registroAnvisa', ncmRegistro);
    if (ncmMedicamento) params.set('medicamento', ncmMedicamento);
    if (ncmSaudeMenstrual) params.set('saudeMenstrual', ncmSaudeMenstrual);
    try { setNcmConsulta(await api(`/api/catalogs/ncm/${ncm8}?${params}`)); }
    catch (e: any) { setError(e.message); }
  };
  const mercadoriaPayload = compInput.operationType === 'MERCADORIA' && ncm8.length === 8
    ? {
        ncm: ncm8,
        confirmadoItem: ncmItemSel || undefined,
        confirmado: ncmConfirmado,
        comprador: ncmComprador || undefined,
        destinacaoAgro: ncmDestinacaoAgro ? ncmDestinacaoAgro === 'true' : undefined,
        registroAnvisa: ncmRegistro ? ncmRegistro === 'true' : undefined,
        medicamento: ncmMedicamento ? ncmMedicamento === 'true' : undefined,
        saudeMenstrual: ncmSaudeMenstrual ? ncmSaudeMenstrual === 'true' : undefined
      }
    : undefined;
  // Espécie do serviço (item LC 116 x NBS), só operação SERVICO
  const [tipoQuery, setTipoQuery] = useState('');
  const [tipoResults, setTipoResults] = useState<TipoServico[]>([]);
  const [tipoSel, setTipoSel] = useState<TipoServico | null>(null);
  const [especieQuery, setEspecieQuery] = useState('');
  const [especieResults, setEspecieResults] = useState<EspecieServico[]>([]);
  const [baseServicosAusente, setBaseServicosAusente] = useState(false);
  const [especieSel, setEspecieSel] = useState<EspecieServico | null>(null);
  const [cClassSel, setCClassSel] = useState('');
  const [servicoConfirmado, setServicoConfirmado] = useState(false);
  const [salvarServicoPrincipal, setSalvarServicoPrincipal] = useState(false);
  const suppressTipoSearch = useRef(false);
  const suppressEspecieSearch = useRef(false);
  const cClassEfetivo = especieSel
    ? (especieSel.cclasstribs.length === 1 ? especieSel.cclasstribs[0] : especieSel.cclasstribs.find((c) => c.codigo === cClassSel) || null)
    : null;
  const servicoPayload = compInput.operationType === 'SERVICO' && especieSel
    ? { itemLc116: especieSel.item, nbs: especieSel.nbs, cClassTrib: cClassEfetivo?.codigo, confirmado: servicoConfirmado }
    : undefined;
  const escolherEspecie = (esp: EspecieServico, opts?: { cClassTrib?: string; confirmado?: boolean }) => {
    setEspecieSel(esp);
    setTipoSel({ item: esp.item, descricao_item: esp.descricao_item, ctribnac: esp.ctribnac, especiesCount: 0 });
    suppressTipoSearch.current = true;
    suppressEspecieSearch.current = true;
    setTipoQuery(`${esp.item} — ${esp.descricao_item}`);
    setEspecieQuery(`${esp.nbs} — ${esp.descricao_nbs}`);
    setTipoResults([]);
    setEspecieResults([]);
    setCClassSel(opts?.cClassTrib || '');
    setServicoConfirmado(Boolean(opts?.confirmado));
    setSalvarServicoPrincipal(false);
  };
  const limparEspecie = () => {
    setEspecieSel(null); setEspecieQuery(''); setEspecieResults([]);
    setCClassSel(''); setServicoConfirmado(false); setSalvarServicoPrincipal(false);
  };
  const limparTipo = () => { limparEspecie(); setTipoSel(null); setTipoQuery(''); setTipoResults([]); };
  useEffect(() => {
    if (suppressTipoSearch.current) { suppressTipoSearch.current = false; return; }
    if (!tipoQuery.trim()) { setTipoResults([]); return; }
    const t = setTimeout(() => {
      api<{ itens: TipoServico[] }>(`/api/catalogs/servicos/tipos?q=${encodeURIComponent(tipoQuery)}&limit=12`)
        .then((d) => { setTipoResults(d.itens || []); setBaseServicosAusente(false); })
        .catch((e: any) => { setTipoResults([]); if (e.code === 'BASE_SERVICOS_AUSENTE') setBaseServicosAusente(true); });
    }, 300);
    return () => clearTimeout(t);
  }, [tipoQuery]);
  useEffect(() => {
    if (suppressEspecieSearch.current) { suppressEspecieSearch.current = false; return; }
    if (!especieQuery.trim() && !tipoSel) { setEspecieResults([]); return; }
    const t = setTimeout(() => {
      const itemParam = tipoSel ? `&item=${encodeURIComponent(tipoSel.item)}` : '';
      api<{ itens: EspecieServico[] }>(`/api/catalogs/servicos?q=${encodeURIComponent(especieQuery)}${itemParam}&limit=15`)
        .then((d) => { setEspecieResults(d.itens || []); setBaseServicosAusente(false); })
        .catch((e: any) => { setEspecieResults([]); if (e.code === 'BASE_SERVICOS_AUSENTE') setBaseServicosAusente(true); });
    }, 300);
    return () => clearTimeout(t);
  }, [especieQuery, tipoSel?.item]);
  const resultRef = useRef<HTMLDivElement>(null);
  const reResultRef = useRef<HTMLDivElement>(null);

  const loadHistory = async () => {
    if (!activeCompany) { setHistory([]); return; }
    try {
      const d = await api<{ simulations: any[] }>(`/api/companies/${activeCompany.id}/simulations`);
      setHistory(d.simulations || []);
    } catch { setHistory([]); }
  };
  useEffect(() => { loadHistory(); }, [activeCompany?.id]);
  const profileSignature = [activeCompany?.id, activeCompany?.regime, activeCompany?.uf, activeCompany?.municipio,
    activeCompany?.anexoPadrao, profileRbt12, profileFolha, taxProfile.atividadePrincipal].join('|');
  useEffect(() => {
    setCompInput((prev) => ({
      ...prev,
      regime: activeCompany?.regime || prev.regime,
      operationType: profileOperationType,
      anexoSimples: activeCompany?.anexoPadrao || prev.anexoSimples,
      rbt12: profileRbt12 ? String(profileRbt12) : '',
      folhaSalarios12m: profileFolha ? String(profileFolha) : '',
      ufOrigem: activeCompany?.uf || prev.ufOrigem,
      ufDestino: activeCompany?.uf || prev.ufDestino,
      municipio: activeCompany?.municipio || prev.municipio,
      aliquotaIss: activeCompany?.issAliquotaPadrao || '',
      aliquotaIcms: activeCompany?.aliquotaIcmsInterna || ''
    }));
    setReInput((prev) => ({
      ...prev,
      taxpayerProfile: activeCompany?.regime === 'PESSOA_FISICA' ? 'PF_CONTRIBUINTE' : 'PJ_CONTRIBUINTE'
    }));
    setTemCredito(false);
    setShowAdjust(false);
    setCompResult(null);
    // Serviço principal do perfil pré-preenche editável (nunca trava a troca)
    const principal = taxProfile.servicoPrincipal;
    if (principal?.itemLc116 && principal?.nbs) {
      api<{ itens: EspecieServico[] }>(`/api/catalogs/servicos?q=${encodeURIComponent(principal.nbs)}&item=${encodeURIComponent(principal.itemLc116)}&limit=15`)
        .then((d) => {
          const esp = (d.itens || []).find((e) => e.item === principal.itemLc116 && e.nbs === principal.nbs);
          if (esp) escolherEspecie(esp, { cClassTrib: principal.cClassTrib, confirmado: principal.confirmado });
        })
        .catch(() => {});
    } else {
      limparTipo();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileSignature]);
  useEffect(() => {
    if (compResult) resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [compResult]);
  useEffect(() => {
    if (reResult) reResultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [reResult]);

  const saveSimulation = async (kind: 'operacoes' | 'imoveis') => {
    if (!activeCompany) { setError('Selecione uma empresa para salvar o cálculo.'); return; }
    setSavedMsg(null);
    try {
      const body = kind === 'operacoes' && compResult ? {
        simulationType: 'COMPARATIVO', regime: compInput.regime, operationType: compInput.operationType,
        transitionYear: Number(compInput.ano), ncm: ncm8,
        nbs: compResult.servicoAplicado?.nbs || '',
        cst: compResult.servicoAplicado?.cst || compResult.mercadoriaAplicada?.cst || '',
        cClassTrib: compResult.servicoAplicado?.cClassTrib || compResult.mercadoriaAplicada?.cClassTrib || '',
        baseValue: parseMoney(compInput.valor) ?? 0,
        currentTaxTotal: compResult.current.totalTributos,
        reformTaxTotal: compResult.reform.cargaTotalTransicao,
        differenceAmount: compResult.differenceAmount,
        summaryText: `Operação ${compInput.operationType === 'SERVICO' ? 'de serviço' : 'de mercadoria'} em ${compInput.ano}: ${compResult.differenceAmount > 0 ? 'pagaria mais' : compResult.differenceAmount < 0 ? 'pagaria menos' : 'pagaria o mesmo'} na Reforma` +
          (compResult.servicoAplicado ? ` • espécie item ${compResult.servicoAplicado.item} x NBS ${compResult.servicoAplicado.nbs} (${compResult.servicoAplicado.descricaoNbs})` : '')
      } : reResult ? {
        simulationType: 'IMOVEL', regime: reInput.taxpayerProfile, operationType: reInput.operationType,
        transitionYear: Number(reInput.ano), baseValue: reResult.valorOperacao,
        currentTaxTotal: reResult.itbiMunicipal, reformTaxTotal: reResult.ibsCbsLiquido,
        differenceAmount: reResult.totalTributosOperacao,
        summaryText: `Imóvel (${reInput.operationType === 'VENDA' ? 'venda' : 'locação'}): IBS/CBS ${brl(reResult.ibsCbsLiquido)} + ITBI ${brl(reResult.itbiMunicipal)} — sem arts. 462/463; limites dos Atos Conjuntos RFB/CGIBS nº 11, 13, 20, 21 e 25/2026 nas notas do resultado`
      } : null;
      if (!body) return;
      await api(`/api/companies/${activeCompany.id}/simulations`, { method: 'POST', body: JSON.stringify(body) });
      setSavedMsg('Cálculo salvo. Ele aparece no histórico abaixo e na tela Início.');
      await loadHistory();
    } catch (err: any) { setError(err.message); }
  };

  const isSimplesHibridoElegivel =
    compInput.regime === 'SIMPLES_NACIONAL' && Number(compInput.ano) >= 2027;

  const runComparison = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError(null);
    setLoading('operacoes');
    setS27Result(null);
    try {
      const val = parseMoney(compInput.valor) ?? 0;
      if (!(val > 0)) throw new Error('Informe o valor da operação.');
      const insumosInformados = temCredito ? parseMoney(compInput.insumos) ?? 0 : 0;
      if (temCredito && !(insumosInformados > 0)) throw new Error('Você marcou que tem compras com crédito: informe o valor delas, ou volte para "Não".');
      if (compInput.regime === 'SIMPLES_NACIONAL' && !((parseMoney(compInput.rbt12) ?? 0) > 0)) {
        throw new Error('Informe quanto a empresa faturou nos últimos 12 meses (RBT12). Sem esse dado, a faixa do Simples seria um chute.');
      }
      if (compInput.regime === 'LUCRO_REAL' && compInput.lairMensal === '') {
        throw new Error('Informe o lucro do mês antes do IR (LAIR), nem que seja zero ou negativo. Não presumimos margem de lucro.');
      }
      if (compInput.operationType === 'SERVICO' && especieSel && especieSel.cclasstribs.length > 1 && !cClassEfetivo) {
        throw new Error(`A espécie ${especieSel.nbs} tem ${especieSel.cclasstribs.length} classificações possíveis: escolha a que vale para esta operação.`);
      }
      if (showHibrido && isSimplesHibridoElegivel && s27.percentualVendasB2B === '') {
        throw new Error('Para comparar o Simples híbrido, informe o percentual de vendas para empresas (B2B) — ou desmarque a comparação.');
      }
      setPremissas([
        isSimplesHibridoElegivel && temCredito
          ? `Créditos: compras informadas por você de ${brl(insumosInformados)}. Na guia única elas não geram crédito; só entram na conta do Simples híbrido.`
          : temCredito
          ? `Créditos: compras informadas por você de ${brl(insumosInformados)}.`
          : 'Sem créditos informados: compras que geram crédito consideradas R$ 0,00.',
        compInput.operationType === 'SERVICO'
          ? (especieSel && cClassEfetivo
              ? `Espécie: item ${especieSel.item} x NBS ${especieSel.nbs}, CST ${cClassEfetivo.cst}, cClassTrib ${cClassEfetivo.codigo}` +
                (cClassEfetivo.aceito_nfse === false
                  ? ' em quarentena (não aceito na NFS-e): redução não aplicada.'
                  : (Number(cClassEfetivo.reducao_ibs_pct) > 0 || Number(cClassEfetivo.reducao_cbs_pct) > 0)
                    ? isSimplesHibridoElegivel
                      ? `, redução IBS ${cClassEfetivo.reducao_ibs_pct}% / CBS ${cClassEfetivo.reducao_cbs_pct}%: não vale na guia única do Simples, só no que é pago fora dela${servicoConfirmado ? '' : ', e depende de você confirmar o enquadramento'}.`
                      : servicoConfirmado
                      ? `, redução IBS ${cClassEfetivo.reducao_ibs_pct}% / CBS ${cClassEfetivo.reducao_cbs_pct}% (${cClassEfetivo.fundamento || 'fundamento na base'}), enquadramento confirmado por você.`
                      : `, redução IBS ${cClassEfetivo.reducao_ibs_pct}% / CBS ${cClassEfetivo.reducao_cbs_pct}% não aplicada: enquadramento não confirmado.`
                    : ', sem redução de alíquota.')
              : 'Sem espécie escolhida: regra geral, sem redução.')
          : (ncm8.length === 8
              ? `Produto: NCM ${ncm8}${ncmItemSel ? `, enquadramento ${ncmItemSel}` : ', sem item confirmado'}${ncmConfirmado ? ', confirmado por você' : ', não confirmado: redução não aplicada'}.`
              : 'Sem NCM exata: regra geral, sem redução de anexo (premissa declarada).'),
        profileRbt12 && parseMoney(compInput.rbt12) === profileRbt12
          ? `RBT12 de ${brl(profileRbt12)} veio do perfil da empresa.`
          : compInput.regime === 'SIMPLES_NACIONAL' ? `RBT12 de ${brl(parseMoney(compInput.rbt12) ?? 0)} informado nesta simulação.` : '',
        `Regime, UF e município ${showAdjust ? 'ajustados só nesta simulação' : 'vieram do perfil da empresa'}: ${REGIME_LABELS[compInput.regime] || compInput.regime}, ${compInput.municipio}/${compInput.ufOrigem}.`,
        compInput.regime === 'SIMPLES_NACIONAL' && compInput.operationType === 'SERVICO'
          ? ((parseMoney(compInput.folhaSalarios12m) ?? 0) > 0
              ? `Folha de 12 meses de ${brl(parseMoney(compInput.folhaSalarios12m) ?? 0)} ${profileFolha && parseMoney(compInput.folhaSalarios12m) === profileFolha ? 'veio do perfil da empresa' : 'informada nesta simulação'} (Fator R aplicado).`
              : 'Sem folha informada: Fator R considerado 0 e nenhuma CPP de Anexo IV.')
          : '',
        municipioForaCatalogo
          ? `Atenção: ${compInput.municipio} não está no catálogo de ISS; a alíquota usada é a declarada por você, sem lei de outra cidade.`
          : '',
        Number(compInput.ano) === 2027 && Number(compInput.mes) <= 2
          ? 'Jan-fev/2027: regime de 2026 mantido; CBS/IBS novos só de 01/03/2027 (STF, ADIs 8.053/8.071, sem referendo do Plenário).'
          : '',
        Number(compInput.ano) >= 2028 ? 'Alíquotas deste ano são estimativas de referência, sem resolução fixadora.' : '',
        compInput.aplicarTrava265 ? 'Cenário com a meta de 26,5% da LC 214/2025 (art. 475), por sua opção.' : 'Sem a meta de 26,5% (ela não é automática).',
        showHibrido && isSimplesHibridoElegivel
          ? `Híbrido: vendas B2B de ${s27.percentualVendasB2B}% e desconto sem crédito de ${s27.descontoComercialSemCreditoPercent === '' ? '0' : s27.descontoComercialSemCreditoPercent}% informados por você.`
          : ''
      ].filter(Boolean));
      const taxProfilePatch: Record<string, unknown> = {
        ...(saveToProfile && (parseMoney(compInput.rbt12) ?? 0) > 0 ? { rbt12Estimado: parseMoney(compInput.rbt12) } : {}),
        ...(saveToProfile && (parseMoney(compInput.folhaSalarios12m) ?? 0) > 0 ? { folha12mEstimada: parseMoney(compInput.folhaSalarios12m) } : {}),
        ...(salvarServicoPrincipal && servicoPayload
          ? { servicoPrincipal: { ...servicoPayload, descricaoItem: especieSel?.descricao_item, descricaoNbs: especieSel?.descricao_nbs } }
          : {})
      };
      if (activeCompany && Object.keys(taxProfilePatch).length > 0) {
        await api(`/api/companies/${activeCompany.id}`, {
          method: 'PUT',
          body: JSON.stringify({ taxProfile: taxProfilePatch })
        });
        onProfileSaved?.();
      }
      const data = await api('/api/calc/comparison', {
        method: 'POST',
        body: JSON.stringify({
          current: {
            regime: compInput.regime,
            operationType: compInput.operationType,
            valorMercadoria: compInput.operationType === 'MERCADORIA' ? val : 0,
            valorServico: compInput.operationType === 'SERVICO' ? val : 0,
            insumosCreditaveis: insumosInformados,
            rbt12: compInput.rbt12 ? parseMoney(compInput.rbt12) ?? undefined : undefined,
            folhaSalarios12m: compInput.folhaSalarios12m ? parseMoney(compInput.folhaSalarios12m) ?? undefined : undefined,
            anexoSimples: compInput.anexoSimples,
            sujeitoFatorR: compInput.operationType === 'SERVICO' && (compInput.anexoSimples === 'ANEXO_III' || compInput.anexoSimples === 'ANEXO_V'),
            isMeiCaminhoneiro: Boolean(activeCompany?.isMeiCaminhoneiro),
            lairMensal: compInput.lairMensal !== '' ? parseMoney(compInput.lairMensal) ?? undefined : undefined,
            creditosPisCofins: compInput.creditosPisCofins !== '' ? parseMoney(compInput.creditosPisCofins) ?? undefined : undefined,
            creditosIcms: compInput.creditosIcms !== '' ? parseMoney(compInput.creditosIcms) ?? undefined : undefined,
            issRetidoNaFonte: compInput.issRetidoNaFonte,
            excluirIssBasePisCofins: compInput.excluirIssBasePisCofins,
            ufOrigem: compInput.ufOrigem,
            ufDestino: compInput.ufDestino,
            municipio: compInput.municipio,
            municipioIbge: selectedMun?.codigoIbge || '',
            issOptionId: compInput.issOptionId || undefined,
            beneficioId: compInput.beneficioId || undefined,
            isImportado: compInput.isImportado,
            consumidorFinalNaoContribuinte: compInput.consumidorFinalNaoContribuinte,
            aliquotaIssPercent: compInput.issOptionId || selectedMun ? undefined : (compInput.aliquotaIss === '' ? undefined : parsePercent(compInput.aliquotaIss) ?? undefined),
            receitaAnualPf: compInput.receitaAnualPf === '' ? undefined : parseMoney(compInput.receitaAnualPf) ?? undefined,
            transporteEntregaApp: compInput.transporteEntregaApp,
            tipoEntidade: compInput.tipoEntidade || undefined,
            requisitosArt14Ctn: compInput.requisitosArt14Ctn === '' ? undefined : compInput.requisitosArt14Ctn === 'sim',
            isCebas: compInput.isCebas,
            folhaSalariosMensal: compInput.folhaSalariosMensal === '' ? undefined : parseMoney(compInput.folhaSalariosMensal) ?? undefined,
            aliquotaIcmsPercent: compInput.beneficioId || origState ? undefined : (compInput.aliquotaIcms === '' ? undefined : parsePercent(compInput.aliquotaIcms) ?? undefined)
          },
          exportacaoImune: compInput.exportacaoImune,
          ...(compInput.operationType === 'MERCADORIA' && compInput.mercadoriaReducaoPercent !== ''
            ? { mercadoriaReducao: { confirmado: true, reducaoPercent: Number(compInput.mercadoriaReducaoPercent), fundamento: 'enquadramento confirmado pelo usuário' } }
            : {}),
          reform: {
            ano: Number(compInput.ano),
            mes: Number(compInput.mes),
            aplicarTrava265: compInput.aplicarTrava265,
            baseCalculo: val,
            insumosCreditaveis: insumosInformados
          },
          ...(servicoPayload ? { servico: servicoPayload } : {}),
          ...(mercadoriaPayload ? { mercadoria: mercadoriaPayload } : {})
        })
      });
      setCompResult(data);

      // Quando o regime for Simples Nacional em 2027+, calcula automaticamente o cenário Híbrido
      if (showHibrido && compInput.regime === 'SIMPLES_NACIONAL' && Number(compInput.ano) >= 2027 && val > 0) {
        const dasEfetivo =
          data.current?.simplesDetails?.aliquotaEfetivaPercent ??
          (Number(s27.aliquotaEfetivaDasPercent) || 0);
        const h = await api('/api/calc/simples-2027', {
          method: 'POST',
          body: JSON.stringify({
            ...s27,
            percentualVendasB2B: parsePercent(s27.percentualVendasB2B) ?? 0,
            descontoComercialSemCreditoPercent: parsePercent(s27.descontoComercialSemCreditoPercent) ?? 0,
            anoSimulacao: Number(compInput.ano), mes: Number(compInput.mes), aplicarTrava265: compInput.aplicarTrava265,
            faturamentoMensal: val,
            anexoSimples: data.current?.simplesDetails?.anexoEfetivo || s27.anexoSimples,
            faixaSimples: data.current?.simplesDetails?.faixa || s27.faixaSimples,
            aliquotaEfetivaDasPercent: dasEfetivo,
            dasMensal: data.current?.dasSimples,
            acimaSublimite: Boolean(data.current?.simplesDetails?.excedeuSublimite),
            icmsForaDas: data.current?.simplesDetails?.icmsForaDas,
            issForaDas: data.current?.simplesDetails?.issForaDas,
            cppAnexoIv: data.current?.cppAnexoIv,
            insumosComCreditoPercent: Math.min(100, (insumosInformados / val) * 100),
            // Sem valor: o servidor usa a alíquota de CBS e IBS do ano simulado.
            aliquotaCreditoInsumosPercent: undefined,
            ...(servicoPayload ? { servico: servicoPayload } : {}),
            ...(mercadoriaPayload ? { mercadoria: mercadoriaPayload } : {})
          })
        });
        setS27Result(h);
      }
    } catch (err: any) {
      setError(err.message);
    } finally { setLoading(null); }
  };

  const runSimples2027 = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError(null);
    try {
      const data = await api('/api/calc/simples-2027', {
        method: 'POST',
        body: JSON.stringify(s27)
      });
      setS27Result(data);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const runRealEstate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError(null);
    setLoading('imoveis');
    try {
      const valorImovel = parseMoney(reInput.valorOperacao) ?? 0;
      if (!(valorImovel > 0)) throw new Error('Informe o valor da operação do imóvel.');
      if (reInput.operationType === 'VENDA' && reInput.aliquotaItbiPercent === '') {
        throw new Error('Informe a alíquota de ITBI do município do imóvel (%). Ela varia por cidade e não é presumida.');
      }
      if (temRedutorAjuste && !((parseMoney(reInput.redutorAjuste) ?? 0) > 0)) throw new Error('Informe o valor do redutor de ajuste, ou volte para "Não".');
      if (temCreditoImovel && !((parseMoney(reInput.creditosInsumos) ?? 0) > 0)) throw new Error('Informe o valor dos créditos, ou volte para "Não".');
      setPremissasImovel([
        temCreditoImovel ? `Créditos informados por você: ${brl(parseMoney(reInput.creditosInsumos) ?? 0)}.` : 'Sem créditos informados: créditos considerados R$ 0,00.',
        temRedutorAjuste ? `Redutor de ajuste informado: ${brl(parseMoney(reInput.redutorAjuste) ?? 0)}.` : 'Sem redutor de ajuste informado (R$ 0,00).',
        `Perfil do contribuinte veio do perfil da empresa (${REGIME_LABELS[activeCompany?.regime || ''] || 'empresa ativa'}), ajustável nesta simulação.`
      ]);
      const data = await api('/api/calc/real-estate', {
        method: 'POST',
        body: JSON.stringify({
          ...reInput,
          valorOperacao: valorImovel,
          redutorAjuste: temRedutorAjuste ? parseMoney(reInput.redutorAjuste) ?? 0 : 0,
          creditosInsumos: temCreditoImovel ? parseMoney(reInput.creditosInsumos) ?? 0 : 0,
          aliquotaItbiPercent: reInput.aliquotaItbiPercent === '' ? undefined : parsePercent(reInput.aliquotaItbiPercent) ?? undefined,
          mes: Number(reInput.mes), aplicarTrava265: reInput.aplicarTrava265,
          isResidentialRental: reInput.operationType === 'LOCACAO' ? reInput.propertyType !== 'USADO_COMERCIAL' : undefined
        })
      });
      setReResult(data);
    } catch (err: any) {
      setError(err.message);
    } finally { setLoading(null); }
  };

  const runCreditoPresumido = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError(null);
    setLoading('credito-presumido');
    try {
      const valor = parseMoney(cpInput.valorOperacao) ?? 0;
      if (!(valor > 0)) throw new Error('Informe o valor da operação para o crédito presumido de 2027.');
      const data = await api('/api/calc/credito-presumido-2027', {
        method: 'POST',
        body: JSON.stringify({
          valorOperacao: valor,
          enquadramentoDeclarado: cpInput.enquadramentoDeclarado || undefined,
          ano: 2027
        })
      });
      setCpResult(data);
    } catch (err: any) {
      setError(err.message);
    } finally { setLoading(null); }
  };

  const searchCatalog = async (q = catQuery, t = catType) => {
    setLoading('consulta');
    try {
      const data = await api<{ itens: any[] }>(`/api/catalogs/${t}?q=${encodeURIComponent(q)}`);
      setCatItems(data.itens || []);
    } catch (err: any) {
      setError(err.message);
    } finally { setLoading(null); }
  };

  useEffect(() => {
    if (tab === 'consulta') {
      searchCatalog(catQuery, catType);
    }
  }, [tab, catType]);

  const maxBar = compResult
    ? Math.max(compResult.current.totalTributos, compResult.reform.cargaTotalTransicao, 1)
    : 1;

  // Percentual com até 3 casas (ex.: IBS 0,054% do crédito presumido).
  const pct3 = (v: number | null | undefined) =>
    v === null || v === undefined
      ? '—'
      : `${Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 3 })}%`;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="tabs">
        <button className={`tab-btn ${tab === 'operacoes' ? 'active' : ''}`} onClick={() => setTab('operacoes')}>
          Operações (Produtos e Serviços)
        </button>
        <button className={`tab-btn ${tab === 'imoveis' ? 'active' : ''}`} onClick={() => setTab('imoveis')}>
          Imóveis
        </button>
        <button className={`tab-btn ${tab === 'consulta' ? 'active' : ''}`} onClick={() => setTab('consulta')}>
          Consulta Fiscal
        </button>
      </div>

      {error && (<div className="alert alert-error alert-with-icon" role="alert"><AlertTriangle size={22} aria-hidden="true" /><span>{error}</span></div>)}

      {/* TAB 1: OPERAÇÕES (ATUAL × REFORMA + SIMPLES HÍBRIDO CONTEXTUAL) */}
      {tab === 'operacoes' && (
        <>
          <form className="card" onSubmit={runComparison} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h2 style={{ margin: 0, fontSize: 16, display: 'flex', alignItems: 'center', gap: 10 }}><Calculator size={24} aria-hidden="true" /> Comparativo: Sistema Atual × Reforma Tributária</h2>
            {activeCompany && (
              <div className="plain-summary" role="status" style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                <span>
                  Usando o perfil de <strong>{activeCompany.nomeFantasia || activeCompany.razaoSocial}</strong>:{' '}
                  {REGIME_LABELS[compInput.regime] || compInput.regime} · {compInput.municipio}/{compInput.ufOrigem}
                  {compInput.regime === 'SIMPLES_NACIONAL' && profileRbt12 > 0 ? ` · faturamento 12 meses ${brl(profileRbt12)}` : ''}
                  {profileFolha > 0 ? ` · folha 12 meses ${brl(profileFolha)}` : ''}
                </span>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setShowAdjust(!showAdjust)}>
                  {showAdjust ? 'Usar o perfil' : 'Ajustar só nesta simulação'}
                </button>
              </div>
            )}
            <h3 className="form-step">1 · A operação</h3>
            <div className="grid-3">
              {showAdjust && (
              <div className="field">
                <label htmlFor="tax-field-1">Regime nesta simulação *</label>
                <select id="tax-field-1" value={compInput.regime} onChange={(e) => setCompInput({ ...compInput, regime: e.target.value })}>
                  {Object.entries(REGIME_LABELS).map(([k, l]) => (
                    <option key={k} value={k}>{l}</option>
                  ))}
                </select>
              </div>
              )}
              <div className="field">
                <label htmlFor="tax-field-2">Tipo de operação *</label>
                <select id="tax-field-2"
                  value={compInput.operationType}
                  onChange={(e) => {
                    const nextOp = e.target.value;
                    // Nao sobrescreve o anexo do perfil: ele e dado da empresa, nao do tipo de operacao.
                    setCompInput({ ...compInput, operationType: nextOp });
                  }}
                >
                  <option value="SERVICO">Serviço (NBS)</option>
                  <option value="MERCADORIA">Mercadoria (NCM)</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="tax-field-3">Ano da transição * <span className="field-hint">(padrão: 2027)</span></label>
                <select id="tax-field-3" value={compInput.ano} onChange={(e) => setCompInput({ ...compInput, ano: e.target.value })}>
                  {[2026, 2027, 2028, 2029, 2030, 2031, 2032, 2033].map((y) => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="tax-field-3b">Mês da competência *</label>
                <select id="tax-field-3b" value={compInput.mes} onChange={(e) => setCompInput({ ...compInput, mes: e.target.value })}>
                  {['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'].map((nome, i) => (
                    <option key={nome} value={i + 1}>{nome}</option>
                  ))}
                </select>
                <span className="field-hint">Em 2027, janeiro e fevereiro seguem o regime de 2026; CBS/IBS novos começam em março (decisão do STF ainda sem referendo).</span>
              </div>
              <div className="field" style={{ gridColumn: '1 / -1' }}>
                <label style={{ display: 'flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}>
                  <input type="checkbox" style={{ width: 'auto' }} checked={compInput.aplicarTrava265} onChange={(e) => setCompInput({ ...compInput, aplicarTrava265: e.target.checked })} />
                  Mostrar cenário com a meta de 26,5% da LC 214/2025 (não é automática; depende do Congresso)
                </label>
                <label style={{ display: 'flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}>
                  <input type="checkbox" style={{ width: 'auto' }} checked={compInput.exportacaoImune} onChange={(e) => setCompInput({ ...compInput, exportacaoImune: e.target.checked })} />
                  É exportação (imune de CBS/IBS e tributos de consumo; IRPJ/CSLL continuam)
                </label>
              </div>
              {compInput.operationType === 'MERCADORIA' && (
                <div className="field">
                  <label htmlFor="tax-field-merc-red">Redução de CBS/IBS da mercadoria (enquadramento confirmado)</label>
                  <select id="tax-field-merc-red" value={compInput.mercadoriaReducaoPercent} onChange={(e) => setCompInput({ ...compInput, mercadoriaReducaoPercent: e.target.value })}>
                    <option value="">Não sei / sem redução confirmada (alíquota cheia declarada)</option>
                    <option value="30">Redução de 30% confirmada</option>
                    <option value="60">Redução de 60% confirmada</option>
                    <option value="100">Alíquota zero confirmada</option>
                  </select>
                  <span className="field-hint">Vale para NCM específico, não para o capítulo inteiro.</span>
                </div>
              )}
              {compInput.regime === 'PESSOA_FISICA' && (
                <>
                  <div className="field">
                    <label htmlFor="tax-field-pf-receita">Sua receita bruta no ano (R$)</label>
                    <input id="tax-field-pf-receita" type="number" step="0.01" min="0" value={compInput.receitaAnualPf} onChange={(e) => setCompInput({ ...compInput, receitaAnualPf: e.target.value })} />
                    <span className="field-hint">Testa o nanoempreendedor (abaixo de 50% do teto do MEI, sem CBS/IBS). IRPF e INSS entram na conta.</span>
                  </div>
                  <div className="field">
                    <label style={{ display: 'flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}>
                      <input type="checkbox" style={{ width: 'auto' }} checked={compInput.transporteEntregaApp} onChange={(e) => setCompInput({ ...compInput, transporteEntregaApp: e.target.checked })} />
                      Transporte de passageiros ou entrega (conta 25% do bruto)
                    </label>
                  </div>
                </>
              )}
              {compInput.regime === 'IMUNE_ISENTA' && (
                <>
                  <div className="field">
                    <label htmlFor="tax-field-ent-tipo">Tipo de entidade</label>
                    <select id="tax-field-ent-tipo" value={compInput.tipoEntidade} onChange={(e) => setCompInput({ ...compInput, tipoEntidade: e.target.value })}>
                      <option value="">Não informado</option>
                      <option value="TEMPLO">Templo de qualquer culto</option>
                      <option value="PARTIDO_POLITICO">Partido político</option>
                      <option value="SINDICATO_TRABALHADORES">Sindicato de trabalhadores</option>
                      <option value="EDUCACAO_ASSISTENCIA_SOCIAL">Educação/assistência social sem fins lucrativos</option>
                      <option value="ISENTA_OUTRA">Outra entidade isenta (fora do art. 9º)</option>
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="tax-field-ent-art14">Cumpre os requisitos do art. 14 do CTN?</label>
                    <select id="tax-field-ent-art14" value={compInput.requisitosArt14Ctn} onChange={(e) => setCompInput({ ...compInput, requisitosArt14Ctn: e.target.value })}>
                      <option value="">Não sei / não confirmado</option>
                      <option value="sim">Sim</option>
                      <option value="nao">Não</option>
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="tax-field-ent-folha">Folha de salários do mês (R$)</label>
                    <input id="tax-field-ent-folha" type="number" step="0.01" min="0" value={compInput.folhaSalariosMensal} onChange={(e) => setCompInput({ ...compInput, folhaSalariosMensal: e.target.value })} />
                    <label style={{ display: 'flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}>
                      <input type="checkbox" style={{ width: 'auto' }} checked={compInput.isCebas} onChange={(e) => setCompInput({ ...compInput, isCebas: e.target.checked })} />
                      Tem CEBAS (trata das contribuições sobre a folha)
                    </label>
                  </div>
                </>
              )}
              <div className="field">
                <label htmlFor="tax-field-4">Valor da operação (R$) *</label>
                <input id="tax-field-4"
                  type="text"
                  inputMode="decimal"
                  value={compInput.valor}
                  onChange={(e) => setCompInput({ ...compInput, valor: sanitizeMoneyInput(e.target.value) })}
                />
              </div>
              <div className="field" style={{ gridColumn: '1 / -1' }}>
                <span style={{ fontWeight: 600 }}>Você tem compras que geram crédito nesta operação?</span>
                <div style={{ display: 'flex', gap: 16, marginTop: 6 }}>
                  <label style={{ display: 'flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}>
                    <input type="radio" name="tem-credito" style={{ width: 'auto' }} checked={!temCredito} onChange={() => setTemCredito(false)} />
                    Não (crédito R$ 0)
                  </label>
                  <label style={{ display: 'flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}>
                    <input type="radio" name="tem-credito" style={{ width: 'auto' }} checked={temCredito} onChange={() => setTemCredito(true)} />
                    Sim, vou informar
                  </label>
                </div>
                {temCredito && (
                  <>
                    <label htmlFor="tax-field-5" style={{ marginTop: 8 }}>Valor das compras que geram crédito (R$) *</label>
                    <input id="tax-field-5" type="text" inputMode="decimal" placeholder="Ex.: 4000" value={compInput.insumos} onChange={(e) => setCompInput({ ...compInput, insumos: e.target.value })} />
                    {didacticMode && <span className="field-hint">Compras com crédito de IBS/CBS{compInput.regime === 'LUCRO_REAL' ? ' ou PIS/COFINS' : ''} ligadas a esta operação.</span>}
                  </>
                )}
              </div>
              {((compInput.regime === 'SIMPLES_NACIONAL' && (!profileRbt12 || showAdjust)) || compInput.regime === 'LUCRO_REAL') && (
                <h3 className="form-step" style={{ gridColumn: '1 / -1' }}>2 · Só o que falta do seu regime</h3>
              )}
              {compInput.regime === 'SIMPLES_NACIONAL' && (!profileRbt12 || showAdjust) && (
                <>
                  <div className="field">
                    <label htmlFor="tax-field-6">Quanto faturou nos últimos 12 meses (RBT12, R$) *</label>
                    <input id="tax-field-6"
                      type="text"
                      inputMode="decimal"
                      placeholder="Ex.: 180000"
                      value={compInput.rbt12}
                      onChange={(e) => setCompInput({ ...compInput, rbt12: e.target.value })}
                    />
                    <span className="field-hint">{profileRbt12 ? 'Veio do perfil da empresa; ajuste só nesta simulação.' : 'Não está no perfil ainda. Informe uma vez — sem isso a faixa do Simples seria um chute.'}</span>
                    <Help term="RBT12">É a soma do faturamento dos últimos 12 meses. Ela define em qual faixa do Simples Nacional a empresa está e, portanto, a alíquota do DAS.</Help>
                  </div>
                  <div className="field">
                    <label htmlFor="tax-field-7">Tabela do Simples (anexo)</label>
                    <select id="tax-field-7"
                      value={compInput.anexoSimples}
                      onChange={(e) => setCompInput({ ...compInput, anexoSimples: e.target.value })}
                    >
                      <option value="ANEXO_I">Anexo I — Comércio</option>
                      <option value="ANEXO_II">Anexo II — Indústria</option>
                      <option value="ANEXO_III">Anexo III — Serviços</option>
                      <option value="ANEXO_IV">Anexo IV — Serviços (CPP fora)</option>
                      <option value="ANEXO_V">Anexo V — Serviços (Fator R &lt; 28%)</option>
                    </select>
                  </div>
                  {(compInput.operationType === 'SERVICO' || compInput.anexoSimples === 'ANEXO_IV') && (!profileFolha || showAdjust) && (
                    <div className="field">
                      <label htmlFor="tax-field-6b">Folha de salários dos últimos 12 meses (R$)</label>
                      <input id="tax-field-6b" type="text" inputMode="decimal" placeholder="Ex.: 120000 (vazio = sem folha informada)"
                        value={compInput.folhaSalarios12m}
                        onChange={(e) => setCompInput({ ...compInput, folhaSalarios12m: e.target.value })} />
                      <span className="field-hint">{profileFolha ? 'Veio do perfil da empresa.' : 'Define o Fator R e a CPP do Anexo IV. Vazio é declarado como sem folha informada.'}</span>
                    </div>
                  )}
                  {(!profileRbt12 || !profileFolha) && (
                    <div className="field" style={{ gridColumn: '1 / -1' }}>
                      <label style={{ display: 'flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}>
                        <input type="checkbox" style={{ width: 'auto' }} checked={saveToProfile} onChange={(e) => setSaveToProfile(e.target.checked)} />
                        Salvar o faturamento informado no perfil da empresa, para não perguntar de novo
                      </label>
                    </div>
                  )}
                </>
              )}
              {compInput.regime === 'SIMPLES_NACIONAL' && showAdjust && profileRbt12 > 0 && (
                <div className="field">
                  <label htmlFor="tax-field-7b">Tabela do Simples (anexo) nesta simulação</label>
                  <select id="tax-field-7b" value={compInput.anexoSimples} onChange={(e) => setCompInput({ ...compInput, anexoSimples: e.target.value })}>
                    <option value="ANEXO_I">Anexo I — Comércio</option>
                    <option value="ANEXO_II">Anexo II — Indústria</option>
                    <option value="ANEXO_III">Anexo III — Serviços</option>
                    <option value="ANEXO_IV">Anexo IV — Serviços (CPP fora)</option>
                    <option value="ANEXO_V">Anexo V — Serviços (Fator R &lt; 28%)</option>
                  </select>
                </div>
              )}
              {compInput.regime === 'LUCRO_REAL' && (
                <div className="field">
                  <label htmlFor="tax-field-8">Lucro do mês antes do Imposto de Renda (LAIR, R$) *</label>
                  <input id="tax-field-8"
                    type="text"
                    inputMode="decimal"
                    placeholder="Ex.: 3000 (pode ser zero ou negativo)"
                    value={compInput.lairMensal}
                    onChange={(e) => setCompInput({ ...compInput, lairMensal: e.target.value })}
                  />
                  <span className="field-hint">Obrigatório no Lucro Real.</span>
                  <Help term="LAIR">Lucro Antes do Imposto de Renda: quanto sobrou no mês antes de pagar IRPJ e CSLL. No Lucro Real, o imposto incide sobre esse lucro, não sobre o faturamento.</Help>
                </div>
              )}
              {(compInput.operationType === 'MERCADORIA' || showAdjust) && (
                <h3 className="form-step" style={{ gridColumn: '1 / -1' }}>{compInput.operationType === 'MERCADORIA' ? '3 · Para onde a mercadoria vai' : '3 · Onde o serviço é prestado'}</h3>
              )}
              {showAdjust && (
              <div className="field">
                <label htmlFor="tax-field-9">Estado de origem (UF) nesta simulação *</label>
                <select id="tax-field-9" value={compInput.ufOrigem} onChange={(e) => handleOrigUfChange(e.target.value)}>
                  {states.map((s) => (
                    <option key={s.uf} value={s.uf}>
                      {s.uf} — {s.nome} ({s.aliquotaInternaPercent}%{s.fecopPercent > 0 ? ` + ${s.fecopPercent}% FECP` : ''})
                    </option>
                  ))}
                </select>
              </div>
              )}
              {compInput.operationType === 'MERCADORIA' ? (
                <>
                  <div className="field">
                    <label htmlFor="tax-field-10">Estado de destino (UF) *</label>
                    <select id="tax-field-10"
                      value={compInput.ufDestino}
                      onChange={(e) => setCompInput({ ...compInput, ufDestino: e.target.value })}
                    >
                      {states.map((s) => (
                        <option key={s.uf} value={s.uf}>
                          {s.uf} — {s.nome}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field conditional-field">
                    <label htmlFor="tax-field-11">Código do produto (NCM de 8 dígitos, opcional)</label>
                    <input id="tax-field-11" inputMode="numeric" maxLength={8} placeholder="Ex.: 30049099" value={ncm8}
                      onChange={(e) => setNcm8(e.target.value.replace(/\D/g, '').slice(0, 8))} />
                    <span className="field-hint">
                      {ncm8.length === 8
                        ? 'Consulte o enquadramento e confirme a descrição: redução só entra com confirmação sua.'
                        : 'Sem o código completo, o cálculo usa a regra geral, sem redução específica do produto (premissa declarada).'}
                    </span>
                    {ncm8.length === 8 && (
                      <button type="button" className="btn btn-outline btn-sm" onClick={() => consultarNcmProduto()}>
                        Consultar enquadramento da NCM
                      </button>
                    )}
                    <Help term="NCM">Nomenclatura Comum do Mercosul: o código de 8 dígitos que identifica o produto. Os 2 primeiros dígitos são o capítulo; reduções e alíquota zero da Reforma dependem do código completo.</Help>
                  </div>
                  {showAdjust && origState?.beneficios?.length > 0 && (
                    <div className="field">
                      <label htmlFor="tax-field-12">Benefício estadual ({origState.uf})</label>
                      <select id="tax-field-12"
                        value={compInput.beneficioId}
                        onChange={(e) => setCompInput({ ...compInput, beneficioId: e.target.value })}
                      >
                        <option value="">Sem benefício (regra geral)</option>
                        {origState.beneficios.map((b: any) => (
                          <option key={b.id} value={b.id}>
                            {b.nome}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                  {isInter && (
                    <div className="field" style={{ gridColumn: '1 / -1', flexDirection: 'row', gap: 18, flexWrap: 'wrap', alignItems: 'center' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          style={{ width: 'auto' }}
                          checked={compInput.consumidorFinalNaoContribuinte}
                          onChange={(e) =>
                            setCompInput({ ...compInput, consumidorFinalNaoContribuinte: e.target.checked })
                          }
                        />
                        Quem compra é consumidor final em outro Estado e não é contribuinte de ICMS (calcula a diferença de ICMS, o DIFAL, para {destState?.uf})
                      </label>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          style={{ width: 'auto' }}
                          checked={compInput.isImportado}
                          onChange={(e) => setCompInput({ ...compInput, isImportado: e.target.checked })}
                        />
                        Produto importado (alíquota interestadual 4%)
                      </label>
                      {compInput.isImportado && (
                        <span className="field-hint">
                          Isso é só o ICMS interestadual. A base de CBS/IBS na importação de bens
                          (taxas do Ato Conjunto RFB/CGIBS nº 19/2026, informadas em DUIMP/DIR)
                          não é calculada aqui; informe a base já composta.
                        </span>
                      )}
                    </div>
                  )}
                </>
              ) : (
                showAdjust ? (
                <>
                  <div className="field">
                    <label htmlFor="tax-field-13">Cidade onde o serviço é prestado (ISS) *</label>
                    <select id="tax-field-13" value={municipioForaCatalogo ? '__OUTRA__' : compInput.municipio} onChange={(e) => { if (e.target.value === '__OUTRA__') setCompInput({ ...compInput, municipio: '', aliquotaIss: '' }); else handleCompMunChange(e.target.value); }}>
                      <option value="__OUTRA__">Outra cidade (fora do catálogo — vou informar a alíquota)</option>
                      {ufMuns.map((m) => (
                        <option key={m.codigoIbge} value={m.nome}>
                          {m.nome} (padrão {m.aliquotaPadraoPercent}%)
                        </option>
                      ))}
                    </select>
                  </div>
                  {(municipioForaCatalogo || compInput.municipio === '') && (
                    <>
                      <div className="field">
                        <label htmlFor="tax-field-13b">Nome da cidade (fora do catálogo)</label>
                        <input id="tax-field-13b" value={compInput.municipio} onChange={(e) => setCompInput({ ...compInput, municipio: e.target.value })} placeholder="Ex.: Cariacica" />
                      </div>
                      <div className="field">
                        <label htmlFor="tax-field-13c">Alíquota de ISS da lei municipal (%) *</label>
                        <input id="tax-field-13c" type="number" step="0.01" min="0" max="5" value={compInput.aliquotaIss} onChange={(e) => setCompInput({ ...compInput, aliquotaIss: e.target.value })} />
                        <span className="field-hint">Sem catálogo, nenhuma alíquota de outra cidade é usada.</span>
                      </div>
                    </>
                  )}
                  {selectedMun?.opcoes?.length > 0 && (
                    <div className="field" style={{ gridColumn: '1 / -1' }}>
                      <label htmlFor="tax-field-14">Faixa / Categoria de ISS ({selectedMun.nome}/{selectedMun.uf})</label>
                      <select id="tax-field-14" value={compInput.issOptionId} onChange={(e) => handleCompIssOption(e.target.value)}>
                        <option value="">Padrão do município ({selectedMun.aliquotaPadraoPercent}%)</option>
                        {selectedMun.opcoes.map((o: any) => (
                          <option key={o.id} value={o.id}>
                            {o.categoria} — {o.aliquotaPercent}% ({o.observacao})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </>
                ) : null
              )}
            </div>
            {compInput.operationType === 'MERCADORIA' && ncmConsulta && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <ResultadoNcm r={ncmConsulta} />
                {ncmConsulta.matches?.length > 0 && (
                  <div className="field">
                    <label htmlFor="ncm-item-sel">Qual descrição é a do seu produto?</label>
                    <select id="ncm-item-sel" value={ncmItemSel}
                      onChange={(e) => { setNcmItemSel(e.target.value); setNcmConfirmado(false); consultarNcmProduto(e.target.value); }}>
                      <option value="">Ainda não sei / não confirmar</option>
                      {ncmConsulta.matches.map((m: any) => (
                        <option key={m.id} value={m.id}>
                          {m.anexo ? `Anexo ${m.anexo} item ${m.item}` : `Art. ${m.artigo}`} — {String(m.textoItem).slice(0, 90)}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="grid-2">
                  <div className="field"><label htmlFor="ncm-comprador">Quem compra?</label>
                    <select id="ncm-comprador" value={ncmComprador} onChange={(e) => setNcmComprador(e.target.value)}>
                      <option value="">Não informar</option>
                      <option value="comum">Comprador comum</option>
                      <option value="publico_cebas_sus">Órgão público / entidade Cebas-SUS</option>
                      <option value="administracao_publica">Administração pública</option>
                    </select></div>
                  <div className="field"><label htmlFor="ncm-agro">Destinação agropecuária/aquícola?</label>
                    <select id="ncm-agro" value={ncmDestinacaoAgro} onChange={(e) => setNcmDestinacaoAgro(e.target.value)}>
                      <option value="">Não informar</option><option value="true">Sim</option><option value="false">Não</option>
                    </select></div>
                  <div className="field"><label htmlFor="ncm-registro">Registro exigido (Anvisa/MAPA) regular?</label>
                    <select id="ncm-registro" value={ncmRegistro} onChange={(e) => setNcmRegistro(e.target.value)}>
                      <option value="">Não informar</option><option value="true">Sim</option><option value="false">Não</option>
                    </select></div>
                  <div className="field"><label htmlFor="ncm-med">É medicamento registrado/manipulação?</label>
                    <select id="ncm-med" value={ncmMedicamento} onChange={(e) => setNcmMedicamento(e.target.value)}>
                      <option value="">Não informar</option><option value="true">Sim</option><option value="false">Não</option>
                    </select></div>
                  <div className="field"><label htmlFor="ncm-menstrual">É produto de saúde menstrual (absorvente/coletor)?</label>
                    <select id="ncm-menstrual" value={ncmSaudeMenstrual} onChange={(e) => setNcmSaudeMenstrual(e.target.value)}>
                      <option value="">Não informar</option><option value="true">Sim</option><option value="false">Não</option>
                    </select></div>
                </div>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => consultarNcmProduto()}>
                  Atualizar com estas respostas
                </button>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontSize: 13 }}>
                  <input type="checkbox" style={{ width: 'auto' }} checked={ncmConfirmado}
                    disabled={!ncmItemSel} onChange={(e) => setNcmConfirmado(e.target.checked)} />
                  Confirmo que a descrição escolhida é a do meu produto e as condições acima valem para esta operação.
                  Sem confirmação, o cálculo fica integral.
                </label>
              </div>
            )}
            {compInput.operationType === 'SERVICO' && (
              <div style={{ border: '1px solid var(--outline-variant)', borderRadius: 12, padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <span style={{ fontWeight: 700, fontSize: 13.5 }}>
                  Qual é o serviço?
                  <Help term="espécie do serviço">O tipo é o item da lista da LC 116/2003; a espécie é o código NBS dentro desse tipo. É a espécie que define se há redução de IBS/CBS na Reforma e qual o fundamento.</Help>
                </span>
                <div className="grid-2">
                  <div className="field" style={{ position: 'relative' }}>
                    <label htmlFor="servico-tipo">Tipo de serviço (item LC 116)</label>
                    <input id="servico-tipo" placeholder="Ex.: contabilidade ou 17.19" value={tipoQuery}
                      onChange={(e) => { setTipoQuery(e.target.value); if (tipoSel) { setTipoSel(null); limparEspecie(); } }} />
                    {tipoSel && <button type="button" className="btn btn-ghost btn-sm" onClick={limparTipo}>Limpar tipo</button>}
                    {tipoResults.length > 0 && (
                      <div role="listbox" aria-label="Tipos de serviço encontrados" style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 6 }}>
                        {tipoResults.map((t) => (
                          <button key={t.item} type="button" className="btn btn-outline btn-sm" style={{ textAlign: 'left', justifyContent: 'flex-start' }}
                            onClick={() => { setTipoSel(t); suppressTipoSearch.current = true; setTipoQuery(`${t.item} — ${t.descricao_item}`); setTipoResults([]); limparEspecie(); }}>
                            {t.item} — {t.descricao_item} ({t.especiesCount} espécie{t.especiesCount === 1 ? '' : 's'})
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="field" style={{ position: 'relative' }}>
                    <label htmlFor="servico-especie">Espécie do serviço (NBS)</label>
                    <input id="servico-especie" placeholder={tipoSel ? 'Buscar espécie neste tipo' : 'Ex.: serviços de contabilidade ou 1.1302.21.00'} value={especieQuery}
                      onChange={(e) => { setEspecieQuery(e.target.value); if (especieSel) { setEspecieSel(null); setCClassSel(''); setServicoConfirmado(false); } }} />
                    {especieSel && <button type="button" className="btn btn-ghost btn-sm" onClick={limparEspecie}>Limpar espécie</button>}
                    {especieResults.length > 0 && !especieSel && (
                      <div role="listbox" aria-label="Espécies de serviço encontradas" style={{ display: 'flex', flexDirection: 'column', gap: 4, marginTop: 6 }}>
                        {especieResults.map((esp) => (
                          <button key={`${esp.item}-${esp.nbs}`} type="button" className="btn btn-outline btn-sm" style={{ textAlign: 'left', justifyContent: 'flex-start' }}
                            onClick={() => escolherEspecie(esp)}>
                            {esp.nbs} — {esp.descricao_nbs}{tipoSel ? '' : ` (item ${esp.item})`}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                {baseServicosAusente && (
                  <div className="alert alert-warning" role="note">
                    Base de serviços não gerada nesta máquina: o seletor de tipo/espécie
                    fica indisponível e o cálculo sai pela regra geral, sem redução.
                    Para gerar a base, siga <code>docs/base-de-servicos.md</code>{' '}
                    (planilha oficial do Anexo VIII + gerador local) e reinicie.
                  </div>
                )}
                {!especieSel && !baseServicosAusente && (
                  <span className="field-hint">Sem espécie escolhida: regra geral, sem redução.</span>
                )}
                {especieSel && (
                  <div className="plain-summary" role="status" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <span>
                      <strong>Item {especieSel.item}</strong> — {especieSel.descricao_item}<br />
                      <strong>NBS {especieSel.nbs}</strong> — {especieSel.descricao_nbs}<br />
                      cIndOp: {especieSel.indops.map((i) => `${i.cindop} (${i.local_incidencia_ibs})`).join('; ') || '—'}
                      {' · '}base preliminar Anexo VIII v1.02.00 (orientativa, não vinculante)
                    </span>
                    {especieSel.cclasstribs.length > 1 ? (
                      <fieldset style={{ border: 'none', margin: 0, padding: 0 }}>
                        <legend style={{ fontWeight: 600, fontSize: 13 }}>
                          Esta espécie tem {especieSel.cclasstribs.length} classificações possíveis. Qual vale para esta operação?
                        </legend>
                        {especieSel.cclasstribs.map((c) => (
                          <label key={c.codigo} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', cursor: 'pointer', marginTop: 6 }}>
                            <input type="radio" name="cclasstrib-especie" style={{ width: 'auto', marginTop: 3 }}
                              checked={cClassSel === c.codigo}
                              onChange={() => { setCClassSel(c.codigo); setServicoConfirmado(false); }} />
                            <span>
                              CST {c.cst} · cClassTrib {c.codigo} · redução IBS {c.reducao_ibs_pct ?? 0}% / CBS {c.reducao_cbs_pct ?? 0}%
                              {c.fundamento ? ` · ${c.fundamento}` : ''}
                              {c.aceito_nfse === false ? ' · não aceito na NFS-e (quarentena)' : ''}
                              <br /><span style={{ fontSize: 12 }}>{c.nome}</span>
                            </span>
                          </label>
                        ))}
                      </fieldset>
                    ) : cClassEfetivo && (
                      <span>
                        CST {cClassEfetivo.cst} · cClassTrib {cClassEfetivo.codigo} · redução IBS {cClassEfetivo.reducao_ibs_pct ?? 0}% / CBS {cClassEfetivo.reducao_cbs_pct ?? 0}%
                        {cClassEfetivo.fundamento ? ` · ${cClassEfetivo.fundamento}` : ''}
                        {cClassEfetivo.aceito_nfse === false ? ' · não aceito na NFS-e (quarentena): redução não aplicada' : ''}
                      </span>
                    )}
                    {cClassEfetivo && (especieSel.alternativas_condicionais || Number(cClassEfetivo.reducao_ibs_pct) > 0 || Number(cClassEfetivo.reducao_cbs_pct) > 0) && (
                      <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', cursor: 'pointer' }}>
                        <input type="checkbox" style={{ width: 'auto', marginTop: 3 }} checked={servicoConfirmado}
                          onChange={(e) => setServicoConfirmado(e.target.checked)} />
                        <span>
                          Confirmo que esta operação se enquadra nesta classificação
                          {cClassEfetivo.fundamento ? ` (${cClassEfetivo.fundamento})` : ''}.
                          {!servicoConfirmado && (Number(cClassEfetivo.reducao_ibs_pct) > 0 || Number(cClassEfetivo.reducao_cbs_pct) > 0)
                            ? ' Sem confirmar, o cálculo sai integral, sem a redução.'
                            : ''}
                        </span>
                      </label>
                    )}
                    {activeCompany && (
                      <label style={{ display: 'flex', gap: 8, alignItems: 'center', cursor: 'pointer' }}>
                        <input type="checkbox" style={{ width: 'auto' }} checked={salvarServicoPrincipal}
                          onChange={(e) => setSalvarServicoPrincipal(e.target.checked)} />
                        Salvar como serviço principal da empresa
                      </label>
                    )}
                  </div>
                )}
              </div>
            )}
            {isSimplesHibridoElegivel && (
              <div
                style={{
                  background: 'var(--surface-low)',
                  border: '1px solid var(--outline-variant)',
                  borderRadius: 12,
                  padding: 12,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: 13, fontWeight: 700, color: 'var(--primary)' }}>
                    <input
                      type="checkbox"
                      style={{ width: 'auto' }}
                      checked={showHibrido}
                      onChange={(e) => setShowHibrido(e.target.checked)}
                    />
                    <Sparkles size={15} />
                    Comparar com a opção de pagar CBS e IBS fora da guia (Simples híbrido, {compInput.ano})
                  </label>
                </div>
                {showHibrido && (
                  <div className="grid-2">
                    <div className="field">
                      <label htmlFor="tax-field-15">Vendas para empresas (B2B, %) *</label>
                      <input id="tax-field-15"
                        type="text"
                        inputMode="decimal"
                        value={s27.percentualVendasB2B}
                        onChange={(e) => setS27({ ...s27, percentualVendasB2B: e.target.value })}
                      />
                    </div>
                    <div className="field">
                      <label htmlFor="tax-field-16">Desconto que cliente empresa exigiria sem crédito (%, vazio = 0)</label>
                      <input id="tax-field-16"
                        type="text"
                        inputMode="decimal"
                        value={s27.descontoComercialSemCreditoPercent}
                        onChange={(e) => setS27({ ...s27, descontoComercialSemCreditoPercent: e.target.value })}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button className="btn btn-primary" type="submit" disabled={loading === 'operacoes'} aria-busy={loading === 'operacoes'}>
                <Calculator size={16} />
                {loading === 'operacoes' ? 'Calculando…' : 'Calcular operação'}
              </button>
            </div>
          </form>

          {compResult && (
            <div ref={resultRef} className="card print-area" style={{ display: 'flex', flexDirection: 'column', gap: 14 }} aria-live="polite">
              <div className="plain-summary" role="status">
                <strong>Em resumo:</strong>{' '}
                {compResult.differenceAmount > 0
                  ? `nesta operação, você pagaria ${brl(compResult.differenceAmount)} a mais em ${compResult.reform.ano} do que paga hoje`
                  : compResult.differenceAmount < 0
                    ? `nesta operação, você pagaria ${brl(Math.abs(compResult.differenceAmount))} a menos em ${compResult.reform.ano} do que paga hoje`
                    : `nesta operação, o total em ${compResult.reform.ano} fica igual ao de hoje`}
                {' '}(hoje {brl(compResult.current.totalTributos)}; na Reforma, {brl(compResult.reform.cargaTotalTransicao)}).
                Os detalhes e a memória de cálculo estão logo abaixo.
                {premissas.length > 0 && (
                  <ul style={{ margin: '8px 0 0', paddingLeft: 18 }}>
                    {premissas.map((p, i) => <li key={i}>{p}</li>)}
                  </ul>
                )}
                {compResult.mercadoriaAplicada && (
                  <div className="alert alert-info" role="note">
                    {compResult.mercadoriaAplicada.premissa
                      ? `Produto: ${compResult.mercadoriaAplicada.premissa}`
                      : <>Produto aplicado: NCM {compResult.mercadoriaAplicada.ncm} · CST {compResult.mercadoriaAplicada.cst} ·
                        cClassTrib {compResult.mercadoriaAplicada.cClassTrib} ·{' '}
                        {compResult.mercadoriaAplicada.reducaoAplicada
                          ? `redução IBS ${compResult.mercadoriaAplicada.reducaoIbsPercent}% / CBS ${compResult.mercadoriaAplicada.reducaoCbsPercent}% (${compResult.mercadoriaAplicada.fundamento || 'fundamento na base'})`
                          : compResult.mercadoriaAplicada.motivoReducaoNaoAplicada}
                        {' '}· {compResult.mercadoriaAplicada.versaoBase}</>}
                  </div>
                )}
                {compResult.servicoAplicado && (
                  <div style={{ marginTop: 8 }}>
                    Espécie aplicada: item {compResult.servicoAplicado.item} x NBS {compResult.servicoAplicado.nbs} ·
                    CST {compResult.servicoAplicado.cst} · cClassTrib {compResult.servicoAplicado.cClassTrib} ·{' '}
                    {compResult.servicoAplicado.reducaoAplicada
                      ? `redução IBS ${compResult.servicoAplicado.reducaoIbsPercent}% / CBS ${compResult.servicoAplicado.reducaoCbsPercent}% (${compResult.servicoAplicado.fundamento || 'fundamento na base'})`
                      : compResult.servicoAplicado.motivoReducaoNaoAplicada}
                    {' '}· base preliminar {compResult.servicoAplicado.versaoBase}
                  </div>
                )}
              </div>
              <div className="no-print" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => saveSimulation('operacoes')}>
                  <Save size={15} /> Salvar cálculo
                </button>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => window.print()}>
                  <Printer size={15} /> Imprimir / PDF
                </button>
              </div>
              {savedMsg && (<div className="alert alert-success no-print alert-with-icon" role="status"><CheckCircle2 size={22} aria-hidden="true" /><span>{savedMsg}</span></div>)}
              <div className="grid-3">
                <div className="kpi-card">
                  <div className="kpi-label">Sistema Atual</div>
                  <div className="kpi-value">{brl(compResult.current.totalTributos)}</div>
                  <div style={{ fontSize: 12, color: 'var(--on-surface-variant)' }}>
                    Carga efetiva: {pct(compResult.current.cargaEfetivaPercent)}
                  </div>
                </div>
                <div className="kpi-card">
                  <div className="kpi-label">Reforma ({compResult.reform.ano}){compResult.reform.optouRegimeRegular === false && compResult.reform.ano >= 2027 ? (compResult.current.simplesDetails?.excedeuSublimite ? ' guia do Simples + IBS por fora' : ' na guia do Simples') : ''}</div>
                  <div className="kpi-value">{brl(compResult.reform.cargaTotalTransicao)}</div>
                  <div style={{ fontSize: 12, color: 'var(--on-surface-variant)' }}>
                    Carga efetiva: {pct(compResult.reform.cargaEfetivaPercent)}
                  </div>
                </div>
                <div className="kpi-card">
                  <div className="kpi-label">Diferença (Reforma − Atual)</div>
                  <div
                    className="kpi-value"
                    style={{ color: compResult.differenceAmount > 0 ? 'var(--error)' : 'var(--tertiary)' }}
                  >
                    {compResult.differenceAmount > 0 ? '+' : ''}
                    {brl(compResult.differenceAmount)}
                  </div>
                </div>
              </div>

              <div>
                <div className="bar-row">
                  <div className="bar-meta">
                    <span>Atual</span>
                    <span className="tnum">{brl(compResult.current.totalTributos)}</span>
                  </div>
                  <div className="bar-track">
                    <div
                      className="bar-fill"
                      style={{
                        width: `${Math.min(100, (compResult.current.totalTributos / maxBar) * 100)}%`,
                        background: 'var(--primary)'
                      }}
                    />
                  </div>
                </div>
                <div className="bar-row">
                  <div className="bar-meta">
                    <span>Reforma ({compResult.reform.ano})</span>
                    <span className="tnum">{brl(compResult.reform.cargaTotalTransicao)}</span>
                  </div>
                  <div className="bar-track">
                    <div
                      className="bar-fill"
                      style={{
                        width: `${Math.min(100, (compResult.reform.cargaTotalTransicao / maxBar) * 100)}%`,
                        background: 'var(--coral)'
                      }}
                    />
                  </div>
                </div>
              </div>

              {compResult.current.regionalApplied && (
                <div className="grid-3">
                  {compInput.operationType === 'MERCADORIA' ? (
                    <>
                      <div className="kpi-card">
                        <div className="kpi-label">ICMS ({compResult.current.regionalApplied.ufOrigem} → {compResult.current.regionalApplied.ufDestino})</div>
                        <div className="kpi-value">{brl(compResult.current.icms)}</div>
                        <div style={{ fontSize: 12, color: 'var(--on-surface-variant)' }}>
                          Alíquota aplicada: {pct(compResult.current.regionalApplied.icmsPercent)}
                        </div>
                      </div>
                      <div className="kpi-card">
                        <div className="kpi-label">DIFAL (diferença de ICMS para {compResult.current.regionalApplied.ufDestino})</div>
                        <div className="kpi-value">{brl(compResult.current.difal || 0)}</div>
                      </div>
                      <div className="kpi-card">
                        <div className="kpi-label">Benefício fiscal</div>
                        <div style={{ fontSize: 13, fontWeight: 700, marginTop: 6 }}>
                          {compResult.current.regionalApplied.beneficio || 'Regra geral'}
                        </div>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="kpi-card">
                        <div className="kpi-label">ISS ({compResult.current.regionalApplied.municipio || compResult.current.regionalApplied.ufOrigem})</div>
                        <div className="kpi-value">{brl(compResult.current.iss)}</div>
                        <div style={{ fontSize: 12, color: 'var(--on-surface-variant)' }}>
                          Alíquota aplicada: {pct(compResult.current.regionalApplied.issPercent)}
                        </div>
                      </div>
                      <div className="kpi-card">
                        <div className="kpi-label">PIS + COFINS</div>
                        <div className="kpi-value">{brl((compResult.current.pis || 0) + (compResult.current.cofins || 0))}</div>
                      </div>
                      <div className="kpi-card">
                        <div className="kpi-label">IRPJ + CSLL</div>
                        <div className="kpi-value">{brl((compResult.current.irpj || 0) + (compResult.current.irpjAdicional || 0) + (compResult.current.csll || 0))}</div>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* Memória de Cálculo detalhada — sempre renderizada */}
              <div className="grid-2 memory-grid" style={{ gap: 16 }}>
                <div>
                  <h4 style={{ margin: '0 0 8px', fontSize: 13.5, color: 'var(--primary)' }}>
                    Memória de cálculo — Hoje
                  </h4>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Tributo / Etapa</th>
                          <th>Cálculo</th>
                          <th style={{ textAlign: 'right' }}>Valor</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(compResult.current.memoriaCalculo || []).map((m: any, i: number) => (
                          <tr key={i}>
                            <td style={{ fontWeight: 600 }}>{m.label}</td>
                            <td className="tnum" style={{ fontSize: 12, color: 'var(--on-surface-variant)' }}>{m.formula}</td>
                            <td className="tnum" style={{ textAlign: 'right', whiteSpace: 'nowrap', color: m.valor < 0 ? 'var(--tertiary)' : undefined }}>
                              {m.isPercent ? pct(m.valor) : brl(m.valor)}
                            </td>
                          </tr>
                        ))}
                        <tr>
                          <td colSpan={2} style={{ fontWeight: 700 }}>Total atual</td>
                          <td className="tnum" style={{ textAlign: 'right', fontWeight: 700 }}>
                            {brl(compResult.current.totalTributos)}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
                <div>
                  <h4 style={{ margin: '0 0 8px', fontSize: 13.5, color: 'var(--coral-on-container)' }}>
                    Memória de cálculo — Reforma ({compResult.reform.ano})
                  </h4>
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Tributo / Etapa</th>
                          <th>Cálculo</th>
                          <th style={{ textAlign: 'right' }}>Valor</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(compResult.reform.memoriaCalculo || []).map((m: any, i: number) => (
                          <tr key={i}>
                            <td style={{ fontWeight: 600 }}>{m.label}</td>
                            <td className="tnum" style={{ fontSize: 12, color: 'var(--on-surface-variant)' }}>{m.formula}</td>
                            <td className="tnum" style={{ textAlign: 'right', whiteSpace: 'nowrap', color: m.valor < 0 ? 'var(--tertiary)' : undefined }}>
                              {brl(m.valor)}
                            </td>
                          </tr>
                        ))}
                        <tr>
                          <td colSpan={2} style={{ fontWeight: 700 }}>Total na Reforma</td>
                          <td className="tnum" style={{ textAlign: 'right', fontWeight: 700 }}>
                            {brl(compResult.reform.cargaTotalTransicao)}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {[...(compResult.current.observacoesLegais || []), ...(compResult.reform.observacoesLegais || [])].map(
                (obs: string, i: number) => (
                  <div key={i} className="field-hint">{obs}</div>
                )
              )}
            </div>
          )}

          {isSimplesHibridoElegivel && showHibrido && s27Result?.valido && (
            <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Sparkles size={18} color="var(--primary)" />
                <h3 style={{ margin: 0, fontSize: 15 }}>
                  Opção da empresa: guia única × Simples híbrido ({s27Result.anoSimulacao})
                </h3>
              </div>
              <div className="alert alert-success">
                <div style={{ fontWeight: 700, marginBottom: 4 }}>{s27Result.veredito}</div>
                <div>{s27Result.detalhesVeredito}</div>
              </div>
              <div className="grid-2">
                <div className="kpi-card">
                  <div className="kpi-label">{s27Result.cenarioA.nome}</div>
                  <div className="kpi-value">{brl(s27Result.cenarioA.cargaTributariaTotal)}/mês</div>
                  <div style={{ fontSize: 12, color: 'var(--on-surface-variant)' }}>
                    Crédito B2B repassável: {brl(s27Result.cenarioA.creditoRepassavelClienteB2B)}
                  </div>
                  {s27Result.cenarioA.perdaComercialB2B > 0 && (
                    <div style={{ fontSize: 12, color: 'var(--on-surface-variant)' }}>
                      Desconto comercial informado, fora da conta: {brl(s27Result.cenarioA.perdaComercialB2B)}/mês
                    </div>
                  )}
                </div>
                <div className="kpi-card">
                  <div className="kpi-label">{s27Result.cenarioB.nome}</div>
                  <div className="kpi-value">{brl(s27Result.cenarioB.cargaTributariaTotal)}/mês</div>
                  <div style={{ fontSize: 12, color: 'var(--on-surface-variant)' }}>
                    Crédito B2B repassável: {brl(s27Result.cenarioB.creditoRepassavelClienteB2B)}
                  </div>
                </div>
              </div>
              {s27Result.memoriaCalculo?.length > 0 && (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Etapa (Simples Por Dentro × Híbrido)</th>
                        <th>Fórmula</th>
                        <th style={{ textAlign: 'right' }}>Valor</th>
                      </tr>
                    </thead>
                    <tbody>
                      {s27Result.memoriaCalculo.map((m: any, i: number) => (
                        <tr key={i}>
                          <td style={{ fontWeight: 600 }}>{m.label}</td>
                          <td className="tnum" style={{ fontSize: 12, color: 'var(--on-surface-variant)' }}>{m.formula}</td>
                          <td className="tnum" style={{ textAlign: 'right', whiteSpace: 'nowrap', color: m.valor < 0 ? 'var(--tertiary)' : undefined }}>
                            {brl(m.valor)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Crédito presumido 2027 — só com enquadramento declarado */}
          <form className="card" onSubmit={runCreditoPresumido} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h2 style={{ margin: 0, fontSize: 16, display: 'flex', alignItems: 'center', gap: 10 }}><Calculator size={24} aria-hidden="true" /> Crédito presumido de CBS/IBS em 2027 (compra de TAC/MEI ou produtor rural)</h2>
            <p className="field-hint" role="note" style={{ margin: 0 }}>
              Crédito do adquirente em 2027, pela fórmula CP = (VO × C) / (1 + C) em cada tributo.
              O enquadramento do fornecedor entra declarado por você: sem declaração, nada é
              presumido e nada é calculado.
            </p>
            <div className="grid-3">
              <div className="field">
                <label htmlFor="cp-valor">Valor da operação (R$) *</label>
                <input id="cp-valor" type="text" inputMode="decimal" placeholder="Ex.: 10000"
                  value={cpInput.valorOperacao}
                  onChange={(e) => setCpInput({ ...cpInput, valorOperacao: sanitizeMoneyInput(e.target.value) })} />
              </div>
              <div className="field">
                <label htmlFor="cp-enquadramento">Enquadramento declarado do fornecedor</label>
                <select id="cp-enquadramento" value={cpInput.enquadramentoDeclarado}
                  onChange={(e) => setCpInput({ ...cpInput, enquadramentoDeclarado: e.target.value })}>
                  <option value="">Não declarado — não calcula</option>
                  <option value="tac_mei">TAC/MEI (Portaria MF/CGIBS nº 16/2026)</option>
                  <option value="rural_grupo_1">Produtor rural — grupo 1 (Portaria MF/CGIBS nº 17/2026)</option>
                  <option value="rural_grupo_2">Produtor rural — grupo 2 (Portaria MF/CGIBS nº 17/2026)</option>
                  <option value="rural_grupo_3">Produtor rural — grupo 3 (Portaria MF/CGIBS nº 17/2026)</option>
                  <option value="rural_grupo_4">Produtor rural — grupo 4 (Portaria MF/CGIBS nº 17/2026)</option>
                  <option value="rural_integrado">Produtor rural — integrado (Portaria MF/CGIBS nº 17/2026)</option>
                  <option value="rural_geral">Produtor rural — geral (Portaria MF/CGIBS nº 17/2026)</option>
                </select>
                <span className="field-hint">Começa sem declaração de propósito: escolha só o enquadramento que você confirma.</span>
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button className="btn btn-primary" type="submit" disabled={loading === 'credito-presumido'} aria-busy={loading === 'credito-presumido'}>
                <Calculator size={16} />
                {loading === 'credito-presumido' ? 'Calculando…' : 'Calcular crédito presumido 2027'}
              </button>
            </div>
            {cpResult && !cpResult.calculado && (
              <div className="plain-summary" role="status">
                <strong>Não calculado:</strong>{' '}
                {cpResult.estado === 'nao_declarado'
                  ? 'enquadramento não declarado — nenhum crédito presumido foi calculado e nenhum enquadramento foi presumido.'
                  : 'os percentuais parametrizados são de 2027; fora de 2027 nada é calculado.'}
                {(cpResult.observacoes || []).map((obs: string, i: number) => (
                  <div key={i} className="field-hint">{obs}</div>
                ))}
              </div>
            )}
            {cpResult && cpResult.calculado && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }} aria-live="polite">
                <div className="plain-summary" role="status">
                  <strong>Em resumo:</strong> na compra de {brl(cpResult.valorOperacao)} com
                  enquadramento declarado de <strong>{cpResult.rotuloEnquadramento}</strong>, o
                  crédito presumido do adquirente em 2027 é de {brl(cpResult.creditoTotal)} —
                  método: {cpResult.metodo}; percentuais CBS {pct3(cpResult.cbsPercent)} e
                  IBS {pct3(cpResult.ibsPercent)}; fórmula {cpResult.formula};
                  fonte: {cpResult.fonte}.
                </div>
                <div className="grid-3">
                  <div className="kpi-card">
                    <div className="kpi-label">Crédito presumido de CBS ({pct3(cpResult.cbsPercent)})</div>
                    <div className="kpi-value">{brl(cpResult.creditoCbs)}</div>
                  </div>
                  <div className="kpi-card">
                    <div className="kpi-label">Crédito presumido de IBS ({pct3(cpResult.ibsPercent)})</div>
                    <div className="kpi-value">{brl(cpResult.creditoIbs)}</div>
                  </div>
                  <div className="kpi-card">
                    <div className="kpi-label">Crédito presumido total</div>
                    <div className="kpi-value">{brl(cpResult.creditoTotal)}</div>
                  </div>
                </div>
                {cpResult.memoriaCalculo?.length > 0 && (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Etapa (crédito presumido 2027)</th>
                          <th>Fórmula</th>
                          <th style={{ textAlign: 'right' }}>Valor</th>
                        </tr>
                      </thead>
                      <tbody>
                        {cpResult.memoriaCalculo.map((m: any, i: number) => (
                          <tr key={i}>
                            <td style={{ fontWeight: 600 }}>{m.label}</td>
                            <td className="tnum" style={{ fontSize: 12, color: 'var(--on-surface-variant)' }}>{m.formula}</td>
                            <td className="tnum" style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>{brl(m.valor)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {(cpResult.observacoes || []).map((obs: string, i: number) => (
                  <div key={i} className="field-hint">{obs}</div>
                ))}
              </div>
            )}
          </form>
        </>
      )}

      {/* TAB 2: IMÓVEIS & ITBI */}
      {tab === 'imoveis' && (
        <>
          <form className="card" onSubmit={runRealEstate} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <h2 style={{ margin: 0, fontSize: 16, display: 'flex', alignItems: 'center', gap: 10 }}><Building size={24} aria-hidden="true" /> Operações com Imóveis (LC 214/2025) &amp; ITBI</h2>
            <p className="field-hint" role="note" style={{ margin: 0 }}>
              Limites desta calculadora: não aplica o parcelamento do solo do art. 462 nem a
              locação/cessão/arrendamento do art. 463 da LC 214/2025. O redutor de ajuste só entra
              pelo valor informado (Atos Conjuntos RFB/CGIBS nº 11, 20 e 21/2026 não são calculados),
              a locação não onerosa ou abaixo do mercado pela base do Ato nº 25/2026 não é aplicada e
              os redutores sociais são os valores originais, sujeitos ao IPCA do Ato nº 13/2026 sem
              correção aplicada. As notas completas acompanham o resultado e a impressão/PDF.
            </p>
            {activeCompany && (
              <div className="plain-summary" role="status">
                Usando o perfil de <strong>{activeCompany.nomeFantasia || activeCompany.razaoSocial}</strong>:{' '}
                {REGIME_LABELS[activeCompany.regime] || activeCompany.regime} · {activeCompany.municipio}/{activeCompany.uf}.
                Crédito e redutor só entram se você informar.
              </div>
            )}
            <div className="grid-3">
              <div className="field">
                <label htmlFor="tax-field-17">Operação</label>
                <select id="tax-field-17" value={reInput.operationType} onChange={(e) => setReInput({ ...reInput, operationType: e.target.value })}>
                  <option value="VENDA">Venda de Imóvel</option>
                  <option value="LOCACAO">Locação de Imóvel</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="tax-field-18">Perfil do contribuinte</label>
                <select id="tax-field-18" value={reInput.taxpayerProfile} onChange={(e) => setReInput({ ...reInput, taxpayerProfile: e.target.value })}>
                  <option value="PJ_CONTRIBUINTE">PJ Contribuinte</option>
                  <option value="PF_CONTRIBUINTE">PF Contribuinte</option>
                  <option value="PF_NAO_CONTRIBUINTE">PF Não Contribuinte</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="tax-field-19">Tipo do imóvel</label>
                <select id="tax-field-19" value={reInput.propertyType} onChange={(e) => setReInput({ ...reInput, propertyType: e.target.value })}>
                  <option value="RESIDENCIAL_NOVO">Residencial Novo (Redutor R$ 100k)</option>
                  <option value="LOTE_RESIDENCIAL">Lote Residencial (Redutor R$ 30k)</option>
                  <option value="USADO_COMERCIAL">Usado / Comercial (Sem redutor social)</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="tax-field-20">Valor da operação (R$) *</label>
                <input id="tax-field-20" type="text" inputMode="decimal" required value={reInput.valorOperacao} onChange={(e) => setReInput({ ...reInput, valorOperacao: e.target.value })} />
              </div>
              {reInput.operationType === 'VENDA' && reInput.taxpayerProfile === 'PJ_CONTRIBUINTE' && (
              <div className="field">
                <label htmlFor="tax-field-21">Opção RET (Incorporação)</label>
                <select id="tax-field-21" value={reInput.retOption} onChange={(e) => setReInput({ ...reInput, retOption: e.target.value })}>
                  <option value="NENHUM">Regime Geral Imobiliário</option>
                  <option value="RET_4_GERAL">RET 4% (2,08% IBS/CBS)</option>
                  <option value="RET_1_INTERESSE_SOCIAL">RET 1% Interesse Social</option>
                </select>
              </div>
              )}
              {reInput.operationType === 'VENDA' && (
              <div className="field">
                <label htmlFor="tax-field-22">Alíquota de ITBI do município do imóvel (%) *</label>
                <input id="tax-field-22" type="text" inputMode="decimal" placeholder="Ex.: 2" value={reInput.aliquotaItbiPercent} onChange={(e) => setReInput({ ...reInput, aliquotaItbiPercent: e.target.value })} />
                <span className="field-hint">Varia por cidade; não é presumida.</span>
              </div>
              )}
              <div className="field">
                <label htmlFor="tax-field-23">Ano da operação *</label>
                <select id="tax-field-23" value={reInput.ano} onChange={(e) => setReInput({ ...reInput, ano: e.target.value })}>
                  {[2027, 2028, 2029, 2030, 2031, 2032, 2033].map((y) => <option key={y} value={y}>{y}</option>)}
                </select>
              </div>
              <div className="field" style={{ gridColumn: '1 / -1' }}>
                <span style={{ fontWeight: 600 }}>Tem redutor de ajuste (custo de aquisição dedutível)?</span>
                <div style={{ display: 'flex', gap: 16, marginTop: 6 }}>
                  <label style={{ display: 'flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}>
                    <input type="radio" name="tem-redutor" style={{ width: 'auto' }} checked={!temRedutorAjuste} onChange={() => setTemRedutorAjuste(false)} /> Não (R$ 0)
                  </label>
                  <label style={{ display: 'flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}>
                    <input type="radio" name="tem-redutor" style={{ width: 'auto' }} checked={temRedutorAjuste} onChange={() => setTemRedutorAjuste(true)} /> Sim, vou informar
                  </label>
                </div>
                {temRedutorAjuste && (
                  <input aria-label="Valor do redutor de ajuste (R$)" type="text" inputMode="decimal" placeholder="Valor do redutor de ajuste (R$) *" value={reInput.redutorAjuste} onChange={(e) => setReInput({ ...reInput, redutorAjuste: e.target.value })} style={{ marginTop: 8 }} />
                )}
              </div>
              <div className="field" style={{ gridColumn: '1 / -1' }}>
                <span style={{ fontWeight: 600 }}>Tem créditos de IBS/CBS para abater?</span>
                <div style={{ display: 'flex', gap: 16, marginTop: 6 }}>
                  <label style={{ display: 'flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}>
                    <input type="radio" name="tem-credito-imovel" style={{ width: 'auto' }} checked={!temCreditoImovel} onChange={() => setTemCreditoImovel(false)} /> Não (crédito R$ 0)
                  </label>
                  <label style={{ display: 'flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}>
                    <input type="radio" name="tem-credito-imovel" style={{ width: 'auto' }} checked={temCreditoImovel} onChange={() => setTemCreditoImovel(true)} /> Sim, vou informar
                  </label>
                </div>
                {temCreditoImovel && (
                  <input aria-label="Valor dos créditos (R$)" type="text" inputMode="decimal" placeholder="Valor dos créditos (R$) *" value={reInput.creditosInsumos} onChange={(e) => setReInput({ ...reInput, creditosInsumos: e.target.value })} style={{ marginTop: 8 }} />
                )}
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button className="btn btn-primary" type="submit" disabled={loading === 'imoveis'} aria-busy={loading === 'imoveis'}>
                <Building size={16} />
                {loading === 'imoveis' ? 'Calculando…' : 'Simular operação imobiliária'}
              </button>
            </div>
          </form>

          {reResult && (
            <div ref={reResultRef} className="card print-area" style={{ display: 'flex', flexDirection: 'column', gap: 12 }} aria-live="polite">
              <div className="plain-summary" role="status">
                <strong>Em resumo:</strong> quem vende paga {brl((reResult.ibsCbsLiquido || 0) + (reResult.retIrpjCsllValor || 0))} de
                IBS/CBS{reResult.retIrpjCsllValor > 0 ? ' e IRPJ/CSLL do RET' : ''} e quem compra paga {brl(reResult.itbiMunicipal)} de
                ITBI à prefeitura. Detalhes abaixo.
                {(premissasImovel.length > 0 || reResult.observacoesLegais?.length > 0) && (
                  <ul style={{ margin: '8px 0 0', paddingLeft: 18 }}>
                    {[...premissasImovel, ...(reResult.observacoesLegais || [])].map((p, i) => <li key={i}>{p}</li>)}
                  </ul>
                )}
              </div>
              <div className="no-print" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => saveSimulation('imoveis')}>
                  <Save size={15} /> Salvar cálculo
                </button>
                <button type="button" className="btn btn-outline btn-sm" onClick={() => window.print()}>
                  <Printer size={15} /> Imprimir / PDF
                </button>
              </div>
              {savedMsg && (<div className="alert alert-success no-print alert-with-icon" role="status"><CheckCircle2 size={22} aria-hidden="true" /><span>{savedMsg}</span></div>)}
              <div className="grid-3">
                <div className="kpi-card">
                  <div className="kpi-label">Redutor social</div>
                  <div className="kpi-value">{brl(reResult.redutorSocialAplicado)}</div>
                </div>
                <div className="kpi-card">
                  <div className="kpi-label">IBS/CBS líquido</div>
                  <div className="kpi-value">{brl(reResult.ibsCbsLiquido)}</div>
                </div>
                <div className="kpi-card">
                  <div className="kpi-label">ITBI municipal</div>
                  <div className="kpi-value">{brl(reResult.itbiMunicipal)}</div>
                </div>
              </div>
              <div className="grid-2">
                <div className="kpi-card" style={{ background: 'var(--primary-container)' }}>
                  <div className="kpi-label">Tributos do vendedor ({reResult.ano})</div>
                  <div className="kpi-value" style={{ color: 'var(--on-primary-container)' }}>
                    {brl((reResult.ibsCbsLiquido || 0) + (reResult.retIrpjCsllValor || 0))}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--on-surface-variant)' }}>
                    IBS/CBS{reResult.retIrpjCsllValor > 0 ? ' + IRPJ/CSLL (RET)' : ''}
                  </div>
                </div>
                <div className="kpi-card">
                  <div className="kpi-label">ITBI municipal (encargo do comprador)</div>
                  <div className="kpi-value">{brl(reResult.itbiMunicipal)}</div>
                  <div style={{ fontSize: 12, color: 'var(--on-surface-variant)' }}>
                    Total combinado (referência): {brl(reResult.totalTributosOperacao)} ({pct(reResult.cargaEfetivaTotalPercent)})
                  </div>
                </div>
              </div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Etapa</th>
                      <th>Detalhe</th>
                      <th style={{ textAlign: 'right' }}>Valor</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td style={{ fontWeight: 600 }}>Valor da operação</td>
                      <td style={{ fontSize: 12, color: 'var(--on-surface-variant)' }}>Valor informado</td>
                      <td className="tnum" style={{ textAlign: 'right' }}>{brl(reResult.valorOperacao)}</td>
                    </tr>
                    {reResult.redutorAjusteAplicado > 0 && (
                      <tr>
                        <td style={{ fontWeight: 600 }}>Redutor de ajuste</td>
                        <td style={{ fontSize: 12, color: 'var(--on-surface-variant)' }}>Deduzido da base</td>
                        <td className="tnum" style={{ textAlign: 'right', color: 'var(--tertiary)' }}>− {brl(reResult.redutorAjusteAplicado)}</td>
                      </tr>
                    )}
                    {reResult.redutorSocialAplicado > 0 && (
                      <tr>
                        <td style={{ fontWeight: 600 }}>Redutor social</td>
                        <td style={{ fontSize: 12, color: 'var(--on-surface-variant)' }}>LC 214/2025</td>
                        <td className="tnum" style={{ textAlign: 'right', color: 'var(--tertiary)' }}>− {brl(reResult.redutorSocialAplicado)}</td>
                      </tr>
                    )}
                    <tr>
                      <td style={{ fontWeight: 600 }}>Base líquida</td>
                      <td style={{ fontSize: 12, color: 'var(--on-surface-variant)' }}>Após redutores</td>
                      <td className="tnum" style={{ textAlign: 'right' }}>{brl(reResult.baseLiquida)}</td>
                    </tr>
                    <tr>
                      <td style={{ fontWeight: 600 }}>IBS/CBS</td>
                      <td style={{ fontSize: 12, color: 'var(--on-surface-variant)' }}>
                        Alíquota efetiva {pct(reResult.aliquotaEfetivaIbsCbsPercent)}
                        {reResult.percentualReducaoAliquota > 0 ? ` (redução ${reResult.percentualReducaoAliquota}%)` : ''}
                      </td>
                      <td className="tnum" style={{ textAlign: 'right' }}>{brl(reResult.ibsCbsLiquido)}</td>
                    </tr>
                    {reResult.retIrpjCsllValor > 0 && (
                      <tr>
                        <td style={{ fontWeight: 600 }}>IRPJ/CSLL (RET)</td>
                        <td style={{ fontSize: 12, color: 'var(--on-surface-variant)' }}>Parcela federal do RET</td>
                        <td className="tnum" style={{ textAlign: 'right' }}>{brl(reResult.retIrpjCsllValor)}</td>
                      </tr>
                    )}
                    {reResult.itbiMunicipal > 0 && (
                      <tr>
                        <td style={{ fontWeight: 600 }}>ITBI municipal</td>
                        <td style={{ fontSize: 12, color: 'var(--on-surface-variant)' }}>Sobre o valor da venda ({reInput.aliquotaItbiPercent}%)</td>
                        <td className="tnum" style={{ textAlign: 'right' }}>{brl(reResult.itbiMunicipal)}</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              {reResult.alertaRetPrazo && <div className="alert alert-warning">{reResult.alertaRetPrazo}</div>}
            </div>
          )}
        </>
      )}

      {/* TAB 3: CONSULTA FISCAL */}
      {tab === 'consulta' && (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <select
              value={catType}
              onChange={(e) => setCatType(e.target.value as any)}
              style={{ padding: '9px 12px', borderRadius: 10, border: '1px solid var(--outline)', background: 'var(--surface-lowest)', color: 'var(--on-surface)' }}
            >
              <option value="nbs">Correlação NBS × LC 116 (997 pares, Anexo VIII)</option>
              <option value="ncm">Capítulos NCM / TIPI (97)</option>
              <option value="lc116">Itens LC 116/2003 (40)</option>
            </select>
            <input
              placeholder="Buscar código ou descrição..."
              value={catQuery}
              onChange={(e) => setCatQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && searchCatalog(catQuery, catType)}
              style={{ flex: 1, minWidth: 200, padding: '9px 12px', borderRadius: 10, border: '1px solid var(--outline)', background: 'var(--surface-lowest)', color: 'var(--on-surface)' }}
            />
            <button className="btn btn-primary btn-sm" onClick={() => searchCatalog(catQuery, catType)} disabled={loading === 'consulta'} aria-busy={loading === 'consulta'}>
              <Search size={15} />
              {loading === 'consulta' ? 'Buscando…' : 'Buscar'}
            </button>
          </div>
          {catType === 'ncm' && (
            <div className="alert alert-warning">
              <strong>Atenção:</strong> A tabela abaixo exibe uma referência inicial por{' '}
              <strong>capítulo (2 dígitos)</strong>. Reduções e alíquota zero da LC 214/2025 aplicam-se
              a itens específicos e exigem confirmação da <strong>NCM completa de 8 dígitos</strong>.
            </div>
          )}
          <details className="glossary-help">
            <summary>? O que significam NBS, NCM, cClassTrib e INDOP?</summary>
            <p style={{ margin: '6px 0 0' }}>
              <strong>NBS</strong> é o código do serviço, <strong>NCM</strong> o do produto,
              <strong> cClassTrib</strong> é o código da classificação tributária na Reforma e <strong>INDOP</strong> indica
              a operação para fins de documento fiscal. Eles aparecem na nota; aqui servem para conferir o enquadramento.
            </p>
          </details>
          {loading === 'consulta' && <p className="field-hint" aria-live="polite">Carregando resultados…</p>}
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{catType === 'ncm' ? 'Cap. NCM' : catType === 'nbs' ? 'NBS / LC 116' : 'Item LC 116'}</th>
                  <th>Descrição</th>
                  <th>Enquadramento / Reforma</th>
                </tr>
              </thead>
              <tbody>
                {catItems.length === 0 ? (
                  <tr>
                    <td colSpan={3} style={{ textAlign: 'center', padding: 24, color: 'var(--on-surface-variant)' }}>
                      Nenhum resultado encontrado para "{catQuery}". Tente outro termo ou limpe a busca.
                    </td>
                  </tr>
                ) : (
                  catItems.slice(0, 40).map((item, idx) => {
                    if (catType === 'nbs') {
                      return (
                        <tr key={idx}>
                          <td className="tnum" style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                            <div>{item.nbs}</div>
                            <div style={{ fontSize: 11, color: 'var(--on-surface-variant)', fontWeight: 500 }}>
                              LC 116: {item.itemLc116}
                            </div>
                          </td>
                          <td>
                            <div style={{ fontWeight: 600 }}>{item.descricaoNbs}</div>
                            {item.descricaoLc116 && (
                              <div style={{ fontSize: 11.5, color: 'var(--on-surface-variant)', marginTop: 2 }}>
                                {item.descricaoLc116}
                              </div>
                            )}
                          </td>
                          <td style={{ fontSize: 12, color: 'var(--on-surface-variant)', whiteSpace: 'nowrap' }}>
                            <div>cClassTrib: {(item.cClassTribList || []).join(', ') || '—'}</div>
                            {item.indop && <div>INDOP: {item.indop}</div>}
                          </td>
                        </tr>
                      );
                    }
                    if (catType === 'ncm') {
                      return (
                        <tr key={idx}>
                          <td className="tnum" style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                            <div>Cap. {item.capitulo}</div>
                            <div style={{ fontSize: 11, color: 'var(--on-surface-variant)', fontWeight: 500 }}>
                              Seção {item.secaoRomana}
                            </div>
                          </td>
                          <td>
                            <div style={{ fontWeight: 600 }}>{item.nomeCapitulo}</div>
                            <div style={{ fontSize: 11.5, color: 'var(--on-surface-variant)', marginTop: 2 }}>
                              {item.nomeSecao}
                              {item.exemplosPopulares?.length > 0 ? ` • Ex.: ${item.exemplosPopulares.slice(0, 4).join(', ')}` : ''}
                            </div>
                          </td>
                          <td style={{ fontSize: 12, color: 'var(--on-surface-variant)' }}>
                            <div style={{ fontWeight: 600, color: 'var(--on-surface)' }}>
                              Capítulo não decide: consulte a NCM de 8 dígitos
                            </div>
                            <div>{item.notaTecnica}</div>
                            <a href="/consultar-ncm">Consultar NCM exata</a>
                          </td>
                        </tr>
                      );
                    }
                    return (
                      <tr key={idx}>
                        <td className="tnum" style={{ fontWeight: 700, whiteSpace: 'nowrap' }}>
                          <div>Item {item.itemLc116}</div>
                          {item.nbs20 && (
                            <div style={{ fontSize: 11, color: 'var(--on-surface-variant)', fontWeight: 500 }}>
                              NBS: {item.nbs20}
                            </div>
                          )}
                        </td>
                        <td>
                          <div style={{ fontWeight: 600 }}>{item.tituloAmigavel}</div>
                          <div style={{ fontSize: 11.5, color: 'var(--on-surface-variant)', marginTop: 2 }}>
                            {item.descricaoSimples}
                          </div>
                        </td>
                        <td style={{ fontSize: 12, color: 'var(--on-surface-variant)' }}>
                          <div style={{ fontWeight: 600, color: 'var(--on-surface)' }}>
                            Anexo {item.anexoSimplesProvavel || '—'}
                          </div>
                          <div>{item.cClassTrib
                            ? `CST ${item.cst} • cClassTrib ${item.cClassTrib}${item.reducaoPercent ? ` (−${item.reducaoPercent}%)` : ''}`
                            : 'Sem código único neste grupo'}</div>
                          {item.condicaoCClassTrib && <div>{item.condicaoCClassTrib}</div>}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {(tab === 'operacoes' || tab === 'imoveis') && (
        <section className="card no-print" aria-label="Histórico de cálculos salvos">
          <h3 style={{ margin: '0 0 10px', fontSize: 15, display: 'flex', alignItems: 'center', gap: 8 }}>
            <History size={16} /> Histórico de cálculos salvos
          </h3>
          {history === null ? (
            <p className="field-hint" aria-live="polite">Carregando histórico…</p>
          ) : history.length === 0 ? (
            <p className="field-hint">Nenhum cálculo salvo ainda. Calcule e toque em “Salvar cálculo” para guardar aqui.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead><tr><th>Quando</th><th>Cálculo</th><th style={{ textAlign: 'right' }}>Base</th><th style={{ textAlign: 'right' }}>Hoje</th><th style={{ textAlign: 'right' }}>Reforma</th><th>Ação</th></tr></thead>
                <tbody>
                  {history.slice(0, 10).map((s) => (
                    <tr key={s.id}>
                      <td>{new Date(Number(s.createdAtEpochMillis)).toLocaleString('pt-BR')}</td>
                      <td>{s.summaryText || s.simulationType}{s.ncm ? ` • NCM ${s.ncm}` : ''}{s.nbs ? ` • NBS ${s.nbs}` : ''}{s.cClassTrib ? ` • cClassTrib ${s.cClassTrib}` : ''}</td>
                      <td className="tnum" style={{ textAlign: 'right' }}>{brl(s.baseValue)}</td>
                      <td className="tnum" style={{ textAlign: 'right' }}>{brl(s.currentTaxTotal)}</td>
                      <td className="tnum" style={{ textAlign: 'right' }}>{brl(s.reformTaxTotal)}</td>
                      <td>
                        <button type="button" className="btn btn-ghost btn-sm" style={{ color: 'var(--error)', padding: '4px 8px' }}
                          onClick={async () => {
                            if (!activeCompany) return;
                            if (!window.confirm('Excluir este cálculo salvo?')) return;
                            await api(`/api/companies/${activeCompany.id}/simulations/${s.id}`, { method: 'DELETE' });
                            await loadHistory();
                          }}>
                          Excluir
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
