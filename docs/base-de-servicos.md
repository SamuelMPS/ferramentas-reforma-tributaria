# Base de serviços (LC 116 × NBS): como gerar na sua máquina

A consulta "Qual é o código do meu serviço na Reforma?" e o seletor de
espécie da calculadora de Tributos usam a correlação entre itens da
LC 116/2003 e códigos NBS, com cIndOp, CST e cClassTrib.

Essa correlação é o **Anexo VIII — Tabela de Correlação** da
documentação técnica RTC do Portal da NFS-e, material preliminar e
não vinculante, licenciado sob **CC BY-ND 3.0** (Atribuição-
SemDerivações). A cláusula SemDerivações permite copiar a obra fiel
com atribuição, mas não distribuir material modificado — e o JSON que
a ferramenta consome é uma transformação da planilha (expansão das
mesclagens, agrupamento por par item × NBS e joins). Por isso esse
arquivo **não vem neste repositório**: você baixa a planilha oficial e
gera a base na sua máquina, com o gerador incluído. Sem a base gerada,
a porta de reclassificação responde avisando que a base não foi
gerada, sem sugerir código; as outras consultas e
calculadoras funcionam normalmente.

## Passo a passo

Pré-requisitos: Python 3 com `openpyxl`
(`python3 -m pip install openpyxl`).

1. Baixe a planilha oficial do Anexo VIII (versão conferida nesta
   entrega: **v1.02.00, de 26/10/2026**, SHA-256
   `12cc80bc92687856b47e961b98cdbaa3f8cae568c099b3ef71994e73482ac7d0`):
   <https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/rtc/anexo_viii-tabela-correlacao-v01-02-00-20261026.xlsx/@@download/file>
   Guarde o arquivo fora do repositório (ou numa pasta ignorada pelo
   Git, como `fontes/`). Se o link direto sair do ar, procure
   "Anexo VIII" na biblioteca da documentação técnica RTC do Portal
   da NFS-e.

2. (Opcional) Baixe também o **Anexo B** (Lista de Serviço Nacional e
   NBS 2.0, v1.01), para preencher o cTribNac de cada espécie:
   <https://www.gov.br/nfse/pt-br/biblioteca/documentacao-tecnica/documentacao-atual/anexo-b-nbs2-lista-servico-nacional-snnfse-v1.01-20260122.xlsx/@@download/file>
   Sem ele, esse campo fica vazio — nunca estimado.

3. Gere a base da raiz do repositório (a saída padrão já é o caminho
   que a ferramenta lê, `server/data/correlacao_lc116_nbs.json`):

   ```bash
   python3 server/scripts/gerar-base-servicos.py \
     --anexo-viii /caminho/anexo_viii-tabela-correlacao-v01-02-00-20261026.xlsx
   # com o Anexo B (opcional), acrescente:
   #   --anexo-b /caminho/anexo-b-nbs2-lista-servico-nacional-snnfse-v1.01-20260122.xlsx
   ```

   Arquivo errado, caminho inexistente ou planilha de outra versão
   geram erro ou aviso claro do gerador, sem escrever base pela metade
   como se estivesse certa: confira as contagens impressas no fim.

   Redução e fundamento de cada cClassTrib vêm, por padrão, da tabela
   do Informe Técnico 2025.002 v1.71 já distribuída neste repositório
   (`server/data/bases/`). Nessa via, a aceitação na NFS-e fica
   desconhecida, exceto a quarentena conhecida dessa versão (011001 e
   011005). Se quiser a aceitação completa, passe `--cclasstrib`
   (snapshot JSON da consulta oficial do Portal DF-e SVRS) ou
   `--svrs-html` (HTML dessa consulta). Percentual nunca é estimado:
   sem correspondência na tabela, redução sai vazia.
   Rode `python3 server/scripts/gerar-base-servicos.py --help` para ver tudo.

4. Reinicie a ferramenta (`npm start` na raiz). A porta de
   reclassificação e o seletor de espécie passam a responder com a
   base gerada, exibindo a versão da fonte em cada resultado.

## Conferência

Na v1.02.00, o gerador deve encontrar **997 pares item × NBS, 209
itens, 731 NBS distintas, 32 cClassTrib e 24 cIndOp**. Se a contagem
divergir, o manifesto dentro do JSON gerado registra o alerta —
divergência pode ser versão nova da planilha ou arquivo errado;
confira antes de confiar no resultado. O arquivo gerado está no
`.gitignore`: ele é seu, local, e não deve ser commitado nem
redistribuído como derivado do Anexo VIII.

## Natureza da fonte

O próprio Portal da NFS-e avisa que o Anexo VIII é trabalho inicial,
em desenvolvimento, sem regras de negócio baseadas nele nos ambientes
do Piloto RTC e de Produção. Trate o resultado como orientação para
conferir no emissor e na legislação, não como classificação oficial.
Códigos cClassTrib sugeridos pela correlação mas não aceitos na NFS-e
na tabela do Informe Técnico aparecem marcados em quarentena e não
geram redução no cálculo.
