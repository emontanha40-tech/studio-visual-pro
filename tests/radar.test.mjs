import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { rodarRadar, proximos, TITULO_RADAR } from '../src/radar/radar.mjs';
import { listar, guardarTexto, consultar } from '../src/cerebro/cerebro.mjs';

const temp = () => mkdtemp(path.join(os.tmpdir(), 'radar-'));
const post = (n) => ({ link: `https://downloads.adventistas.org/pt/x/${n}/`, date: `2026-12-0${n}T10:00:00`, title: { rendered: `Kit <b>${n}</b> &#8211; Natal` }, featured_media_url: { medium: 'https://fora.exemplo.com/a.jpg' }, author: 99 });
const resposta = (status, corpo) => ({ ok: status === 200, status, json: async () => corpo });

test('radar guarda só o essencial, mantém um item no cérebro e fica atrás do material da igreja', async () => {
  const dir = await temp(), cerebroDir = await temp();
  const pedidos = [];
  const fetchImpl = async (u) => { pedidos.push(u); return resposta(200, [post(1), post(2)]); };
  const op = { env: {}, fetchImpl, dir, cerebroDir, intervaloMs: 0, agora: new Date('2027-02-01T12:00:00Z') };
  await guardarTexto({ titulo: 'Regra da igreja', texto: 'Sempre convidar a família inteira' }, { dir: cerebroDir });
  assert.equal((await rodarRadar(op)).novos, 2);
  assert.equal((await rodarRadar(op)).novos, 0);
  const radar = (await listar({ dir: cerebroDir })).filter((i) => i.titulo === TITULO_RADAR);
  assert.equal(radar.length, 1);
  assert.match(radar[0].texto, /Kit 1 - Natal/);
  assert.match(radar[0].texto, /18\/02 10 Dias de Clamor/);
  const c = await consultar(['artes'], { dir: cerebroDir });
  assert.ok(c.bloco.indexOf('Regra da igreja') < c.bloco.indexOf(TITULO_RADAR));
  assert.ok(pedidos.every((u) => /^https:\/\/(downloads|noticias)\.adventistas\.org\//.test(u)), 'capa de outro domínio não é pedida');
});

test('radar para quando o site pede e o calendário só mostra o que vem', async () => {
  let n = 0;
  const r = await rodarRadar({ env: {}, fetchImpl: async () => { n++; return resposta(429, null); }, dir: await temp(), cerebroDir: await temp(), intervaloMs: 0 });
  assert.equal(n, 1);
  assert.match(r.avisos[0], /pediu para parar/);
  assert.deepEqual(proximos(new Date('2027-10-30T00:00:00Z')), []);
});
