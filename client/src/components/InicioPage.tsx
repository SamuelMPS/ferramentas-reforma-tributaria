import React, { useEffect, useState } from 'react';
import { ArrowRight, Landmark } from 'lucide-react';
import { Destination, api } from '../lib/api';
import { PORTAS, PortaPublica } from './Gancho';

// Página inicial: explica a ferramenta, as fontes e os limites.
// Não é página de venda: não há produto, plano nem cadastro.
export const InicioPage: React.FC<{ onNavigate: (d: Destination) => void }> = ({
  onNavigate
}) => {
  const [versoes, setVersoes] = useState<any>(null);
  const [servicos, setServicos] = useState<any>(null);

  useEffect(() => {
    api('/api/publico/bases/versoes')
      .then((d) => setVersoes(d.bases))
      .catch(() => setVersoes(null));
    api('/api/catalogs/summary')
      .then((d) => setServicos(d.servicos))
      .catch(() => setServicos(null));
  }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <section
        style={{ display: 'flex', alignItems: 'center', gap: 20, flexWrap: 'wrap', paddingTop: 6 }}
      >
        <span className="inicio-brand-icon" aria-hidden="true"><Landmark size={54} /></span>
        <div style={{ flex: 1, minWidth: 260 }}>
          <h1 className="nova-display" style={{ fontSize: 'clamp(1.6rem, 3.2vw, 2.3rem)', marginBottom: 8 }}>
            Ferramentas da Reforma Tributária
          </h1>
          <p style={{ margin: 0, color: 'var(--on-surface-variant)', maxWidth: 720 }}>
            A cobrança de IBS e CBS começa em <strong>01/03/2027</strong>. Esta é uma
            ferramenta educacional gratuita e de código aberto que roda só na sua
            máquina: consultas e calculadoras com fundamento legal na tela, bases
            oficiais versionadas e nenhuma premissa escondida. Sem conta, sem
            e-mail, sem enviar dado para fora.
          </p>
          <p
            className="alert alert-warning"
            role="note"
            style={{ marginTop: 14, maxWidth: 720 }}
          >
            <strong>Não é parecer fiscal.</strong> O resultado é apoio ao estudo e à
            simulação; não substitui contador, advogado nem a legislação vigente.
            Quem decide o enquadramento é você, com a descrição real da operação.
          </p>
        </div>
      </section>

      <section aria-label="Consultas">
        <h2 style={{ fontSize: 18, margin: '0 0 12px' }}>Consultas: reclassificação, nota recusada, pessoa física e NCM</h2>
        <div className="grid-2" style={{ gap: 12 }}>
          {(Object.keys(PORTAS) as PortaPublica[]).map((p) => (
            <a
              key={p}
              href={PORTAS[p].rota}
              className="card"
              style={{ textDecoration: 'none', color: 'inherit', display: 'block' }}
            >
              <div style={{ fontWeight: 700, marginBottom: 6 }}>{PORTAS[p].titulo}</div>
              <p style={{ margin: 0, fontSize: 14, color: 'var(--on-surface-variant)' }}>
                {PORTAS[p].descricao}
              </p>
            </a>
          ))}
        </div>
        {servicos && !servicos.disponivel && (
          <p className="field-hint" role="note" style={{ marginTop: 10 }}>
            A consulta de código do serviço depende da base de serviços gerada na
            sua máquina a partir da planilha oficial do Anexo VIII (CC BY-ND 3.0,
            não distribuída com a ferramenta). Veja{' '}
            <code>docs/base-de-servicos.md</code> no repositório. As outras três
            consultas e as calculadoras funcionam sem ela.
          </p>
        )}
      </section>

      <section aria-label="Calculadoras">
        <h2 style={{ fontSize: 18, margin: '0 0 12px' }}>Motor tributário e contratos públicos</h2>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-primary" onClick={() => onNavigate('tax')}>
            Motor tributário: atual × Reforma, imóveis e consulta <ArrowRight size={15} />
          </button>
          <button type="button" className="btn btn-outline" onClick={() => onNavigate('contract')}>
            Contratos públicos: reequilíbrio (Lei 14.133/2021)
          </button>
          <button type="button" className="btn btn-outline" onClick={() => onNavigate('company')}>
            Empresa local (cenário salvo nesta máquina)
          </button>
        </div>
        <p className="field-hint" style={{ marginTop: 10 }}>
          Empresa e histórico são opcionais e ficam num arquivo SQLite local.
          Para rodar sem guardar nada, inicie com{' '}
          <code>FERRAMENTAS_REFORMA_SEM_HISTORICO=1 npm start</code>.
        </p>
      </section>

      <section aria-label="Fontes e limites" className="card">
        <h2 style={{ fontSize: 18, margin: '0 0 10px' }}>Fontes e limites declarados</h2>
        <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 14 }}>
          <li>
            LC 214/2025 (com a LC 227/2026) e anexos de bens; tabela cClassTrib/CST
            do Informe Técnico 2025.002
            {versoes?.cclasstrib ? ` ${versoes.cclasstrib.versao}` : ''}; base NCM ×
            LC 214{versoes?.ncmLc214 ? ` v${versoes.ncmLc214.versao}` : ''} gerada das
            tabelas da Calculadora de Tributos da RFB (código aberto MIT, sem efeito
            vinculante) e da NCM vigente do Siscomex.
          </li>
          <li>
            Correlação LC 116 × NBS: Anexo VIII do Portal da NFS-e, material
            preliminar e não vinculante, licenciado sob CC BY-ND 3.0 — por isso o
            arquivo derivado não vem no repositório e é gerado localmente.
          </li>
          <li>
            Não decide: Imposto Seletivo, Zona Franca de Manaus, monofásico e RTS
            aparecem como não decidíveis pelo código sozinho. Medicamento com
            alíquota zero nunca é automático.
          </li>
          <li>
            Há vínculos em quarentena e divergências de contagem entre a lei e a
            Calculadora da RFB registradas no manifesto das bases; a tela mostra a
            quarentena quando ela afeta o resultado.
          </li>
          <li>
            Imóveis fora do RET: IRPJ e CSLL não entram no total da calculadora de
            imóveis (o aviso aparece no resultado).
          </li>
          <li>
            Imóveis/locação: a calculadora não aplica o parcelamento do solo do
            art. 462 nem a locação/cessão/arrendamento do art. 463 da LC 214/2025.
            Redutor de ajuste só pelo valor informado (Atos Conjuntos RFB/CGIBS
            nº 11, 20 e 21/2026 não calculados), base da locação não onerosa ou
            abaixo do mercado do Ato nº 25/2026 não aplicada e redutores sociais
            nos valores originais, sujeitos ao IPCA do Ato nº 13/2026 sem correção
            aplicada. As notas acompanham resultado e impressão/PDF.
          </li>
          <li>
            Importação, serviços financeiros importados e seguros: a base de
            CBS/IBS na importação de bens (taxas do Ato Conjunto RFB/CGIBS
            nº 19/2026, informadas em DUIMP/DIR), a margem presumida de
            serviço financeiro importado (Ato nº 14/2026) e a base de seguros
            com receitas de ativos garantidores (Ato nº 23/2026, via DeRE)
            não são calculadas aqui; informe a base já apurada.
          </li>
          <li>
            Documento fiscal e recolhimento não são modelados: sem emissão,
            validação de XML/leiaute ou split payment — NT SE/CGNFS-e nº 008
            v1.03 da NFS-e (Ato Técnico Conjunto nº 15/2026), NT 2025.002-RTC
            v1.61 da NF-e/NFC-e (nº 16/2026) e manuais/OpenAPI do split
            payment (nº 17/2026) não são usados, e os 18 documentos do Ato
            Conjunto RFB/CGIBS nº 12/2026 (208 artigos, até a NF-e ABI
            modelo 77) não são emitidos aqui. Obrigatoriedade de DF-e a
            partir de 01/03/2027 (Ato nº 27/2026) para bens imateriais fora
            da LC 116/2003 e sem ICMS, condomínio edilício, locações e
            Simples Nacional sem regime regular. Recolhimento transitório
            de janeiro a outubro de 2027 (Ato nº 15/2026) não é calculado;
            janeiro/fevereiro de 2027 aqui é carga/regime, não vencimento
            nem documento.
          </li>
          <li>
            Alíquotas de anos futuros são estimativas de referência quando a norma
            ainda não fixou o valor; a tela diz quando é estimativa.
          </li>
        </ul>
      </section>

      <p className="field-hint">
        Projeto mantido por hobby, sem suporte e sem prazo de resposta. Código sob
        licença MIT; o nome histórico e as ilustrações da personagem ficam fora
        da licença, reservados (veja o NOTICE no repositório).
      </p>
    </div>
  );
};
