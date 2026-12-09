import { createRoot } from 'react-dom/client';
import './estilo.css';
import { Site } from './Site';
import { Catalogo } from './Catalogo';
import type { Conteudo, Variante } from './tipos';

// O conteúdo vem do próprio index.html (bloco #conteudo-site): é ali que o site é editado.
document.documentElement.classList.add('js');
const bloco = document.getElementById('conteudo-site');
const conteudo = JSON.parse(bloco?.textContent || '{}') as Conteudo;
const variante = (document.documentElement.dataset.variante || 'cinematico') as Variante;
const estatico = new URLSearchParams(location.search).get('static') === 'true';
if (estatico) document.documentElement.dataset.parado = '1';
const tela = variante === 'catalogo' ? <Catalogo c={conteudo} estatico={estatico} /> : <Site c={conteudo} variante={variante} estatico={estatico} />;
createRoot(document.getElementById('root')!).render(tela);
