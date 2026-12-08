# Integração com o Assessor Studio (CEO, agentes e time de IAs): mapa

Situação em 08/12/2026: **não conectado**. O repositório do Assessor Studio não está acessível a esta sessão. O único repositório com "assessor" no nome é o `meu-assessor`, que é o assessor pastoral, e as regras do projeto proíbem lê-lo. Por isso, este mapa parte do que o SVP **já tem pronto do lado dele** e lista o que precisa ser confirmado do lado do Assessor Studio. A homologação atual não depende dessa conexão: sem o hub, o SVP usa as chaves diretas (Claude, Gemini, GPT) pela mesma regra de IA por atividade.

## 1. Ponto único de conexão (já existe no SVP)

| Peça do SVP | Arquivo | Como conversa com o hub |
|---|---|---|
| Cliente MCP (Streamable HTTP, JSON-RPC) | `src/slides-pro/ia.mjs` (`clienteMcp`) | `SVP_IA_MCP_URL` + `SVP_IA_MCP_TOKEN` (só no servidor) |
| Regra de IA por atividade | `src/time/time.mjs` (`REGRAS`) | O hub é o 1º da fila (`ceo`) em refino, roteiro, kit, áudio, imagem e chat |
| Agentes do hub na tela `/time` | `hubAssessor()` | `tools/list` + ferramenta `listar_agentes` (`SVP_IA_MCP_TOOL_AGENTES`) |
| Chat do CEO | `conversarCeo()` | ferramenta de chat (`SVP_IA_MCP_TOOL_CHAT`) devolvendo `{resposta, alteracoes}` |
| Medidor de tokens e teto por geração | `criarMedidor()` | Chamadas ao hub entram estimadas (o hub não devolve o uso); o teto vale igual |

Basta configurar as variáveis no servidor: nenhuma linha de código muda para ligar o hub.

## 2. Capacidades reaproveitáveis (sem duplicar engenharia)

| Capacidade do Assessor Studio (a confirmar) | Onde entra no SVP | Ferramenta MCP proposta | Hoje, sem o hub |
|---|---|---|---|
| CEO orquestrador (escolhe e cruza modelos) | Refino (prompt base), roteiro, textos do kit, refino de peça | `gerar_texto {system, prompt, json, etapa}` | Claude / Gemini / GPT direto, pela regra |
| Transcrição de áudio | Ideia gravada na tela Criar | `transcrever_audio {audio_base64, mime, idioma}` | Gemini / GPT direto |
| Geração de imagem (fundos sem texto, logo ou rosto) | Fundos por IA dos slides | `gerar_imagem {prompt, proporcao}` | Imagen / gpt-image, só com teto |
| Lista dos agentes (os 44) com papel e status | Tela `/time` → Agentes e CEO | `listar_agentes` → `[{nome, papel, status}]` | Mostra os 10 agentes do SVP |
| Chat do CEO com acesso ao time | Gaveta "Falar com o CEO" e `/time#chat` | `chat_ceo {mensagens, contexto}` → `{resposta, alteracoes}` | IAs do projeto, ou intérprete local |
| Agente de revisão/QA com visão | Ciclo de QA do kit (camada 2) | `revisar_imagem {imagem_base64, criterios}` → mesmo JSON de `src/kit/qa.mjs` | Gemini / Claude visão direto (`SVP_QA_IA=1`) |
| Redator/copywriter | Refino humano de peça ("título mais acolhedor") | `gerar_texto` com `etapa: "kit-refino"` | Mesma IA da regra "kit" |

O hub **não substitui** as travas do SVP. Tudo o que volta dele continua passando pelas mesmas validações:
- esquema JSON;
- nenhum número ou data que o cliente não deu;
- trava anticópia;
- título que não seja o tema cru;
- QA de geometria;
- aprovação humana.

## 3. O que precisa vir do lado do Assessor Studio

1. **Endereço e token MCP** do hub, para homologação e produção (separados).
2. **Nomes e argumentos reais** das ferramentas acima, ou os equivalentes que já existem. O SVP ajusta só as variáveis `SVP_IA_MCP_TOOL_*`.
3. **Contrato de `listar_agentes`**, para os 44 agentes aparecerem com papel e status.
4. **Contrato do chat**: se devolve `alteracoes` estruturadas. Se não devolver, o SVP usa a resposta em texto e o intérprete local.
5. **Uso e custo:** se o hub puder devolver tokens e custo por chamada (`_meta.uso`), o medidor do SVP passa a usar números reais em vez de estimativa.
6. **Isolamento:** o hub não deve receber dados de um cliente misturados com os de outro. O SVP envia `origem: "studio-visual-pro"` em toda chamada.

## 4. Ordem sugerida (quando houver acesso)

1. Configurar `SVP_IA_MCP_URL`/`TOKEN` só na homologação.
2. Conferir `/time`: o CEO aparece como conectado e os agentes aparecem listados.
3. Rodar o projeto de teste e comparar qualidade, tempo e custo com as chaves diretas, no mesmo briefing.
4. Só então colocar o hub como primeiro da regra em produção.
