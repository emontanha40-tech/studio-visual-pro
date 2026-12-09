import { createRoot } from 'react-dom/client';
import './index.css';

// Ponto de partida vazio. Cada missão puxa só os componentes que usar (ver CLAUDE.md).
createRoot(document.getElementById('root')!).render(
  <main className="grid min-h-screen place-items-center bg-neutral-950 p-6 text-center text-neutral-100">
    <h1 className="text-2xl font-bold">Bloco Web do Studio Visual Pro</h1>
  </main>,
);
