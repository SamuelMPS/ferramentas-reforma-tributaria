import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createLocalDb } from './db.mjs';
import { loadCatalogs } from './catalogs.mjs';
import {
  calculateCompanyProfile,
  calculateCurrentTax,
  calculateTransition,
  calculateSimplesTransition,
  simulate2027,
  calculateRealEstateReform,
  rebalanceContract,
  calculateMei,
  buildBackupEnvelope,
  fmtMoney
} from './engines.mjs';
import { moneyToDecimalString, parseMoneyToCents, parsePercent } from './money.mjs';
import { calcularCreditoPresumido2027 } from './credito-presumido-2027.mjs';
import { validarBackupImport } from './backup.mjs';

// Dinheiro gravado em coluna TEXT "0.00" a partir de centavos inteiros;
// percentual idem, com parser próprio (ponto/vírgula decimais).
function dinheiroTexto(valor, fallback = '0.00') {
  return moneyToDecimalString(valor) ?? fallback;
}
function percentualTexto(valor, fallback = '0.00') {
  const pct = parsePercent(valor);
  return pct === null ? fallback : pct.toFixed(2);
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_DIST = path.resolve(__dirname, '..', '..', 'client', 'dist');
// Ferramenta educacional local: sem conta, sem e-mail, sem serviço externo.
// Aviso exibido também na tela e no README: não é parecer fiscal.

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2'
};

function sendJson(res, status, payload, extraHeaders = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    ...extraHeaders
  });
  res.end(body);
}

function sendError(res, status, message) {
  sendJson(res, status, { error: message });
}

async function readJsonBody(req, maxBytes = 2 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        const err = new Error('Corpo da requisição excedeu o limite permitido.');
        err.statusCode = 413;
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf-8').trim();
      if (!raw) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        const err = new Error('JSON inválido.');
        err.statusCode = 400;
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function createRateLimiter(windowMs = 60_000, maxHits = 30) {
  const hits = new Map();
  return (key) => {
    const now = Date.now();
    const arr = (hits.get(key) || []).filter((t) => now - t < windowMs);
    if (arr.length >= maxHits) return false;
    arr.push(now);
    hits.set(key, arr);
    return true;
  };
}

function clientIp(req) {
  return req.socket?.remoteAddress || 'local';
}

function sanitizeCnpj(raw = '') {
  const digits = String(raw).replace(/\D/g, '');
  if (digits.length >= 11) return digits;
  return `00000000${crypto.randomInt(100000, 999999)}`;
}

export async function createAppServer({ dbPath, baseServicosPath } = {}) {
  const db = await createLocalDb({ dbPath });
  const catalogs = loadCatalogs({ baseServicosPath });
  const publicLimiter = createRateLimiter(60_000, 120);
  const publicPfLimiter = createRateLimiter(60_000, 30);

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    const method = req.method || 'GET';
    const pathname = url.pathname;

    try {
      // Saúde mínima, sem detalhe interno.
      if (method === 'GET' && pathname === '/api/health') {
        return sendJson(res, 200, { ok: true });
      }

      // ------------- Portas de consulta -------------
      // Consulta orientativa nas bases oficiais versionadas.
      // PF não persiste payload.
      if (pathname.startsWith('/api/publico/')) {
        const ip = req.socket?.remoteAddress || 'local';
        const boolParam = (nome) => {
          const v = url.searchParams.get(nome);
          return v === 'true' ? true : v === 'false' ? false : undefined;
        };
        const contextoNcm = () => ({
          confirmadoItem: url.searchParams.get('confirmadoItem') || undefined,
          confirmadoDescricao: boolParam('confirmadoDescricao'),
          saudeMenstrual: boolParam('saudeMenstrual'),
          medicamento: boolParam('medicamento'),
          medicamentoUsoProprio: boolParam('medicamentoUsoProprio'),
          soroVacina: boolParam('soroVacina'),
          destinacaoAgro: boolParam('destinacaoAgro'),
          registroAnvisa: boolParam('registroAnvisa'),
          producaoNacional: boolParam('producaoNacional'),
          comprador: url.searchParams.get('comprador') || undefined,
          operacao: url.searchParams.get('operacao') || undefined
        });
        if (method === 'POST' && pathname === '/api/publico/pf') {
          if (!publicPfLimiter(`pf:${ip}`)) return sendError(res, 429, 'Muitas consultas. Aguarde um minuto e tente novamente.');
          const body = await readJsonBody(req, 16 * 1024);
          return sendJson(res, 200, catalogs.bases.avaliarPessoaFisica(body), { 'Cache-Control': 'no-store' });
        }
        if (method !== 'GET') return sendError(res, 405, 'Método não permitido nesta porta pública.');
        if (!publicLimiter(`pub:${ip}`)) return sendError(res, 429, 'Muitas consultas. Aguarde um minuto e tente novamente.');
        const cachePublico = { 'Cache-Control': 'public, max-age=300' };
        if (pathname === '/api/publico/bases/versoes') {
          return sendJson(res, 200, { bases: catalogs.bases.summary(), manifesto: catalogs.bases.manifesto }, cachePublico);
        }
        if (pathname === '/api/publico/reclassificar') {
          if (!catalogs.servicosDisponivel) {
            return sendJson(res, 503, { error: catalogs.avisoBaseServicos, code: 'BASE_SERVICOS_AUSENTE' });
          }
          const q = (url.searchParams.get('q') || '').slice(0, 120);
          if (q.trim().length < 2) return sendError(res, 400, 'Descreva o serviço ou informe item LC 116/NBS (mínimo 2 caracteres).');
          return sendJson(res, 200, catalogs.reclassificarServico(q, {
            item: url.searchParams.get('item') || '',
            onerosa: boolParam('onerosa'),
            adquirenteExterior: boolParam('adquirenteExterior')
          }), cachePublico);
        }
        if (pathname === '/api/publico/ncm/buscar') {
          const q = (url.searchParams.get('q') || '').slice(0, 120);
          if (q.trim().length < 2) return sendError(res, 400, 'Informe parte do nome do produto ou prefixo da NCM.');
          return sendJson(res, 200, { itens: catalogs.bases.buscarNcm(q, 20), versaoBase: catalogs.bases.summary().ncmLc214 }, cachePublico);
        }
        const mNcm = pathname.match(/^\/api\/publico\/ncm\/([0-9.]{8,10})$/);
        if (mNcm) return sendJson(res, 200, catalogs.bases.consultarNcm(mNcm[1], contextoNcm()), cachePublico);
        const mErro = pathname.match(/^\/api\/publico\/erro\/([A-Za-z0-9]{2,12})$/);
        if (mErro) return sendJson(res, 200, catalogs.bases.erroNota(mErro[1]), cachePublico);
        return sendError(res, 404, 'Porta pública não encontrada.');
      }

      // Rota de API inexistente: 404 de verdade.
      const ROTAS_CATALOGO = new Set([
        '/api/catalogs/summary', '/api/catalogs/rtc', '/api/catalogs/states',
        '/api/catalogs/municipalities-es', '/api/catalogs/ncm', '/api/catalogs/nbs',
        '/api/catalogs/lc116', '/api/catalogs/servicos/tipos', '/api/catalogs/servicos'
      ]);
      const ROTAS_CALC = new Set([
        '/api/calc/comparison', '/api/calc/simples-2027',
        '/api/calc/real-estate', '/api/calc/contract-rebalance',
        '/api/calc/credito-presumido-2027'
      ]);
      if (pathname.startsWith('/api/catalogs/') && !(method === 'GET' && (ROTAS_CATALOGO.has(pathname) || /^\/api\/catalogs\/ncm\/[0-9.]{8,10}$/.test(pathname)))) {
        return sendError(res, 404, 'Endpoint não encontrado.');
      }
      if (pathname.startsWith('/api/calc/') && !(method === 'POST' && ROTAS_CALC.has(pathname))) {
        return sendError(res, 404, 'Endpoint não encontrado.');
      }
      // ---------------- Catalog Routes -------------------
      if (method === 'GET' && pathname === '/api/catalogs/summary') {
        return sendJson(res, 200, catalogs.summary());
      }
      if (method === 'GET' && pathname === '/api/catalogs/rtc') {
        return sendJson(res, 200, catalogs.rtcTables);
      }
      if (method === 'GET' && pathname === '/api/catalogs/states') {
        return sendJson(res, 200, catalogs.estadosIcms);
      }
      if (method === 'GET' && pathname === '/api/catalogs/municipalities-es') {
        return sendJson(res, 200, catalogs.municipiosIssEs);
      }
      if (method === 'GET' && pathname === '/api/catalogs/ncm') {
        return sendJson(res, 200, {
          itens: catalogs.searchNcm(url.searchParams.get('q') || '', 40)
        });
      }
      if (method === 'GET' && pathname === '/api/catalogs/ncm/buscar') {
        return sendJson(res, 200, { itens: catalogs.bases.buscarNcm(url.searchParams.get('q') || '', 20), versaoBase: catalogs.bases.summary().ncmLc214 });
      }
      const mNcmAuth = pathname.match(/^\/api\/catalogs\/ncm\/([0-9.]{8,10})$/);
      if (method === 'GET' && mNcmAuth) {
        const boolParam = (nome) => {
          const v = url.searchParams.get(nome);
          return v === 'true' ? true : v === 'false' ? false : undefined;
        };
        return sendJson(res, 200, catalogs.bases.consultarNcm(mNcmAuth[1], {
          confirmadoItem: url.searchParams.get('confirmadoItem') || undefined,
          confirmadoDescricao: boolParam('confirmadoDescricao'),
          saudeMenstrual: boolParam('saudeMenstrual'),
          medicamento: boolParam('medicamento'),
          medicamentoUsoProprio: boolParam('medicamentoUsoProprio'),
          soroVacina: boolParam('soroVacina'),
          destinacaoAgro: boolParam('destinacaoAgro'),
          registroAnvisa: boolParam('registroAnvisa'),
          producaoNacional: boolParam('producaoNacional'),
          comprador: url.searchParams.get('comprador') || undefined,
          operacao: url.searchParams.get('operacao') || undefined
        }));
      }
      if (method === 'GET' && pathname === '/api/catalogs/nbs') {
        return sendJson(res, 200, {
          itens: catalogs.searchNbsLc116(url.searchParams.get('q') || '', 40)
        });
      }
      if (method === 'GET' && pathname === '/api/catalogs/lc116') {
        return sendJson(res, 200, {
          itens: catalogs.searchLc116(url.searchParams.get('q') || '', 40)
        });
      }
      if (method === 'GET' && pathname === '/api/catalogs/servicos/tipos') {
        if (!catalogs.servicosDisponivel) {
          return sendJson(res, 503, { error: catalogs.avisoBaseServicos, code: 'BASE_SERVICOS_AUSENTE' });
        }
        return sendJson(res, 200, {
          itens: catalogs.searchTiposServico(url.searchParams.get('q') || '', url.searchParams.get('limit') || 20),
          versaoBase: catalogs.summary().servicos.versaoBase,
          naturezaBase: 'preliminar/orientativa (Anexo VIII), não vinculante'
        });
      }
      if (method === 'GET' && pathname === '/api/catalogs/servicos') {
        if (!catalogs.servicosDisponivel) {
          return sendJson(res, 503, { error: catalogs.avisoBaseServicos, code: 'BASE_SERVICOS_AUSENTE' });
        }
        return sendJson(res, 200, {
          itens: catalogs.searchEspecies(
            url.searchParams.get('q') || '',
            url.searchParams.get('item') || '',
            url.searchParams.get('limit') || 20
          ),
          versaoBase: catalogs.summary().servicos.versaoBase,
          naturezaBase: 'preliminar/orientativa (Anexo VIII), não vinculante'
        });
      }

      // ------------- Calculadoras ---------------
      if (method === 'POST' && pathname === '/api/calc/comparison') {
        const body = await readJsonBody(req);
        const servicoInput = body.servico ?? body.reform?.servico;
        if (servicoInput && body.current?.operationType === 'MERCADORIA') {
          return sendError(res, 400, 'servico só se aplica a operação de serviço; operação de mercadoria não usa espécie LC 116 x NBS.');
        }
        const servicoResolvido = catalogs.resolverServico(servicoInput);
        if (servicoResolvido?.erro) return sendError(res, 400, servicoResolvido.erro);
        // Produto resolvido no servidor contra a base NCM x LC 214: redução
        // só com enquadramento confirmado; percentual nunca vem do cliente.
        const mercadoriaInput = body.mercadoria ?? body.reform?.mercadoria;
        if (mercadoriaInput && servicoInput) {
          return sendError(res, 400, 'Informe servico ou mercadoria, não os dois na mesma operação.');
        }
        if (mercadoriaInput && body.current?.operationType === 'SERVICO') {
          return sendError(res, 400, 'mercadoria só se aplica a operação de mercadoria; serviço usa espécie LC 116 x NBS.');
        }
        const mercadoriaResolvida = catalogs.bases.resolverMercadoria(mercadoriaInput);
        if (mercadoriaResolvida?.erro) return sendError(res, 400, mercadoriaResolvida.erro);
        const reducaoResolvida = servicoResolvido || mercadoriaResolvida;
        const {
          reducaoPercent: _rp, reducaoIbsPercent: _ri, reducaoCbsPercent: _rc,
          aliquotaSeletivoPercent: _sp, isExportacaoImune: _ei,
          servico: _sv, servicoMeta: _sm, mercadoria: _mc, mercadoriaMeta: _mm, ...reformCliente
        } = body.reform || {};
        const ano = Number(body.reform?.ano || body.current?.ano || 2027);
        const mes = body.reform?.mes ?? body.current?.mes ?? null;
        // Exportação e redução de mercadoria são perguntas explícitas fora de
        // `reform` (injeção em reform continua ignorada).
        const exportacaoImune = body.exportacaoImune === true || body.current?.exportacaoImune === true;
        const mercRed = body.mercadoriaReducao || null;
        let mercadoriaReducaoConfirmadaPercent = null;
        if (mercRed?.confirmado === true) {
          const pct = Number(mercRed.reducaoPercent);
          if (!Number.isFinite(pct) || pct < 0 || pct > 100) return sendError(res, 400, 'mercadoriaReducao.reducaoPercent deve estar entre 0 e 100.');
          mercadoriaReducaoConfirmadaPercent = pct;
        }
        let current;
        try {
          current = calculateCurrentTax({ ...(body.current || {}), ano, mes, exportacaoImune }, catalogs);
        } catch (err) { return sendError(res, 400, err.message); }
        const regimeOrigem = body.current?.regime || 'SIMPLES_NACIONAL';
        const irpjCsllMantidos = regimeOrigem === 'PESSOA_FISICA'
          ? (current.irpf || 0) + (current.inssPf || 0)
          : (current.irpj || 0) + (current.irpjAdicional || 0) + (current.csll || 0);
        const cppMantida = (current.cppAnexoIv || 0) + (current.cppPatronal || 0);
        const difalAtualIntegral = current.difal || 0;
        // Base de IBS/CBS: só sai tributo antigo incidente (LC 214/2025,
        // art. 12, § 2º, V). PIS/COFINS extintos de mar/2027 não deduzem;
        // ISS devido sai mesmo retido, residual é o a recolher.
        let tributosExcluidosDaBase = {
          pis: current.pis, cofins: current.cofins,
          icms: current.icms + difalAtualIntegral,
          iss: current.issDevido ?? current.iss
        };
        let dasResidualSimples = 0;
        const isSimples = regimeOrigem === 'SIMPLES_NACIONAL' && Boolean(current.simplesDetails);
        let pisCofinsAtualIntegral = current.pis + current.cofins;
        let icmsAtualIntegral = current.icms;
        let issAtualIntegral = current.iss;
        let regimeSemCbsIbsPorFora = false; // MEI / imune art. 9º
        let meiAno = null;
        if (regimeOrigem === 'MEI') {
          regimeSemCbsIbsPorFora = true;
          meiAno = current.meiDetails || calculateMei({ ano, mes });
          dasResidualSimples = meiAno.totalDas;
          pisCofinsAtualIntegral = 0; icmsAtualIntegral = 0; issAtualIntegral = 0;
          tributosExcluidosDaBase = null;
        } else if (regimeOrigem === 'IMUNE_ISENTA' && current.entidade?.imuneCbsIbs) {
          regimeSemCbsIbsPorFora = true;
          pisCofinsAtualIntegral = 0; icmsAtualIntegral = 0; issAtualIntegral = 0;
          tributosExcluidosDaBase = null;
        }
        const nano = regimeOrigem === 'PESSOA_FISICA' && current.pfDetails?.nano?.nano === true;
        let reform;
        try {
          reform = regimeSemCbsIbsPorFora
            ? {
                ano, mes, baseCalculo: current.faturamentoTotal, baseLimpaPorFora: current.faturamentoTotal,
                tributosPorDentroDeduzidos: 0,
                cbsBruto: meiAno?.cbs || 0, ibsUfBruto: 0, ibsMunicipalBruto: 0, ibsTotalBruto: meiAno?.ibs || 0,
                impostoSeletivo: 0, creditoInsumos: 0, saldoCredorIbsCbs: 0, ibsCbsLiquido: 0,
                pisCofinsResidual: 0, icmsResidual: 0, difalResidual: 0, issResidual: 0, ipiResidual: 0,
                irpjCsllMantidos: 0, cppMantida: regimeOrigem === 'IMUNE_ISENTA' ? cppMantida : 0,
                cargaTotalTransicao: regimeOrigem === 'MEI' ? dasResidualSimples : current.totalTributos,
                cargaEfetivaPercent: current.cargaEfetivaPercent,
                cargaEfetivaSobreBaseLimpaPercent: current.cargaEfetivaPercent,
                cargaEfetivaSobreFaturamentoBrutoPercent: current.cargaEfetivaPercent,
                aliquotaCreditoAplicadaPercent: 0, dispensa2026Aplicada: ano === 2026, isExportacaoImune: false,
                observacoesLegais: [
                  regimeOrigem === 'IMUNE_ISENTA'
                    ? 'Entidade imune de CBS/IBS (LC 214/2025, art. 9º, com art. 14 do CTN declarado), mesmo sem CEBAS; folha segue PIS/CPP conforme CEBAS.'
                    : `MEI em ${ano}: DAS fixo de ${dasResidualSimples} com parcelas fixas do ano (CBS/IBS fixos de mar/2027 em diante, LC 214/2025, Anexo XXIII), sem CBS/IBS cheios por fora.`,
                  ...(current.observacoesLegais || [])
                ],
                memoriaCalculo: [
                  ...(current.memoriaCalculo || []),
                  { label: regimeOrigem === 'IMUNE_ISENTA' ? 'Imunidade CBS/IBS (art. 9º)' : `DAS fixo MEI ${ano}`, formula: regimeOrigem === 'IMUNE_ISENTA' ? 'CBS e IBS não incidentes' : 'INSS + parcelas fixas do ano', valor: regimeOrigem === 'MEI' ? dasResidualSimples : current.totalTributos }
                ]
              }
            : isSimples && !exportacaoImune
            ? calculateSimplesTransition(
                {
                  ano, mes, baseCalculo: body.reform?.baseCalculo ?? current.faturamentoTotal,
                  dasMensal: current.dasSimples, reparticao: current.simplesDetails.reparticao,
                  acimaSublimite: current.simplesDetails.excedeuSublimite,
                  icmsForaDas: current.simplesDetails.icmsForaDas, issForaDas: current.simplesDetails.issForaDas,
                  cppMantida, insumosCreditaveis: body.reform?.insumosCreditaveis,
                  reducaoIbsPercent: reducaoResolvida?.reducaoIbsPercent || 0,
                  reducaoCbsPercent: reducaoResolvida?.reducaoCbsPercent || 0,
                  servicoMeta: servicoResolvido?.servicoMeta || null,
                  mercadoriaMeta: mercadoriaResolvida?.mercadoriaMeta || null,
                  aplicarTrava265: body.reform?.aplicarTrava265 === true
                },
                catalogs.rtcTables
              )
            : calculateTransition(
                {
                  ...reformCliente,
                  reducaoIbsPercent: reducaoResolvida?.reducaoIbsPercent || 0,
                  reducaoCbsPercent: reducaoResolvida?.reducaoCbsPercent || 0,
                  servicoMeta: servicoResolvido?.servicoMeta || null,
                  mercadoriaMeta: mercadoriaResolvida?.mercadoriaMeta || null,
                  mercadoriaReducaoConfirmadaPercent,
                  mercadoriaReducaoFundamento: mercRed?.fundamento || null,
                  operationType: body.current?.operationType,
                  isExportacaoImune: exportacaoImune,
                  nanoempreendedor: nano,
                  ano, mes, aplicarTrava265: body.reform?.aplicarTrava265 === true,
                  baseCalculo: body.reform?.baseCalculo ?? current.faturamentoTotal,
                  tributosExcluidosDaBase, regimeOrigem,
                  pisCofinsAtualIntegral, icmsAtualIntegral, difalAtualIntegral, issAtualIntegral,
                  ipiAtualIntegral: current.ipi || 0,
                  dasResidualSimples, irpjCsllMantidos,
                  cppMantida: regimeOrigem === 'IMUNE_ISENTA' ? cppMantida : cppMantida
                },
                catalogs.rtcTables
              );
        } catch (err) { return sendError(res, 400, err.message); }
        if (regimeOrigem === 'PESSOA_FISICA' && irpjCsllMantidos > 0) {
          reform.observacoesLegais = [...(reform.observacoesLegais || []), 'IRPF e INSS da pessoa física mantidos nos dois lados da comparação.'];
        }
        const differenceAmount = Math.round((reform.cargaTotalTransicao - current.totalTributos) * 100) / 100;
        const naGuiaUnica = isSimples && !current.simplesDetails.excedeuSublimite;
        const servicoAplicado = servicoResolvido?.servicoAplicado
          ? naGuiaUnica
            ? { ...servicoResolvido.servicoAplicado, reducaoAplicada: false, motivoReducaoNaoAplicada: 'na guia única do Simples, CBS e IBS seguem a tabela do Simples: a redução da espécie só vale no regime regular.' }
            : regimeSemCbsIbsPorFora
            ? { ...servicoResolvido.servicoAplicado, reducaoAplicada: false, motivoReducaoNaoAplicada: 'regime sem CBS/IBS por fora nesta simulação (DAS fixo/imunidade): redução da espécie não aplicada.' }
            : servicoResolvido.servicoAplicado
          : null;
        const mercadoriaAplicada = mercadoriaResolvida?.mercadoriaAplicada
          ? naGuiaUnica
            ? { ...mercadoriaResolvida.mercadoriaAplicada, reducaoAplicada: false, motivoReducaoNaoAplicada: 'na guia única do Simples, CBS e IBS seguem a tabela do Simples: a redução do produto só vale no regime regular (híbrido).' }
            : regimeSemCbsIbsPorFora
            ? { ...mercadoriaResolvida.mercadoriaAplicada, reducaoAplicada: false, motivoReducaoNaoAplicada: 'regime sem CBS/IBS por fora nesta simulação (DAS fixo/imunidade): redução do produto não aplicada.' }
            : mercadoriaResolvida.mercadoriaAplicada
          : (body.current?.operationType === 'MERCADORIA'
            ? { premissa: 'sem NCM exata informada: cálculo pela regra geral, sem redução de anexo (premissa declarada). Informe a NCM de 8 dígitos e confirme o enquadramento para aplicar redução.', reducaoAplicada: false }
            : null);
        if (mercadoriaAplicada?.premissa && Array.isArray(reform.observacoesLegais)) {
          reform.observacoesLegais.push(`Premissa do produto: ${mercadoriaAplicada.premissa}`);
        }
        return sendJson(res, 200, { current, reform: { ...reform, servicoAplicado, mercadoriaAplicada }, differenceAmount, servicoAplicado, mercadoriaAplicada });
      }

      if (method === 'POST' && pathname === '/api/calc/simples-2027') {
        const body = await readJsonBody(req);
        const servicoResolvido = catalogs.resolverServico(body.servico);
        if (servicoResolvido?.erro) return sendError(res, 400, servicoResolvido.erro);
        if (body.mercadoria && body.servico) {
          return sendError(res, 400, 'Informe servico ou mercadoria, não os dois na mesma operação.');
        }
        const mercadoriaResolvida = catalogs.bases.resolverMercadoria(body.mercadoria);
        if (mercadoriaResolvida?.erro) return sendError(res, 400, mercadoriaResolvida.erro);
        const reducaoResolvida = servicoResolvido || mercadoriaResolvida;
        const {
          reducaoPercent: _rp, reducaoIbsPercent: _ri, reducaoCbsPercent: _rc,
          aliquotaSeletivoPercent: _sp, isExportacaoImune: _ei,
          servico: _sv, servicoMeta: _sm, mercadoria: _mc, mercadoriaMeta: _mm, ...bodyCliente
        } = body;
        const resultado = simulate2027(
          {
            ...bodyCliente,
            reducaoIbsPercent: reducaoResolvida?.reducaoIbsPercent || 0,
            reducaoCbsPercent: reducaoResolvida?.reducaoCbsPercent || 0,
            servicoMeta: servicoResolvido?.servicoMeta || null,
            mercadoriaMeta: mercadoriaResolvida?.mercadoriaMeta || null
          },
          catalogs.rtcTables
        );
        return sendJson(res, 200, { ...resultado, servicoAplicado: servicoResolvido?.servicoAplicado || null, mercadoriaAplicada: mercadoriaResolvida?.mercadoriaAplicada || null });
      }

      if (method === 'POST' && pathname === '/api/calc/real-estate') {
        const body = await readJsonBody(req);
        try { return sendJson(res, 200, calculateRealEstateReform(body, catalogs.rtcTables)); } catch (err) { return sendError(res, 400, err.message); }
      }

      if (method === 'POST' && pathname === '/api/calc/contract-rebalance') {
        const body = await readJsonBody(req);
        try {
          return sendJson(res, 200, rebalanceContract(body));
        } catch (err) {
          return sendError(res, 400, err.message);
        }
      }

      // Crédito presumido 2027: só com enquadramento declarado pelo
      // cliente; sem declaração o módulo devolve nao_declarado, sem
      // presumir enquadramento nem percentual vindo do cliente.
      if (method === 'POST' && pathname === '/api/calc/credito-presumido-2027') {
        const body = await readJsonBody(req);
        try {
          return sendJson(res, 200, calcularCreditoPresumido2027({
            valorOperacao: body.valorOperacao,
            enquadramentoDeclarado: body.enquadramentoDeclarado,
            ano: body.ano
          }));
        } catch (err) {
          return sendError(res, 400, err.message);
        }
      }

      // --------------- Empresas/cenários locais --------------------
      // Sem conta: os dados ficam no SQLite desta máquina (ou só em
      // memória, com FERRAMENTAS_REFORMA_SEM_HISTORICO=1).
      const protectedMatch =
        pathname === '/api/companies' || pathname.startsWith('/api/companies/');

      if (protectedMatch) {

        // LIST COMPANIES
        if (method === 'GET' && pathname === '/api/companies') {
          const rows = await db.all(
            'SELECT * FROM companies ORDER BY archived ASC, ativa DESC, id ASC'
          );
          return sendJson(res, 200, {
            companies: rows.map((r) => ({ ...r, id: Number(r.id), ativa: Boolean(r.ativa), archived: Boolean(r.archived) }))
          });
        }

        // CREATE COMPANY
        if (method === 'POST' && pathname === '/api/companies') {
          const body = await readJsonBody(req);
          const razaoSocial = String(body.razaoSocial || body.nomeFantasia || '').trim();
          if (razaoSocial.length < 2) {
            return sendError(res, 400, 'Informe a razão social ou nome da empresa.');
          }
          const cnpj = sanitizeCnpj(body.cnpj);
          const existing = await db.get('SELECT id FROM companies WHERE cnpj = ?', [cnpj]);
          if (existing) {
            return sendError(res, 409, 'Já existe uma empresa cadastrada com este CNPJ.');
          }
          await db.run('UPDATE companies SET ativa = 0');
          const companyId = await db.insertGetId(
            `INSERT INTO companies (
              uuid, cnpj, "razaoSocial", "nomeFantasia", regime, "anexoPadrao", uf, municipio,
              "municipioIbge", "dataAbertura", "issAliquotaPadrao", "aliquotaIcmsInterna", "ratFap",
              "simplesHibrido2027", cnaes, "presuncaoIrpj", "presuncaoCsll", "prejuizoFiscalAcumulado",
              "baseNegativaCsllAcumulada", "taxaCreditoInsumosMedio", "regimeContabil", ativa,
              "taxProfileJson", "isMeiCaminhoneiro"
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
            [
              crypto.randomUUID(),
              cnpj,
              razaoSocial,
              String(body.nomeFantasia || razaoSocial).trim(),
              String(body.regime || 'SIMPLES_NACIONAL'),
              String(body.anexoPadrao || 'ANEXO_III'),
              String(body.uf || 'ES').slice(0, 2).toUpperCase(),
              String(body.municipio || 'Vitória'),
              String(body.municipioIbge || ''),
              String(body.dataAbertura || ''),
              percentualTexto(body.issAliquotaPadrao ?? 5),
              percentualTexto(body.aliquotaIcmsInterna ?? 17),
              percentualTexto(body.ratFap ?? 2),
              body.simplesHibrido2027 ? 1 : 0,
              String(body.cnaes || ''),
              percentualTexto(body.presuncaoIrpj ?? 32),
              percentualTexto(body.presuncaoCsll ?? 32),
              dinheiroTexto(body.prejuizoFiscalAcumulado ?? 0),
              dinheiroTexto(body.baseNegativaCsllAcumulada ?? 0),
              percentualTexto(body.taxaCreditoInsumosMedio ?? 0),
              String(body.regimeContabil || 'COMPETENCIA'),
              JSON.stringify(body.taxProfile || { entrevistaConcluida: true }),
              body.isMeiCaminhoneiro ? 1 : 0
            ]
          );
          const created = await db.get('SELECT * FROM companies WHERE id = ?', [companyId]);
          return sendJson(res, 201, { company: { ...created, id: Number(created.id), ativa: true } });
        }

        // COMPANY-SCOPED ROUTES
        const companyIdMatch = pathname.match(/^\/api\/companies\/(\d+)(\/.*)?$/);
        if (companyIdMatch) {
          const companyId = Number(companyIdMatch[1]);
          const sub = companyIdMatch[2] || '';
          const empresaExiste = await db.get('SELECT id FROM companies WHERE id = ?', [companyId]);
          if (!empresaExiste) {
            return sendError(res, 404, 'Empresa não encontrada.');
          }

          if (method === 'POST' && sub === '/activate') {
            await db.run('UPDATE companies SET ativa = 0');
            await db.run('UPDATE companies SET ativa = 1, archived = 0 WHERE id = ?', [companyId]);
            return sendJson(res, 200, { ok: true, activeCompanyId: companyId });
          }

          if (method === 'POST' && sub === '/duplicate') {
            const src = await db.get('SELECT * FROM companies WHERE id = ?', [companyId]);
            const cnpj = `99${String(crypto.randomInt(100000, 999999))}${String(crypto.randomInt(1000, 9999))}01`;
            const copyId = await db.insertGetId(
              `INSERT INTO companies (
                uuid, cnpj, "razaoSocial", "nomeFantasia", regime, "anexoPadrao", uf, municipio,
                "municipioIbge", "dataAbertura", "issAliquotaPadrao", "aliquotaIcmsInterna", "ratFap",
                "simplesHibrido2027", cnaes, "presuncaoIrpj", "presuncaoCsll", "prejuizoFiscalAcumulado",
                "baseNegativaCsllAcumulada", "taxaCreditoInsumosMedio", "regimeContabil", ativa,
                "taxProfileJson", "isMeiCaminhoneiro"
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
              [crypto.randomUUID(), cnpj, `${src.razaoSocial} (cópia)`, `${src.nomeFantasia || src.razaoSocial} (cópia)`,
               src.regime, src.anexoPadrao, src.uf, src.municipio, src.municipioIbge, src.dataAbertura,
               src.issAliquotaPadrao, src.aliquotaIcmsInterna, src.ratFap, src.simplesHibrido2027, src.cnaes,
               src.presuncaoIrpj, src.presuncaoCsll, src.prejuizoFiscalAcumulado, src.baseNegativaCsllAcumulada,
               src.taxaCreditoInsumosMedio, src.regimeContabil, src.taxProfileJson, src.isMeiCaminhoneiro]
            );
            const created = await db.get('SELECT * FROM companies WHERE id = ?', [copyId]);
            return sendJson(res, 201, { company: { ...created, id: Number(created.id), ativa: false, archived: false } });
          }

          if (method === 'POST' && (sub === '/archive' || sub === '/unarchive')) {
            const archive = sub === '/archive';
            await db.run(
              'UPDATE companies SET archived = ?, ativa = CASE WHEN ? = 1 THEN 0 ELSE ativa END WHERE id = ?',
              [archive ? 1 : 0, archive ? 1 : 0, companyId]
            );
            let activeRow = await db.get('SELECT id FROM companies WHERE ativa = 1 LIMIT 1');
            if (!activeRow && archive) {
              activeRow = await db.get(
                'SELECT id FROM companies WHERE archived = 0 ORDER BY id ASC LIMIT 1');
              if (activeRow) {
                await db.run('UPDATE companies SET ativa = 1 WHERE id = ?', [activeRow.id]);
              }
            }
            return sendJson(res, 200, { ok: true, activeCompanyId: activeRow ? Number(activeRow.id) : null });
          }

          if (method === 'PUT' && sub === '') {
            const body = await readJsonBody(req);
            const current = await db.get('SELECT * FROM companies WHERE id = ?', [companyId]);
            // R2-D4: Validação de limites legais de alíquotas (ISS LC 116/2003 art. 8º: 0% a 5%; ICMS: 0% a 35%)
            if (body.issAliquotaPadrao !== undefined) {
              const issVal = parsePercent(body.issAliquotaPadrao);
              if (issVal === null || issVal < 0 || issVal > 5) {
                return sendError(res, 400, 'A alíquota de ISS deve estar entre 0% e 5% (LC 116/2003, art. 8º).');
              }
            }
            if (body.aliquotaIcmsInterna !== undefined) {
              const icmsVal = parsePercent(body.aliquotaIcmsInterna);
              if (icmsVal === null || icmsVal < 0 || icmsVal > 35) {
                return sendError(res, 400, 'A alíquota de ICMS deve estar entre 0% e 35%.');
              }
            }
            let nextTaxProfileJson = current.taxProfileJson || '{}';
            if (body.taxProfile && typeof body.taxProfile === 'object') {
              let existingProfile = {};
              try {
                existingProfile = JSON.parse(current.taxProfileJson || '{}');
              } catch {
                existingProfile = {};
              }
              nextTaxProfileJson = JSON.stringify({ ...existingProfile, ...body.taxProfile });
            }
            await db.run(
              `UPDATE companies SET
                "razaoSocial" = ?, "nomeFantasia" = ?, regime = ?, "anexoPadrao" = ?, uf = ?,
                municipio = ?, "dataAbertura" = ?, "issAliquotaPadrao" = ?, "aliquotaIcmsInterna" = ?,
                "isMeiCaminhoneiro" = ?, "simplesHibrido2027" = ?, "taxProfileJson" = ?
               WHERE id = ?`,
              [
                String(body.razaoSocial ?? current.razaoSocial),
                String(body.nomeFantasia ?? current.nomeFantasia),
                String(body.regime ?? current.regime),
                String(body.anexoPadrao ?? current.anexoPadrao),
                String(body.uf ?? current.uf).slice(0, 2).toUpperCase(),
                String(body.municipio ?? current.municipio),
                String(body.dataAbertura ?? current.dataAbertura),
                percentualTexto(body.issAliquotaPadrao ?? current.issAliquotaPadrao, current.issAliquotaPadrao),
                percentualTexto(body.aliquotaIcmsInterna ?? current.aliquotaIcmsInterna, current.aliquotaIcmsInterna),
                typeof body.isMeiCaminhoneiro === 'boolean'
                  ? body.isMeiCaminhoneiro ? 1 : 0
                  : current.isMeiCaminhoneiro,
                typeof body.simplesHibrido2027 === 'boolean'
                  ? body.simplesHibrido2027 ? 1 : 0
                  : current.simplesHibrido2027,
                nextTaxProfileJson,
                companyId
              ]
            );
            const updated = await db.get('SELECT * FROM companies WHERE id = ?', [companyId]);
            return sendJson(res, 200, { company: { ...updated, id: Number(updated.id) } });
          }

          if (method === 'DELETE' && sub === '') {
            await db.run('DELETE FROM companies WHERE id = ?', [companyId]);
            let nextRow = await db.get(
              'SELECT id FROM companies WHERE archived = 0 ORDER BY ativa DESC, id ASC LIMIT 1'
            );
            if (nextRow && !(await db.get('SELECT id FROM companies WHERE ativa = 1 LIMIT 1'))) {
              await db.run('UPDATE companies SET ativa = 1 WHERE id = ?', [nextRow.id]);
            }
            return sendJson(res, 200, { ok: true, activeCompanyId: nextRow ? Number(nextRow.id) : null });
          }

          if (method === 'DELETE' && /^\/revenues\/\d{4}-\d{2}$/.test(sub)) {
            const competencia = sub.replace('/revenues/', '');
            await db.run(
              'DELETE FROM monthly_revenue_records WHERE "companyId" = ? AND competencia = ?',
              [companyId, competencia]
            );
            const records = await db.all(
              'SELECT * FROM monthly_revenue_records WHERE "companyId" = ? ORDER BY competencia DESC',
              [companyId]
            );
            const company = await db.get('SELECT * FROM companies WHERE id = ?', [companyId]);
            const profile = calculateCompanyProfile(company, records);
            return sendJson(res, 200, { ok: true, records, profile });
          }

          if (method === 'GET' && sub === '/profile') {
            const company = await db.get('SELECT * FROM companies WHERE id = ?', [companyId]);
            const records = await db.all(
              'SELECT * FROM monthly_revenue_records WHERE "companyId" = ? ORDER BY competencia DESC',
              [companyId]
            );
            const profile = calculateCompanyProfile(company, records, url.searchParams.get('competencia'));
            return sendJson(res, 200, { profile, records });
          }

          if (method === 'POST' && sub === '/revenues') {
            const body = await readJsonBody(req);
            const competencia = String(body.competencia || '').slice(0, 7);
            if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(competencia)) {
              return sendError(res, 400, 'Competência inválida. Use o formato AAAA-MM.');
            }
            // Merge parcial seguro: campo AUSENTE no corpo preserva o que
            // já estava gravado. É o que impede salvar o mês pela tela
            // (que não mostra comercioSt, comercioMonofasico,
            // servicoIssRetido, exportacaoImune nem servicoAnexoIV) de
            // zerar essas colunas. Campo presente precisa ser dinheiro
            // válido e não negativo, em centavos inteiros.
            const CAMPOS_RECEITA = [
              'folhaSalarios', 'comercioNormal', 'comercioSt', 'comercioMonofasico',
              'industriaNormal', 'servicoAnexoIII', 'servicoAnexoIV', 'servicoAnexoV',
              'servicoIssRetido', 'exportacaoImune'
            ];
            const existente = await db.get(
              'SELECT * FROM monthly_revenue_records WHERE "companyId" = ? AND competencia = ?',
              [companyId, competencia]
            );
            const valores = {};
            for (const campo of CAMPOS_RECEITA) {
              if (Object.prototype.hasOwnProperty.call(body, campo) && body[campo] !== undefined && body[campo] !== null) {
                const cents = parseMoneyToCents(body[campo]);
                if (cents === null || cents < 0) {
                  return sendError(res, 400, `Valor inválido em ${campo}: use número como 20.000,00 ou 1500.50, sem negativo.`);
                }
                valores[campo] = dinheiroTexto(body[campo]);
              } else {
                valores[campo] = existente ? String(existente[campo]) : '0.00';
              }
            }
            const regimeCompetencia = Object.prototype.hasOwnProperty.call(body, 'regimeCompetencia')
              ? (body.regimeCompetencia === false || body.regimeCompetencia === 0 ? 0 : 1)
              : existente ? Number(existente.regimeCompetencia) : 1;
            const observacoes = Object.prototype.hasOwnProperty.call(body, 'observacoes')
              ? String(body.observacoes || '').slice(0, 500)
              : existente ? String(existente.observacoes || '') : '';
            await db.run(
              `INSERT INTO monthly_revenue_records (
                "companyId", competencia, "regimeCompetencia", "folhaSalarios", "comercioNormal",
                "comercioSt", "comercioMonofasico", "industriaNormal", "servicoAnexoIII",
                "servicoAnexoIV", "servicoAnexoV", "servicoIssRetido", "exportacaoImune", observacoes
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT("companyId", competencia) DO UPDATE SET
                "regimeCompetencia" = excluded."regimeCompetencia",
                "folhaSalarios" = excluded."folhaSalarios",
                "comercioNormal" = excluded."comercioNormal",
                "comercioSt" = excluded."comercioSt",
                "comercioMonofasico" = excluded."comercioMonofasico",
                "industriaNormal" = excluded."industriaNormal",
                "servicoAnexoIII" = excluded."servicoAnexoIII",
                "servicoAnexoIV" = excluded."servicoAnexoIV",
                "servicoAnexoV" = excluded."servicoAnexoV",
                "servicoIssRetido" = excluded."servicoIssRetido",
                "exportacaoImune" = excluded."exportacaoImune",
                observacoes = excluded.observacoes`,
              [
                companyId, competencia, regimeCompetencia,
                valores.folhaSalarios, valores.comercioNormal, valores.comercioSt,
                valores.comercioMonofasico, valores.industriaNormal, valores.servicoAnexoIII,
                valores.servicoAnexoIV, valores.servicoAnexoV, valores.servicoIssRetido,
                valores.exportacaoImune, observacoes
              ]
            );
            const records = await db.all(
              'SELECT * FROM monthly_revenue_records WHERE "companyId" = ? ORDER BY competencia DESC',
              [companyId]
            );
            const company = await db.get('SELECT * FROM companies WHERE id = ?', [companyId]);
            const profile = calculateCompanyProfile(company, records);
            return sendJson(res, 200, { records: records.map((r) => ({ ...r, id: Number(r.id) })), profile });
          }

          if (method === 'GET' && sub === '/backup') {
            const company = await db.get('SELECT * FROM companies WHERE id = ?', [companyId]);
            const historico12Meses = await db.all(
              'SELECT * FROM monthly_revenue_records WHERE "companyId" = ? ORDER BY competencia ASC',
              [companyId]
            );
            const simulacoesSalvas = await db.all(
              'SELECT * FROM tax_simulations WHERE "companyId" = ? ORDER BY "createdAtEpochMillis" DESC',
              [companyId]
            );
            const contratosSalvos = await db.all(
              'SELECT * FROM contract_rebalances WHERE "companyId" = ? ORDER BY "createdAtEpochMillis" DESC',
              [companyId]
            );
            const envelope = buildBackupEnvelope({
              uuid: company.uuid,
              cnpj: company.cnpj,
              razaoSocial: company.razaoSocial,
              nomeFantasia: company.nomeFantasia,
              regime: company.regime,
              anexoPadrao: company.anexoPadrao,
              uf: company.uf,
              municipio: company.municipio,
              municipioIbge: company.municipioIbge,
              dataAbertura: company.dataAbertura,
              issAliquotaPadrao: company.issAliquotaPadrao,
              aliquotaIcmsInterna: company.aliquotaIcmsInterna,
              ratFap: company.ratFap,
              simplesHibrido2027: Boolean(company.simplesHibrido2027),
              cnaes: company.cnaes ? company.cnaes.split(',').map((s) => s.trim()).filter(Boolean) : [],
              presuncaoIrpj: company.presuncaoIrpj,
              presuncaoCsll: company.presuncaoCsll,
              prejuizoFiscalAcumulado: company.prejuizoFiscalAcumulado,
              baseNegativaCsllAcumulada: company.baseNegativaCsllAcumulada,
              taxaCreditoInsumosMedio: company.taxaCreditoInsumosMedio,
              accountingBasis: company.regimeContabil,
              taxProfileJson: company.taxProfileJson,
              isMeiCaminhoneiro: Boolean(company.isMeiCaminhoneiro),
              historico12Meses,
              simulacoesSalvas,
              contratosSalvos
            });
            return sendJson(res, 200, envelope, {
              'Content-Disposition': `attachment; filename="ferramentas-reforma-tributaria-backup-${company.cnpj}.json"`
            });
          }

          if (method === 'GET' && sub === '/simulations') {
            const items = await db.all(
              'SELECT * FROM tax_simulations WHERE "companyId" = ? ORDER BY "createdAtEpochMillis" DESC LIMIT 50',
              [companyId]
            );
            return sendJson(res, 200, { simulations: items.map((i) => ({ ...i, id: Number(i.id), companyId: Number(i.companyId) })) });
          }

          if (method === 'POST' && sub === '/simulations') {
            const body = await readJsonBody(req);
            const ano = Number(body.transitionYear || 2027);
            const baseCents = parseMoneyToCents(body.baseValue);
            const atual = dinheiroTexto(body.currentTaxTotal, null);
            const reforma = dinheiroTexto(body.reformTaxTotal, null);
            const diferenca = dinheiroTexto(body.differenceAmount, null);
            if (!Number.isInteger(ano) || ano < 2020 || ano > 2100 || baseCents === null || baseCents < 0
              || atual === null || reforma === null || diferenca === null) {
              return sendError(res, 400, 'Simulação inválida: confira ano e valores (ex.: 20.000,00 ou 1500.50).');
            }
            const id = await db.insertGetId(
              `INSERT INTO tax_simulations (
                "companyId", "simulationType", regime, "operationType", "transitionYear",
                ncm, nbs, cst, "cClassTrib", "baseValue", "currentTaxTotal",
                "reformTaxTotal", "differenceAmount", "summaryText", "createdAtEpochMillis"
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                companyId,
                String(body.simulationType || 'COMPARATIVO').slice(0, 40),
                String(body.regime || 'SIMPLES_NACIONAL').slice(0, 40),
                String(body.operationType || 'SERVICO').slice(0, 40),
                ano,
                String(body.ncm || '').slice(0, 20),
                String(body.nbs || '').slice(0, 20),
                String(body.cst || '').slice(0, 20),
                String(body.cClassTrib || '').slice(0, 20),
                dinheiroTexto(body.baseValue),
                atual, reforma, diferenca,
                String(body.summaryText || '').slice(0, 1000),
                Date.now()
              ]
            );
            return sendJson(res, 201, { id });
          }

          if (method === 'DELETE' && /^\/simulations\/\d+$/.test(sub)) {
            const simId = Number(sub.split('/')[2]);
            const removida = await db.run(
              'DELETE FROM tax_simulations WHERE id = ? AND "companyId" = ?', [simId, companyId]);
            if (!removida.rowCount) return sendError(res, 404, 'Simulação não encontrada.');
            return sendJson(res, 200, { ok: true });
          }

          if (method === 'GET' && sub === '/contracts') {
            const items = await db.all(
              'SELECT * FROM contract_rebalances WHERE "companyId" = ? ORDER BY "createdAtEpochMillis" DESC LIMIT 50',
              [companyId]
            );
            return sendJson(res, 200, { contracts: items.map((i) => ({ ...i, id: Number(i.id), companyId: Number(i.companyId) })) });
          }

          if (method === 'POST' && sub === '/contracts') {
            const body = await readJsonBody(req);
            const valores = {};
            for (const campo of ['bdiOriginalPercent', 'bdiReequilibradoPercent', 'valorGlobalOriginal',
              'valorGlobalReequilibrado', 'impactoGlobalTributario', 'variacaoIndicePercent', 'valorGlobalComIndice']) {
              valores[campo] = dinheiroTexto(body[campo], null);
              if (valores[campo] === null) {
                return sendError(res, 400, `Contrato inválido: confira o valor de ${campo} (ex.: 20.000,00 ou 1500.50).`);
              }
            }
            const id = await db.insertGetId(
              `INSERT INTO contract_rebalances (
                "companyId", "numeroContrato", "orgaoContratante", objeto,
                "bdiOriginalPercent", "bdiReequilibradoPercent",
                "valorGlobalOriginal", "valorGlobalReequilibrado", "impactoGlobalTributario",
                "indiceReajuste", "variacaoIndicePercent", "valorGlobalComIndice", "createdAtEpochMillis"
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                companyId,
                String(body.numeroContrato || '').slice(0, 100),
                String(body.orgaoContratante || '').slice(0, 200),
                String(body.objeto || '').slice(0, 500),
                valores.bdiOriginalPercent, valores.bdiReequilibradoPercent,
                valores.valorGlobalOriginal, valores.valorGlobalReequilibrado,
                valores.impactoGlobalTributario,
                String(body.indiceReajuste || 'IPCA').slice(0, 20),
                valores.variacaoIndicePercent, valores.valorGlobalComIndice,
                Date.now()
              ]
            );
            return sendJson(res, 201, { id });
          }

          if (method === 'DELETE' && /^\/contracts\/\d+$/.test(sub)) {
            const contratoId = Number(sub.split('/')[2]);
            const removido = await db.run(
              'DELETE FROM contract_rebalances WHERE id = ? AND "companyId" = ?', [contratoId, companyId]);
            if (!removido.rowCount) return sendError(res, 404, 'Contrato não encontrado.');
            return sendJson(res, 200, { ok: true });
          }

          // Importação de backup: valida tudo antes, só sobrescreve com
          // confirmação explícita e grava em transação.
          if (method === 'POST' && sub === '/backup/import') {
            const body = await readJsonBody(req);
            const validado = validarBackupImport(body.envelope ?? body);
            if (!validado.ok) return sendError(res, 400, validado.erro);
            if (body.confirmOverwrite !== true) {
              return sendJson(res, 409, {
                error: 'Importar substitui faturamento, simulações e contratos desta empresa pelos do arquivo. Confirme para continuar.',
                code: 'CONFIRMAR_SOBRESCRITA',
                resumo: validado.resumo
              });
            }
            const { empresa, receitas, simulacoes, contratos } = validado.dados;
            await db.transaction(async (tx) => {
              const camposEmpresa = Object.keys(empresa);
              if (camposEmpresa.length) {
                await tx.run(
                  `UPDATE companies SET ${camposEmpresa.map((c) => `"${c}" = ?`).join(', ')} WHERE id = ?`,
                  [...camposEmpresa.map((c) => empresa[c]), companyId]
                );
              }
              await tx.run('DELETE FROM monthly_revenue_records WHERE "companyId" = ?', [companyId]);
              await tx.run('DELETE FROM tax_simulations WHERE "companyId" = ?', [companyId]);
              await tx.run('DELETE FROM contract_rebalances WHERE "companyId" = ?', [companyId]);
              for (const r of receitas) {
                await tx.run(
                  `INSERT INTO monthly_revenue_records (
                    "companyId", competencia, "regimeCompetencia", "folhaSalarios", "comercioNormal",
                    "comercioSt", "comercioMonofasico", "industriaNormal", "servicoAnexoIII",
                    "servicoAnexoIV", "servicoAnexoV", "servicoIssRetido", "exportacaoImune", observacoes
                  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                  [companyId, r.competencia, r.regimeCompetencia, r.folhaSalarios, r.comercioNormal,
                   r.comercioSt, r.comercioMonofasico, r.industriaNormal, r.servicoAnexoIII,
                   r.servicoAnexoIV, r.servicoAnexoV, r.servicoIssRetido, r.exportacaoImune, r.observacoes]
                );
              }
              for (const sim of simulacoes) {
                await tx.run(
                  `INSERT INTO tax_simulations (
                    "companyId", "simulationType", regime, "operationType", "transitionYear",
                    ncm, nbs, cst, "cClassTrib", "baseValue", "currentTaxTotal",
                    "reformTaxTotal", "differenceAmount", "summaryText", "createdAtEpochMillis"
                  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                  [companyId, sim.simulationType, sim.regime, sim.operationType, sim.transitionYear,
                   sim.ncm, sim.nbs, sim.cst, sim.cClassTrib, sim.baseValue, sim.currentTaxTotal,
                   sim.reformTaxTotal, sim.differenceAmount, sim.summaryText, sim.createdAtEpochMillis]
                );
              }
              for (const c of contratos) {
                await tx.run(
                  `INSERT INTO contract_rebalances (
                    "companyId", "numeroContrato", "orgaoContratante", objeto,
                    "bdiOriginalPercent", "bdiReequilibradoPercent",
                    "valorGlobalOriginal", "valorGlobalReequilibrado", "impactoGlobalTributario",
                    "indiceReajuste", "variacaoIndicePercent", "valorGlobalComIndice", "createdAtEpochMillis"
                  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                  [companyId, c.numeroContrato, c.orgaoContratante, c.objeto,
                   c.bdiOriginalPercent, c.bdiReequilibradoPercent, c.valorGlobalOriginal,
                   c.valorGlobalReequilibrado, c.impactoGlobalTributario, c.indiceReajuste,
                   c.variacaoIndicePercent, c.valorGlobalComIndice, c.createdAtEpochMillis]
                );
              }
            });
            return sendJson(res, 200, { ok: true, resumo: validado.resumo });
          }
        }

        return sendError(res, 404, 'Endpoint não encontrado.');
      }

      // --------------- Static Frontend Serving ------------------
      if (pathname.startsWith('/api/')) {
        return sendError(res, 404, 'Endpoint não encontrado.');
      }

      const ROTAS_CLIENT = new Set([
        '/', '/inicio', '/tributos', '/empresa', '/contratos',
        '/reclassificar', '/nota-recusada', '/pessoa-fisica', '/consultar-ncm'
      ]);
      const rotaNormalizada = pathname.replace(/\/+$/, '') || '/';
      const safePath = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
      let filePath = path.join(CLIENT_DIST, safePath === '/' ? 'index.html' : safePath);
      const arquivoExiste = fs.existsSync(filePath) && !fs.statSync(filePath).isDirectory();
      if (!arquivoExiste) {
        // Arquivo com extensão que não existe: 404 direto.
        // Rota de tela desconhecida: entrega o app (que mostra a página
        // 404) já com status 404 de verdade.
        if (path.extname(pathname)) return sendError(res, 404, 'Não encontrado.');
        filePath = path.join(CLIENT_DIST, 'index.html');
      }
      if (!fs.existsSync(filePath)) {
        // Rota desconhecida é 404 mesmo sem a tela compilada; rota
        // conhecida sem build é 503 com a instrução.
        if (!arquivoExiste && !ROTAS_CLIENT.has(rotaNormalizada)) {
          return sendError(res, 404, 'Não encontrado.');
        }
        return sendError(
          res,
          503,
          'Tela ainda não compilada. Rode `npm start` na raiz do repositório.'
        );
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(arquivoExiste || ROTAS_CLIENT.has(rotaNormalizada) ? 200 : 404, {
        'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'strict-origin-when-cross-origin'
      });
      fs.createReadStream(filePath).pipe(res);
    } catch (err) {
      if (err.statusCode) return sendError(res, err.statusCode, err.message);
      console.error('[Ferramentas da Reforma Tributária — erro do servidor]', err);
      sendError(res, 500, 'Erro interno do servidor.');
    }
  });

  return { server, db, catalogs };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number(process.env.PORT || 3001);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    console.error(`PORT inválida: "${process.env.PORT}". Use um número de 1 a 65535, ex.: PORT=3001 npm start`);
    process.exit(1);
  }
  // Ferramenta local: escuta só no loopback. HOST fora disso exporia a
  // ferramenta (sem conta nem senha) na rede — recusado de propósito.
  const host = process.env.HOST || '127.0.0.1';
  if (!['127.0.0.1', 'localhost', '::1'].includes(host)) {
    console.error(`HOST="${host}" recusado: a ferramenta roda só nesta máquina (127.0.0.1), sem conta nem senha. Não exponha na rede.`);
    process.exit(1);
  }
  const { server, db, catalogs } = await createAppServer();
  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`A porta ${port} já está em uso (a ferramenta já está rodando?). Feche a outra instância ou use outra porta: PORT=3002 npm start`);
      process.exit(1);
    }
    throw err;
  });
  server.listen(port, host, () => {
    console.log(`Ferramentas da Reforma Tributária (ferramenta educacional local) em http://localhost:${port} [${db.mode}]`);
    if (!catalogs.servicosDisponivel) console.log('Aviso: base de serviços não gerada; a porta de reclassificação fica indisponível até gerar a base (docs/base-de-servicos.md).');
  });
  const shutdown = () => {
    server.close(async () => {
      await db.close();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
