// Gera o projeto "Esperança Viva" (12 peças + apresentação) pelo MESMO caminho da tela e grava o relatório de consumo.
// Recusa rodar em modo local: nunca apresenta resultado sem IA como se fosse real. Não imprime nem lê chaves.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { PECAS_KIT } from '../src/slides-pro/schema.mjs';

const url = process.argv[process.argv.indexOf('--url') + 1] || 'http://127.0.0.1:4183';
const resp = process.env.SVP_RESPONSAVEL || 'Pastor Eduardo';
const st = await (await fetch(`${url}/api/slides-pro/status`)).json();
if (st.modo !== 'ia') { console.error('RECUSADO: servidor em modo local (sem IA). Nada foi gerado.'); process.exit(2); }
const antes = st.orcamento?.acumuladoUSD ?? 0;
console.log(`IA ativa: ${Object.keys(st.provedores).join(', ')} | acumulado antes: US$ ${antes} de ${st.orcamento?.totalUSD}`);

const briefing = {
  tema: 'Série Esperança Viva — evangelismo de 4 semanas',
  conteudo: 'Série de 4 semanas de encontros de evangelismo para os moradores do bairro, em tom acolhedor.',
  publico: 'Moradores do bairro',
  cor: '#c2410c', preset: 'palco',
  direcao: 'Acolhedor e esperançoso; telão para o culto, redes sociais e impressos.',
  semente: 7,
  kit: { pecas: PECAS_KIT, responsavel: resp, // data, local e WhatsApp só entram se o cliente informar (SVP_DATA, SVP_LOCAL, SVP_WHATSAPP)
    data: process.env.SVP_DATA || '', local: process.env.SVP_LOCAL || '', whatsapp: process.env.SVP_WHATSAPP || '' },
};
const t0 = Date.now();
// node:http sem timeout: o fetch do Node desiste após 300 s sem cabeçalhos, e a geração com IA + QA pode demorar mais.
// Uma só tentativa: repetir duplicaria o custo (o servidor também recusa gerações simultâneas com HTTP 429).
const enviar = (u, obj) => new Promise((resolve, reject) => {
  const dados = JSON.stringify(obj);
  const req = http.request(u, { method: 'POST', headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(dados) }, timeout: 0 }, (res) => {
    let t = ''; res.setEncoding('utf8'); res.on('data', (d) => { t += d; });
    res.on('end', () => { let j = {}; try { j = JSON.parse(t); } catch {} resolve({ ok: res.statusCode >= 200 && res.statusCode < 300, status: res.statusCode, json: j }); });
  });
  req.on('error', reject); req.setTimeout(0); req.end(dados);
});
const r = await enviar(`${url}/api/slides-pro/gerar`, briefing);
const corpo = r.json;
const seg = Math.round((Date.now() - t0) / 100) / 10;
const dir = path.resolve('output/homologacao-relatorio'); fs.mkdirSync(dir, { recursive: true });
const arq = path.join(dir, `esperanca-viva-${new Date().toISOString().replace(/[:.]/g, '-')}.json`);
fs.writeFileSync(arq, JSON.stringify({ http: r.status, segundos: seg, briefing, resposta: corpo }, null, 2));
if (!r.ok) { console.error(`FALHOU (HTTP ${r.status}): ${corpo.erro || ''}\nRelatório: ${arq}`); process.exit(1); }
const c = corpo.consumo || {};
console.log(`OK em ${seg}s | chamadas ${c.chamadas} | tokens ${c.tokensEntrada} in / ${c.tokensSaida} out | custo US$ ${c.custoUSD} | acumulado US$ ${c.acumuladoUSD} de ${c.totalUSD}`);
for (const [etapa, e] of Object.entries(c.porEtapa || {})) console.log(`  ${etapa}: ${e.chamadas} chamada(s), ${e.entrada} in / ${e.saida} out, ${e.provedores.join(',')}`);
console.log('tempos:', JSON.stringify(corpo.tempos));
console.log(`avisos: ${JSON.stringify(corpo.avisos || [])}\nRelatório: ${arq}\nRevisão: ${url}/revisao`);
