# Regras do Gerador de Slides PRO

Fonte única das regras extraídas da apresentação de referência (projeto interno de 2026), usada só como molde de método.
Estas regras são lidas pelas IAs a cada geração (`src/slides-pro/rules.mjs`) e aplicadas pelo motor (`src/slides-pro/`).
Mudou uma regra aqui → muda em todas as próximas gerações.

## 0. A casa, não os móveis

- **A casa (fixo):** o método, a estrutura em sanduíche, as regras de linguagem, honestidade e privacidade, o sistema de movimento, a qualidade de acabamento e a checagem final.
- **Os móveis (sempre novos):** textos, frases, títulos, ordem dos blocos, tipos de slide escolhidos, ícones, cores, fotos, vídeos, composição das capas e dos cartões. Tudo nasce do conteúdo do cliente.
- **Proibido** reaproveitar frases, nomes, marcas, slogans ou estrutura de conteúdo da apresentação de referência ou de outro cliente. Os exemplos deste arquivo mostram só o *formato*, nunca o texto a usar.
- O motor sorteia a composição (capa centralizada ou à esquerda, lista em linha ou coluna, estilo dos cartões e das etapas, posição da luz) a cada geração; "Gerar outra versão" muda a composição e pede um novo roteiro.
- O motor recusa e pede de novo à IA qualquer roteiro que copie frases da apresentação de referência sem que o cliente as tenha escrito.

## 1. Método (fator humano)

1. **Ideia bruta** — o cliente manda tema, texto, áudio transcrito, conteúdo do ChatGPT dele, imagens, PDF ou vídeos.
2. **Refino (IA 1)** — transforma a ideia em um briefing limpo: público, objetivo, tom, blocos (3 a 5) e chamada final.
3. **Roteiro (IA 2)** — transforma o briefing em slides seguindo as regras abaixo e devolve **JSON validado** (nunca HTML solto).
4. **Fabricação (motor SVP)** — o motor monta o PPTX com o mesmo código e refinamento sempre. A IA decide *o quê*; o motor decide *como*.
5. **Checagem** — validação de esquema, limites de texto, privacidade e honestidade antes de entregar.

Qualquer IA pode fazer as etapas 2 e 3 (Claude, Gemini, ChatGPT) desde que devolva o JSON no esquema. Sem IA configurada, o motor usa o roteirizador local.

## 2. Estrutura da apresentação

- **Uma mensagem por slide.** Se precisa de "e", provavelmente são dois slides.
- **Sanduíche:** abre com capa escura (foto + luz), conteúdo claro, divisórias escuras entre blocos, fecha com CTA escuro.
- Ordem padrão: Capa → Visão → (Divisória → conteúdo)× blocos → Parceria/Próximo passo → CTA.
- 10 a 18 slides para 15–25 minutos. Cerca de 1 a 1,5 min por slide de conteúdo, 10–20 s por divisória.
- Capa pode ter boas-vindas personalizadas (formato: saudação + "<convidado> a/ao <anfitrião>") e logo animada.
- Termine com chamada forte e curta, criada a partir do objetivo do cliente (formato: convite de 2 a 4 palavras + título de 1 a 3 palavras), e a frase de ação aparecendo no clique.

## 3. Linguagem (telão, público não técnico)

- **Olhou, entendeu.** Nada técnico, nada de jargão, nada de tabela, nada de bullet longo.
- Título: até 6 palavras, ritmo de frases curtas (formatos: "Verbo. Verbo. Resultado." ou "Uma coisa. Outra coisa."), sempre com palavras do assunto do cliente.
- Eyebrow (linha pequena acima do título): até 4 palavras, nomeia o assunto.
- Itens (chips, cartões, etapas): 1 a 3 palavras cada, no máximo 6 itens por slide.
- Subtítulo de capa: uma frase de até 8 palavras.
- O que se fala vai nas **notas do apresentador**, não no slide: roteiro com tempo sugerido e falas entre aspas.
- Sem números ou métricas inventadas. Só use números que o cliente forneceu.

## 4. Honestidade

- Protótipo é chamado de protótipo. O que ainda não existe é marcado (ex.: "Em breve", "Em adaptação").
- Exemplos ilustrativos levam a nota "Exemplo ilustrativo."
- Divisão de papéis clara quando houver parceiro (formato: o que nós fazemos × o que o parceiro faz).

## 5. Privacidade

- Vídeos e prints do cliente: sem áudio por padrão; nunca mostrar e-mails, telefones, CPF, conversas de WhatsApp ou tela inicial do celular.
- Ao detectar dados pessoais, desfocar o trecho ou recortar o vídeo — e avisar o cliente do que ficou visível.
- Nunca enviar dados do cliente para serviços externos além das IAs configuradas no SVP.

## 6. Visual

- **Paleta limpa** derivada da cor da marca: `tinta` (texto escuro), `marinho` (cartões escuros), `destaque` (cor da marca), `destaque claro`, `ardósia` (texto secundário), `linha`, `papel` (fundo claro). Uma cor domina; o destaque é pontual.
- Proibido: roxo pesado, cores espelhadas, gradientes berrantes, faixas decorativas, linhas sob títulos, tabelas.
- Fundo claro com **brilho suave** (luz radial da cor de destaque) que se move devagar.
- Capas/divisórias: **foto realista em tela cheia** + véu escuro + **luz central (bloom)** que respira + título enorme surgindo da luz.
- Itens em **pílulas e cartões brancos** com sombra suave e ícone em círculo da cor de destaque.
- Logo do cliente discreta no canto de todos os slides (menos a capa, onde aparece grande e animada).
- Fonte Arial (existe em qualquer PowerPoint). Título 46–54 pt, capa 110–120 pt, itens 18 pt, nunca abaixo de 13 pt.

## 7. Telas de app (iPhone)

- Vídeo/print do app vai dentro de uma **moldura de iPhone** com cantos arredondados, flutuando.
- Qualquer formato de vídeo é aceito: o motor converte para MP4 H.264, sem áudio, até 30 s, enquadrado na tela 9:19,5.
- Vídeo toca sozinho e em loop quando o slide abre.
- Slides seguidos com iPhone alternam o lado (direita/esquerda) e usam **Morph** — o celular desliza entre eles.
- Até 2 **etiquetas flutuantes** ao lado do celular, com 1 palavra cada.

## 8. Movimento (tudo se move, nada pula)

Equivalência web → PowerPoint usada pelo motor:

| Web animada | PPTX nativo |
|---|---|
| Fragmento entra com blur + subida | Entrada Fade + subida suave (1,3 s, desacelerando) |
| Título "emerge" da luz | Fade + zoom 114% → 100% (2,8 s) sobre o bloom |
| Ken Burns na foto | Ênfase Aumentar 110% em 20 s |
| Bloom pulsando | Ênfase Aumentar/Reduzir em loop (auto-reverso) |
| Itens flutuando | Trajetória vertical curta em loop até o fim do slide |
| Seta com ponto correndo | Trajetória horizontal em loop |
| Logo se desenhando | Entrada Roda (1 raio) + ponto aparecendo e pulsando |
| Transição mágica | Morph (Office 2019/365; versões antigas caem para Esmaecer) |
| Vídeo do app | Vídeo incorporado, auto-play, loop |

- Título e eyebrow entram sozinhos ao abrir o slide; cada item entra **a cada clique**.
- Curva de movimento suave (equivalente a `cubic-bezier(0.16, 1, 0.3, 1)`), durações de 1,2 a 2,8 s.
- Transição padrão: Esmaecer lento (1,6 s).
- Limite: desfoque não existe no PowerPoint; é substituído por fade + zoom.

## 9. Tipos de slide do motor

| Tipo | Uso |
|---|---|
| `capa` | Abertura com foto, logo animada, boas-vindas, título, subtítulo |
| `divisoria` | Início de bloco ("Bloco 02 · Governança") com foto e frase |
| `iphone` | Mensagem + até 6 chips + vídeo/print do app na moldura |
| `chips` | Mensagem + até 6 pílulas em grade (sem celular) |
| `cartoes` | 2 a 4 cartões (perfis, mercados, pilares) com ícone, nome e etiqueta |
| `fluxo` | 3 etapas com setas animadas + frase final |
| `duo` | Dois lados (Nós × Parceiro, Antes × Depois) com 3 palavras cada |
| `destaque` | Uma frase grande central (citação, versículo, promessa) |
| `cta` | Fechamento com foto, chamada e frase no clique |

A variação entre gerações vem da escolha dos tipos, da composição sorteada, dos lados do celular, das fotos, dos ícones e da paleta — o padrão de qualidade não muda.

## 10. Checagem antes de entregar

- JSON do roteiro válido no esquema (`src/slides-pro/schema.mjs`), textos dentro dos limites.
- Nenhum slide só de texto: todo slide tem foto, celular, ícone ou forma.
- Arquivo PPTX abre, vídeos incorporados, notas presentes.
- Avisar o cliente: animações completas só no modo Apresentação (F5); Morph exige Office 2019/365.
