# Fábrica Adobe — templates prontos preenchidos pelo SVP

Objetivo: usar templates prontos (Envato, After Effects e Photoshop) sem mudar animação, transição ou desenho. O SVP só troca textos, mídias, cores e música e manda renderizar.

## Fluxo

1. O cliente responde o link do briefing (portal, já existe): ideia, logos, fotos, vídeos, temas, sermão, arte base.
2. O SVP monta a **ordem de produção** (`src/fabrica/ordem.mjs`): para cada peça pedida, escolhe a receita aprovada e preenche os campos com os dados do pedido. O que falta vira pendência (`bloqueia` ou `aviso`).
3. A **fábrica** (Windows com Adobe, fatia F3) recebe a ordem e abre o template. Um script ExtendScript (.jsx) troca as camadas, e o aerender ou o Media Encoder renderiza.
4. As prévias voltam para `/revisao` para o pastor aprovar pelo celular (já existe).
5. A entrega vai para o Drive da empresa e sai por link no WhatsApp, sem nome nem e-mail pessoal.

## Receita (`knowledge/fabrica/receitas/<id>.json`)

Uma receita por template aprovado. O formato é validado por `src/fabrica/receitas.mjs`.

- **Campos principais:** `id`, `nome`, `peca`, `app` (`after-effects` | `photoshop`), `arquivo` (caminho relativo dentro da pasta de templates da fábrica, sem `..`), `composicao` (obrigatória no AE), `saida` (formato, largura, altura e `duracaoSeg` para vídeo).
- **Slots:** cada slot liga uma camada do template a um campo do pedido.
  - `texto`: limite de caracteres, corte em palavra inteira, maiúsculas opcionais.
  - `imagem`, `video`, `audio`: `indice` escolhe o 1º, 2º… arquivo do campo; a mídia repete em ciclo se faltar, com aviso.
  - `cor`: papel da paleta (`primaria`, `secundaria`, `destaque`, `fundo`, `texto`); só aceita `#rrggbb`.
- **Licença:** fonte, item e autor. O template comprado **nunca** vai para o Git nem para `public/`. No repositório fica só a receita.
- **Status:** `rascunho` → `testada` (render conferido na fábrica) → `aprovada` (o pastor aprovou). A ordem prefere receitas aprovadas.

Campos do pedido: textos (`tema`, `subtitulo`, `frase`, `versiculo`, `marca`, `data`, `local`, `horario`, `contato`, `palavras`, `chamada`, `pregador`) e mídias (`logo`, `foto`, `video`, `trilha`). Arquivo marcado como infectado na varredura nunca entra na ordem.

## Segurança

- Briefing e anexos são dados não confiáveis: viram só valores de camada, nunca código. O script da fábrica escreve texto com `sourceText` e não avalia nada do pedido.
- A ordem tem `hash` do conteúdo; uma alteração gera ordem nova e invalida aprovações (regra do AGENTS.md).
- Chaves (Drive e token do worker) só em variáveis de ambiente do servidor e da fábrica.

## Preparar o Windows (Dell)

A pasta `C:\Estudio` é um clone deste repositório. As pastas da fábrica ficam em `estudio/`, e só a estrutura vai para o Git (`.gitkeep`). Templates comprados, ordens com dados de clientes, renders e entregas ficam só na máquina, por causa do `.gitignore`.

- `estudio/Templates/`: um subdiretório por template (ex.: `envato/intro-opener-motiongray/`); é o caminho do campo `arquivo` da receita.
- `estudio/Ordens/`: ordens de produção recebidas do SVP.
- `estudio/Renders/`: vídeos e imagens renderizados.
- `estudio/Entregas/`: pasta sincronizada com o Drive da empresa.
- `tools/fabrica/inventario.jsx`: lista as composições e camadas de um .aep aberto num `.inventario.json` (só leitura), para escrever a receita com os nomes reais.

1. Creative Cloud Pro: After Effects, Premiere Pro, Media Encoder e Photoshop (conferido em 2026-12-20: versões 2027 instaladas, `aerender.exe` presente).
2. AE: Editar → Preferências → Script e Expressões → marcar **Permitir que scripts gravem arquivos e acessem a rede**.
3. `git clone` do repositório em `C:\Estudio`.
4. Claude desktop → Configurações → Claude Code → Remote Control → compartilhar `C:\Estudio`.
5. Conta Google da empresa (nome de exibição "Apsel") + Google Drive para computador sincronizando `C:\Estudio\estudio\Entregas`, com a pasta compartilhada como "qualquer pessoa com o link".

## Estado

- F1 (feito): formato de receita, ordem de produção, testes e uma receita **rascunho** do Intro Opener. Os nomes das camadas são provisórios até abrir o .aep.
- F2: rotas no `server.mjs` (gerar ordem a partir do projeto; worker busca a ordem e devolve o resultado com token).
- F3: worker do Windows (`tools/fabrica-worker/`) + ExtendScript genérico + aerender.
- F4: entrega no Drive e mensagem do WhatsApp em nome da empresa.
