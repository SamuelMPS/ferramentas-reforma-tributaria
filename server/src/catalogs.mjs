import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadBases } from './bases.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '..', 'data');

function loadJson(filename) {
  const raw = fs.readFileSync(path.join(DATA_DIR, filename), 'utf-8');
  return JSON.parse(raw);
}

function normalize(text = '') {
  return String(text)
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

function stripPunct(text = '') {
  return normalize(text).replace(/[.\-/\s]/g, '');
}

// A base de serviços (correlação LC 116 x NBS) deriva do Anexo VIII do
// Portal da NFS-e, licenciado sob CC BY-ND 3.0: o JSON derivado NÃO é
// distribuído neste repositório. Quem usa gera a base na própria máquina
// a partir da planilha oficial (docs/base-de-servicos.md). Sem o arquivo,
// as funções de serviço degradam com aviso claro; nada é estimado.
export const AVISO_BASE_SERVICOS_AUSENTE =
  'Base de serviços não gerada nesta máquina. A correlação LC 116 x NBS ' +
  '(Anexo VIII do Portal da NFS-e, CC BY-ND 3.0) não é distribuída com ' +
  'esta ferramenta. Para gerar: baixe a planilha oficial do Anexo VIII, ' +
  'instale o openpyxl (python3 -m pip install openpyxl) e rode, na raiz ' +
  'do repositório: python3 server/scripts/gerar-base-servicos.py ' +
  '--anexo-viii /caminho/da/planilha.xlsx — depois reinicie com npm start. ' +
  'Passo a passo em docs/base-de-servicos.md. Sem a base, nenhum código ' +
  'de serviço é sugerido; as outras consultas funcionam.';

export function loadCatalogs({ baseServicosPath } = {}) {
  const rtcTables = loadJson('tabelas_rtc.json');
  const bases = loadBases();
  const ncmCapitulos = loadJson('catalogo_ncm_capitulos.json');
  const estadosIcms = loadJson('estados_icms_sudeste.json');
  const municipiosIssEs = loadJson('municipios_iss_es.json');
  const caminhoBaseServicos = baseServicosPath
    || process.env.FERRAMENTAS_REFORMA_BASE_SERVICOS
    || path.join(DATA_DIR, 'correlacao_lc116_nbs.json');
  let servicosBase = null;
  let servicosErroLeitura = null;
  if (fs.existsSync(caminhoBaseServicos)) {
    try {
      servicosBase = JSON.parse(fs.readFileSync(caminhoBaseServicos, 'utf-8'));
      if (!Array.isArray(servicosBase?.pares) || servicosBase.pares.length === 0) {
        servicosErroLeitura = 'arquivo sem pares';
        servicosBase = null;
      }
    } catch {
      // Base corrompida/truncada não derruba a ferramenta: degrada como
      // ausente, com aviso para gerar de novo.
      servicosErroLeitura = 'arquivo ilegível (JSON inválido)';
      servicosBase = null;
    }
  }
  const avisoBaseServicos = servicosErroLeitura
    ? `Base de serviços presente, mas inválida (${servicosErroLeitura}). ` +
      'Apague server/data/correlacao_lc116_nbs.json e gere de novo ' +
      'seguindo docs/base-de-servicos.md. Nenhum código de serviço é ' +
      'sugerido até lá; as outras consultas funcionam.'
    : AVISO_BASE_SERVICOS_AUSENTE;
  const servicosDisponivel = Boolean(servicosBase?.pares?.length);
  const servicoPares = servicosBase?.pares || [];

  // --- Serviço exato: correlação LC 116 x NBS (Anexo VIII, preliminar) ---
  const versaoBaseServicos = servicosDisponivel
    ? `Anexo VIII v${servicosBase.manifesto?.versao_oficial || '?'} (${servicosBase.manifesto?.publicada_em || '?'})`
    : 'base de serviços não gerada (ver docs/base-de-servicos.md)';
  const codigoLimpo = (v) => stripPunct(String(v || ''));
  const tokens = (q) => normalize(q).split(/\s+/).filter(Boolean);
  const casaTexto = (hay, q) => tokens(q).every((t) => hay.includes(t));
  const tiposServico = (() => {
    const porItem = new Map();
    for (const par of servicoPares) {
      const atual = porItem.get(par.item) || {
        item: par.item,
        descricao_item: par.descricao_item,
        ctribnac: par.ctribnac,
        especiesCount: 0
      };
      atual.especiesCount += 1;
      porItem.set(par.item, atual);
    }
    return [...porItem.values()].sort((a, b) => a.item.localeCompare(b.item));
  })();
  function getParServico(item, nbs) {
    return servicoPares.find(
      (par) => codigoLimpo(par.item) === codigoLimpo(item) && codigoLimpo(par.nbs) === codigoLimpo(nbs)
    ) || null;
  }
  // Resolve a espécie NO SERVIDOR contra a base. Retorna { erro } (400) ou
  // { servicoAplicado, reducaoIbsPercent, reducaoCbsPercent, servicoMeta }.
  // Redução só entra com confirmado=true e cClassTrib aceito na NFS-e;
  // percentual nunca vem do cliente.
  function resolverServico(servico) {
    if (servico === undefined || servico === null) return null;
    if (!servicosDisponivel) return { erro: avisoBaseServicos };
    if (typeof servico !== 'object' || Array.isArray(servico)) {
      return { erro: 'servico inválido: informe itemLc116 e nbs da espécie escolhida.' };
    }
    const item = servico.itemLc116 ?? servico.item;
    const nbs = servico.nbs;
    if (!item || !nbs) {
      return { erro: 'servico incompleto: informe itemLc116 e nbs da espécie escolhida.' };
    }
    const par = getParServico(item, nbs);
    if (!par) {
      return { erro: `Espécie não encontrada na base (${versaoBaseServicos}): item ${item} x NBS ${nbs}. Confira o tipo e a espécie.` };
    }
    const opcoes = par.cclasstribs || [];
    let cclass = null;
    if (servico.cClassTrib) {
      cclass = opcoes.find((c) => codigoLimpo(c.codigo) === codigoLimpo(servico.cClassTrib)) || null;
      if (!cclass) {
        return { erro: `cClassTrib ${servico.cClassTrib} incompatível com item ${par.item} x NBS ${par.nbs}. Opções da base: ${opcoes.map((c) => c.codigo).join(', ')}.` };
      }
    } else if (opcoes.length > 1) {
      return { erro: `Item ${par.item} x NBS ${par.nbs} tem ${opcoes.length} cClassTrib condicionais (${opcoes.map((c) => c.codigo).join(', ')}): escolha um explicitamente em servico.cClassTrib.` };
    } else {
      cclass = opcoes[0] || null;
    }
    if (!cclass) return { erro: `Item ${par.item} x NBS ${par.nbs} sem cClassTrib na base.` };
    const reducaoIbsPrevista = Number(cclass.reducao_ibs_pct) || 0;
    const reducaoCbsPrevista = Number(cclass.reducao_cbs_pct) || 0;
    const temReducao = reducaoIbsPrevista > 0 || reducaoCbsPrevista > 0;
    const confirmado = servico.confirmado === true;
    const quarentena = cclass.aceito_nfse === false;
    let reducaoAplicada = false;
    let motivo = null;
    if (quarentena) {
      motivo = `cClassTrib ${cclass.codigo} em quarentena: sugerido pelo Anexo VIII, mas não aceito na NFS-e na tabela IT 2025.002; redução não aplicada.`;
    } else if (!temReducao) {
      motivo = `cClassTrib ${cclass.codigo} sem redução de alíquota (CST ${cclass.cst}); cálculo pela regra correspondente, sem desconto.`;
    } else if (!confirmado) {
      motivo = 'condição não confirmada: enquadramento não confirmado pelo usuário; cálculo integral, sem a redução da espécie.';
    } else {
      reducaoAplicada = true;
    }
    const servicoAplicado = {
      item: par.item,
      descricaoItem: par.descricao_item,
      ctribnac: par.ctribnac,
      nbs: par.nbs,
      descricaoNbs: par.descricao_nbs,
      cIndOps: par.indops || [],
      cst: cclass.cst,
      cClassTrib: cclass.codigo,
      nomeCClassTrib: cclass.nome,
      reducaoIbsPercent: reducaoIbsPrevista,
      reducaoCbsPercent: reducaoCbsPrevista,
      reducaoAplicada,
      motivoReducaoNaoAplicada: motivo,
      quarentena,
      confirmado,
      fundamento: cclass.fundamento,
      alternativasCondicionais: Boolean(par.alternativas_condicionais),
      versaoBase: versaoBaseServicos,
      naturezaBase: 'preliminar/orientativa (Anexo VIII), não vinculante'
    };
    return {
      servicoAplicado,
      reducaoIbsPercent: reducaoAplicada ? reducaoIbsPrevista : 0,
      reducaoCbsPercent: reducaoAplicada ? reducaoCbsPrevista : 0,
      servicoMeta: servicoAplicado
    };
  }

  return {
    rtcTables,
    bases,
    ncmCapitulos,
    servicosDisponivel,
    avisoBaseServicos: servicosDisponivel ? null : avisoBaseServicos,
    estadosIcms,
    municipiosIssEs,
    servicosBase,
    getParServico,
    resolverServico,
    summary() {
      return {
        rtcSchemaVersion: rtcTables.schemaVersion,
        rtcFonte: rtcTables.fonte,
        transitionYears: Object.keys(rtcTables.aliquotasTransicao || {}),
        cstsCount: (rtcTables.csts || []).length,
        cClassTribsCount: (rtcTables.cClassTribs || []).length,
        lc116ItemsCount: tiposServico.length,
        nbsCorrelationsCount: servicoPares.length,
        bases: bases.summary(),
        ncmChaptersCount: (ncmCapitulos.capitulos || []).length,
        statesCount: (estadosIcms.estados || []).length,
        esMunicipalitiesCount: (municipiosIssEs.municipios || []).length,
        servicos: {
          disponivel: servicosDisponivel,
          aviso: servicosDisponivel ? null : avisoBaseServicos,
          pares: servicoPares.length,
          itens: servicosBase?.manifesto?.contagens?.itens ?? tiposServico.length,
          itensComPar: tiposServico.length,
          nbs: new Set(servicoPares.map((par) => par.nbs)).size,
          versaoBase: versaoBaseServicos,
          natureza: 'preliminar/orientativa, não vinculante'
        }
      };
    },
    searchNcm(query = '', limit = 40) {
      const q = normalize(query);
      const list = ncmCapitulos.capitulos || [];
      if (!q) return list.slice(0, limit);
      return list
        .filter((item) =>
          normalize(
            `${item.capitulo || ''} ${item.nomeCapitulo || ''} ${item.nomeSecao || ''} ${item.secaoRomana || ''} ${item.enquadramentoLc214 || ''} ${item.cstSugerido || ''} ${item.cClassTribSugerido || ''} ${(item.exemplosPopulares || []).join(' ')} ${item.notaTecnica || ''}`
          ).includes(q)
        )
        .slice(0, limit);
    },
    searchNbsLc116(query = '', limit = 40) {
      const pares = this.searchEspecies(query, '', Math.min(50, limit));
      return pares.map((par) => ({
        itemLc116: par.item,
        descricaoLc116: par.descricao_item,
        nbs: par.nbs,
        descricaoNbs: par.descricao_nbs,
        indop: (par.indops || []).map((i) => i.cindop).join(', '),
        cClassTribList: (par.cclasstribs || []).map((c) => c.codigo),
        cClassTribs: par.cclasstribs || [],
        versaoBase: versaoBaseServicos
      }));
    },
    searchLc116(query = '', limit = 40) {
      // Itens da LC 116 presentes na base de serviços gerada localmente.
      // Sem a base, lista vazia: nenhum item é inventado.
      return this.searchTiposServico(query, limit).map((t) => ({
        itemLc116: t.item,
        tituloAmigavel: t.descricao_item,
        descricaoSimples: t.descricao_item,
        especiesCount: t.especiesCount,
        versaoBase: versaoBaseServicos
      }));
    },
    // Porta pública: candidatas da correlação oficial, sem escolher espécie.
    // cIndOp da tabela pressupõe operação onerosa com adquirente no País;
    // contexto declarado ajusta o grupo 100x01 e sinaliza célula incerta.
    reclassificarServico(query = '', contexto = {}) {
      const especies = this.searchEspecies(query, contexto.item || '', 20);
      const ajustarIndop = (codigo) => {
        const onerosa = contexto.onerosa;
        const exterior = contexto.adquirenteExterior;
        if (onerosa === undefined && exterior === undefined) {
          return { codigo, premissa: 'tabela geral: operação onerosa, adquirente no País' };
        }
        if (onerosa === false && exterior === true) {
          return { codigo: null, premissa: 'não onerosa + adquirente no exterior: célula não preenchida na matriz pesquisada; confirme no emissor/manual', incerto: true };
        }
        if (!/^100\d01$/.test(codigo)) {
          return { codigo, premissa: 'código da tabela; contexto onerosa/exterior não altera este grupo na matriz pesquisada' };
        }
        if (exterior === true) return { codigo: codigo.slice(0, 4) + '02', premissa: 'onerosa com adquirente no exterior (grupo 100x02)' };
        if (onerosa === false) return { codigo: codigo.slice(0, 4) + '04', premissa: 'não onerosa com adquirente no País (grupo 100x04)' };
        return { codigo, premissa: 'operação onerosa, adquirente no País (tabela geral)' };
      };
      return {
        consulta: query,
        versaoBase: versaoBaseServicos,
        natureza: 'preliminar/orientativa (Anexo VIII), não vinculante; a espécie é escolhida por você',
        perguntas: [
          { id: 'onerosa', texto: 'A operação é onerosa (há pagamento)?' },
          { id: 'adquirenteExterior', texto: 'O adquirente está no exterior?' },
          { id: 'local', texto: 'Onde o serviço é prestado/consumido (presencial, imóvel, evento)? O cIndOp pode depender disso.' }
        ],
        candidatas: especies.map((par) => ({
          item: par.item,
          descricaoItem: par.descricao_item,
          ctribnac: par.ctribnac,
          nbs: par.nbs,
          descricaoNbs: par.descricao_nbs,
          cIndOps: (par.indops || []).map((i) => ({ ...ajustarIndop(i.cindop), local: i.local_incidencia_ibs })),
          cClassTribs: (par.cclasstribs || []).map((c) => ({
            codigo: c.codigo,
            cst: c.cst,
            nome: c.nome,
            reducaoIbsPercent: c.reducao_ibs_pct,
            reducaoCbsPercent: c.reducao_cbs_pct,
            fundamento: c.fundamento,
            aceitoNfse: c.aceito_nfse,
            condicao: c.aceito_nfse === false
              ? 'em quarentena: sugerido pelo Anexo VIII, não aceito na NFS-e na tabela IT v1.71'
              : (par.alternativas_condicionais ? 'alternativa condicional: depende da condição descrita no fundamento' : null)
          })),
          alternativasCondicionais: Boolean(par.alternativas_condicionais)
        }))
      };
    },
    searchTiposServico(query = '', limit = 20) {
      const q = normalize(query);
      const qCod = codigoLimpo(query);
      const lim = Math.max(1, Math.min(50, Number(limit) || 20));
      const scored = tiposServico
        .map((tipo) => {
          if (!q) return { tipo, score: 2 };
          const cod = codigoLimpo(tipo.item);
          if (qCod.length >= 2 && cod.startsWith(qCod)) return { tipo, score: 0 };
          if (casaTexto(normalize(`${tipo.item} ${tipo.descricao_item}`), query)) return { tipo, score: 1 };
          return null;
        })
        .filter(Boolean)
        .sort((a, b) => a.score - b.score || a.tipo.item.localeCompare(b.tipo.item));
      return scored.slice(0, lim).map((x) => x.tipo);
    },
    searchEspecies(query = '', item = '', limit = 20) {
      const q = normalize(query);
      const qCod = codigoLimpo(query);
      const lim = Math.max(1, Math.min(50, Number(limit) || 20));
      const pool = item
        ? servicoPares.filter((par) => codigoLimpo(par.item) === codigoLimpo(item))
        : servicoPares;
      if (!q) return pool.slice(0, lim);
      const scored = pool
        .map((par) => {
          const codNbs = codigoLimpo(par.nbs);
          const codItem = codigoLimpo(par.item);
          if (qCod.length >= 3 && (codNbs.startsWith(qCod) || codNbs.includes(qCod))) return { par, score: 0 };
          if (qCod.length >= 2 && codItem.startsWith(qCod) && !item) return { par, score: 1 };
          const hay = normalize(`${par.item} ${par.descricao_item} ${par.nbs} ${par.descricao_nbs}`);
          if (casaTexto(hay, query)) return { par, score: 2 };
          return null;
        })
        .filter(Boolean)
        .sort((a, b) => a.score - b.score || a.par.item.localeCompare(b.par.item) || a.par.nbs.localeCompare(b.par.nbs));
      return scored.slice(0, lim).map((x) => x.par);
    }

  };
}
