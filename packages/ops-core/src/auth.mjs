// Autenticação do operador do painel: senha definida UMA vez por um link de configuração de uso único (impresso no log do
// servidor e repassado ao dono), hash scrypt em arquivo 600, sessões em memória (30 min), bloqueio contra tentativas.
import fs from 'node:fs';
import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';

const dk = (s, salt) => scryptSync(String(s), salt, 32, { N: 2 ** 15, r: 8, p: 1, maxmem: 128 * 1024 * 1024 });
const erro = (m, status = 400) => Object.assign(new Error(m), { status });

export function criarAuth({ arquivo, agora = () => Date.now(), sessaoMs = 30 * 60_000, setupMs = 15 * 60_000 }) {
  const sessoes = new Map();
  let setup = null; // { hash, ate }
  const falhas = []; // timestamps
  const configurada = () => fs.existsSync(arquivo);
  return {
    configurada,
    /** Gera o token de configuração (uso único, expira). Só é possível enquanto NÃO houver senha. O token em claro sai uma única vez. */
    iniciarSetup() {
      if (configurada()) throw erro('A senha já foi definida.', 409);
      const token = randomBytes(24).toString('base64url');
      setup = { hash: createHash('sha256').update(token).digest('hex'), ate: agora() + setupMs };
      return { token, expiraEm: setup.ate };
    },
    definirSenha(token, senha) {
      if (configurada()) throw erro('A senha já foi definida.', 409);
      if (!setup || setup.ate < agora() || createHash('sha256').update(String(token)).digest('hex') !== setup.hash) throw erro('Link de configuração inválido ou expirado.', 404);
      if (String(senha).length < 12) throw erro('A senha precisa de pelo menos 12 caracteres.');
      const salt = randomBytes(16);
      fs.writeFileSync(arquivo, JSON.stringify({ salt: salt.toString('base64'), hash: dk(senha, salt).toString('base64') }), { mode: 0o600, flag: 'wx' });
      setup = null; // uso único
      return true;
    },
    login(senha) {
      const t = agora();
      while (falhas.length && falhas[0] < t - 60_000) falhas.shift();
      if (falhas.length >= 5) throw erro('Muitas tentativas. Aguarde um minuto.', 429);
      if (!configurada()) throw erro('Painel sem senha definida.', 409);
      const { salt, hash } = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
      const ok = timingSafeEqual(dk(senha, Buffer.from(salt, 'base64')), Buffer.from(hash, 'base64'));
      if (!ok) { falhas.push(t); throw erro('Senha incorreta.', 401); }
      const token = randomBytes(32).toString('base64url');
      sessoes.set(createHash('sha256').update(token).digest('hex'), t + sessaoMs);
      return { token, expiraEm: t + sessaoMs };
    },
    valida(token) {
      const k = createHash('sha256').update(String(token || '')).digest('hex');
      const ate = sessoes.get(k);
      if (!ate || ate < agora()) { sessoes.delete(k); return false; }
      return true;
    },
    sair(token) { sessoes.delete(createHash('sha256').update(String(token || '')).digest('hex')); },
  };
}
