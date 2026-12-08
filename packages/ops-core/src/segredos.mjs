// Detector de segredos: evidência, aprovação ou log que pareça conter credencial é RECUSADO (nunca gravado).
const PADROES = [
  [/sk-ant-[A-Za-z0-9_-]{10,}/, 'chave Anthropic'], [/\bsk-[A-Za-z0-9]{20,}/, 'chave de API'], [/\bgh[pousr]_[A-Za-z0-9]{20,}/, 'token do GitHub'],
  [/\bAKIA[0-9A-Z]{16}\b/, 'chave AWS'], [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'chave privada'], [/\bAIza[0-9A-Za-z_-]{30,}/, 'chave Google'],
  [/\bxox[baprs]-[A-Za-z0-9-]{10,}/, 'token Slack'], [/\/b\/[A-Za-z0-9_-]{43}\b/, 'link de briefing com token'], [/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/, 'JWT'],
  [/(?:senha|password|passwd|secret|token|chave|api[_-]?key)\s*[:=]\s*["']?[A-Za-z0-9+/_=-]{16,}/i, 'atribuição de segredo'],
];
export function detectarSegredo(texto) {
  const t = String(texto ?? '');
  for (const [re, nome] of PADROES) if (re.test(t)) return nome;
  return null;
}
export function exigirSemSegredo(texto, onde = 'texto') {
  const s = detectarSegredo(texto);
  if (s) throw Object.assign(new Error(`${onde} recusado: parece conter ${s}. Remova o segredo e tente de novo.`), { status: 422 });
  return texto;
}
