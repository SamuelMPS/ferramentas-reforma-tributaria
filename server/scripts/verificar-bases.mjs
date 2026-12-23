#!/usr/bin/env node
// Verificação local das bases oficiais distribuídas: manifesto/hash,
// estrutura, códigos exibidos, quarentena e casos-ouro mínimos.
// Exit != 0 indica base divergente. Uso: npm run verificar-bases
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadBases } from '../src/bases.mjs';

const DATA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
const ler = (f) => JSON.parse(fs.readFileSync(path.join(DATA, f), 'utf-8'));
const falhas = [];
const confere = (cond, msg) => { if (!cond) falhas.push(msg); };

const bases = loadBases();
const manifesto = bases.verificarManifesto();
confere(manifesto.ok, `manifesto divergente: ${JSON.stringify(manifesto.divergencias)}`);

const oficial = ler('bases/cclasstrib-it-2025.002-v1.71.json');
const vigentes = new Map(oficial.codigos.filter((c) => c.vigente).map((c) => [c.codigo, c]));
confere(oficial.codigos.length === 173, `cClassTrib total ${oficial.codigos.length} != 173`);
confere(vigentes.size === 170, `cClassTrib vigentes ${vigentes.size} != 170`);
confere(oficial.csts.length === 18, `CST ${oficial.csts.length} != 18`);
for (const proibido of ['210001', '210002', '210003', '222002']) {
  confere(!vigentes.has(proibido), `${proibido} passou a existir: revisão fiscal humana obrigatória`);
}

const baseNcm = ler('bases/ncm-lc214.v2026.12.22.json');
confere(!baseNcm.anexo_itens.some((i) => String(i.id).startsWith('XIV')), 'Anexo XIV revogado ressuscitou');
confere(!baseNcm.vinculos.some((v) => ['200009', '200010'].includes(v.cclasstrib)),
  'medicamento zero vinculado por NCM (nunca automático)');
confere(baseNcm.quarentena.length >= 0, 'quarentena ausente do manifesto/base');

// Todo código exibido nos catálogos antigos existe e confere.
const rtc = ler('tabelas_rtc.json');
for (const c of rtc.cClassTribs) {
  const o = vigentes.get(c.cClassTrib);
  confere(Boolean(o), `tabelas_rtc exibe ${c.cClassTrib} fora do IT`);
  if (o) confere(c.descricao === (o.nome_it || o.nome), `descrição divergente em ${c.cClassTrib}`);
}
for (const cap of ler('catalogo_ncm_capitulos.json').capitulos) {
  confere(cap.cClassTribSugerido === null && cap.reducaoPercent === null,
    `capítulo ${cap.capitulo} voltou a sugerir código/redução`);
}

// Casos-ouro mínimos (suíte completa em test/bases.test.mjs).
const ouro = [
  ['10063021', { confirmadoItem: 'I-1' }, '200003'],
  ['96190000', { confirmadoItem: 'VIII-7' }, '200035'],
  ['96190000', { confirmadoItem: 'art147', saudeMenstrual: true }, '200013'],
  ['30049099', { medicamento: true, registroAnvisa: true, confirmadoItem: 'art133' }, '200032'],
  ['90189099', { registroAnvisa: true, comprador: 'comum', confirmadoItem: 'IV-2' }, '200030'],
  ['90189099', { registroAnvisa: true, comprador: 'publico_cebas_sus', confirmadoItem: 'IV-2' }, '200005']
];
for (const [ncm, ctx, esperado] of ouro) {
  const r = bases.consultarNcm(ncm, ctx);
  confere(r.resultadoConfirmado?.cClassTrib === esperado,
    `caso-ouro ${ncm}: esperado ${esperado}, veio ${r.resultadoConfirmado?.cClassTrib || r.selo}`);
}
confere(bases.consultarNcm('99999999').selo === 'vermelho', 'NCM inexistente deve ser vermelho');
confere(bases.consultarNcm('10063021', { operacao: 'rts' }).selo === 'vermelho', 'RTS deve ser vermelho');

if (falhas.length) {
  console.error(`Bases REPROVADAS (${falhas.length}):`);
  for (const f of falhas) console.error(`- ${f}`);
  process.exit(1);
}
const s = bases.summary();
console.log(`Bases OK: cClassTrib ${s.cclasstrib.vigentes} vigentes (${s.cclasstrib.versao}); ` +
  `NCM x LC 214 v${s.ncmLc214.versao}: ${s.ncmLc214.vinculos} vínculos, ${s.ncmLc214.prefixos} prefixos, ` +
  `${s.ncmLc214.excecoes} exceções, ${s.ncmLc214.ncmVigentes} NCM vigentes, quarentena ${s.ncmLc214.quarentena}.`);
console.log('Base de serviços (Anexo VIII, CC BY-ND 3.0) não é distribuída: gere localmente (docs/base-de-servicos.md).');
