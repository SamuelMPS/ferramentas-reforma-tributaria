import React, { useEffect, useState } from 'react';
import { Calculator, Printer, Download, Save, History, FileText } from 'lucide-react';
import { Company, CompanyProfile, REGIME_LABELS, api, brl, parseCompanyTaxProfile, pct } from '../lib/api';
import { parseDecimalValue, parseMoney, parsePercent, sanitizeMoneyInput } from '../lib/money.mjs';

export const ContractPage: React.FC<{ activeCompany?: Company | null; profile?: CompanyProfile | null; didacticMode: boolean }> = ({ activeCompany, profile, didacticMode }) => {
  const taxProfile = parseCompanyTaxProfile(activeCompany || null);
  const profileRbt12 = (profile && profile.rbt12 > 0 ? profile.rbt12 : taxProfile.rbt12Estimado) || 0;
  // Nenhum valor de exemplo presumido: campos do contrato começam vazios.
  // Os componentes do BDI abaixo são premissas declaradas e editáveis (referência TCU), exibidas no resultado.
  const [form, setForm] = useState({
    numeroContrato: '',
    orgaoContratante: '',
    objeto: '',
    indiceReajuste: 'IPCA',
    variacaoIndicePercent: '',
    tOriginalPct: '',
    tReeqPct: '',
    tPorForaPct: '',
    ano: '2027', mes: '3', contratantePublico: true, fornecedorSimplesMei: false, issPercent: '5',
    acPct: '4', sPct: '0.8', rPct: '1', gPct: '0.8', dfPct: '1.2', lPct: '8'
  });
  const [items, setItems] = useState([{ descricao: '', unidade: 'MES', quantidade: '', custoBase: '' }]);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedContracts, setSavedContracts] = useState<any[] | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const loadSavedContracts = async () => {
    if (!activeCompany) { setSavedContracts([]); return; }
    try {
      const data = await api<{ contracts: any[] }>(`/api/companies/${activeCompany.id}/contracts`);
      setSavedContracts(data.contracts || []);
    } catch { setSavedContracts([]); }
  };
  useEffect(() => { loadSavedContracts(); }, [activeCompany?.id]);

  const saveContract = async () => {
    if (!activeCompany || !result) return;
    setError(null);
    try {
      await api(`/api/companies/${activeCompany.id}/contracts`, {
        method: 'POST',
        body: JSON.stringify({
          numeroContrato: form.numeroContrato,
          orgaoContratante: form.orgaoContratante,
          objeto: form.objeto,
          bdiOriginalPercent: result.bdiOriginalPercent,
          bdiReequilibradoPercent: result.bdiReequilibradoPercent,
          valorGlobalOriginal: result.valorGlobalOriginal,
          valorGlobalReequilibrado: result.valorGlobalReequilibrado,
          impactoGlobalTributario: result.impactoGlobalTributario,
          indiceReajuste: result.indiceReajuste,
          variacaoIndicePercent: result.variacaoIndicePercent,
          valorGlobalComIndice: result.valorGlobalComIndice
        })
      });
      setSavedMsg('Contrato salvo. Ele fica no histórico abaixo, mesmo fechando a página.');
      await loadSavedContracts();
    } catch (err: any) { setError(err.message); }
  };

  const handleCalc = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      if (form.tOriginalPct === '' || form.tReeqPct === '') {
        throw new Error('Informe os tributos por dentro do contrato, original e remanescente (%). Eles dependem do seu regime e não são presumidos.');
      }
      if (items.some((i) => !((parseDecimalValue(i.quantidade) ?? 0) > 0) || !((parseMoney(i.custoBase) ?? 0) > 0))) {
        throw new Error('Informe quantidade e custo base de cada item. Nenhum valor é presumido.');
      }
      const data = await api('/api/calc/contract-rebalance', {
        method: 'POST',
        body: JSON.stringify({
          bdiOriginal: {
            ac: (parsePercent(form.acPct) ?? 0) / 100, s: (parsePercent(form.sPct) ?? 0) / 100, r: (parsePercent(form.rPct) ?? 0) / 100,
            g: (parsePercent(form.gPct) ?? 0) / 100, df: (parsePercent(form.dfPct) ?? 0) / 100, l: (parsePercent(form.lPct) ?? 0) / 100,
            t: (parsePercent(form.tOriginalPct) ?? 0) / 100,
            tPorFora: 0
          },
          bdiReequilibrado: {
            ac: (parsePercent(form.acPct) ?? 0) / 100, s: (parsePercent(form.sPct) ?? 0) / 100, r: (parsePercent(form.rPct) ?? 0) / 100,
            g: (parsePercent(form.gPct) ?? 0) / 100, df: (parsePercent(form.dfPct) ?? 0) / 100, l: (parsePercent(form.lPct) ?? 0) / 100,
            t: (parsePercent(form.tReeqPct) ?? 0) / 100,
            tPorFora: (parsePercent(form.tPorForaPct) ?? 0) / 100
          },
          ano: Number(form.ano), mes: Number(form.mes),
          contratantePublico: form.contratantePublico, fornecedorSimplesMei: form.fornecedorSimplesMei,
          issPercent: Number(form.issPercent) || 0,
          indiceReajuste: form.indiceReajuste,
          variacaoIndicePercent: parsePercent(form.variacaoIndicePercent) ?? 0,
          itens: items.map((i) => ({
            descricao: i.descricao, unidade: i.unidade,
            quantidade: parseDecimalValue(i.quantidade) ?? 1,
            custoUnitarioBase: parseMoney(i.custoBase) ?? 0
          }))
        })
      });
      setResult(data);
    } catch (err: any) {
      setResult(null);
      setError(err.message);
    }
  };

  const exportCsv = () => {
    if (!result) return;
    const rows = [
      ['Item', 'Qtd', 'Custo Base', 'Original', 'Reequilibrado', 'Com Indice'],
      ...result.itens.map((i: any) => [
        i.descricao,
        i.quantidade,
        i.custoUnitarioBase,
        i.totalOriginal,
        i.totalReequilibrado,
        i.totalComIndice
      ]),
      ...(result.observacoesLegais || []).map((o: string) => ['Observação', o])
    ];
    const csv = rows.map((r) => r.join(';')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `reequilibrio-contrato-${form.numeroContrato.replace(/\//g, '-')}.csv`;
    a.click();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <form className="card no-print" onSubmit={handleCalc} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <h2 style={{ margin: 0, fontSize: 16, display: 'flex', alignItems: 'center', gap: 10 }}>
          <FileText size={24} aria-hidden="true" />
          Reequilíbrio Econômico-Financeiro (Lei 14.133/2021 • BDI TCU 2622/2013)
        </h2>
        {activeCompany && (
          <div className="plain-summary" role="status">
            Usando o perfil de <strong>{activeCompany.nomeFantasia || activeCompany.razaoSocial}</strong>:{' '}
            {REGIME_LABELS[activeCompany.regime] || activeCompany.regime} · {activeCompany.municipio}/{activeCompany.uf}
            {profileRbt12 > 0 ? ` · faturamento 12 meses ${brl(profileRbt12)}` : ''}.
            Confira se os tributos por dentro abaixo correspondem a esse regime — eles não são presumidos.
            Em contrato público de 2027 (de março), o servidor aplica o redutor uniforme de 39,7% sobre CBS e IBS: CBS de 6,271% + IBS de 0,030% estadual + 0,030% municipal = 6,331% (Ato Conjunto RFB/CGIBS nº 29/2026, arts. 6º e 7º), fora da base do ISS. Jan-fev/2027: sem CBS/IBS novos.
          </div>
        )}
        {didacticMode && (
          <div className="field-hint">
            Fórmula oficial do TCU: BDI = ((1 + AC + S + R + G) × (1 + DF) × (1 + L)) / (1 − T) − 1,
            com suporte aos tributos por fora (CBS/IBS) da Reforma Tributária.
          </div>
        )}
        <div className="grid-3">
          <div className="field">
            <label>Nº Contrato</label>
            <input value={form.numeroContrato} onChange={(e) => setForm({ ...form, numeroContrato: e.target.value })} />
          </div>
          <div className="field">
            <label>Órgão Contratante</label>
            <input value={form.orgaoContratante} onChange={(e) => setForm({ ...form, orgaoContratante: e.target.value })} />
          </div>
          <div className="field">
            <label>Índice de Reajuste</label>
            <select value={form.indiceReajuste} onChange={(e) => setForm({ ...form, indiceReajuste: e.target.value })}>
              <option value="IPCA">IPCA (IBGE)</option>
              <option value="INPC">INPC (IBGE)</option>
              <option value="IGPM">IGP-M (FGV)</option>
              <option value="INCC">INCC (FGV)</option>
            </select>
          </div>
          <div className="field">
            <label>Tributos originais por dentro (%)</label>
            <input type="text" inputMode="decimal" value={form.tOriginalPct} onChange={(e) => setForm({ ...form, tOriginalPct: e.target.value })} />
          </div>
          <div className="field">
            <label>Tributos remanescentes por dentro (%)</label>
            <input type="text" inputMode="decimal" value={form.tReeqPct} onChange={(e) => setForm({ ...form, tReeqPct: e.target.value })} />
          </div>
          <div className="field">
            <label>CBS/IBS por fora (%) — só se não for contrato público de 2027</label>
            <input type="text" inputMode="decimal" value={form.tPorForaPct} onChange={(e) => setForm({ ...form, tPorForaPct: e.target.value })} />
          </div>
          <div className="field">
            <label>Ano / mês da competência</label>
            <div style={{ display: 'flex', gap: 6 }}>
              <input type="number" value={form.ano} onChange={(e) => setForm({ ...form, ano: e.target.value })} aria-label="Ano" />
              <input type="number" min="1" max="12" value={form.mes} onChange={(e) => setForm({ ...form, mes: e.target.value })} aria-label="Mês" />
            </div>
          </div>
          <div className="field">
            <label>ISS na base do preço (%)</label>
            <input type="number" step="0.01" min="0" max="5" value={form.issPercent} onChange={(e) => setForm({ ...form, issPercent: e.target.value })} />
            <label style={{ display: 'flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}>
              <input type="checkbox" style={{ width: 'auto' }} checked={form.contratantePublico} onChange={(e) => setForm({ ...form, contratantePublico: e.target.checked })} />
              Contratante é administração direta, autarquia ou fundação pública
            </label>
            <label style={{ display: 'flex', gap: 6, alignItems: 'center', cursor: 'pointer' }}>
              <input type="checkbox" style={{ width: 'auto' }} checked={form.fornecedorSimplesMei} onChange={(e) => setForm({ ...form, fornecedorSimplesMei: e.target.checked })} />
              Fornecedor do Simples/MEI (exceção ao redutor)
            </label>
          </div>
          <div className="field">
            <label>Variação do índice (%, vazio = 0, sem reajuste)</label>
            <input type="text" inputMode="decimal" value={form.variacaoIndicePercent} onChange={(e) => setForm({ ...form, variacaoIndicePercent: e.target.value })} />
          </div>
        </div>
        <details>
          <summary style={{ cursor: 'pointer', fontWeight: 700, fontSize: 13.5 }}>
            Componentes do BDI (editáveis) — padrão TCU já preenchido
          </summary>
          <p className="field-hint">AC administração central, S seguros, R riscos, G garantias, DF despesas financeiras, L lucro. Altere só se o contrato usar percentuais diferentes.</p>
          <div className="grid-3">
            {([['acPct','AC — Administração central (%)'],['sPct','S — Seguros (%)'],['rPct','R — Riscos (%)'],['gPct','G — Garantias (%)'],['dfPct','DF — Despesas financeiras (%)'],['lPct','L — Lucro (%)']] as const).map(([k, label]) => (
              <div className="field" key={k}>
                <label>{label}</label>
                <input type="text" inputMode="decimal" value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
              </div>
            ))}
          </div>
        </details>
        <div>
          <h3 style={{ margin: '4px 0 8px', fontSize: 14 }}>Itens do contrato</h3>
          {items.map((item, idx) => (
            <div className="grid-3" key={idx} style={{ marginBottom: 8 }}>
              <div className="field">
                <label>Descrição do item {idx + 1} *</label>
                <input value={item.descricao} onChange={(e) => setItems(items.map((x, i) => i === idx ? { ...x, descricao: e.target.value } : x))} />
              </div>
              <div className="field">
                <label>Quantidade *</label>
                <input type="text" inputMode="decimal" value={item.quantidade} onChange={(e) => setItems(items.map((x, i) => i === idx ? { ...x, quantidade: e.target.value } : x))} />
              </div>
              <div className="field">
                <label>Custo unitário base (R$) *</label>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input type="text" inputMode="decimal" value={item.custoBase} onChange={(e) => setItems(items.map((x, i) => i === idx ? { ...x, custoBase: e.target.value } : x))} />
                  {items.length > 1 && (
                    <button type="button" className="btn btn-outline btn-sm" aria-label={`Remover item ${idx + 1}`}
                      onClick={() => setItems(items.filter((_, i) => i !== idx))}>Remover</button>
                  )}
                </div>
              </div>
            </div>
          ))}
          <button type="button" className="btn btn-outline btn-sm"
            onClick={() => setItems([...items, { descricao: '', unidade: 'MES', quantidade: '1', custoBase: '0' }])}>
            + Adicionar item
          </button>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button className="btn btn-primary" type="submit">
            <Calculator size={16} />
            Calcular reequilíbrio
          </button>
        </div>
      </form>

      {error && <div className="alert alert-error">{error}</div>}

      {result && (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div>
              <h3 style={{ margin: 0 }}>Parecer Técnico — Contrato {form.numeroContrato}</h3>
              <div style={{ fontSize: 12.5, color: 'var(--on-surface-variant)' }}>
                {form.orgaoContratante} • {form.objeto}
              </div>
            </div>
            <div className="no-print" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-outline btn-sm" onClick={saveContract}>
                <Save size={15} /> Salvar contrato
              </button>
              <button className="btn btn-outline btn-sm" onClick={exportCsv}>
                <Download size={15} /> CSV
              </button>
              <button className="btn btn-primary btn-sm" onClick={() => window.print()}>
                <Printer size={15} /> Imprimir / PDF
              </button>
            </div>
          </div>

          <div className="grid-3">
            <div className="kpi-card">
              <div className="kpi-label">BDI Original</div>
              <div className="kpi-value">{pct(result.bdiOriginalPercent)}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">BDI Reequilibrado</div>
              <div className="kpi-value">{pct(result.bdiReequilibradoPercent)}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Impacto Tributário Global</div>
              <div className="kpi-value" style={{ color: 'var(--primary)' }}>
                {brl(result.impactoGlobalTributario)}
              </div>
            </div>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Descrição</th>
                  <th>Qtd</th>
                  <th>Total Original</th>
                  <th>Total Reequilibrado</th>
                  <th>Com {result.indiceReajuste} ({pct(result.variacaoIndicePercent)})</th>
                </tr>
              </thead>
              <tbody>
                {result.itens.map((i: any) => (
                  <tr key={i.id}>
                    <td>{i.descricao}</td>
                    <td className="tnum">{i.quantidade}</td>
                    <td className="tnum">{brl(i.totalOriginal)}</td>
                    <td className="tnum">{brl(i.totalReequilibrado)}</td>
                    <td className="tnum" style={{ fontWeight: 700 }}>{brl(i.totalComIndice)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {result.observacoesLegais?.length > 0 && (<ul>{result.observacoesLegais.map((o: string) => <li key={o}>{o}</li>)}</ul>)}
          {result.memoriaCalculo?.length > 0 && (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Memória de cálculo do BDI</th>
                    <th>Fórmula aplicada</th>
                    <th style={{ textAlign: 'right' }}>Resultado</th>
                  </tr>
                </thead>
                <tbody>
                  {result.memoriaCalculo.map((m: any, idx: number) => (
                    <tr key={idx}>
                      <td style={{ fontWeight: 600 }}>{m.label}</td>
                      <td className="tnum" style={{ fontSize: 12, color: 'var(--on-surface-variant)' }}>{m.formula}</td>
                      <td className="tnum" style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        {m.isPercent ? pct(m.valor) : brl(m.valor)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="field-hint">
            Fator multiplicador tributário: <strong>{Number(result.fatorMultiplicadorTributario).toFixed(6).replace('.', ',')}</strong>
          </div>
        </div>
      )}

      {savedMsg && (<div className="alert alert-success no-print" role="status">{savedMsg}</div>)}
      <section className="card no-print" aria-label="Contratos salvos">
        <h3 style={{ margin: '0 0 10px', fontSize: 15, display: 'flex', alignItems: 'center', gap: 8 }}>
          <History size={16} /> Contratos salvos
        </h3>
        {savedContracts === null ? (
          <p className="field-hint" aria-live="polite">Carregando contratos…</p>
        ) : savedContracts.length === 0 ? (
          <p className="field-hint">Nenhum contrato salvo ainda. Calcule e toque em “Salvar contrato”.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Quando</th><th>Contrato</th><th style={{ textAlign: 'right' }}>Original</th><th style={{ textAlign: 'right' }}>Reequilibrado</th><th>Ação</th></tr></thead>
              <tbody>
                {savedContracts.map((c) => (
                  <tr key={c.id}>
                    <td>{new Date(Number(c.createdAtEpochMillis)).toLocaleString('pt-BR')}</td>
                    <td>{c.numeroContrato || '(sem número)'}{c.orgaoContratante ? ` • ${c.orgaoContratante}` : ''}</td>
                    <td className="tnum" style={{ textAlign: 'right' }}>{brl(c.valorGlobalOriginal)}</td>
                    <td className="tnum" style={{ textAlign: 'right' }}>{brl(c.valorGlobalReequilibrado)}</td>
                    <td>
                      <button type="button" className="btn btn-ghost btn-sm" style={{ color: 'var(--error)', padding: '4px 8px' }}
                        onClick={async () => {
                          if (!activeCompany) return;
                          if (!window.confirm(`Excluir o contrato salvo ${c.numeroContrato || ''}?`)) return;
                          await api(`/api/companies/${activeCompany.id}/contracts/${c.id}`, { method: 'DELETE' });
                          await loadSavedContracts();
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
    </div>
  );
};
