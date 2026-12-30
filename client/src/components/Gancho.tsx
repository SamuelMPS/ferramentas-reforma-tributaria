import React, { useEffect, useState } from 'react';
import { ArrowLeft, Copy, Landmark, Search } from 'lucide-react';
import { api, brl } from '../lib/api';

// Portas de consulta: sem conta, sem salvar dado pessoal.
// Resultado sempre com selo de versão/fonte e natureza orientativa.
export type PortaPublica = 'reclassificar' | 'nota-recusada' | 'pessoa-fisica' | 'consultar-ncm';

export const PORTAS: Record<PortaPublica, { rota: string; titulo: string; descricao: string }> = {
  reclassificar: {
    rota: '/reclassificar',
    titulo: 'Reclassificação LC 116 × NBS',
    descricao: 'Digite o serviço e receba item da LC 116, NBS, cIndOp, CST e cClassTrib da correlação oficial, com fundamento e redução, se houver.'
  },
  'nota-recusada': {
    rota: '/nota-recusada',
    titulo: 'Nota recusada',
    descricao: 'Informe o código do erro, como o E160, e veja o que o emissor está pedindo e qual é o próximo passo.'
  },
  'pessoa-fisica': {
    rota: '/pessoa-fisica',
    titulo: 'Pessoa física: locação e venda de imóvel',
    descricao: 'Veja se você vira contribuinte de IBS/CBS pelo art. 251 da LC 214/2025. Faltou resposta, o resultado fica inconclusivo. Nada presumido.'
  },
  'consultar-ncm': {
    rota: '/consultar-ncm',
    titulo: 'Consultar NCM',
    descricao: 'Consulte a NCM de 8 dígitos nos anexos da LC 214: redução, alíquota zero e exceções. Se o código sozinho não decide, a tela diz isso.'
  }
};

function useTitulo(porta: PortaPublica) {
  useEffect(() => {
    document.title = `${PORTAS[porta].titulo} | Ferramentas da Reforma Tributária`;
  }, [porta]);
}

const SeloBase: React.FC<{ texto?: string | null }> = ({ texto }) => (
  <p className="gancho-selo">
    {texto || 'Base oficial versionada'} · conteúdo educacional/orientativo, sem efeito vinculante.
    A ferramenta não escolhe a espécie nem o produto por você.
  </p>
);

const TriState: React.FC<{
  id: string; label: string; value: string; onChange: (v: string) => void;
}> = ({ id, label, value, onChange }) => (
  <div className="field">
    <label htmlFor={id}>{label}</label>
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Não sei / não responder</option>
      <option value="true">Sim</option>
      <option value="false">Não</option>
    </select>
  </div>
);

// ---------- Porta 1: reclassificar serviço ----------
const PortaReclassificar: React.FC = () => {
  const [q, setQ] = useState('');
  const [onerosa, setOnerosa] = useState('');
  const [exterior, setExterior] = useState('');
  const [resultado, setResultado] = useState<any>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [copiado, setCopiado] = useState('');
  const [baseAusente, setBaseAusente] = useState<string | null>(null);
  useEffect(() => {
    api('/api/catalogs/summary')
      .then((d) => setBaseAusente(d.servicos?.disponivel ? '' : (d.servicos?.aviso || 'Base de serviços não gerada.')))
      .catch(() => setBaseAusente(null));
  }, []);

  const buscar = async () => {
    setCarregando(true); setErro(null);
    try {
      const params = new URLSearchParams({ q });
      if (onerosa) params.set('onerosa', onerosa);
      if (exterior) params.set('adquirenteExterior', exterior);
      setResultado(await api(`/api/publico/reclassificar?${params}`));
    } catch (e: any) { setErro(e.message); } finally { setCarregando(false); }
  };

  const copiarFicha = async (c: any, t: any) => {
    const ficha = [
      `Serviço: item ${c.item} (${c.descricaoItem})`,
      `NBS: ${c.nbs} (${c.descricaoNbs})`,
      `cIndOp: ${c.cIndOps?.[0]?.codigo || 'conferir'} (${c.cIndOps?.[0]?.local || ''})`,
      `CST: ${t.cst} · cClassTrib: ${t.codigo}`,
      `Redução IBS/CBS: ${t.reducaoIbsPercent ?? 0}%/${t.reducaoCbsPercent ?? 0}%`,
      `Fundamento: ${t.fundamento || '—'}`,
      `Base: ${resultado.versaoBase} (preliminar/orientativa, não vinculante)`
    ].join('\n');
    try { await navigator.clipboard.writeText(ficha); setCopiado(c.nbs + t.codigo); } catch { setCopiado(''); }
  };

  return (
    <section aria-label="Reclassificar serviço">
      {baseAusente ? (
        <div className="alert alert-warning" role="note">
          <strong>Base de serviços ainda não gerada nesta máquina.</strong>{' '}
          A correlação LC 116 × NBS (Anexo VIII do Portal da NFS-e, CC BY-ND 3.0)
          não é distribuída com a ferramenta, então nenhum código é sugerido até
          você gerar a base:
          <ol style={{ margin: '8px 0 0', paddingLeft: 20 }}>
            <li>Baixe a planilha oficial do Anexo VIII no Portal da NFS-e
              (link direto em <code>docs/base-de-servicos.md</code>).</li>
            <li>Instale o leitor de planilha: <code>python3 -m pip install openpyxl</code></li>
            <li>Na raiz do repositório, rode{' '}
              <code>python3 server/scripts/gerar-base-servicos.py --anexo-viii /caminho/da/planilha.xlsx</code></li>
            <li>Reinicie com <code>npm start</code> e volte a esta página.</li>
          </ol>
          As outras três consultas e as calculadoras funcionam sem a base.
        </div>
      ) : (
        <p className="field-hint" role="note">
          Correlação LC 116 × NBS do Anexo VIII do Portal da NFS-e (CC BY-ND 3.0),
          material preliminar e não vinculante, gerada localmente na sua máquina.
        </p>
      )}
      <div className="field">
        <label htmlFor="gancho-servico">Descreva o serviço ou informe item LC 116 / NBS</label>
        <input id="gancho-servico" value={q} onChange={(e) => setQ(e.target.value)}
          placeholder="Ex.: contabilidade, 17.19, medicina, software"
          onKeyDown={(e) => e.key === 'Enter' && buscar()} />
      </div>
      <div className="gancho-grid">
        <TriState id="gancho-onerosa" label="A operação é onerosa (há pagamento)?" value={onerosa} onChange={setOnerosa} />
        <TriState id="gancho-exterior" label="O adquirente está no exterior?" value={exterior} onChange={setExterior} />
      </div>
      <button type="button" className="btn btn-primary" onClick={buscar} disabled={carregando || q.trim().length < 2 || Boolean(baseAusente)} aria-busy={carregando}>
        <Search size={15} /> {carregando ? 'Buscando…' : 'Ver candidatas'}
      </button>
      {erro && <div className="alert alert-error" role="alert">{erro}</div>}
      <div aria-live="polite">
        {resultado && (
          <>
            <SeloBase texto={resultado.versaoBase} />
            {resultado.candidatas.length === 0 && <p>Nenhuma espécie casou. Tente outro termo ou o item da LC 116 (ex.: 17.19).</p>}
            {resultado.candidatas.map((c: any) => (
              <article className="card gancho-card" key={`${c.item}-${c.nbs}`}>
                <h3>Item {c.item} × NBS {c.nbs}</h3>
                <p className="gancho-desc">{c.descricaoNbs}</p>
                <p className="gancho-meta">{c.descricaoItem}
                  {c.ctribnac?.[0] ? ` · cTribNac ${c.ctribnac[0].ctribnac}` : ''}</p>
                <p className="gancho-meta">cIndOp: {c.cIndOps.map((i: any) => i.codigo || 'incerto').join(', ')}
                  {' '}({c.cIndOps[0]?.local}; {c.cIndOps[0]?.premissa})</p>
                {c.cClassTribs.map((t: any) => (
                  <div className="gancho-codigo" key={t.codigo}>
                    <strong>CST {t.cst} · cClassTrib {t.codigo}</strong>
                    <span> redução IBS {t.reducaoIbsPercent ?? 0}% · CBS {t.reducaoCbsPercent ?? 0}%</span>
                    <div className="gancho-meta">{t.nome}</div>
                    <div className="gancho-meta">Fundamento: {t.fundamento || '—'}{t.condicao ? ` · ${t.condicao}` : ''}</div>
                    <button type="button" className="btn btn-outline btn-sm" onClick={() => copiarFicha(c, t)}>
                      <Copy size={13} /> {copiado === c.nbs + t.codigo ? 'Ficha copiada' : 'Copiar ficha (4 códigos)'}
                    </button>
                  </div>
                ))}
              </article>
            ))}
          </>
        )}
      </div>
    </section>
  );
};

// ---------- Porta 2: nota recusada ----------
const PortaErro: React.FC = () => {
  const [codigo, setCodigo] = useState('E160');
  const [resultado, setResultado] = useState<any>(null);
  const [erro, setErro] = useState<string | null>(null);
  const buscar = async (cod = codigo) => {
    setErro(null);
    try { setResultado(await api(`/api/publico/erro/${encodeURIComponent(cod.trim().toUpperCase())}`)); }
    catch (e: any) { setErro(e.message); }
  };
  useEffect(() => { buscar('E160'); /* eslint-disable-next-line */ }, []);
  return (
    <section aria-label="Tradutor de erro da nota">
      <div className="field">
        <label htmlFor="gancho-erro">Código da rejeição</label>
        <input id="gancho-erro" value={codigo} onChange={(e) => setCodigo(e.target.value)}
          placeholder="Ex.: E160" onKeyDown={(e) => e.key === 'Enter' && buscar()} />
      </div>
      <div className="gancho-chips" role="group" aria-label="Códigos frequentes">
        {['E160', 'EM108', 'E0322', 'E0958', 'E0160'].map((c) => (
          <button key={c} type="button" className="demo-choice-btn" onClick={() => { setCodigo(c); buscar(c); }}>{c}</button>
        ))}
      </div>
      <button type="button" className="btn btn-primary" onClick={() => buscar()}><Search size={15} /> Traduzir</button>
      {erro && <div className="alert alert-error" role="alert">{erro}</div>}
      <div aria-live="polite">
        {resultado && (
          <article className="card gancho-card">
            <h3>{resultado.codigo} — {resultado.titulo}</h3>
            <p>{resultado.causa || resultado.significa}</p>
            {resultado.checklist?.length > 0 && (
              <>
                <h4>O que precisa constar</h4>
                <ul>{resultado.checklist.map((i: string) => <li key={i}>{i}</li>)}</ul>
              </>
            )}
            {resultado.correcao?.length > 0 && (
              <>
                <h4>Próximo passo</h4>
                <ol>{resultado.correcao.map((i: string) => <li key={i}>{i}</li>)}</ol>
              </>
            )}
            {resultado.ressalva && <p className="gancho-meta">{resultado.ressalva}</p>}
            <a className="btn btn-outline btn-sm" href="/reclassificar">Ver os códigos do meu serviço</a>
            <SeloBase texto={resultado.natureza} />
          </article>
        )}
      </div>
    </section>
  );
};

// ---------- Porta 3: pessoa física ----------
const PortaPf: React.FC = () => {
  const [tipo, setTipo] = useState<'locacao' | 'venda'>('locacao');
  const [form, setForm] = useState<Record<string, string>>({});
  const [resultado, setResultado] = useState<any>(null);
  const [erro, setErro] = useState<string | null>(null);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm({ ...form, [k]: e.target.value });
  const num = (k: string) => (form[k] ? Number(form[k].replace(',', '.')) : undefined);

  const avaliar = async () => {
    setErro(null);
    const body: any = tipo === 'locacao'
      ? {
          tipo, imoveis: num('imoveis'), receitaAnoAnterior: num('receita'),
          residencial: form.residencial === '' || !form.residencial ? undefined : form.residencial === 'true',
          contratoAntigo: form.contratoAntigo === '' || !form.contratoAntigo ? undefined : form.contratoAntigo === 'true',
          aluguelMensal: num('aluguel'), aliquotaPadraoPercent: num('aliquota')
        }
      : { tipo, imoveisVendidos: num('vendidos'), imoveisConstruidosVendidos: num('construidos') };
    try {
      setResultado(await api('/api/publico/pf', { method: 'POST', body: JSON.stringify(body) }));
    } catch (e: any) { setErro(e.message); }
  };

  return (
    <section aria-label="Pessoa física locador ou vendedor">
      <p className="field-hint" role="note">
        Limites: o limite de R$ 240 mil e o redutor social de R$ 600 são valores originais da
        LC 214/2025, sujeitos ao IPCA do Ato Conjunto RFB/CGIBS nº 13/2026 sem correção aplicada;
        a base da locação não onerosa ou abaixo do mercado (Ato nº 25/2026) e a locação do
        art. 463 não são aplicadas na estimativa. As notas completas acompanham o resultado.
      </p>
      <div className="gancho-chips" role="group" aria-label="Tipo de operação">
        <button type="button" className={`demo-choice-btn ${tipo === 'locacao' ? 'active' : ''}`} onClick={() => setTipo('locacao')}>Alugo imóveis</button>
        <button type="button" className={`demo-choice-btn ${tipo === 'venda' ? 'active' : ''}`} onClick={() => setTipo('venda')}>Vendo imóveis</button>
      </div>
      {tipo === 'locacao' ? (
        <>
          <div className="field"><label htmlFor="pf-imoveis">Quantos imóveis distintos você aluga?</label>
            <input id="pf-imoveis" inputMode="numeric" value={form.imoveis || ''} onChange={set('imoveis')} /></div>
          <div className="field"><label htmlFor="pf-receita">Receita de locação no ano anterior (R$)</label>
            <input id="pf-receita" inputMode="decimal" value={form.receita || ''} onChange={set('receita')} /></div>
          <div className="gancho-grid">
            <TriState id="pf-residencial" label="Locação residencial?" value={form.residencial || ''} onChange={(v) => setForm({ ...form, residencial: v })} />
            <TriState id="pf-antigo" label="Contrato antigo (antes da Reforma)?" value={form.contratoAntigo || ''} onChange={(v) => setForm({ ...form, contratoAntigo: v })} />
          </div>
          <div className="gancho-grid">
            <div className="field"><label htmlFor="pf-aluguel">Aluguel mensal de um imóvel (R$, opcional)</label>
              <input id="pf-aluguel" inputMode="decimal" value={form.aluguel || ''} onChange={set('aluguel')} /></div>
            <div className="field"><label htmlFor="pf-aliquota">Alíquota-padrão IBS+CBS do ano (%, opcional)</label>
              <input id="pf-aliquota" inputMode="decimal" value={form.aliquota || ''} onChange={set('aliquota')} /></div>
          </div>
        </>
      ) : (
        <>
          <div className="field"><label htmlFor="pf-vendidos">Imóveis adquiridos há menos de 5 anos vendidos no ano</label>
            <input id="pf-vendidos" inputMode="numeric" value={form.vendidos || ''} onChange={set('vendidos')} /></div>
          <div className="field"><label htmlFor="pf-construidos">Imóveis construídos por você vendidos em 5 anos</label>
            <input id="pf-construidos" inputMode="numeric" value={form.construidos || ''} onChange={set('construidos')} /></div>
        </>
      )}
      <button type="button" className="btn btn-primary" onClick={avaliar}>Avaliar pelo art. 251</button>
      {erro && <div className="alert alert-error" role="alert">{erro}</div>}
      <div aria-live="polite">
        {resultado && (
          <article className="card gancho-card">
            <h3>{resultado.contribuinte === true ? 'Pelas respostas: contribuinte de IBS/CBS'
              : resultado.contribuinte === false ? 'Pelas respostas: fora do IBS/CBS como contribuinte'
              : 'Inconclusivo — falta resposta'}</h3>
            <p>{resultado.motivo}</p>
            <p className="gancho-meta">Fundamento: {resultado.fundamento}</p>
            {resultado.limiteNota && <p className="gancho-meta">{resultado.limiteNota}</p>}
            {resultado.opcaoContratoAntigo && <p>{resultado.opcaoContratoAntigo}</p>}
            {resultado.nota && <p>{resultado.nota}</p>}
            {resultado.estimativa && (
              <p>Estimativa por imóvel: base tributável de {brl(resultado.estimativa.baseTributavelMensal)}/mês
                ({resultado.estimativa.formula})
                {resultado.estimativa.valorMensalEstimado != null
                  ? ` = ${brl(resultado.estimativa.valorMensalEstimado)}/mês à alíquota informada.`
                  : '. Informe a alíquota-padrão para fechar o valor — ela não é presumida.'}</p>
            )}
            {resultado.notasLimite?.length > 0 && (
              <><h4>Limites desta conta</h4><ul>{resultado.notasLimite.map((n: string) => <li key={n}>{n}</li>)}</ul></>
            )}
            {resultado.incertezas?.length > 0 && (
              <><h4>Incertezas declaradas</h4><ul>{resultado.incertezas.map((i: string) => <li key={i}>{i}</li>)}</ul></>
            )}
            <p className="gancho-meta">{resultado.aviso}</p>
          </article>
        )}
      </div>
    </section>
  );
};

// ---------- Porta 4: consultar NCM ----------
export const ResultadoNcm: React.FC<{ r: any }> = ({ r }) => (
  <article className="card gancho-card">
    <h3>NCM {r.ncm} — selo {r.selo === 'sem_match' ? 'sem match' : r.selo}</h3>
    {r.descricaoOficial && <p className="gancho-desc">{r.descricaoPosicao ? `${r.descricaoPosicao} ` : ''}{r.descricaoOficial}</p>}
    <p>{r.motivo}</p>
    {r.perguntas?.length > 0 && (
      <><h4>Pergunta que resolve</h4><ul>{r.perguntas.map((p: string) => <li key={p}>{p}</li>)}</ul></>
    )}
    {r.matches?.map((m: any) => (
      <div className="gancho-codigo" key={m.id}>
        <strong>{m.anexo ? `Anexo ${m.anexo}, item ${m.item}` : `Art. ${m.artigo}`}</strong>
        <div className="gancho-meta">{m.textoItem}</div>
        {m.opcoes.map((o: any) => (
          <div key={o.codigo}>CST {o.cst} · cClassTrib {o.codigo} · redução IBS {o.reducaoIbsPercent}% / CBS {o.reducaoCbsPercent}%
            <span className="gancho-meta"> — {o.nome} ({o.fundamento}){o.condicao ? ` · ${o.condicao}` : ''}</span></div>
        ))}
        {m.condicoes?.length > 0 && <div className="gancho-meta">Condições: {m.condicoes.join('; ')}</div>}
      </div>
    ))}
    {r.excluidosPorExcecao?.length > 0 && (
      <p className="gancho-meta">Excluído por exceção: {r.excluidosPorExcecao.map((e: any) => `Anexo ${e.anexo} item ${e.item} (exceção ${e.excecao})`).join('; ')}</p>
    )}
    {r.camadas?.map((c: any) => (
      <div className="alert alert-warning" key={c.tipo}>{c.descricao} ({c.fundamento})</div>
    ))}
    {r.naoDecidivel?.filter((n: any) => !r.camadas?.some((c: any) => c.tipo === n.id)).map((n: any) => (
      <p className="gancho-meta" key={n.id}>Não decidível aqui: {n.descricao} ({n.fundamento})</p>
    ))}
    {r.resultadoConfirmado && (
      <p><strong>Confirmado por você:</strong> cClassTrib {r.resultadoConfirmado.cClassTrib},
        redução IBS {r.resultadoConfirmado.reducaoIbsPercent}% / CBS {r.resultadoConfirmado.reducaoCbsPercent}%
        ({r.resultadoConfirmado.fundamento}).</p>
    )}
    <SeloBase texto={r.versaoBase} />
  </article>
);

const PortaNcm: React.FC = () => {
  const [q, setQ] = useState('');
  const [itens, setItens] = useState<any[]>([]);
  const [resultado, setResultado] = useState<any>(null);
  const [erro, setErro] = useState<string | null>(null);
  const buscar = async () => {
    setErro(null); setResultado(null);
    const digitos = q.replace(/\D/g, '');
    try {
      if (digitos.length === 8) {
        setResultado(await api(`/api/publico/ncm/${digitos}`)); setItens([]);
      } else {
        const r = await api(`/api/publico/ncm/buscar?q=${encodeURIComponent(q)}`);
        setItens(r.itens);
      }
    } catch (e: any) { setErro(e.message); }
  };
  const consultar = async (ncmDigitos: string, confirmadoItem?: string) => {
    setErro(null);
    try {
      const params = confirmadoItem ? `?confirmadoItem=${encodeURIComponent(confirmadoItem)}` : '';
      setResultado(await api(`/api/publico/ncm/${ncmDigitos}${params}`));
    } catch (e: any) { setErro(e.message); }
  };
  return (
    <section aria-label="Consultar NCM">
      <div className="field">
        <label htmlFor="gancho-ncm">Nome do produto ou NCM de 8 dígitos</label>
        <input id="gancho-ncm" value={q} onChange={(e) => setQ(e.target.value)}
          placeholder="Ex.: fralda, arroz, 9619.00.00" onKeyDown={(e) => e.key === 'Enter' && buscar()} />
      </div>
      <button type="button" className="btn btn-primary" onClick={buscar} disabled={q.trim().length < 2}>
        <Search size={15} /> Buscar
      </button>
      {erro && <div className="alert alert-error" role="alert">{erro}</div>}
      <div aria-live="polite">
        {itens.map((i) => (
          <button key={i.ncmDigitos} type="button" className="gancho-item-ncm" onClick={() => consultar(i.ncmDigitos)}>
            <strong>{i.ncm}</strong><span>{i.descricaoPosicao ? `${i.descricaoPosicao} ` : ''}{i.descricao}</span>
          </button>
        ))}
        {resultado && (
          <>
            <ResultadoNcm r={resultado} />
            {resultado.matches?.length > 0 && !resultado.resultadoConfirmado && (
              <div className="gancho-chips" role="group" aria-label="Confirmar descrição">
                {resultado.matches.map((m: any) => (
                  <button key={m.id} type="button" className="demo-choice-btn"
                    onClick={() => consultar(resultado.ncmDigitos, m.id)}>
                    É este: {m.anexo ? `Anexo ${m.anexo} item ${m.item}` : `art. ${m.artigo}`}
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
};

export const GanchoPage: React.FC<{ porta: PortaPublica }> = ({ porta }) => {
  useTitulo(porta);
  const info = PORTAS[porta];
  return (
    <div className="public-page">
      <header className="public-header">
        <a className="public-brand" href="/" aria-label="Ferramentas da Reforma Tributária, página inicial">
          <Landmark size={26} aria-hidden="true" />
          <span>Ferramentas da Reforma Tributária</span>
        </a>
        <div className="public-header-actions">
          <a className="btn btn-outline btn-sm" href="/tributos">Calculadoras</a>
          <a className="btn btn-dark btn-sm" href="/empresa">Empresa local</a>
        </div>
      </header>
      <main className="gancho-main anim-page-enter">
        <a className="gancho-voltar" href="/"><ArrowLeft size={14} /> Todas as consultas</a>
        <h1 className="gancho-titulo">{info.titulo}</h1>
        <p className="public-subtitle">{info.descricao} Roda na sua máquina, sem conta e sem salvar dado pessoal.</p>
        <nav className="gancho-chips" aria-label="Outras consultas">
          {(Object.keys(PORTAS) as PortaPublica[]).filter((p) => p !== porta).map((p) => (
            <a key={p} className="demo-choice-btn" href={PORTAS[p].rota}>{PORTAS[p].titulo}</a>
          ))}
        </nav>
        {porta === 'reclassificar' && <PortaReclassificar />}
        {porta === 'nota-recusada' && <PortaErro />}
        {porta === 'pessoa-fisica' && <PortaPf />}
        {porta === 'consultar-ncm' && <PortaNcm />}
        <p className="gancho-meta">
          Ferramenta educacional gratuita, de código aberto. Não é parecer fiscal,
          não substitui contador ou advogado e não garante classificação:
          descrição, comprador e condições decidem o enquadramento.
        </p>
      </main>
    </div>
  );
};
