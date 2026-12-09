// Entrega arquivos estáticos com Brotli/gzip e ETag: menos bytes e, na segunda visita, resposta 304 sem corpo.
import { brotliCompressSync, gzipSync, constants } from 'node:zlib';
import { createHash } from 'node:crypto';

const cache = new Map(); // etag -> { br, gz }
const COMPRIMIVEL = /^(text\/|application\/(json|javascript)|image\/svg)/;

export function enviarEstatico(req, res, status, cabecalhos, corpo) {
  const etag = `"${createHash('sha1').update(corpo).digest('base64url').slice(0, 20)}"`;
  const h = { ...cabecalhos, etag, vary: 'Accept-Encoding', 'cache-control': 'no-cache' };
  if (req.headers['if-none-match'] === etag) { res.writeHead(304, { etag, 'cache-control': 'no-cache' }); res.end(); return; }
  const aceita = String(req.headers['accept-encoding'] || '');
  if (corpo.length > 1024 && COMPRIMIVEL.test(String(h['content-type'] || h['Content-Type'] || ''))) {
    let c = cache.get(etag);
    if (!c) {
      c = { br: brotliCompressSync(corpo, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } }), gz: gzipSync(corpo, { level: 9 }) };
      if (cache.size > 200) cache.clear();
      cache.set(etag, c);
    }
    const [enc, dados] = /\bbr\b/.test(aceita) ? ['br', c.br] : /\bgzip\b/.test(aceita) ? ['gzip', c.gz] : [null, null];
    if (enc) { res.writeHead(status, { ...h, 'content-encoding': enc, 'content-length': dados.length }); res.end(dados); return; }
  }
  res.writeHead(status, { ...h, 'content-length': corpo.length });
  res.end(corpo);
}
