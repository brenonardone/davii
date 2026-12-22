# Davii — acordes de jazz no teclado

Curso de acordes de jazz no teclado/piano, do básico ao avançado, em português. Aulas curtas (5 a 15 min), teclado interativo com som, treinos e progresso. Funciona offline e pode ser instalado na tela inicial (PWA).

## Publicar no GitHub Pages

1. Crie um repositório no GitHub (ex.: `davii`).
2. Suba os arquivos deste projeto para a branch `main`.
3. No repositório, vá em **Settings › Pages › Build and deployment › Source** e escolha **GitHub Actions**.
4. A cada push na `main`, o workflow `.github/workflows/pages.yml` publica o site. Acompanhe em **Actions**.
5. Abra a URL (`https://SEU-USUARIO.github.io/davii/`).
6. No celular: abra a URL no Chrome (Android) e toque em **Instalar app**, ou no Safari (iPhone) em **Compartilhar › Adicionar à Tela de Início**.

## Arquivos

| Arquivo | O que é |
|---|---|
| `index.html` | O app inteiro: CSS, JS, motor de teoria, som, teclado e o conteúdo das aulas (objeto `COURSE`) |
| `manifest.json` | Nome, cores e ícones para instalar |
| `sw.js` | Service worker (offline). Aumente `CACHE` ao publicar mudanças |
| `icons/` | Ícones do app |
| `.github/workflows/pages.yml` | Deploy automático |

## Editar as aulas

Procure `const COURSE` no `index.html`. O formato está explicado no comentário acima dele. Cada aula tem três etapas práticas: ouvir os acordes no teclado, montar os acordes do exercício (`ex`) e encadear os acordes da aula (`chords`) em sequência.

Para testar localmente: `python3 -m http.server` na pasta e abra `http://localhost:8000`.
