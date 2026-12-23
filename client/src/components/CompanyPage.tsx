import React, { useEffect, useState } from 'react';
import { Download, Upload, Plus, Save, AlertTriangle, CheckCircle2, Building2 } from 'lucide-react';
import { Company, CompanyProfile, REGIME_LABELS, api, brl, pct } from '../lib/api';
import { parseMoney, parsePercent, sanitizeMoneyInput } from '../lib/money.mjs';

interface CompanyPageProps {
  activeCompany: Company | null;
  profile: CompanyProfile | null;
  didacticMode: boolean;
  onCompanyUpdated: () => void;
}

export const CompanyPage: React.FC<CompanyPageProps> = ({
  activeCompany,
  profile,
  didacticMode,
  onCompanyUpdated
}) => {
  const [form, setForm] = useState({
    razaoSocial: '',
    nomeFantasia: '',
    regime: '',
    anexoPadrao: '',
    uf: '',
    municipio: '',
    issAliquotaPadrao: '5.00',
    aliquotaIcmsInterna: '17.00',
    isMeiCaminhoneiro: false
  });
  const [rev, setRev] = useState({
    competencia: new Date().toISOString().slice(0, 7),
    folhaSalarios: '0',
    comercioNormal: '0',
    industriaNormal: '0',
    servicoAnexoIII: '0',
    servicoAnexoV: '0'
  });
  const [records, setRecords] = useState<any[] | null>(null);
  const [states, setStates] = useState<any[]>([]);
  const [municipalities, setMunicipalities] = useState<any[]>([]);
  const [issOptionId, setIssOptionId] = useState('');
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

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

  const selectedState = states.find((s) => s.uf === form.uf) || null;
  const ufMunicipalities = municipalities.filter((m) => m.uf === form.uf);
  // Municipio fora do catalogo nao e trocado em silencio pela primeira cidade.
  const selectedMun =
    ufMunicipalities.find((m) => m.nome.toLowerCase() === form.municipio.toLowerCase()) || null;

  const handleStateChange = (newUf: string) => {
    const st = states.find((s) => s.uf === newUf);
    const icmsTotal = st ? st.aliquotaInternaPercent + (st.fecopPercent || 0) : parsePercent(form.aliquotaIcmsInterna) ?? 0;
    setIssOptionId('');
    // Trocar a UF limpa o municipio: quem escolhe a cidade e o usuario.
    setForm({
      ...form,
      uf: newUf,
      municipio: '',
      aliquotaIcmsInterna: icmsTotal.toFixed(2)
    });
  };

  const handleMunChange = (munName: string) => {
    const mun = ufMunicipalities.find((m) => m.nome === munName);
    setIssOptionId('');
    setForm({
      ...form,
      municipio: munName,
      issAliquotaPadrao: mun ? Number(mun.aliquotaPadraoPercent).toFixed(2) : form.issAliquotaPadrao
    });
  };

  const handleIssOptionChange = (optId: string) => {
    setIssOptionId(optId);
    const opt = selectedMun?.opcoes?.find((o: any) => o.id === optId);
    if (opt) {
      setForm({ ...form, issAliquotaPadrao: Number(opt.aliquotaPercent).toFixed(2) });
    }
  };

  useEffect(() => {
    if (!activeCompany) return;
    setForm({
      razaoSocial: activeCompany.razaoSocial || '',
      nomeFantasia: activeCompany.nomeFantasia || '',
      regime: activeCompany.regime || '',
      anexoPadrao: activeCompany.anexoPadrao || '',
      uf: activeCompany.uf || '',
      municipio: activeCompany.municipio || '',
      issAliquotaPadrao: activeCompany.issAliquotaPadrao || '5.00',
      aliquotaIcmsInterna: activeCompany.aliquotaIcmsInterna || '17.00',
      isMeiCaminhoneiro: Boolean(activeCompany.isMeiCaminhoneiro)
    });
    api<{ records: any[] }>(`/api/companies/${activeCompany.id}/profile`)
      .then((d) => setRecords(d.records || []))
      .catch(() => {});
  }, [activeCompany]);

  if (!activeCompany) {
    return (
      <div className="card" style={{ textAlign: 'center', padding: 32 }}>
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 12 }}><Building2 size={72} aria-hidden="true" /></div>
        <h2 style={{ margin: '0 0 8px' }}>Empresa local</h2>
        <p style={{ margin: '0 0 18px', color: 'var(--on-surface-variant)', fontSize: 14 }}>
          Nenhuma empresa criada ainda. Use o botão de empresas no topo para criar a
          primeira: os dados ficam só no banco local desta máquina, sem conta.
        </p>
      </div>
    );
  }

  const handleSaveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCompany) return;
    setSaving(true);
    setMsg(null);
    try {
      const iss = parsePercent(form.issAliquotaPadrao);
      const icms = parsePercent(form.aliquotaIcmsInterna);
      if (iss === null || icms === null) throw new Error('Confira as alíquotas de ISS e ICMS: use números como 5,00 ou 17.00.');
      await api(`/api/companies/${activeCompany.id}`, {
        method: 'PUT',
        body: JSON.stringify({ ...form, issAliquotaPadrao: iss, aliquotaIcmsInterna: icms })
      });
      setMsg({ type: 'ok', text: 'Dados da empresa salvos.' });
      onCompanyUpdated();
    } catch (err: any) {
      setMsg({ type: 'err', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveRevenue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCompany) return;
    setSaving(true);
    setMsg(null);
    try {
      // Só os campos visíveis vão no corpo: colunas sem campo na tela
      // (comercioSt, comercioMonofasico, servicoIssRetido, exportacaoImune,
      // servicoAnexoIV) ficam fora e o servidor preserva o que já existe.
      const campos = ['folhaSalarios', 'comercioNormal', 'industriaNormal', 'servicoAnexoIII', 'servicoAnexoV'] as const;
      const corpo: Record<string, unknown> = { competencia: rev.competencia };
      for (const campo of campos) {
        const valor = parseMoney(rev[campo]);
        if (valor === null) throw new Error('Confira os valores do faturamento: use números como 20.000,00 ou 1500.50.');
        corpo[campo] = valor;
      }
      const data = await api<{ records: any[] }>(`/api/companies/${activeCompany.id}/revenues`, {
        method: 'POST',
        body: JSON.stringify(corpo)
      });
      setRecords(data.records || []);
      setMsg({ type: 'ok', text: `Faturamento de ${rev.competencia} salvo. RBT12 e Fator R atualizados.` });
      onCompanyUpdated();
    } catch (err: any) {
      setMsg({ type: 'err', text: err.message });
    } finally {
      setSaving(false);
    }
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeCompany) return;
    setMsg(null);
    try {
      if (file.size > 1500000) throw new Error('Arquivo grande demais para um backup desta ferramenta (limite de 1,5 MB).');
      const envelope = JSON.parse(await file.text());
      const perfil = envelope?.companyProfile || {};
      const meses = Array.isArray(perfil.historico12Meses) ? perfil.historico12Meses.length : 0;
      const sims = Array.isArray(perfil.simulacoesSalvas) ? perfil.simulacoesSalvas.length : 0;
      const conts = Array.isArray(perfil.contratosSalvos) ? perfil.contratosSalvos.length : 0;
      const confirmar = window.confirm(
        `Importar este backup substitui o faturamento, as simulações e os contratos de "${activeCompany.nomeFantasia || activeCompany.razaoSocial}" ` +
        `pelos do arquivo (${meses} meses, ${sims} simulações, ${conts} contratos). ` +
        'A empresa continua sendo a mesma, com o mesmo dono. Continuar?'
      );
      if (!confirmar) return;
      setSaving(true);
      const r = await api<{ resumo: any }>(`/api/companies/${activeCompany.id}/backup/import`, {
        method: 'POST',
        body: JSON.stringify({ envelope, confirmOverwrite: true })
      });
      setMsg({ type: 'ok', text: `Backup importado: ${r.resumo.mesesFaturamento} meses, ${r.resumo.simulacoes} simulações e ${r.resumo.contratos} contratos.` });
      const d = await api<{ records: any[] }>(`/api/companies/${activeCompany.id}/profile`);
      setRecords(d.records || []);
      onCompanyUpdated();
    } catch (err: any) {
      setMsg({ type: 'err', text: err instanceof SyntaxError ? 'Este arquivo não é um JSON válido de backup.' : err.message });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {msg && (
        <div className={`alert ${msg.type === 'ok' ? 'alert-success' : 'alert-error'}`} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {msg.type === 'ok' ? <CheckCircle2 size={18} /> : <AlertTriangle size={18} />}
          {msg.text}
        </div>
      )}

      {/* KPIs do Perfil Fiscal */}
      <div className="grid-3">
        <div className="kpi-card">
          <div className="kpi-label">RBT12 (12 meses)</div>
          <div className="kpi-value">{brl(profile?.rbt12 || 0)}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">RBA (Ano corrente)</div>
          <div className="kpi-value">{brl(profile?.rba || 0)}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Fator R (Folha / Receita)</div>
          <div className="kpi-value">{pct(profile?.fatorRPercent || 0)}</div>
        </div>
      </div>

      {/* Alertas de enquadramento */}
      {profile?.alertas?.map((a, idx) => (
        <div
          key={idx}
          className={`alert ${a.nivel === 'CRITICO' ? 'alert-error' : 'alert-warning'}`}
          style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}
        >
          <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
          <div>
            <div style={{ fontWeight: 700 }}>{a.titulo}</div>
            <div>{a.mensagem}</div>
          </div>
        </div>
      ))}

      {/* Formulário da Empresa */}
      <form className="card" onSubmit={handleSaveCompany} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <h2 style={{ margin: 0, fontSize: 16, display: 'flex', alignItems: 'center', gap: 10 }}><Building2 size={24} aria-hidden="true" /> Dados da empresa ativa</h2>
          {activeCompany && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <a
                className="btn btn-outline btn-sm"
                href={`/api/companies/${activeCompany.id}/backup`}
                download
              >
                <Download size={15} />
                Exportar backup
              </a>
              <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer' }}>
                <Upload size={15} />
                Importar backup
                <input
                  type="file"
                  accept="application/json,.json"
                  aria-label="Importar backup"
                  style={{ display: 'none' }}
                  onChange={handleImportBackup}
                />
              </label>
            </div>
          )}
        </div>

        <div className="grid-2">
          <div className="field">
            <label>Razão Social</label>
            <input
              value={form.razaoSocial}
              onChange={(e) => setForm({ ...form, razaoSocial: e.target.value })}
              required
            />
          </div>
          <div className="field">
            <label>Nome Fantasia</label>
            <input
              value={form.nomeFantasia}
              onChange={(e) => setForm({ ...form, nomeFantasia: e.target.value })}
            />
          </div>
          <div className="field">
            <label>Regime Tributário</label>
            <select
              value={form.regime}
              onChange={(e) => setForm({ ...form, regime: e.target.value })}
              required
            >
              <option value="">Selecione o regime</option>
              {Object.entries(REGIME_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label>Anexo Padrão (Simples)</label>
            <select
              value={form.anexoPadrao}
              onChange={(e) => setForm({ ...form, anexoPadrao: e.target.value })}
            >
              <option value="ANEXO_I">Anexo I — Comércio</option>
              <option value="ANEXO_II">Anexo II — Indústria</option>
              <option value="ANEXO_III">Anexo III — Serviços (Fator R &gt;= 28%)</option>
              <option value="ANEXO_IV">Anexo IV — Serviços (CPP fora do DAS)</option>
              <option value="ANEXO_V">Anexo V — Serviços (Fator R &lt; 28%)</option>
            </select>
          </div>
          <div className="field">
            <label>Estado (UF)</label>
            <select value={form.uf} onChange={(e) => handleStateChange(e.target.value)} required>
              <option value="">Selecione o estado</option>
              {states.map((s) => (
                <option key={s.uf} value={s.uf}>
                  {s.uf} — {s.nome} (ICMS {s.aliquotaInternaPercent}%{s.fecopPercent > 0 ? ` + ${s.fecopPercent}% FECP` : ''})
                </option>
              ))}
            </select>
            {didacticMode && selectedState && (
              <span className="field-hint">{selectedState.baseLegal}</span>
            )}
          </div>
          <div className="field">
            <label>Município</label>
            {ufMunicipalities.length > 0 ? (
              <select value={selectedMun?.nome || ''} onChange={(e) => handleMunChange(e.target.value)} required>
                <option value="">Selecione a cidade</option>
                {ufMunicipalities.map((m) => (
                  <option key={m.codigoIbge} value={m.nome}>
                    {m.nome} (ISS padrão {m.aliquotaPadraoPercent}%)
                  </option>
                ))}
              </select>
            ) : (
              <input
                value={form.municipio}
                onChange={(e) => setForm({ ...form, municipio: e.target.value })}
              />
            )}
            {didacticMode && selectedMun && (
              <span className="field-hint">{selectedMun.baseLegal}</span>
            )}
            {form.municipio && ufMunicipalities.length > 0 && !selectedMun && (
              <span className="field-hint">
                “{form.municipio}” não está no catálogo de ISS desta UF. Ela foi mantida como
                está, sem troca silenciosa — selecione uma cidade da lista ou confira a
                alíquota de ISS abaixo.
              </span>
            )}
          </div>
          {selectedMun?.opcoes?.length > 0 && (
            <div className="field" style={{ gridColumn: '1 / -1' }}>
              <label>Faixa / Enquadramento de ISS em {selectedMun.nome}/{selectedMun.uf}</label>
              <select value={issOptionId} onChange={(e) => handleIssOptionChange(e.target.value)}>
                <option value="">Padrão do município ({selectedMun.aliquotaPadraoPercent}%)</option>
                {selectedMun.opcoes.map((o: any) => (
                  <option key={o.id} value={o.id}>
                    {o.categoria} — {o.aliquotaPercent}% ({o.observacao})
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="field">
            <label>Alíquota ISS Padrão (%)</label>
            <input
              type="text"
              inputMode="decimal"
              value={form.issAliquotaPadrao}
              onChange={(e) => setForm({ ...form, issAliquotaPadrao: e.target.value })}
            />
          </div>
          <div className="field">
            <label>Alíquota ICMS Interna (%)</label>
            <input
              type="text"
              inputMode="decimal"
              value={form.aliquotaIcmsInterna}
              onChange={(e) => setForm({ ...form, aliquotaIcmsInterna: e.target.value })}
            />
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            <Save size={16} />
            Salvar dados da empresa
          </button>
        </div>
      </form>

      {/* Lançamento dos últimos 12 meses */}
      <form className="card" onSubmit={handleSaveRevenue} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <h2 style={{ margin: 0, fontSize: 16 }}>Histórico de faturamento (12 meses)</h2>
        {didacticMode && (
          <div className="field-hint">
            Informe o faturamento e a folha de cada mês (AAAA-MM). Isso atualiza automaticamente o
            RBT12, o Fator R e os alertas de limite do MEI e do Simples Nacional.
          </div>
        )}
        <div className="grid-3">
          <div className="field">
            <label>Competência (AAAA-MM)</label>
            <input
              type="month"
              value={rev.competencia}
              onChange={(e) => setRev({ ...rev, competencia: sanitizeMoneyInput(e.target.value) })}
              required
            />
          </div>
          <div className="field">
            <label>Folha de salários (R$)</label>
            <input
              type="text"
              inputMode="decimal"
              value={rev.folhaSalarios}
              onChange={(e) => setRev({ ...rev, folhaSalarios: sanitizeMoneyInput(e.target.value) })}
            />
          </div>
          <div className="field">
            <label>Comércio Normal (R$)</label>
            <input
              type="text"
              inputMode="decimal"
              value={rev.comercioNormal}
              onChange={(e) => setRev({ ...rev, comercioNormal: sanitizeMoneyInput(e.target.value) })}
            />
          </div>
          <div className="field">
            <label>Indústria Normal (R$)</label>
            <input
              type="text"
              inputMode="decimal"
              value={rev.industriaNormal}
              onChange={(e) => setRev({ ...rev, industriaNormal: sanitizeMoneyInput(e.target.value) })}
            />
          </div>
          <div className="field">
            <label>Serviço Anexo III (R$)</label>
            <input
              type="text"
              inputMode="decimal"
              value={rev.servicoAnexoIII}
              onChange={(e) => setRev({ ...rev, servicoAnexoIII: sanitizeMoneyInput(e.target.value) })}
            />
          </div>
          <div className="field">
            <label>Serviço Anexo V (R$)</label>
            <input
              type="text"
              inputMode="decimal"
              value={rev.servicoAnexoV}
              onChange={(e) => setRev({ ...rev, servicoAnexoV: sanitizeMoneyInput(e.target.value) })}
            />
          </div>
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
            <Plus size={15} />
            Salvar mês
          </button>
        </div>

        {records === null ? (
          <p className="field-hint" aria-live="polite">Carregando meses registrados…</p>
        ) : records.length === 0 ? (
          <p className="field-hint">Nenhum mês registrado ainda. Salve o primeiro mês acima para acompanhar RBT12 e Fator R.</p>
        ) : null}
        {records && records.length > 0 && (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Competência</th>
                  <th>Folha</th>
                  <th>Comércio</th>
                  <th>Indústria</th>
                  <th>Serviços III</th>
                  <th>Serviços V</th>
                  <th>Total</th>
                  <th>Ação</th>
                </tr>
              </thead>
              <tbody>
                {records.map((r) => {
                  const totalMes =
                    Number(r.comercioNormal || 0) +
                    Number(r.industriaNormal || 0) +
                    Number(r.servicoAnexoIII || 0) +
                    Number(r.servicoAnexoIV || 0) +
                    Number(r.servicoAnexoV || 0);
                  return (
                    <tr key={r.id}>
                      <td className="tnum">{r.competencia}</td>
                      <td className="tnum">{brl(r.folhaSalarios)}</td>
                      <td className="tnum">{brl(r.comercioNormal)}</td>
                      <td className="tnum">{brl(r.industriaNormal)}</td>
                      <td className="tnum">{brl(r.servicoAnexoIII)}</td>
                      <td className="tnum">{brl(r.servicoAnexoV)}</td>
                      <td className="tnum" style={{ fontWeight: 700 }}>{brl(totalMes)}</td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          style={{ color: 'var(--error)', padding: '4px 8px' }}
                          onClick={async () => {
                            if (!activeCompany) return;
                            if (!window.confirm(`Excluir o lançamento de ${r.competencia}?`)) return;
                            const d = await api<{ records: any[] }>(
                              `/api/companies/${activeCompany.id}/revenues/${r.competencia}`,
                              { method: 'DELETE' }
                            );
                            setRecords(d.records || []);
                            setMsg({ type: 'ok', text: `Lançamento de ${r.competencia} excluído.` });
                            onCompanyUpdated();
                          }}
                        >
                          Excluir
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </form>
    </div>
  );
};
