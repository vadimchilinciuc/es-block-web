# Note d'ambiente (Windows)

> Note d'ambiente Windows di questo repo: trappole **verificate**, non principi — i
> principi stanno in `CLAUDE.md`.

## 1. Il 200 del dev server non prova nulla

Il dev server Vite risponde 200 con l'`index.html` (fallback SPA) a **qualsiasi**
percorso, inclusi `/sw.js` e `/manifest.webmanifest`: la prova che si è parlato col
servizio giusto è il `Content-Type`, mai il solo status code.

## 2. `EPERM` su `dist/` in build

Processi `vite` appesi da run precedenti causano `EPERM` su `dist/` in build:
identificarli **per porta** (`:3000`/`:4173`) e terminare **solo** quelli. `:3001` è il
backend: mai toccarlo.

## 3. Vite che scivola su `:3001` in IPv6

Un Vite che trova la sua porta occupata scivola sulla successiva e può legarsi a `[::1]`
(IPv6) su `:3001`; su Windows `localhost` risolve prima in `::1`, quindi `curl` parla col
Vite sbagliato mentre Fastify è vivo su IPv4. Sintomo: 200 `text/html` da `:3001`.
