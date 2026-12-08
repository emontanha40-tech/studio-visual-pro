# Plano: CEO conectado, agentes e time de IAs do SVP (08/12/2026)

Objetivo do proprietário: entregar o SVP a um funcionário para uso real e começar a monetizar, com o CEO (Assessor Studio), os agentes do SVP e o time de IAs ligados e trabalhando como um time. Este plano descreve o estado real (tela `/time` da homologação, porta 4183), o que liga cada peça e quais IAs pagas valem a pena. Nada aqui foi executado além da leitura; tudo que gasta exige autorização e passa pelo medidor.

## 1. Estado real (tela `/time`, 08/12/2026)
| Peça | Estado | Observação |
|---|---|---|
| CEO · Assessor Studio (hub MCP) | Não conectado | Falta `SVP_IA_MCP_URL` (e token). O Assessor Studio roda no mesmo servidor (FastAPI em `127.0.0.1:8787`), mas o contrato MCP com o SVP é só proposta (`docs/ASSESSOR-STUDIO-INTEGRACAO.md`) |
| Claude (Anthropic) | **Ativa** | Roteiro, textos do kit, refino, QA por visão e chat |
| Gemini, ChatGPT | Não configuradas | Sem chave na homologação (decisão: só a Anthropic tem teto de saída medido) |
| fal.ai (Flux, Imagen, Ideogram, Clarity, Kling) | Não configuradas | Fora do fluxo do kit; `gerarImagem` ainda não implementa fal |
| Agentes do SVP | 7 são motor do SVP (sem IA, por desenho); 3 usam Claude (engenheiro de prompt, diretor de apresentação, diretor de arte do kit) e o QA visual usa Claude; **Produtor de mídia** está em modo local (depende de fal.ai) | "Ligados" já estão; só o Produtor de mídia depende de IA paga |

## 2. Conectar o CEO (Assessor Studio)
Sem alterar o SVP: basta configurar o hub, desde que o Assessor Studio exponha MCP (Streamable HTTP).
1. **Levantamento só de leitura no servidor** (sem ler `.env`, tokens ou dados): rotas do Assessor Studio, se há endpoint MCP, como autentica, quais ferramentas existem (`listar_agentes`, geração de texto, chat) e como se chamam.
2. **Se houver MCP:** configurar `SVP_IA_MCP_URL`/`SVP_IA_MCP_TOKEN` e `SVP_IA_MCP_TOOL_*` **só na homologação** (4183), via arquivo de ambiente fora do repositório; conferir `/time` (CEO conectado, agentes listados); comparar qualidade, tempo e custo com o Claude direto no mesmo briefing.
3. **Se não houver MCP:** duas saídas. (a) Criar um endpoint MCP no repositório do Assessor Studio (fora do escopo desta sessão: precisa de acesso a esse repositório e de missão própria). (b) Um adaptador mínimo no SVP que fale a API REST dele. Nenhuma das duas é feita sem decisão do proprietário, para não duplicar engenharia nem comprometer a integração futura.
4. Só depois de validado, colocar o hub como primeiro da regra em produção. O hub **não substitui** as travas do SVP (esquema, honestidade, QA, aprovação humana). O hub não devolve uso: o medidor estima.

## 3. Agentes e time de IAs trabalhando juntos
- **Já funciona como time:** engenheiro de prompt → diretor de apresentação → diretor de arte do kit → motor de cenas → produtor de peças e de movimento → auditor de honestidade → QA visual → revisão humana. As regras por atividade estão em `src/time/time.mjs` (`REGRAS`) e podem ser trocadas por `SVP_REGRA_<ATIVIDADE>` sem alterar código.
- **Para "começar a configuração" do time:** depois do relatório da geração real, ajustar a regra de cada atividade com base em qualidade, tempo e custo medidos (por exemplo, QA com Gemini se for mais barato e igualmente bom), e registrar a decisão em `docs/`.
- **CEO como orquestrador:** com o hub conectado, o chat do CEO passa a ter acesso ao time; hoje, sem hub, o chat usa Claude e um intérprete local.

## 4. Precisamos de mais alguma IA paga?
Recomendação por prioridade, **sem preço no código** (preços mudam; validar na página oficial do provedor no dia e configurar `SVP_PRECO_<PROVEDOR>_IN/_OUT`):

| Prioridade | IA | Para quê | Pré-requisito de engenharia | Decisão |
|---|---|---|---|---|
| 0 | Claude (já ativa) | Texto, roteiro, kit, QA | Nenhum | Manter; medir custo real por peça |
| 1 | Gemini | Ler áudio longo, vídeo e prints (engenheiro de prompt) e QA visual alternativo, possivelmente mais barato | Enviar limite de saída (`maxOutputTokens`) e contar tokens de raciocínio no medidor | Recomendado **depois** do relatório, se o custo do QA com Claude pesar |
| 2 | OpenAI (GPT) | Reserva de texto e transcrição | Mesmo ajuste de limite de saída | Baixa prioridade: Gemini já cobre áudio |
| 3 | fal.ai (Flux/Imagen/Ideogram) | Fundos e texturas sem texto, logo ou rosto | Implementar fal em `gerarImagem` com orçamento e razão; hoje só hub, Gemini e OpenAI | Só se a revisão humana apontar que os fundos procedurais não bastam |
| 4 | fal.ai Clarity (upscaler) | Ampliar foto do cliente para impressão grande | Idem | Quando houver impressos com foto do cliente |
| 5 | fal.ai Kling (vídeo) | Takes de ambiente (b-roll) | Idem; custo por vídeo alto | **Só com orçamento aprovado por projeto**; telão, teaser e temporizador já saem do motor sem IA |

Regra mantida: a IA **não** gera nomes, logos, datas, QR Codes ou rostos reais dentro de imagem achatada.

## 5. Antes de entregar a um funcionário e de monetizar
**Decisões do proprietário (08/12/2026):**
- O SVP é **produto interno da Connect**. Nem o cliente nem terceirizada acessam o SVP; só a equipe da Connect, pela Tailscale.
- **Sem login** no SVP por enquanto (acesso restrito à rede privada). A aprovação segue registrando o responsável por texto.
- O cliente toca apenas **um canal estreito**: o link personalizado de briefing e cadastro (ver `docs/PORTAL-BRIEFING-CLIENTE.md`), que grava no banco da Connect e não dá acesso a nenhuma tela, arquivo ou API do SVP.

Mínimo para o funcionário:
1. **Acesso:** convite ao Tailscale com **ACL** limitando-o às portas necessárias (a 4173, não a Agiliza-AI nem homologação). Confirmar que a 4173 não está exposta na internet (hoje escuta em 0.0.0.0; checar o firewall do Lightsail).
2. **Dados:** backup restaurável do banco e das pastas (nunca testado), backup separado do acervo comprado, repositório do GitHub (hoje público) em privado.
3. **Custos:** razão de gastos e teto por usuário e por mês; conferência periódica no console do provedor.
4. **Fila:** o servidor gera uma apresentação por vez e consome muita CPU (vídeos).
5. **Monetização:** pagamento e nota fiscal **não** estão conectados; nada pode ser simulado como real. O portal do cliente exige exposição pública controlada (ver o documento do portal) e auditoria de segurança independente antes de abrir.

## 6. Ordem proposta
1. Relatório da geração real e revisão humana em `/revisao` (em andamento).
2. Levantamento do Assessor Studio (somente leitura) e decisão sobre a conexão do CEO.
3. Ajustes do time de IAs pela regra, com dados de custo e qualidade.
4. Fechamento de segurança e acesso do funcionário (§5, itens 1 a 4).
5. IAs pagas adicionais, uma por vez, cada uma com orçamento e medidor.
