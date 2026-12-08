// Central de aprovações: decisões que só o operador humano toma. Registrar a decisão NÃO substitui as confirmações oficiais
// das ferramentas (instalar pacotes, push, etc.): o agente continua obrigado a obtê-las. Uma aprovação pode concluir a tarefa humana ligada.
import fs from 'node:fs';
import path from 'node:path';
import { exigirSemSegredo } from './segredos.mjs';

export const TIPOS = { autenticacao: 'Autenticação de conta', financeira: 'Aprovação financeira', dominio: 'Escolha de domínio', credencial: 'Inserção segura de credencial', seguranca: 'Confirmação de segurança', juridica: 'Aprovação jurídica/comercial' };
const erro = (m, status = 400) => Object.assign(new Error(m), { status });

export function criarAprovacoes({ dir, fila, agora = () => Date.now() }) {
  const d = path.join(dir, 'aprovacoes'); fs.mkdirSync(d, { recursive: true });
  const f = (id) => { if (!/^[A-Za-z0-9-]{2,40}$/.test(id)) throw erro('ID inválido.'); return path.join(d, `${id}.json`); };
  const ler = (id) => { try { return JSON.parse(fs.readFileSync(f(id), 'utf8')); } catch { return null; } };
  const gravar = (a) => { const t = `${f(a.id)}.${process.pid}.tmp`; fs.writeFileSync(t, JSON.stringify(a, null, 2)); fs.renameSync(t, f(a.id)); };
  return {
    criar({ id, tipo, titulo, detalhe = '', link = '', tarefa = null, custo = null }) {
      if (!TIPOS[tipo]) throw erro('Tipo de aprovação inválido.');
      exigirSemSegredo(`${titulo} ${detalhe} ${link}`, 'Aprovação');
      if (ler(id)) return ler(id); // idempotente: semear duas vezes não duplica
      const a = { id, tipo, titulo: String(titulo).slice(0, 200), detalhe: String(detalhe).slice(0, 1000), link: String(link).slice(0, 300), tarefa, custo, estado: 'pendente', pedidoEm: new Date(agora()).toISOString() };
      gravar(a); return a;
    },
    listar() { return fs.readdirSync(d).filter((x) => x.endsWith('.json')).map((x) => JSON.parse(fs.readFileSync(path.join(d, x), 'utf8'))).sort((a, b) => a.pedidoEm.localeCompare(b.pedidoEm)); },
    obter: ler,
    decidir(id, { decisao, nota = '', concluiTarefa = true }) {
      const a = ler(id);
      if (!a) throw erro('Aprovação não encontrada.', 404);
      if (a.estado !== 'pendente') throw erro('Esta aprovação já foi decidida.', 409);
      if (!['aprovado', 'rejeitado'].includes(decisao)) throw erro('Decisão inválida.');
      exigirSemSegredo(nota, 'Nota');
      const em = new Date(agora()).toISOString();
      const nova = { ...a, estado: decisao, decididoEm: em, decididoPor: 'operador (painel)', nota: String(nota).slice(0, 500) };
      gravar(nova);
      if (decisao === 'aprovado' && a.tarefa && concluiTarefa && a.tipo !== 'credencial') {
        fila.concluir(a.tarefa, 'operador', { humano: true, evidencia: `Aprovado pelo operador no painel em ${em}${nota ? `: ${String(nota).slice(0, 200)}` : ''}` });
      }
      return nova;
    },
  };
}
