export type ExplanationLevel = 'desligado' | 'resumo' | 'detalhado';
export type ThemePreference = 'light' | 'dark' | 'auto';

export interface ServicoPrincipal {
  itemLc116: string;
  nbs: string;
  cClassTrib?: string;
  confirmado?: boolean;
  descricaoItem?: string;
  descricaoNbs?: string;
}

export interface CClassTribOpcao {
  codigo: string;
  cst: string;
  nome: string;
  reducao_ibs_pct: number | null;
  reducao_cbs_pct: number | null;
  fundamento: string | null;
  aceito_nfse: boolean | null;
}

export interface TipoServico {
  item: string;
  descricao_item: string;
  ctribnac: Array<{ ctribnac: string; descricao_oficial: string }> | null;
  especiesCount: number;
}

export interface EspecieServico {
  item: string;
  descricao_item: string;
  ctribnac: Array<{ ctribnac: string; descricao_oficial: string }> | null;
  nbs: string;
  descricao_nbs: string;
  atividades_sn: Array<{ cod_ativ_sn: string; descricao_ativ_sn: string }>;
  indops: Array<{ cindop: string; local_incidencia_ibs: string }>;
  cclasstribs: CClassTribOpcao[];
  alternativas_condicionais: boolean;
}

export interface ServicoAplicado {
  item: string;
  descricaoItem: string;
  nbs: string;
  descricaoNbs: string;
  cIndOps: Array<{ cindop: string; local_incidencia_ibs: string }>;
  cst: string;
  cClassTrib: string;
  reducaoIbsPercent: number;
  reducaoCbsPercent: number;
  reducaoAplicada: boolean;
  motivoReducaoNaoAplicada: string | null;
  quarentena: boolean;
  fundamento: string | null;
  versaoBase: string;
}

export interface CompanyTaxProfile {
  servicoPrincipal?: ServicoPrincipal;
  entrevistaConcluida?: boolean;
  etapaAtual?: number;
  atividadePrincipal?: 'COMERCIO' | 'INDUSTRIA' | 'SERVICO' | 'MISTA';
  faturamentoFaixa?: string;
  faturamentoMensalEstimado?: number;
  regimeIncerto?: boolean;
  rbt12Estimado?: number;
  folha12mEstimada?: number;
  concluidoEmIso?: string;
}

export interface Company {
  id: number;
  uuid: string;
  cnpj: string;
  razaoSocial: string;
  nomeFantasia: string;
  regime: string;
  anexoPadrao: string;
  uf: string;
  municipio: string;
  dataAbertura: string;
  issAliquotaPadrao: string;
  aliquotaIcmsInterna: string;
  simplesHibrido2027: number;
  isMeiCaminhoneiro: number;
  taxProfileJson?: string;
  ativa: boolean;
  archived?: boolean;
}

export function parseCompanyTaxProfile(company: Company | null): CompanyTaxProfile {
  if (!company?.taxProfileJson) return { entrevistaConcluida: false, etapaAtual: 0 };
  try {
    return JSON.parse(company.taxProfileJson) as CompanyTaxProfile;
  } catch {
    return { entrevistaConcluida: false, etapaAtual: 0 };
  }
}

export interface ProfileAlert {
  tipo: string;
  nivel: 'ALERTA' | 'CRITICO';
  titulo: string;
  mensagem: string;
  valorAtual: number;
  limite: number;
}

export interface CompanyProfile {
  competenciaAlvo: string;
  rbt12: number;
  rba: number;
  fs12: number;
  fatorR: number;
  fatorRPercent: number;
  alertas: ProfileAlert[];
}

export type Destination = 'inicio' | 'company' | 'tax' | 'contract';

export const REGIME_LABELS: Record<string, string> = {
  MEI: 'MEI (SIMEI)',
  SIMPLES_NACIONAL: 'Simples Nacional',
  LUCRO_PRESUMIDO: 'Lucro Presumido',
  LUCRO_REAL: 'Lucro Real',
  IMUNE_ISENTA: 'Imune / Isenta',
  PESSOA_FISICA: 'Pessoa Física (CPF)'
};

export function brl(value: number | string | null | undefined): string {
  const num = Number(value ?? 0);
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(
    Number.isFinite(num) ? num : 0
  );
}

export function pct(value: number | string | null | undefined): string {
  const num = Number(value ?? 0);
  return `${(Number.isFinite(num) ? num : 0).toFixed(2).replace('.', ',')}%`;
}

export async function api<T = any>(url: string, options: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    },
    ...options
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const erro: any = new Error(data.error || `Erro HTTP ${res.status}`);
    erro.status = res.status;
    erro.code = data.code || null;
    throw erro;
  }
  return data as T;
}
