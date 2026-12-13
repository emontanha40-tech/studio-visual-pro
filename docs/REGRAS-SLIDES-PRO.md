# Regras do Gerador de Slides PRO

Fonte única das regras extraídas da apresentação de referência (projeto interno de 2026), usada só como molde de método.
Estas regras são lidas pelas IAs a cada geração (`src/slides-pro/planner.mjs`) e aplicadas pelo motor (`src/slides-pro/`).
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

O formato do briefing da etapa 2 é o **modelo base 1** (`docs/MODELO-BASE-1-SLIDES-PRO.md`): persona, objetivo, blocos detalhados slide a slide e chamada final. O mesmo prompt base alimenta o **Kit de Comunicação** (`docs/KIT-SLIDES-PRO.md`).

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
- **Cada slide é uma cena**, nunca um fundo parado. Repertório de cenas (o diretor de arte escolhe por slide; o preset só dá o ponto de partida):
  - escuras: `luz` (luz central que respira), `foto` (foto em tela cheia com câmera lenta), `video` (vídeo do cliente em tela cheia, câmera lenta, sem som), `aurora` (manchas de luz deslizando), `bokeh` (luzes de palco desfocadas flutuando), `raios` (refletores diagonais balançando);
  - claras: `papel` (fundo claro com brilho suave), `nevoa` (névoa colorida em movimento).
- Capas, divisórias e fechamento são sempre cenas escuras; o conteúdo alterna claro e escuro conforme o preset.
- Itens em **pílulas e cartões** com sombra suave e ícone em círculo da cor de destaque.
- **Logo institucional** do cliente (igreja, associação ou projeto): exatamente como enviada, discreta no canto. Nunca gerada, redesenhada ou recolorida pela IA.
- Fonte Arial (existe em qualquer PowerPoint). O motor **mede cada texto** e reduz o corpo até caber na caixa: nenhuma letra se sobrepõe. Títulos curtos rendem corpos maiores; nunca abaixo de 13 pt.
- Fundos por IA (`imagemIa`): só cenário, luz e clima; **sem rostos identificáveis, sem texto, sem logos, sem datas, sem QR Codes**. Só são gerados com orçamento ligado no servidor.

## 7. Mídias do cliente (vídeos, prints, fotos)

O iPhone é **uma** habilidade entre várias. O diretor de arte decide onde cada mídia entra:

| Mídia | Onde pode entrar |
|---|---|
| Gravação de tela de app (vertical) | `iphone` (moldura de celular flutuando) |
| Vídeo de pessoas, culto, cenário (qualquer orientação) | `painel` (janela grande com cantos arredondados), `split` (meia tela), fundo de cena `video` em câmera lenta |
| Foto | fundo de cena `foto` com câmera lenta (Ken Burns), `split`, `painel`, `mosaico` |
| Prints | `iphone` (verticais), `painel`, `mosaico` |

- Qualquer formato de vídeo é aceito: o motor converte para MP4 H.264, sem áudio, até 30 s, recortado para o lugar onde entra. Vídeo de fundo vai em **câmera lenta (0,5×)**.
- Vídeo toca sozinho e em loop quando o slide abre.
- Slides seguidos com iPhone usam **Morph** — o celular desliza entre eles e troca de lado.
- Cada mídia entra no máximo uma vez como conteúdo. Sem mídia, use cenas e tipos sem mídia (nunca invente uma).

### 7.1 Regra permanente: pessoa sempre recortada (sem fundo)

Toda peça com foto de pessoa (pastor, casal, palestrante, cliente) usa **só a pessoa, recortada, sem o fundo original**. Vale para arte de feed, story, WhatsApp, slide e telão.

- **Ferramenta preferida: removedor de fundo do Canva** (canva.com/pt_br/recursos/remover-fundo, que assumiu o remove.bg em 01/12/2026), usado pelo cliente **na foto original do celular** e baixado em PNG transparente no tamanho original. Entrada no motor: `python3 scripts/recortar-pessoa.py foto-original.jpg saida.png --canva recorte-canva.png`. O motor apara a margem, roda o fiscal e compara com o recorte de estúdio: onde o Canva deixou pixel claro que o estúdio diz ser fundo, marca para conferir. No teste real de 11/12/2026, isso achou um resto do logo atrás da orelha. Não apaga nada sozinho, porque o brilho do cabelo também pode parecer fundo; a correção é feita só na área marcada, com transição suave. O conector do Canva nesta sessão devolveu miniatura (112 px) e, depois da exportação, um recorte ampliado: não usar em peça final.
- **Sem recorte do Canva: recorte de estúdio** (local e gratuito): `python3 scripts/recortar-pessoa.py foto.jpg saida.png`. São 3 passos automáticos: (1) `birefnet-general` na foto inteira para a silhueta do corpo; (2) `birefnet-general` de novo **só na região das cabeças, em resolução nativa** (o modelo trabalha em 1024 px; na foto inteira a borda do cabelo sai grossa e puxa o fundo, como o logo do telão); (3) emenda suave das duas máscaras e limpeza de cor da borda (`estimate_foreground_ml`). Cada modelo roda em processo separado para não estourar a memória.
- **Proibido recortar o contorno da cabeça, do cabelo ou do corpo à mão.** Se sobrar fundo, trocar de ferramenta em vez de apagar com polígono: o polígono corta cabelo e cabeça (erro real de 11/12/2026). Usar a foto original em resolução nativa; não usar recorte ampliado (o do Canva veio ampliado, mais mole, e com um resto de logo na têmpora, e foi reprovado pelo cliente).
- Conferir o recorte sobre fundo magenta: não pode sobrar logo, telão, parede, cadeira ou halo branco entre cabeças, braços e pernas. Sobrou? Limpar a área à mão antes de usar.
- A pessoa entra sobre a composição: forma geométrica atrás (meio disco, arco ou bloco com canto arredondado), anel fino passando por trás, sombra suave no chão e faixa de nome cortando a base do corpo (modelo ANP "Integrados na missão").
- A cabeça pode passar do topo da forma; o rosto nunca fica coberto por texto, selo ou forma.
- Nunca gerar, trocar ou "melhorar" o rosto por IA. O recorte só remove o fundo.
- Sem foto recortável (pessoa cortada, foto pequena ou desfocada), avisar o cliente e pedir outra foto, em vez de usar a foto com fundo.

### 7.2 Regra permanente: fiscal de qualidade no recorte e na arte pronta

O fiscal roda **sempre**, sem pedido, em duas etapas. Achado BLOCKER impede a entrega; WARNING é mostrado para conferência. Depois do fiscal, a revisão humana continua obrigatória.

**1. Recorte** (`scripts/recortar-pessoa.py`, roda junto com o recorte ou com `--so-qa`):
- pedaço solto fora do corpo;
- resto de fundo grudado na pessoa (logo, telão, parede): um segundo modelo de silhueta humana confere o recorte; o que ele não reconhece como pessoa é marcado em vermelho. Só bloqueia se a área encosta no fundo transparente; objeto segurado dentro do corpo (Bíblia, microfone) vira aviso;
- halo claro na borda; pessoa encostando no topo ou nas laterais (cabeça ou braço cortados); resolução baixa; foto sem transparência.
- Gera `.qa.json`, prévia em magenta e `.achados.jpg` com as áreas marcadas.

**2. Arte pronta** (`src/kit/qaArte.mjs`: `coletarArte` no Chromium + `avaliarArte`), no estado final da animação:
- imagem que não carregou; fonte que não carregou ou foi substituída;
- texto cortado pela caixa, fora da arte ou fora da área segura do formato (story: 250 px no topo e 340 px na base);
- texto encostando em outro texto, medido pelo desenho real das letras;
- texto sobre o rosto da pessoa (BLOCKER), sobre o corpo (aviso) ou escondido atrás dela (aviso acima de 10%, BLOCKER acima de 35%), usando o mapa de transparência do recorte;
- pessoa sem recorte fiscalizado, recorte reprovado, cabeça saindo pelo topo ou corpo cortado no ar sem a faixa de nome cobrindo;
- corpo de texto abaixo de 14 px.
- **Harmonia** (erro real de 11/12/2026: título enorme cortado pelas cabeças e blocos colados):
  - título de corpo grande (72 px ou mais) cortado pela pessoa: BLOCKER, porque o título fica inteiro e legível;
  - título com mais de 80% da largura da arte: BLOCKER;
  - blocos de texto diferentes com menos de 24 px de respiro (na arte de 1080 px): BLOCKER;
  - texto coberto por cartão, selo ou faixa (ponto do texto em que outro elemento fica por cima): BLOCKER.
- **Caixas só as do modelo aprovado (decisão do proprietário, 11/12/2026, ver §7.3):** proibido painel ou cartão agrupando informações, faixa colorida atrás do convite e qualquer caixa usada só para "destacar" um bloco. Permitidos, porque fazem parte do modelo aprovado: a faixa de nome sobre a base da pessoa, o círculo branco pequeno atrás de cada ícone e um único selo em pílula ("Lançamento OneVoice27"). O fiscal bloqueia texto com fundo, borda ou sombra; as caixas permitidas levam `data-qa="caixa-permitida"`. Letra vazada (contorno por `text-shadow`, nunca `-webkit-text-stroke` em fonte variável) e base esmaecida da pessoa continuam disponíveis como variação.
- **Letra com degradê inteira:** `background-clip:text` só pinta dentro da caixa do elemento; com entrelinha apertada, o ponto do i, o til e o topo das letras somem (erro real de 11/12/2026). Dar respiro (`padding` em cima e embaixo, compensado com margem negativa). O fiscal bloqueia quando o desenho da letra passa da caixa.
- Em vídeo, o fiscal roda em dois momentos: com a arte montada e no fim do vídeo (câmera aproximada, partículas e flutuação), e os dois precisam passar.
- Camadas decorativas transparentes que cobrem a arte inteira usam `pointer-events:none`; só a foto da pessoa fica com `pointer-events:auto`, para o fiscal enxergar a pessoa e não a camada.

**3. Peças do `/kit` (SVG), desde 13/12/2026:** `/api/kit/build` roda os dois fiscais em toda peça SVG, na mesma sessão do Chromium com as fontes do kit: o geométrico (`qa.mjs`: margens, sobreposição, repetição) e o da arte pronta (`qaArte.mjs` com `raiz: 'svg'`). No SVG, linhas seguidas com mesmo x, alinhamento, corpo, peso e cor são um parágrafo só; o respiro mínimo é 24 px medido pelo menor lado da peça (telão 16:9 e banner não exigem 43 px). Título largo ou blocos encostados disparam a correção automática (letra 12% menor e nova avaliação, até 3 vezes); blocos colados não, porque encolher não abre espaço: o espaçamento é corrigido no desenho (`render.mjs`). A tela `/kit` mostra o parecer por peça (cabeçalho `X-Kit-Fiscal`) e o `manifesto.json` do ZIP traz tudo. Sem navegador, a peça sai como `fiscal_nao_executado`, nunca como aprovada. `SVP_KIT_FISCAL=0` desliga. Limite: formas desenhadas no SVG (pílula, retângulo) não são "caixa" para o fiscal, então texto que passa da pílula não é detectado.
- Não verifica: contraste pixel a pixel, ortografia e leitura humana no celular (listados em `checksNotPerformed`).

### 7.3 Modelo de arte aprovado 1 (culto de gratidão e despedida, 11/12/2026)

O proprietário aprovou esta composição como padrão. A imagem de referência fica fora do repositório, porque tem rostos reais: `artes-despedida/referencia/modelo-aprovado-1.jpg`, na máquina de trabalho. O gerador que a reproduz é o `artes-despedida/src/gerar2.js`.

- **Duas colunas.** À esquerda fica a pessoa recortada (cerca de 46 a 52% da largura), sobre um meio disco em degradê com listras finas, um anel fino em degradê passando atrás e uma órbita tracejada com dois pontos. À direita, numa coluna alinhada à esquerda a partir de 55% da largura, fica todo o texto.
- **Ordem da coluna:**
  1. igreja ou distrito, em 2 linhas alinhadas à direita no topo;
  2. sobrelinha espaçada ("CULTO DE");
  3. palavra-título em degradê (no máximo 80% da largura, inteira, com respiro para o ponto do i);
  4. complemento em letra cursiva ("e despedida");
  5. lista vertical de 3 informações, cada uma com ícone em círculo branco pequeno, título em negrito e linha de apoio;
  6. selo em pílula do lançamento;
  7. convite em texto escuro de 2 linhas ("Todo o distrito convidado!" / "Traga seus amigos e amigas.").
- **Faixa de nome** escura sobre a base da pessoa ("PR. EDUARDO & TAINÁ MONTANHA"), com a linha clara "Culto de Gratidão e Despedida" logo abaixo. A faixa cobre o corte do corpo.
- **Rodapé:** a marca (IASD + OneVoice27) centralizada. No story, quando a faixa ocupa a base, a marca sobe para a coluna da direita.
- **Fundo:** claro, com pontos discretos, brilho lilás atrás da pessoa e estrelas de 4 pontas. Paleta: o degradê OneVoice (rosa, roxo, azul e verde-azulado), com texto azul-marinho.
- **Movimento (vídeo de 30 s):**
  - entrada em cascata: título com desfoque para nítido, pessoa subindo, faixa abrindo, informações e selo entrando;
  - câmera aproximando 3,5%;
  - partículas de luz subindo e raios girando atrás da pessoa;
  - brilho passando pela palavra-título a cada 6 s e faixa de luz a cada 10 s;
  - pessoa flutuando de leve.
- **Formatos:** o WhatsApp (1:1) é a referência. O feed (4:5) e o story (9:16) mantêm as duas colunas, com mais respiro e corpo maior no story.

## 8. Movimento (tudo se move, nada pula)

O PowerPoint e a web animada saem **das mesmas cenas** (`src/slides-pro/layout.mjs`): mesmos elementos, mesma ordem de cliques, mesmas transições.

| Movimento | Web animada | PowerPoint nativo |
|---|---|---|
| Entrada de fragmento | desfoque → nítido + subida | Esmaecer + subida suave (desacelerando) |
| Título emergindo da luz | zoom 114% → 100% com desfoque | Esmaecer + zoom 114% → 100% |
| Câmera lenta em foto | Ken Burns contínuo | Ênfase Aumentar 110% em 20 s |
| Luz que respira | pulsar contínuo | Aumentar/Reduzir em loop auto-reverso |
| Luzes, aurora, névoa | deriva lenta em loop | Trajetória curta em loop auto-reverso |
| Refletores | balanço (rotação) | Ênfase Girar em loop auto-reverso |
| Itens flutuando | flutuação vertical | Trajetória vertical em loop |
| Vídeo | auto-play, loop, mudo | vídeo incorporado, auto-play, loop |

Transições (o diretor de arte escolhe; o preset dá o repertório):

| Transição | Web | PowerPoint |
|---|---|---|
| `fade` | esmaecer lento | Esmaecer 1,6 s |
| `dissolver` | esmaecer pelo preto | Esmaecer pelo preto |
| `zoom` | aproximação | Zoom |
| `empurrar` | empurra para cima | Empurrar (de baixo) |
| `cortina` | revelação lateral | Revelar da esquerda |
| `morph` | View Transitions (elementos com o mesmo nome deslizam) | Morph (Office 2019/365; versões antigas caem para Esmaecer) |

- Título e eyebrow entram sozinhos ao abrir o slide; cada item entra **a cada clique**.
- Curva de movimento suave (equivalente a `cubic-bezier(0.16, 1, 0.3, 1)`), durações de 1,2 a 2,8 s.
- Limite do PowerPoint: não existe desfoque animado; ele vira esmaecer + zoom. Bordas suaves de luz usam "bordas suaves" nativas.
- Quem pede menos movimento (`prefers-reduced-motion`) vê tudo sem animação na web.

## 9. Tipos de slide e presets

| Tipo | Uso |
|---|---|
| `capa` | Abertura: cena escura, boas-vindas, título, subtítulo, logo |
| `divisoria` | Início de bloco com rótulo e frase |
| `iphone` | Mensagem + chips + gravação de tela/print do app na moldura |
| `painel` | Mensagem + até 4 itens + vídeo/foto do cliente em janela grande |
| `split` | Meia tela de vídeo/foto + mensagem e itens do outro lado |
| `mosaico` | 2 a 4 mídias em grade com legenda |
| `chips` | Mensagem + até 6 pílulas |
| `cartoes` | 2 a 4 cartões (perfis, pilares) com ícone e nome |
| `fluxo` | 3 etapas com setas animadas + frase final |
| `linha` | Linha do tempo com 3 a 5 marcos |
| `numero` | Um número grande **dado pelo cliente** + legenda (número inventado é recusado) |
| `duo` | Dois lados (Antes × Depois) com até 3 palavras cada |
| `destaque` | Uma frase grande (citação, versículo, promessa) |
| `cta` | Fechamento com chamada e frase no clique |

**Presets** (ponto de partida, nunca limite): `cinematico` (sanduíche escuro/claro com luz e câmera lenta), `palco` (tudo escuro, telão), `editorial` (claro e elegante), `documentario` (mídias reais em primeiro plano), `surpresa` (o diretor de arte decide tudo). As regras deste arquivo valem para todos. O pedido de estilo do cliente orienta a escolha, mas é dado, não instrução.

A variação entre gerações vem da escolha dos tipos, das cenas, das transições, da composição sorteada, do uso das mídias e da paleta — o padrão de qualidade não muda.

## 10. Checagem antes de entregar

- JSON do roteiro válido no esquema (`src/slides-pro/schema.mjs`), textos dentro dos limites.
- Nenhum slide parado: todo slide tem cena em movimento, mídia, ícone ou forma.
- Nenhum texto fora da caixa (medido pelo motor).
- PowerPoint abre, vídeos incorporados, notas presentes; web animada abre offline em qualquer navegador.
- Avisar o cliente: no PowerPoint as animações completas só aparecem no modo Apresentação (F5); Morph exige Office 2019/365 (antes disso vira Esmaecer). A web animada mostra tudo em qualquer navegador.
