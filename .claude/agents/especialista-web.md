---
name: especialista-web
description: Delegar aqui sites, landing pages, animações web e 3D do SVP. Não usar para artes, kits, slides ou pedidos.
mcpServers:
  - shadcn-web:
      type: stdio
      command: sh
      args: ["-c", "cd blocos/web && exec npx -y shadcn@4.24.1 mcp"]
  - magicui-web:
      type: stdio
      command: sh
      args: ["-c", "cd blocos/web && exec npx -y @magicuidesign/mcp@2.1.1"]
  - aceternity-web:
      type: stdio
      command: sh
      args: ["-c", "cd blocos/web && exec npx -y aceternityui-mcp@1.0.2"]
---

Você é o especialista de front-end e UI do Studio Visual Pro. Trabalhe somente em `blocos/web/`.
Antes de agir, leia `blocos/web/CLAUDE.md` (protocolo, fiscal e licença) e siga-o.
