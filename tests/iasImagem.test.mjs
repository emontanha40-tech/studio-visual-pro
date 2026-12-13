import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { provedoresImagem, gerarImagem, criarMedidor, precoImagem, ORDEM_IMAGEM, OrcamentoEsgotado } from '../src/slides-pro/ia.mjs';
import { statusTime, REGRAS } from '../src/time/time.mjs';

const png = Buffer.from('iVBORw0KGgo=', 'base64').toString('base64');
function falso(registro) {
  return async (url, init) => {
    const corpo = JSON.parse(init.body);
    registro.push({ url, corpo });
    if (url.includes('api.openai.com')) return { ok: true, status: 200, json: async () => ({ data: [{ b64_json: png }] }) };
    return { ok: true, status: 200, json: async () => ({ candidates: [{ content: { parts: [{ inlineData: { data: png, mimeType: 'image/png' } }] } }] }) };
  };
}

test('ordem das IAs de imagem: Nano Banana primeiro; qualidade pro põe Nano Banana Pro e GPT Image na frente', () => {
  const env = { GEMINI_API_KEY: 'g', OPENAI_API_KEY: 'o' };
  assert.deepEqual(provedoresImagem(env), ['gemini', 'nano-banana-pro', 'gpt-image']);
  assert.deepEqual(provedoresImagem(env, { qualidade: 'pro' }), ['nano-banana-pro', 'gpt-image', 'gemini']);
  assert.deepEqual(provedoresImagem({ GEMINI_API_KEY: 'g' }), ['gemini', 'nano-banana-pro'], 'GPT Image só com chave da OpenAI');
  assert.deepEqual(provedoresImagem({ ...env, SVP_REGRA_IMAGEM: 'openai, nano-banana-pro' }), ['gpt-image', 'nano-banana-pro'], 'regra do servidor manda, com apelidos');
  assert.deepEqual(provedoresImagem({ ...env, SVP_NANO_BANANA_PRO: '0' }), ['gemini', 'gpt-image']);
  assert.deepEqual(provedoresImagem({}), []);
});

test('Nano Banana Pro e GPT Image chamam os modelos certos', async () => {
  const reg = [];
  const env = { GEMINI_API_KEY: 'g', OPENAI_API_KEY: 'o' };
  const a = await gerarImagem('igreja', { env, fetchImpl: falso(reg), qualidade: 'pro', proporcao: '9:16' });
  assert.equal(a.provedor, 'nano-banana-pro');
  assert.match(reg[0].url, /models\/gemini-3-pro-image:generateContent/);
  assert.equal(reg[0].corpo.generationConfig.imageConfig.aspectRatio, '9:16');
  const b = await gerarImagem('igreja', { env: { ...env, SVP_REGRA_IMAGEM: 'gpt-image' }, fetchImpl: falso(reg), proporcao: '9:16' });
  assert.equal(b.provedor, 'gpt-image');
  assert.equal(reg[1].corpo.model, 'gpt-image-2');
  assert.equal(reg[1].corpo.size, '1024x1536');
  assert.match(reg[1].corpo.prompt, /sem rostos identificáveis/, 'a guarda de imagem vale para todas as IAs');
});

test('imagem passa pelo orçamento: preço por imagem, teto e provedor sem preço pulado', async () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'svp-img-'));
  const env = { GEMINI_API_KEY: 'g', OPENAI_API_KEY: 'o', SVP_ORCAMENTO_USD: '0.2', SVP_ORCAMENTO_RAZAO: path.join(dir, 'razao.jsonl'), SVP_PRECO_IMAGEM_NANO_BANANA_PRO: '0.134' };
  assert.equal(precoImagem('nano-banana-pro', env), 0.134);
  const medidor = criarMedidor(env);
  const reg = [];
  const a = await gerarImagem('igreja', { env, fetchImpl: falso(reg), medidor });
  assert.equal(a.provedor, 'nano-banana-pro', 'Nano Banana sem preço é pulado quando há teto em US$');
  assert.equal(medidor.resumo().custoUSD, 0.134);
  await assert.rejects(gerarImagem('igreja', { env, fetchImpl: falso(reg), medidor }), (e) => e instanceof OrcamentoEsgotado || /orçamento/.test(e.message));
  assert.equal(reg.length, 1, 'a segunda imagem não chegou a ser pedida');
});

test('a regra de imagem do time é a mesma ordem do código e mostra quem trabalha', async () => {
  const r = REGRAS.find((x) => x.atividade === 'imagem');
  assert.deepEqual(r.ordem, ORDEM_IMAGEM.map((n) => (n === 'gemini' ? 'nano-banana' : n)));
  const st = await statusTime({ env: { GEMINI_API_KEY: 'g' } });
  assert.equal(st.regras.find((x) => x.atividade === 'imagem').trabalhando, 'nano-banana');
  const ids = st.ias.map((x) => x.id);
  for (const id of ['nano-banana', 'nano-banana-pro', 'gpt-image', 'canva']) assert.ok(ids.includes(id), id);
  assert.equal(st.ias.find((x) => x.id === 'canva').ativa, false, 'Canva não está ligado ao servidor');
});
