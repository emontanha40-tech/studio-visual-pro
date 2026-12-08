# Modelo base 1 — a engenharia que criou o Slide PRO

Este documento guarda **como** a apresentação de referência (projeto interno de 2026, arquivo HTML de 16 slides) foi construída. Ele é a regra-mãe do motor: o SVP repete esse **processo** e essa **qualidade** para qualquer cliente. O conteúdo da referência nunca é reaproveitado ("a casa, não os móveis", `REGRAS-SLIDES-PRO.md` §0).

## 1. O processo (3 camadas)

```
Ideia bruta do cliente          Engenharia de prompt (IA 1)          Direção de apresentação (IA 2) + motor
áudio + vídeos + prints   ──►   PROMPT BASE no formato abaixo   ──►   roteiro JSON + cenas ──► PowerPoint + web animada
(texto, PDF, fotos)             (no original: Gemini)                 (no original: Claude)
```

| Camada | No original | No SVP (código) |
|---|---|---|
| Entrada | Áudio explicando o pedido + gravações de tela do app | Formulário: texto, arquivos, áudio gravado/enviado (`public/slides-pro.*`), transcrição (`ia.mjs`) |
| IA 1 — engenharia de prompt | Gemini transformou o pedido no prompt base | `PROMPT_REFINO` + `validarPromptBase` (`planner.mjs`); sem IA, `promptBaseLocal` monta o mesmo formato |
| IA 2 — diretor | Claude leu o prompt e criou o deck slide a slide | Etapa `roteiro` do `planner.mjs` (regras + habilidades + esquema JSON) |
| Motor | Deck HTML 1920×1080 com motion por clique | `layout.mjs` → `pptx.mjs`/`timing.mjs` e `web.mjs` |

O prompt base gerado em cada apresentação é entregue ao cliente (`prompt-base.txt` e na tela) para conferência e reaproveitamento em qualquer IA.

## 2. O formato do prompt base (regra)

1. **Persona:** "Atue como <especialista certo para o tema>."
2. **Fonte:** "Com base <no material do cliente>, desenvolva um roteiro executivo completo para uma apresentação de alto impacto."
3. **Objetivo e público:** "O objetivo é <provar/provocar> para <público>."
4. **Blocos:** "Estruture a apresentação em <N> blocos estratégicos, detalhando slide a slide:" + um parágrafo por bloco (`Bloco n: <Nome>. <o que mostrar, pontos concretos, mídia>`).
5. **Fechamento:** "Finalize com um call to action forte, convidando <público> a <ação>."
6. **Extensão SVP:** `DIREÇÃO DE ARTE:` clima, cenas e ritmo.

O motor recusa prompt base sem persona, sem `Bloco 1` ou sem `Finalize` e pede de novo (ou passa para a próxima IA).

### Exemplo real (só formato — não copiar o conteúdo)

> Atue como um especialista em arquitetura de UX e Design de Apresentações. Com base na análise detalhada do fluxo do aplicativo e das dinâmicas de acesso observadas, desenvolva um roteiro executivo completo para uma apresentação de alto impacto.
> O objetivo é demonstrar a solidez, escalabilidade e autonomia deste ecossistema digital para parceiros de tecnologia e novos mercados.
> Estruture a apresentação em quatro blocos estratégicos, detalhando slide a slide:
> Bloco 1: Visão da Plataforma. Apresente o ecossistema como uma comunidade centralizada, modular e flexível. Descreva que a plataforma elimina silos operacionais, unificando gestão, comunicação e mobilidade em uma interface fluida.
> Bloco 2: Arquitetura Modular e Governança. Destaque a autonomia do gestor através do módulo RCA (Regularização e Controle de Acessos). Explique como o controle granular de permissões garante segurança, permitindo que cada nível de usuário visualize apenas dados relevantes e reduza a dependência de suporte externo.
> Bloco 3: Flexibilidade Operacional e Dados Públicos. Demonstre a eficiência comercial do modelo. A plataforma opera com dados públicos (login por e-mail sem atrito de senha), permitindo captação rápida e escalabilidade para múltiplos mercados (times de vendas, empresas, denominações religiosas).
> Bloco 4: Experiência do Desenvolvedor e Edição em Tempo Real. Destaque a personalização contínua e sem código ("como um stories do Instagram"). Mostre o painel do desenvolvedor, onde é possível editar blocos, imagens e cards, e aprovar a implantação instantaneamente em todos os ambientes.
> Finalize com um call to action forte, convidando o parceiro a integrar esse ecossistema escalável.

Este exemplo **não** é enviado às IAs (evita cópia); elas recebem só o formato (`PROMPT_REFINO`).

## 3. Receita técnica extraída do arquivo de referência

Levantada do próprio HTML (marcação, `deck-motion` e notas). É a "casa" que o motor reproduz:

**Estrutura (16 slides, 4 blocos):** capa → 3 slides do bloco 1 → divisória → 2 → divisória → 2 → divisória → 3 → parceria (dois lados) → fechamento. Cada bloco abre com divisória escura de 10 s de fala ("Bloco 02 · Governança" + frase curta).

**Sanduíche de cor:** capas, divisórias e fechamento escuros (`#0f1b33`) com foto em tela cheia, véu degradê de 62% → 82% e luz radial central (900 px, opacidade 0,55). Conteúdo em fundo claro (`#f6f8fb`).

**Tipografia:** título em Space Grotesk, texto em Inter. Escala 220 px (capa) · 96 px (títulos) · 44 / 32 / 28 / 24 px. No PowerPoint o motor usa Arial (existe em qualquer Office) com a mesma escala relativa.

**Componentes:** pílulas com raio total (256 px) e ícone em círculo; cartões com raio 36 px; sombras suaves (`0 18px 40px rgba(15,27,51,.08)`); moldura de celular com sombra dupla; logo do cliente discreta no canto.

**Movimento:**
- Cada item entra **a cada clique**: opacidade 0 → 1, subida de 30 px e desfoque 14 px → 0 em 1,6 s, curva `cubic-bezier(0.16, 1, 0.3, 1)` (web: `svr` em `web.mjs`; PowerPoint: esmaecer + subida).
- Título e capa sem clique (entram sozinhos).
- Transições: esmaecer (320 ms) na maioria; **transição mágica** (Morph) entre slides seguidos com o celular; empurrar disponível.
- 6 gravações de tela tocando dentro do celular, sem som, em loop.

**Fala:** notas por slide com tempo no início ("(1 min)", "(10 s)") e texto em primeira pessoa, entre aspas, explicando o que aparece na tela. Total ≈ 15 min.

**Honestidade:** dados de exemplo marcados como "Exemplo ilustrativo."; nada de números inventados.

## 4. O que é fixo e o que muda

- **Fixo (casa):** processo em 3 camadas, formato do prompt base, sanduíche de cor, escala tipográfica, sistema de movimento, notas com tempo, honestidade.
- **Muda sempre (móveis):** persona, blocos, textos, mídias, cenas, transições escolhidas, preset, cores da marca, composição sorteada.
- O mesmo prompt base alimenta o **Kit de Comunicação** (`docs/KIT-SLIDES-PRO.md`): feed, story, WhatsApp, telão, impressos e ambientação saem da mesma mensagem e da mesma identidade.

## 5. Sobre as ferramentas usadas no original

O arquivo de referência é um deck HTML exportado de um editor de apresentações do Claude (palco 1920×1080, runtime de movimento por clique, notas por slide e vídeos embutidos). O histórico da sessão que o criou não está disponível aqui: as ferramentas listadas acima foram deduzidas do próprio arquivo.
