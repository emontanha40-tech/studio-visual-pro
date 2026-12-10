# Arquitetura real do SVP (conferida no código em 2026-12-10)

Este quadro mostra o que está ligado de fato, não o desenho ideal. Legenda: **Ligado** = existe no código e já rodou; **Parcial** = existe, mas falta algo; **Não ligado** = não existe no repositório.

```
STUDIO VISUAL PRO  (motor próprio)
        │
        ▼
CAMADA DE INTELIGÊNCIA  (src/slides-pro/ia.mjs, sempre com tetos de custo)
  Claude ........ Ligado   (claude-sonnet-5-5; gerações reais feitas)
  Gemini ........ Ligado   (texto, áudio e imagem; gerações reais feitas)
  GPT ........... Parcial  (cliente pronto; sem chave da OpenAI registrada)
  Antigravity ... Não ligado (ferramenta de desenvolvimento, não IA chamada por API)
        │
        ▼
ORQUESTRAÇÃO  (src/time/time.mjs + hub do Assessor Studio por MCP)
  Cadastro e regras de uso por atividade ...... Ligado
  Hub MCP: 40 agentes listados (somente leitura, só no teste 4198) .. Parcial
  Execução por agentes / CEO do Studio pelo SVP ... Não ligado (de propósito: texto de cliente não pode comandar o servidor)
  "44 agentes": número sem origem no código; o hub devolve 40.
        │
        ▼
CAMADA DE EXECUÇÃO VISUAL  (só em blocos/web/, isolada do resto)
  shadcn/ui (MCP) ......... Ligado
  Aceternity UI ........... Ligado (registro; nenhum componente puxado)
  Magic UI ................ Ligado (registro; nenhum componente puxado)
  Motion .................. Ligado (pacote instalado no bloco)
  GSAP .................... Ligado (pacote no bloco; 2026-12-10)
  React Bits .............. Ligado (registro @reactbits; 2026-12-10)
  21st.dev ................ Não ligado (o MCP deles exige chave de API do dono)
  Remotion ................ Não ligado (decisão do dono: licença paga em empresa; vídeos hoje: Chromium + FFmpeg, src/kit/motion.mjs; licença paga em empresa)
        │
        ▼
CONTROLE DE QUALIDADE
  Fiscal do kit (bloqueia reprovado) e QA geométrico ........ Ligado
  QA por IA ................................................ Parcial (desligado no uso diário: lento e caro)
  Fiscal do bloco web (build, 390 px, contraste, console) .. Parcial (descrito em blocos/web/CLAUDE.md, sem automação)
  Identidade visual e custos automáticos no bloco web ....... Não ligado
        │
        ▼
ENTREGA
  Artes, kits, slides (PPTX e web), sermonário ... Ligado
  Sites e landing pages ........................... Parcial (bloco existe; sem molde, sem instalação testada, fora do menu)
  Apps ............................................ Não ligado
```

## Pendências para fechar o desenho
- Decidir sobre GPT (chave), GSAP, 21st.dev, React Bits e Remotion (custo e licença).
- ~~Fixar a versão do `shadcn`~~ feito: 4.24.1.
- 21st.dev: o dono cria a chave e a guarda pelo mecanismo próprio (nunca no repositório); depois ligo o MCP no bloco.
- Ligar o bloco web ao menu e ao Cérebro, se for o caminho desejado.
