# Davii — acordes de jazz no teclado

Curso de acordes de jazz no teclado/piano, dos shell voicings ao avançado, em português. Aulas curtas (5 a 15 min), teclado interativo com som, treinos e progresso. Funciona offline e pode ser instalado na tela inicial (PWA).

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
| `sw.js` | Service worker (offline), cache `davii-v8`. Aumente `CACHE` ao publicar mudanças. Não toca na pasta `voice/` nem em `api.github.com` |
| `sync.js` | Sincronização com o GitHub, usada pelos dois apps (veja abaixo) |
| `icons/` | Ícones do app |
| `voice/` | Davii Voice, um segundo app (veja abaixo) |
| `.github/workflows/pages.yml` | Deploy automático (publica os dois apps) |

## Editar as aulas

Procure `const COURSE` no `index.html`. O formato está explicado no comentário acima dele. Cada aula tem três etapas práticas: ver e ouvir os acordes (`chords`), tocar no seu teclado os acordes do exercício (`ex`) com as teclas e as mãos indicadas, e tocar junto com o app.

Para testar localmente: `python3 -m http.server` na pasta e abra `http://localhost:8000`.

## Davii Voice — canto soul e gospel

App separado em `voice/`, publicado em `https://SEU-USUARIO.github.io/davii/voice/`. Ensina a cantar soul e gospel americano do zero, com aulas 100% práticas: ouvir, cantar, ver o retorno e repetir. Tem afinador em tempo real pelo microfone, teste de extensão vocal no primeiro acesso, exercícios transpostos para a sua voz, acompanhamento sintetizado (órgão ou piano e palmas) e nota de 0 a 100% por exercício (avança com 70%).

| Arquivo | O que é |
|---|---|
| `voice/index.html` | O app inteiro: detecção de afinação (YIN), síntese, pontuação, telas e o conteúdo (`EX` e `COURSE`) |
| `voice/manifest.json` | Instalação como app separado ("Davii Voice", escopo `voice/`) |
| `voice/sw.js` | Service worker próprio, cache `davii-voice-v2` (inclui `../sync.js`). Apaga só versões antigas do próprio cache |
| `voice/icons/` | Ícones do Davii Voice |

- **Privacidade:** o áudio do microfone é analisado no aparelho e nunca é enviado. A gravação para ouvir de volta fica só na memória.
- **Dados:** `localStorage` na chave `davii-voice:v1`; exportar, importar e zerar em Ajustes.
- **Editar as aulas:** procure `const EX` (exercícios) e `const COURSE` (aulas) em `voice/index.html`. O formato está explicado no comentário acima deles.
- **Repertório:** frases originais e Amazing Grace (domínio público), em arranjo próprio.
- **Publicar mudanças:** aumente `CACHE` em `voice/sw.js`. Os dois apps têm caches separados e um nunca apaga o do outro.

## Sincronização com o GitHub

Os dois apps podem guardar o progresso num arquivo JSON de um repositório do GitHub. Assim nada se perde ao limpar o navegador ou trocar de aparelho.

**Configurar:** em **Ajustes › Sincronização**, informe o repositório (`usuario/repositorio`; no GitHub Pages ele é preenchido sozinho), a branch (padrão `dados`) e um token de acesso. Depois toque em **Conectar**.

**Criar o token:**
1. Em github.com, abra **Settings › Developer settings › Fine-grained tokens › Generate new token**.
2. Em **Repository access**, escolha **Only select repositories** e marque só o repositório dos dados.
3. Em **Repository permissions**, ponha **Contents** em **Read and write**.

**Onde os dados ficam:**
- O Davii grava `dados.json` e o Davii Voice grava `voice/dados.json`, ambos na branch escolhida.
- O app nunca grava na branch padrão, a que publica o site. Se a branch escolhida não existir, ele a cria a partir da padrão.
- O arquivo tem o mesmo formato do backup (Exportar JSON), mais o campo `atualizadoEm`.

> **Atenção, repositório público:** se o repositório for público (como este), **qualquer pessoa pode ver os dados** em github.com: progresso, histórico e ajustes. O app mostra esse aviso nos Ajustes. Para manter os dados privados, use um repositório privado só para eles.

**O token:**
- Fica só no aparelho, na chave `davii:token` (ou `davii-voice:token`) do `localStorage`.
- Nunca entra no backup, nas cópias de segurança nem no arquivo do GitHub.
- "Desconectar" apaga o token do aparelho. Para revogá-lo de vez, apague-o no github.com.

**Quando sincroniza:**
- Envia cerca de 4 segundos depois de cada alteração, juntando alterações seguidas num só commit.
- Busca ao abrir o app, ao voltar para ele e quando a internet volta.
- Ao sair do app, envia o que estiver pendente.
- Sem internet, a alteração fica pendente e vai depois.

**Regras de segurança:**
- **Ao conectar:**
  - aparelho vazio: recupera os dados do GitHub;
  - GitHub vazio: envia os dados do aparelho;
  - os dois com dados diferentes: o app pergunta qual versão manter.
- **Mudança vinda de outro aparelho:** é aplicada se não houver alteração local pendente.
- **Os dois lados mudaram:** vence a versão com `atualizadoEm` mais recente.
- **Cópias de segurança:** antes de substituir qualquer versão, local ou do GitHub, a perdedora vira cópia. O app guarda as 8 mais recentes, com botão **Restaurar** nos Ajustes.
- **JSON inválido no GitHub:** o app mostra o erro e não substitui nada.
- **Falha de sincronização:** aparece uma faixa discreta na tela inicial, com link para os Ajustes.
