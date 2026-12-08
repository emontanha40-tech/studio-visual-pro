#!/usr/bin/env node
// Retenção de dados (docs/lgpd/POLITICA-RETENCAO-EXCLUSAO.md). Padrão: SIMULAÇÃO (lista sem apagar). Para apagar: --aplicar.
// Uso: node scripts/svp-expurgo.mjs [--meses 24] [--aplicar]
import { abrirClientes } from '../src/clientes/store.mjs';
const a = process.argv.slice(2);
const meses = Number(a[a.indexOf('--meses') + 1]) || 24;
const st = abrirClientes();
const r = st.expurgar({ meses, dryRun: !a.includes('--aplicar') });
console.log(`${r.dryRun ? 'SIMULAÇÃO' : 'APLICADO'}: ${r.projetos.length} projeto(s) e ${r.clientes.length} cliente(s) além de ${meses} meses.`);
st.close();
