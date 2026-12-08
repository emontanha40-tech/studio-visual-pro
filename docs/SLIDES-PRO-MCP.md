# Gerador de Slides PRO — arquitetura e MCP

## Fluxo

```
Aba 09 (/slides-pro)  ─┐
                       ├─► src/slides-pro/index.mjs ─► planner (IA 1 refino → IA 2 roteiro JSON) ─► pptx.mjs + timing.mjs ─► .pptx
MCP svp-slides-pro  ───┘          │                         (Claude · Gemini · ChatGPT · local)
                                  └─► media.mjs (FFmpeg: vídeo/imagem/PDF/texto → formatos do PowerPoint)
```

- **Regras:** `docs/REGRAS-SLIDES-PRO.md` (lidas pela IA a cada geração).
- **IA decide o quê, motor decide como:** a IA só devolve o roteiro em JSON (`src/slides-pro/schema.mjs`); o visual e as animações são sempre do motor.
- **Provedores** (chaves só no `.env` do servidor): `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `OPENAI_API_KEY`. Qualquer um basta. Ordem padrão: refino Gemini → Claude → OpenAI; roteiro Claude → OpenAI → Gemini. Ajuste com `SLIDES_PRO_REFINO` / `SLIDES_PRO_ROTEIRO` (ex.: `openai,anthropic`). Modelos: `SLIDES_PRO_ANTHROPIC_MODEL`, `SLIDES_PRO_GEMINI_MODEL`, `SLIDES_PRO_OPENAI_MODEL`. Sem chave: roteirizador local.
- **Custo:** cada clique em "Gerar" faz até 2 chamadas por etapa (refino + roteiro, com 1 nova tentativa se o JSON vier inválido). Timeout `SLIDES_PRO_TIMEOUT_MS` (padrão 120 s). Um lote por vez no servidor.
- **Arquivos gerados:** `output/slides-pro/<id>/` (fora do Git). Anexos em `output/slides-pro/uploads/`.

## API

| Rota | Uso |
|---|---|
| `GET /api/slides-pro/status` | IAs ativas (sem expor chaves) |
| `POST /api/slides-pro/anexos?nome=...&papel=logo` | Corpo = arquivo bruto (até 300 MB) |
| `POST /api/slides-pro/gerar` | JSON do briefing (`tema`, `conteudo`, `publico`, `marca`, `boasVindas`, `cor`, `duracaoMin`, `anexos[]`, `logo`, `semente`) |
| `GET /api/slides-pro/arquivo/<id>/<arquivo>.pptx` | Download |

## MCP (qualquer IA usa o motor do SVP)

Servidor stdio: `node scripts/mcp-slides-pro.mjs` (ou `npm run mcp:slides`). Ferramentas:

- `regras_slides_pro` — devolve as regras e o esquema do roteiro.
- `gerar_slides_pro` — gera o PPTX. Se a IA chamadora mandar `roteiro`, o SVP não gasta chave própria; sem `roteiro`, o SVP refina com as IAs do servidor.

Arquivos locais só são aceitos dentro das pastas listadas em `SLIDES_PRO_MCP_PASTAS` (separadas por vírgula).

### Claude Code / Claude Desktop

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

Claude Code: `claude mcp add svp-slides-pro -e SLIDES_PRO_MCP_PASTAS=/CAMINHO/briefings -- node /CAMINHO/studio-visual-pro/scripts/mcp-slides-pro.mjs`

### Gemini CLI (`~/.gemini/settings.json`) e OpenCode/Codex

Mesmo bloco `mcpServers` acima (Gemini CLI) ou a seção `mcp` equivalente da ferramenta, apontando para o mesmo comando.

## Limites conhecidos (v0.1)

- Desfoque cinematográfico da web não existe no PowerPoint: substituído por fade + zoom (ver regras §8).
- Morph exige PowerPoint 2019/365; versões antigas usam Esmaecer. Vídeos só tocam no modo Apresentação (F5).
- Fotos de capa: as do cliente; sem elas, o acervo local `assets/photos/` (ou Pexels com `PEXELS_API_KEY`). Geração de fotos por IA (fal.ai) ainda não ligada.
- Desfoque automático de dados pessoais em vídeos ainda não existe: a tela avisa o cliente para conferir.
- Versão web animada (HTML) do mesmo roteiro: próxima fatia.
- Upload lido inteiro na memória (até 300 MB): adequado ao laboratório, revisar antes de abrir para muitos clientes.
- Sem homologação humana ainda: abrir o PPTX gerado no PowerPoint real e conferir animações.
