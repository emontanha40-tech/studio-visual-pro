# Regras de design do SVP (permanentes)

Valem para o sistema e para todos os kits. Decididas pelo dono em 2026-12-08. As marcadas com **[trava]** são
verificadas por `tests/designRegras.test.mjs`: se alguém quebrar, os testes falham e nada é publicado.

## Identidade do SVP
- Paleta: tinta `#0f2229`, tinta 2 `#16323b`, ouro `#c9ab6e`, ouro claro `#e6d3a6`, marfim `#f5f2ea`.
- Ícones só de `public/icones.mjs`: traço 1.5, grade 24, um detalhe dourado. **[trava]**
- Nenhum emoji na interface. **[trava]**
- Sem clip-art, sem "brilho de IA", sem pacote genérico, sem texto explicando a máquina ao usuário.

## Menos escolha na tela
- O motor decide estilo e disposição; quem ensina é o Cérebro. Não há cartões de estilo para escolher. **[trava]**
- Configuração nova não vira botão: vira regra nos bastidores ou item do Cérebro.

## Kits
- Toda peça (inclusive impressos) leva foto ou textura, letra e cores do mesmo kit; nunca folha branca só com texto.
- Nunca inventar nomes, datas, locais ou contatos. Nunca emojis nas artes.
- Foto de pessoa real só a que a igreja enviar.

## Como crescer
Cada falha apontada pelo dono vira: (1) correção, (2) regra aqui, (3) quando possível, um teste que a impeça de voltar.

| Data | Falha apontada | Regra criada |
|---|---|---|
| 2026-12-08 | Impressos crus, sem identidade | Toda peça com a identidade do kit |
| 2026-12-08 | Estilo fixo na tela; cartões de estilo básicos | O motor decide; Cérebro ensina |
| 2026-12-08 | Ícones de emoji, aparência genérica | Ícones próprios; emoji proibido |
