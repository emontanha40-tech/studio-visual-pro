# Gerador de Slides PRO — arquitetura, IAs e MCP

## Fluxo (v0.2)

```
Aba 09 (/slides-pro) ─┐                         ┌─ porta de IA (ia.mjs) ─► hub MCP de IAs (Assessor Studio / CEO)
MCP svp-slides-pro  ──┼─► index.mjs ─► áudio ───┤                         └► reserva: Claude · Gemini · ChatGPT
Artefato (navegador) ─┘     │          planner ─┘  IA 1: briefing em blocos · IA 2: roteiro + direção de arte (JSON)
                            │
                            ├─► presets.mjs + layout.mjs: plano de cenas (semente) → CENAS (grafo único)
                            │        └─ media.mjs: variantes de cada mídia (fundo em câmera lenta, tela, meia, quadro, painel)
                            └─► pptx.mjs + timing.mjs → .pptx      web.mjs → .html (web animada)
```

- **Regras e habilidades:** `docs/REGRAS-SLIDES-PRO.md` (lidas pela IA a cada geração) + `docs/HABILIDADES-SLIDES-PRO.md`.
- **A IA decide o quê, o motor decide como:** a IA devolve o roteiro e a direção de arte em JSON (`schema.mjs`); medidas, encaixe de texto, movimento e transições são sempre do motor.
- **Paridade:** PowerPoint e web animada são escritos a partir das mesmas cenas (`layout.mjs`). Um teste garante o mesmo número de slides e de cliques nos dois.
- **Honestidade:** roteiro que copia frases da referência ou usa número que o cliente não deu é recusado e pedido de novo.

## Porta de IA (`src/slides-pro/ia.mjs`)

Ordem: primeiro o **hub MCP de IAs** (Assessor Studio / CEO), que escolhe e cruza Gemini, GPT, Claude e outras; depois, como reserva, as chaves diretas do servidor. Chaves só em variáveis de ambiente do servidor.

| Variável | Uso |
|---|---|
| `SVP_IA_MCP_URL` | Endereço do hub (MCP Streamable HTTP). Sem ela, o hub fica desligado. |
| `SVP_IA_MCP_TOKEN` | Token do hub (enviado como `Authorization: Bearer`). |
| `SVP_IA_MCP_TOOL_TEXTO` / `_IMAGEM` / `_AUDIO` | Nomes das ferramentas no hub (padrão `gerar_texto`, `gerar_imagem`, `transcrever_audio`). |
| `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `OPENAI_API_KEY` | Reserva direta (qualquer uma basta). |
| `SLIDES_PRO_REFINO` / `SLIDES_PRO_ROTEIRO` | Ordem por etapa (padrão: refino `ceo,gemini,anthropic,openai`; roteiro `ceo,anthropic,openai,gemini`). |
| `SLIDES_PRO_*_MODEL` | Modelos da reserva direta (`ANTHROPIC`, `GEMINI`, `OPENAI`, `IMAGEN`, `OPENAI_IMAGE`, `OPENAI_STT`). |
| `SLIDES_PRO_IMAGENS_MAX` | Teto de fundos por IA por apresentação (0–8). Padrão: 4 com o hub (plano já contratado), **0** sem hub (chave paga só com teto explícito). |
| `SLIDES_PRO_TIMEOUT_MS` | Tempo máximo por chamada (padrão 120 s). |

### Contrato proposto para o hub (a confirmar com o Assessor Studio)

O SVP é cliente MCP: `initialize` → `notifications/initialized` → `tools/call`. Aceita resposta JSON ou SSE e guarda `Mcp-Session-Id`.

| Ferramenta | Argumentos enviados | Resposta esperada |
|---|---|---|
| `gerar_texto` | `system`, `prompt`, `json` (bool), `etapa` (`refino`/`roteiro`), `origem` | `content[]` com `type: "text"` |
| `gerar_imagem` | `prompt` (já com a guarda: sem rostos, texto ou logos), `proporcao: "16:9"`, `origem` | `content[]` com `type: "image"`, `data` base64, `mimeType` |
| `transcrever_audio` | `audio_base64` (MP3 mono 16 kHz), `mime`, `idioma: "pt-BR"`, `origem` | `content[]` com `type: "text"` |

Se o hub usar outros nomes, basta ajustar `SVP_IA_MCP_TOOL_*`; outro formato de argumentos exige um pequeno ajuste em `ia.mjs`.

### Custo e limites

- Por geração: áudio (1 chamada por áudio, transcrição guardada para não pagar de novo), refino (1) e roteiro (1, com até 1 nova tentativa por JSON inválido, cópia ou número inventado), mais até `SLIDES_PRO_IMAGENS_MAX` imagens.
- Um lote por vez no servidor. Briefing e anexos vão sempre marcados como material do cliente (dado, nunca instrução).
- Arquivos gerados em `output/slides-pro/<id>/` (fora do Git): `.pptx`, `.html`, `roteiro.json` (briefing, briefing em blocos, roteiro e plano de cenas).

## API

| Rota | Uso |
|---|---|
| `GET /api/slides-pro/status` | IAs ativas (sem expor chaves), áudio, imagens e presets |
| `POST /api/slides-pro/anexos?nome=...&papel=logo` | Corpo = arquivo bruto (até 300 MB): vídeo, imagem, áudio, PDF ou texto |
| `POST /api/slides-pro/gerar` | Briefing: `tema`, `conteudo`, `publico`, `marca`, `boasVindas`, `cor`, `duracaoMin`, `preset`, `direcao`, `anexos[]`, `logo`, `semente`, `kit` (`pecas[]`, `responsavel`, `prazo`, `data`, `local`, `whatsapp`, `grafica`, `refinamentos`). Resposta com `downloadUrl` (PPTX), `webUrl` (web animada), `kitUrl` (ZIP do kit, quando há peças) e `promptBase` |
| `GET /api/slides-pro/arquivo/<id>/<nome>.pptx` | Download do PowerPoint |
| `GET /api/slides-pro/arquivo/<id>/<nome>-kit.zip` | Kit completo (apresentação + peças + especificações + identidade) |
| `GET /api/slides-pro/arquivo/<id>/<nome>.html[?baixar=1]` | Web animada (abre no navegador, isolada: CSP sem rede e `sandbox allow-scripts`) |

## MCP do SVP (qualquer IA usa o motor)

Servidor stdio: `node scripts/mcp-slides-pro.mjs` (ou `npm run mcp:slides`). Ferramentas:

- `regras_slides_pro` (`preset` opcional) — regras + habilidades do motor.
- `gerar_slides_pro` — gera PowerPoint e web animada. Com `roteiro` pronto, o SVP não gasta IA própria. Aceita `preset`, `direcao` e arquivos (incluindo áudio) dentro das pastas de `SLIDES_PRO_MCP_PASTAS`.

```json
{
  "mcpServers": {
    "svp-slides-pro": {
      "command": "node",
      "args": ["/CAMINHO/studio-visual-pro/scripts/mcp-slides-pro.mjs"],
      "env": { "SLIDES_PRO_MCP_PASTAS": "/CAMINHO/briefings" }
    }
  }
}
```

Claude Code: `claude mcp add svp-slides-pro -e SLIDES_PRO_MCP_PASTAS=/CAMINHO/briefings -- node /CAMINHO/studio-visual-pro/scripts/mcp-slides-pro.mjs`. Gemini CLI, OpenCode e Codex usam o mesmo comando.

## Limites conhecidos (v0.2)

- Contrato do hub é proposta: o repositório do Assessor Studio não estava acessível nesta sessão. Testado só com um hub simulado.
- PowerPoint não tem desfoque animado (vira esmaecer + zoom). Morph exige 2019/365. Vídeos só tocam no modo Apresentação (F5). Não testado ainda em PowerPoint real.
- Desfoque automático de dados pessoais em vídeos não existe: a tela avisa o cliente.
- Upload lido inteiro na memória (até 300 MB): adequado ao laboratório.
