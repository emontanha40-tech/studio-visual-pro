#!/usr/bin/env node
// Chave (senha) do backup cifrado. NUNCA imprime a chave.
//   gerar <arquivo>                     cria 48 caracteres aleatórios, modo 600, recusa sobrescrever
//   recuperacao <arquivo> <saida.enc>   cifra a chave com uma SENHA DE RECUPERAÇÃO que você digita (variável SVP_RECUPERACAO_SENHA ou pergunta no terminal oculto)
//   recuperar <saida.enc> <arquivo>     restaura o arquivo da chave a partir do .enc e da senha de recuperação
// Guarde o .enc FORA do servidor e a senha de recuperação no seu gerenciador de senhas.
import fs from 'node:fs';
import readline from 'node:readline';
import { randomBytes, scryptSync, createCipheriv, createDecipheriv } from 'node:crypto';

const MAGIC = Buffer.from('SVPKEY1');
const derivar = (s, salt) => scryptSync(s, salt, 32, { N: 2 ** 15, r: 8, p: 1, maxmem: 128 * 1024 * 1024 });

export function gerarChave(arquivo) {
  if (fs.existsSync(arquivo)) throw new Error('O arquivo da chave já existe; não sobrescrevo.');
  fs.writeFileSync(arquivo, randomBytes(36).toString('base64url') + '\n', { mode: 0o600, flag: 'wx' });
}
export function cifrarChave(arquivo, saida, senha) {
  if (!senha || senha.length < 12) throw new Error('Senha de recuperação curta (mínimo 12 caracteres).');
  const salt = randomBytes(16), iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', derivar(senha, salt), iv);
  const dados = Buffer.concat([c.update(fs.readFileSync(arquivo)), c.final()]);
  fs.writeFileSync(saida, Buffer.concat([MAGIC, salt, iv, c.getAuthTag(), dados]), { mode: 0o600, flag: 'wx' });
}
export function decifrarChave(entrada, arquivo, senha) {
  const b = fs.readFileSync(entrada);
  if (!b.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error('Arquivo de recuperação inválido.');
  const o = MAGIC.length;
  const d = createDecipheriv('aes-256-gcm', derivar(senha, b.subarray(o, o + 16)), b.subarray(o + 16, o + 28));
  d.setAuthTag(b.subarray(o + 28, o + 44));
  let claro; try { claro = Buffer.concat([d.update(b.subarray(o + 44)), d.final()]); } catch { throw new Error('Senha de recuperação errada ou arquivo adulterado.'); }
  fs.writeFileSync(arquivo, claro, { mode: 0o600, flag: 'wx' });
}
function perguntaOculta(txt) {
  return new Promise((ok) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl._writeToOutput = (s) => { if (s.includes(txt)) process.stdout.write(s); };
    rl.question(txt, (r) => { rl.close(); process.stdout.write('\n'); ok(r); });
  });
}
if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop())) {
  const [cmd, a, b] = process.argv.slice(2);
  try {
    if (cmd === 'gerar' && a) { gerarChave(a); console.log(`Chave criada em ${a} (600). Valor não exibido.`); }
    else if ((cmd === 'recuperacao' || cmd === 'recuperar') && a && b) {
      const senha = process.env.SVP_RECUPERACAO_SENHA || await perguntaOculta('Senha de recuperação: ');
      if (cmd === 'recuperacao') { cifrarChave(a, b, senha); console.log(`Cópia de recuperação cifrada em ${b}. Guarde-a FORA do servidor.`); }
      else { decifrarChave(a, b, senha); console.log(`Chave restaurada em ${b} (600).`); }
    } else { console.error('Uso: gerar <arq> | recuperacao <arq> <saida.enc> | recuperar <entrada.enc> <arq>'); process.exit(2); }
  } catch (e) { console.error(`FALHOU: ${e.message}`); process.exit(1); }
}
