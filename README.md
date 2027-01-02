# Ferramentas da Reforma Tributária

Consultas e calculadoras locais de IBS/CBS que fiz para estudar e
simular a transição (cobrança a partir de **01/03/2027**), com fundamento, versão
da fonte e limite declarado em cada resultado. Roda só na sua máquina:
sem conta, sem e-mail, sem chave e sem enviar dado para fora.
**Não é cobertura completa da Reforma** — o que não está modelado está
declarado em [O que não faz](#o-que-não-faz-limites-declarados).

| Faz | Não faz |
|---|---|
| Reclassificação LC 116 × NBS, nota recusada, pessoa física (art. 251) e consulta NCM | Emitir nota, assinar/validar XML ou falar com emissor, prefeitura ou Receita |
| Motor tributário: atual × Reforma (2026–2033), Simples puro × híbrido 2027, imóveis | Decidir enquadramento pelo código sozinho, nem presumir crédito, RBT12 ou redução |
| Crédito presumido 2027 declarado (TAC/MEI e produtor rural) e reequilíbrio de contratos públicos | Aplicar arts. 462/463 na calculadora de imóveis (só tabela/teste; ver limites) |
| Bases oficiais versionadas com manifesto e hash, resolvidas no servidor | Hospedar, guardar dado em nuvem ou prometer manutenção/suporte |

**Índice:** [Como rodar](#como-rodar) · [O que faz](#o-que-faz) ·
[Esquema e fluxo](#esquema-e-fluxo) ·
[Base de serviços](#base-de-serviços-gerada-na-sua-máquina) ·
[O que não faz](#o-que-não-faz-limites-declarados) ·
[Fontes](#fontes-com-versão) · [Como atualizar](#como-atualizar) ·
[Testes](#testes) · [Estado do projeto](#estado-do-projeto)

> **Não é parecer fiscal.** O resultado é apoio ao estudo e à
> simulação, com fundamento e fonte na tela. Não substitui contador,
> advogado nem a legislação vigente, e não garante classificação:
> descrição, comprador e condições decidem o enquadramento.

## Como rodar

Pré-requisito: Node.js 22.5 ou mais novo.

```bash
git clone https://github.com/SamuelMPS/ferramentas-reforma-tributaria.git
cd ferramentas-reforma-tributaria
npm start
```

Na primeira vez, o comando instala as dependências da tela e compila
(precisa de rede só nessa instalação). Depois abre em
<http://localhost:3001>, escutando só em 127.0.0.1. Nas próximas
vezes sobe direto, sem rede; se o código mudou desde a última vez
(por exemplo, depois de um `git pull`), ele recompila sozinho.

Opções:

- `PORT=3002 npm start` — outra porta local. Expor na rede não é
  opção: a ferramenta não tem conta nem senha, então `HOST` fora do
  loopback é recusado.
- `FERRAMENTAS_REFORMA_SEM_HISTORICO=1 npm start` — não guarda nada: empresas e
  histórico ficam só em memória e somem ao fechar.
- Sem essa opção, empresas/cenários e histórico ficam num arquivo
  SQLite local (`server/storage/ferramentas-reforma-tributaria.sqlite`), que é seu e pode
  ser apagado a qualquer momento.

## O que faz

Quatro consultas:

- **Reclassificação LC 116 × NBS** (`/reclassificar`): item da LC 116, NBS,
  cIndOp, CST e cClassTrib da correlação oficial, com fundamento e
  redução. Depende da base de serviços gerada localmente (ver abaixo).
- **Nota recusada** (`/nota-recusada`): traduz códigos de rejeição
  como o E160 e diz o próximo passo. Código desconhecido é declarado
  desconhecido, não inventado.
- **Pessoa física: locação e venda de imóvel** (`/pessoa-fisica`): locador/vendedor vira
  contribuinte de IBS/CBS? (LC 214/2025, art. 251). Faltou resposta, o
  resultado fica inconclusivo — nada é presumido.
- **Consultar NCM** (`/consultar-ncm`): produto nos anexos da
  LC 214/2025, com redução, alíquota zero e exceções; quando o código
  sozinho não decide, a tela diz isso e pergunta.

Calculadoras:

- **Motor tributário**: sistema atual × Reforma (2026–2033), Simples puro ×
  híbrido em 2027, espécie de serviço e produto resolvidos contra as
  bases no servidor (percentual nunca vem do navegador), imóveis e
  consulta fiscal.
- **Contratos públicos**: reequilíbrio de contrato na Reforma
  (Lei 14.133/2021, BDI com referência do TCU, redutor uniforme de 39,7%
  sobre CBS e IBS nas compras da administração direta, autarquias e
  fundações — caso geral de 6,331%: CBS 6,271% + IBS 0,030% + 0,030% —,
  memória de
  cálculo). É uma tela própria na navegação (`/contratos`); o campo de
  CBS/IBS por fora existe para o caso que não é contrato público de
  2027, declarado na tela.
- **Crédito presumido 2027** (na tela de Tributos): crédito do
  adquirente na compra de TAC/MEI ou produtor rural, só com o
  enquadramento declarado por quem usa — sem declaração, nada é
  calculado. Fórmula por tributo: `CP = (VO × C) / (1 + C)`
  (Portarias Conjuntas MF/CGIBS nº 16 e 17/2026; percentuais em
  [Fontes](#fontes-com-versão)).
- **Empresa local** (opcional): cenário com regime, município e
  faturamento de 12 meses salvo nesta máquina para alimentar os
  cálculos. Confira os dados na tela Empresa antes de simular: os
  valores iniciais do formulário são ponto de partida, não afirmação
  sobre a sua empresa.

## Esquema e fluxo

```mermaid
flowchart LR
  U["Usuário declara<br/>operação e enquadramento"] --> T["Tela local<br/>client/src/components/"]
  T -->|"POST /api/calc/*<br/>GET/POST /api/publico/*"| S["Servidor local<br/>server/src/server.mjs"]
  S --> B["Bases e catálogos<br/>server/data/bases/ + server/data/*.json"]
  S --> M["Motores<br/>engines.mjs · aliquotas-2027.mjs<br/>credito-presumido-2027.mjs"]
  B --> M
  M --> R["Resultado com fundamento,<br/>versão da fonte e nota de limite"]
  R --> T
  T --> X["Imprimir/PDF (Tributos e Contratos)<br/>CSV (Contratos) · histórico local"]
```

Como uma operação atravessa o sistema:

1. **Entrada declarada.** Na tela (`/tributos`, `/contratos`,
   `/empresa` ou nas consultas `/reclassificar`, `/nota-recusada`,
   `/pessoa-fisica`, `/consultar-ncm`), o usuário informa valores e
   declara o enquadramento: regime e dados da empresa local, espécie
   de serviço ou produto, crédito, RBT12, condição de redução,
   enquadramento do crédito presumido, tipo de contratante público.
   Campo não declarado não vira premissa: o resultado fica
   inconclusivo, zerado com aviso ou simplesmente não calcula,
   conforme a calculadora.
2. **Resolução no servidor.** A tela chama a API local
   (`client/src/lib/api.ts` → `server/src/server.mjs`):
   `/api/calc/comparison`, `/api/calc/simples-2027`,
   `/api/calc/real-estate`, `/api/calc/contract-rebalance` e
   `/api/calc/credito-presumido-2027` calculam; `/api/publico/*` e
   `/api/catalogs/*` consultam. Espécie de serviço e produto são
   resolvidos contra as bases no servidor — percentual nunca vem do
   navegador.
3. **Cálculo e limite juntos.** O motor devolve número, fundamento e
   as notas de limite aplicáveis (`observacoesLegais`/`notasLimite`).
   É aqui que mora a divergência conhecida: a calculadora de imóveis
   **não aplica** os arts. 462/463 — as alíquotas agregadas desses
   regimes só constam da tabela do Ato nº 29/2026 (e de teste), como
   detalhado nos [limites](#o-que-não-faz-limites-declarados).
4. **Saída.** O resultado aparece na tela com fonte e versão;
   Tributos e Contratos imprimem/geram PDF pelo navegador, Contratos
   exporta CSV (com as observações legais), e empresa/cenários e
   histórico ficam no SQLite local — salvo com
   `FERRAMENTAS_REFORMA_SEM_HISTORICO=1`, quando nada é guardado.

Onde cada regra mora:

| Assunto | Arquivo |
|---|---|
| Rotas da tela e consultas públicas | `client/src/App.tsx`, `client/src/components/Gancho.tsx` |
| Telas de cálculo e declaração | `client/src/components/TaxPage.tsx`, `ContractPage.tsx`, `CompanyPage.tsx`, `InicioPage.tsx` |
| API local (endpoints, empresas, histórico) | `server/src/server.mjs`, `server/src/db.mjs`, `server/src/backup.mjs` |
| Transição, Simples, imóveis, contratos, perfil fiscal | `server/src/engines.mjs` |
| Alíquotas 2027 do Ato nº 29/2026 e notas dos Atos 14/19/23 | `server/src/aliquotas-2027.mjs` |
| Crédito presumido 2027 (Portarias 16/17) | `server/src/credito-presumido-2027.mjs` |
| Consulta NCM/PF e bases versionadas | `server/src/bases.mjs` + `server/data/bases/` (manifesto e hash) |
| Catálogos RTC, municípios, estados e base de serviços local | `server/src/catalogs.mjs` + `server/data/*.json` |
| Geradores e conferência das bases | `server/scripts/gerar-bases-ncm.py`, `gerar-base-servicos.py`, `verificar-bases.mjs` |
| Testes (inclusive presença das notas de limite) | `server/test/*.test.mjs`, `client/test/`, `test/e2e-*.mjs` |

## Base de serviços: gerada na sua máquina

A correlação LC 116 × NBS é o Anexo VIII do Portal da NFS-e, material
preliminar e não vinculante, licenciado sob **CC BY-ND 3.0**. Por
causa da cláusula SemDerivações, o arquivo derivado **não é
distribuído** neste repositório. Você baixa a planilha oficial
(v1.02.00, 26/10/2026) e gera a base localmente:

```bash
python3 -m pip install openpyxl
python3 server/scripts/gerar-base-servicos.py \
  --anexo-viii /caminho/anexo_viii-tabela-correlacao-v01-02-00-20261026.xlsx
npm start
```

Link direto da planilha, Anexo B opcional e conferência das
contagens em [docs/base-de-servicos.md](docs/base-de-servicos.md).
Sem a base gerada — ou com a base corrompida — a consulta de código
do serviço e o seletor de espécie da calculadora avisam na tela, com
os passos acima, e nenhum código é sugerido. Todo o resto funciona.

## O que não faz (limites declarados)

- Não emite nota, não assina XML, não fala com emissor, prefeitura
  nem Receita. Não guarda dado em nuvem porque não há nuvem.
- **Documento fiscal e recolhimento — limites dos Atos Conjuntos
  RFB/CGIBS nº 12, 15 e 27/2026 e dos Atos Técnicos Conjuntos nº 15,
  16 e 17/2026**: esta aplicação não emite documento, não valida XML/leiaute
  e não usa a NT SE/CGNFS-e nº 008 v1.03 da NFS-e (Ato Técnico
  nº 15/2026), a NT 2025.002-RTC v1.61 da NF-e modelo 55/NFC-e
  modelo 65 (Ato Técnico nº 16/2026) nem os manuais/OpenAPI do split
  payment (Ato Técnico nº 17/2026: Guia Introdutório 1.0.0, Manual de
  Integração e Documento OpenAPI 1.2.0, Manual de Operações, de
  Segurança e de Tempos 1.1.0). Também não cobre emissão, eventos ou
  cancelamento dos 18 documentos fiscais eletrônicos do Ato nº 12/2026
  (208 artigos, da NF-e modelo 55 à NF-e ABI modelo 77, com DeRE).
  Pelo Ato nº 27/2026, que altera o Ato nº 4/2026, a obrigatoriedade
  de DF-e começa em **01/03/2027** nos fornecimentos de bens
  imateriais fora da lista da LC 116/2003 e sem incidência de ICMS, na
  cobrança de taxas e receitas pelo condomínio edilício, nas locações
  de bens móveis e nas locações, cessões onerosas e arrendamentos de
  bens imóveis (ressalvados os fornecimentos da alínea "d" do inciso III do art. 1º do Ato nº 4/2026: serviços também sujeitos ao ISS, da lista da LC 116/2003, fora das alíneas "a" a "c", com data própria) e para o
  Simples Nacional não optante pelo regime regular. O recolhimento
  transitório de janeiro a outubro de 2027 do Ato nº 15/2026 (saldo
  estimado e saldo a recolher, com prazos próprios) não é calculado:
  resultado de janeiro/fevereiro de 2027 é de carga/regime, não de
  vencimento nem de documento. A nota acompanha o resultado de 2027 na tela, na impressão/PDF e no CSV de contratos.
- Não decide pelo código sozinho: **Imposto Seletivo, Zona Franca de
  Manaus, monofásico e RTS** aparecem como não decidíveis.
  **Medicamento com alíquota zero nunca é automático.**
- Há **vínculos em quarentena** (código sugerido pela fonte mas não
  aceito no documento) e **divergências de contagem** entre a lei e a
  Calculadora da RFB, registrados no manifesto das bases; a tela
  mostra a quarentena quando ela afeta o resultado.
- **Imóveis fora do RET**: IRPJ e CSLL não entram no total da
  calculadora de imóveis (o aviso aparece no resultado).
- **Imóveis/locação (Atos Conjuntos RFB/CGIBS de dezembro/2026)**: a
  calculadora **não aplica** o parcelamento do solo do art. 462 nem a
  locação/cessão/arrendamento do art. 463 da LC 214/2025 — as alíquotas
  agregadas desses regimes só constam da tabela do Ato nº 29/2026. O
  redutor de ajuste só entra pelo valor informado: a estimativa de valor
  de mercado sem valor de referência em 31/12/2026 (Ato nº 11), a
  alocação de créditos por empreendimento/CIB-Obra e a vedação de
  crédito das contrapartidas (Ato nº 20) e o recálculo do redutor
  estimado na conclusão da obra e anual pelo IPCA (Ato nº 21) não são
  calculados. A locação é calculada sobre o valor informado: locação/
  cessão/arrendamento não oneroso ou abaixo do mercado tem base por
  percentual mensal do valor de referência do CIB (Ato nº 25:
  residencial 0,35%–0,80%; não residencial 0,45%–1,00%; rural
  0,30%–0,65%), não aplicada. Redutores sociais fixos (R$ 100 mil /
  R$ 30 mil / R$ 600) e o limite de receita da pessoa física (R$ 240 mil)
  são os valores originais da LC 214/2025, sujeitos à atualização pelo
  IPCA (Ato nº 13), sem correção aplicada nem confirmada. As notas
  acompanham o resultado, a impressão/PDF e o resumo salvo.
- **Importação, serviços financeiros importados e seguros (Atos
  Conjuntos RFB/CGIBS nº 14, 19 e 23/2026)**: não há calculadora desses
  temas aqui. A base de CBS/IBS na importação de bens materiais não é
  composta: também integram a base, quando incidentes até a liberação,
  as taxas de avaliação da conformidade e de serviços metrológicos
  (Lei nº 9.933/1999, arts. 3º-A e 11), a TFPC do Exército
  (Lei nº 10.834/2003), a TCIF e a TS (Lei nº 13.451/2017) e as taxas de
  fiscalização, classificação e inspeção de produtos vegetais e outros
  de interesse agropecuário (Decreto-Lei nº 1.899/1981, art. 1º), com
  rateio sem individualização por item e informação em DUIMP/DIR
  (Ato nº 19/2026) — a consulta NCM de importação, o redutor de compras
  públicas com importação declarada e a tela declaram isso, e a base
  entra já composta. A margem presumida na importação de serviços
  financeiros por margem não é apurada (Ato nº 14/2026, efeitos desde
  01/01/2027: sobre a receita do fornecedor no exterior,
  crédito/títulos 15%, arrendamento mercantil financeiro 65%,
  securitização/faturização 40%, seguros privados 42%,
  previdência/seguro de vida com sobrevivência 21% e capitalização
  37%); só consta a alíquota agregada de serviços financeiros do
  Ato nº 29/2026, sobre a base própria informada. A base de seguros de
  ramos elementares e de pessoas sem cobertura por sobrevivência também
  não é apurada: as receitas financeiras de ativos garantidores de
  provisões técnicas entram na base na proporção dos períodos como
  garantidor sobre o total de períodos de detenção, desde 01/01/2027,
  informadas em evento específico da DeRE (Ato nº 23/2026) — informe a
  base já apurada.
- Alíquota de ano futuro é **estimativa de referência** quando a
  norma ainda não fixou o valor; a tela rotula quando é estimativa.
- Premissa não é presumida: crédito, RBT12, enquadramento e condição
  de redução só entram se você informar/confirmar.
- As bases têm a versão da fonte declarada em cada resultado. Fonte
  nova (lei, informe técnico, anexo) só entra quando alguém atualizar
  o repositório; confira a versão na tela antes de confiar.

## Fontes (com versão)

- LC 214/2025 (com a LC 227/2026), anexos de bens e regras de
  transição; LC 116/2003 para itens de serviço.
- Ato Conjunto RFB/CGIBS nº 29, de 29/12/2026 (PDF oficial do CGIBS:
  https://cgibs.gov.br/upload/arquivos/202612/29230730-ato-conjunto-rfb-cgibs-29-29-12-dou.pdf):
  alíquotas de 2027 parametrizadas em `server/src/aliquotas-2027.mjs` —
  CBS de referência de 10,5%, aplicável a da lei específica (art. 466 do
  Decreto nº 12.955/2026) menos 0,1 p.p. e 10,4% sem lei específica
  declarada; IBS de 0,05% estadual + 0,05% municipal (distrital soma);
  agregadas do art. 5º (serviços financeiros 10,85% e 8,85% com ISS,
  FGTS 1%, RET 2,08%/0,53%, parcelamento do solo e locação/cessão/
  arrendamento 3,65%); redutor uniforme de 39,7% do art. 6º sobre CBS,
  IBS estadual e IBS municipal nas compras da administração direta,
  autarquias e fundações, inclusive importações, com arredondamento ao
  milésimo de p.p. dos valores calculados, inclusive intermediários
  (art. 7º): no caso geral, CBS 10,4% × 0,603 = 6,2712% → 6,271% e IBS
  0,05% × 0,603 = 0,03015% → 0,030% por parcela, total de 6,331%.
  Efeitos para fatos geradores de 2027; o Ato não altera calendário,
  Simples, base, crédito nem enquadramento.
- Portarias Conjuntas MF/CGIBS nº 16 e 17/2026: crédito presumido do
  adquirente em 2027, parametrizado em
  `server/src/credito-presumido-2027.mjs` — TAC/MEI: CBS 4,48% e
  IBS 0,054%; produtor rural: grupo 1 (2,32%/0,022%), grupo 2
  (2,59%/0,025%), grupo 3 (4,36%/0,040%), grupo 4 (4,08%/0,038%),
  integrado (1,58%/0,015%) e geral (3,12%/0,029%). Só calcula com o
  enquadramento declarado e para fato gerador de 2027.
- Tabela cClassTrib/CST do Informe Técnico 2025.002 **v1.71**
  (30/10/2026): 173 códigos, 170 vigentes, 18 CST.
- Base NCM × LC 214 **v2026.12.22**: 906 vínculos, 444 prefixos, 72
  exceções, 10.516 NCM vigentes, 2 vínculos em quarentena. Gerada das
  tabelas da Calculadora de Tributos da RFB **1.7.3** (código aberto
  MIT, Portaria Cotec nº 342/2026, sem efeito vinculante) após todas
  as migrações, e da NCM vigente do Siscomex Classif (Resolução Gecex
  nº 948/2026). Manifesto com hash SHA-256 de cada base em
  `server/data/bases/manifesto-bases.json`; geradores em
  `server/scripts/`.
- Correlação LC 116 × NBS: Anexo VIII v1.02.00 (26/10/2026) do Portal
  da NFS-e, CC BY-ND 3.0, gerada localmente (acima). Na versão
  conferida são 997 pares, 209 itens e 731 NBS.

## Como atualizar

Para trocar alíquota, parâmetro ou base sem quebrar a declaração de
limite. Sem hospedagem oficial: publicar é dar push neste repositório;
quem usa faz `git pull` e o próximo `npm start` recompila sozinho.

1. **Confira a fonte primária** (lei, ato ou tabela oficial, com data
   e vigência) antes de mexer. Notícia não vira regra; se a norma só
   muda prazo, documento ou procedimento, atualize a nota de limite,
   não o cálculo.
2. **Mexa no arquivo dono da regra** (tabela em
   [Esquema e fluxo](#esquema-e-fluxo)): alíquota de 2027 em
   `server/src/aliquotas-2027.mjs`; percentual de crédito presumido em
   `server/src/credito-presumido-2027.mjs`; regra de transição,
   Simples, imóveis ou contratos em `server/src/engines.mjs`. Se a
   tela declara o enquadramento ou o limite, ajuste também o
   componente em `client/src/components/` e este README — nota de
   limite existente não se apaga, se atualiza.
3. **Dado versionado se regenera, não se edita à mão.** Bases
   NCM/cClassTrib: `server/scripts/gerar-bases-ncm.py` (uso e fontes
   no cabeçalho do script), que regrava `server/data/bases/*.json` e
   o `manifesto-bases.json` com hash. Base de serviços LC 116 × NBS:
   [docs/base-de-servicos.md](docs/base-de-servicos.md) — ela é local
   e não é commitada. Depois rode `npm run verificar-bases`.
4. **Recalcule um exemplo à mão**, a partir da norma, e deixe a conta
   no teste do módulo (`server/test/aliquotas-2027.test.mjs`,
   `credito-presumido-2027.test.mjs` ou o `*-notas-limite.test.mjs`
   do tema). Número conferido só rodando o próprio motor não vale.
5. **Rode os testes** da raiz: `npm test` e `npm run test:e2e`
   (`npm run test:visual` é opcional e pede Chromium local). Falha de
   presença de nota de limite significa que tela, resultado ou README
   perderam a declaração — corrija a declaração, não o teste.
6. **Confira o diff e publique**: `git diff`, commit descrevendo a
   norma e o que mudou (cálculo, dado ou só nota de limite) e
   `git push` na `main`. Atualize a versão da fonte em
   [Fontes](#fontes-com-versão) quando ela mudar.

## Testes

Casos-ouro fiscais e de base rodam como testes, sem rede:

```bash
npm test              # servidor (motor, bases, API local) + cliente
npm run test:e2e      # quatro portas e calculadoras por HTTP local
npm run test:visual   # opcional: renderiza as telas num Chromium local
npm run verificar-bases
```

O `test:e2e` compila a tela antes se ela ainda não existir. O
`test:visual` precisa de um Chromium instalado (ou `CHROME_BIN`
apontando para ele) e fica fora do `npm test` por isso; sem Chromium,
a cobertura é a do E2E por HTTP.

Os testes da base de serviços usam uma fixture sintética mínima (5
pares escritos à mão), porque a base real não é distribuída; as
contagens da base real são conferidas pelo gerador na sua máquina.

Dependências: o servidor usa só a biblioteca padrão do Node. A tela
usa React 18, lucide-react, Vite 6 e TypeScript, nas versões travadas
em `client/package-lock.json` — não são as mais novas, e atualizar é
trabalho de manutenção, sem prazo.

## Estado do projeto

Mexo nisso por hobby, sem suporte e sem prazo de resposta. Não há
hospedagem oficial nem canal de atendimento. Fork é bem-vindo; quem
precisar de garantia, contrate um profissional.

## Licença e autor

Código sob licença **MIT** (arquivo `LICENSE`). Dados oficiais seguem
as licenças das fontes, com o aviso MIT da Calculadora da RFB
reproduzido integralmente no `NOTICE`.

Samuel Marques Pinheiro da Silva, auditor fiscal de tributos.
Ferramenta educacional gratuita. Postei aqui para quem quiser usar
e conferir. Sem vínculo com órgão público e sem uso de
dado sigiloso: só lei, fonte oficial pública e conta aberta.


## Nota de limite — IN RFB 2.356/2026 (2026-12-26)

A partir de 01/03/2027 entram em vigor as regras de retenção na fonte da **IN RFB 2.356/2026** (DOU 16/12/2026, ed. extra 236-C), com vigência deslocada pela **IN RFB 2.359/2026** (30/12/2026, art. 147). Em janeiro e fevereiro de 2027 seguem as regras anteriores (IN RFB 1.234/2012 e IN SRF 459/2004), inclusive a retenção de PIS/Cofins/CSLL de 4,65% entre pessoas jurídicas — não é cenário opcional. Retenção na fonte é antecipação compensável (art. 131) e **nunca** deve ser somada à carga tributária. Implementação de referência no `motor-tributario-br` (`src/retencao-fonte.mjs`). Órgãos de estados, DF e municípios: IR obrigatório e CSLL de 1% só com convênio ativo. Aqui é só nota de limite, sem cálculo de retenção.
