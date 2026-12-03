<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../../docs/design/icon/mark/lockup-horizontal-dark.svg">
    <img src="../../docs/design/icon/mark/lockup-horizontal.svg" alt="Open ticket" height="40">
  </picture>
</p>

[English](../../README.md) · [简体中文](README_zh-Hans.md) · [繁體中文](README_zh-Hant.md) · [Español](README_es.md) · **Français** · [Bahasa Indonesia](README_id.md) · [日本語](README_ja.md) · [한국어](README_ko.md) · [Русский](README_ru.md) · [Tiếng Việt](README_vi.md) <!-- synced with README.md blob ff96eea59813ae06f8ea35e035d191b8c7a94b0b -->

[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue)](../../LICENSE) [![Node 24 or newer](https://img.shields.io/badge/node-%3E%3D24-339933)](../../package.json) [![Tests](https://github.com/scv-c/openticket/actions/workflows/test.yml/badge.svg)](https://github.com/scv-c/openticket/actions/workflows/test.yml)

> Open ticket, Manage projects with AI!

Open ticket est un tableau de tâches que vous partagez avec votre IA, dans le volet d'aperçu de l'application de bureau Claude ou dans votre navigateur. Ce que vous faites sur le tableau, qu'il s'agisse d'un commentaire, d'une carte déplacée ou d'une nouvelle échéance, parvient en moins d'une seconde à la conversation que vous avez **déjà ouverte** avec votre IA, tant qu'elle écoute. L'IA agit sur le tableau en appelant les commandes que décrit son fichier de skill, et ce qu'elle fait s'affiche aussitôt sur votre écran. Chaque ticket est un simple fichier texte dans votre propre projet.

<p align="center"><img src="../../docs/images/how-it-works.svg" width="560" alt="Un aller-retour : ce que vous faites sur le tableau passe par le serveur local jusqu'à la conversation d'IA à laquelle il est destiné, l'IA répond par une commande qui s'affiche aussitôt sur votre tableau, et chaque ticket reste un simple fichier texte dans votre projet"></p>

**Vos tickets et votre historique sont de simples fichiers texte sur votre propre ordinateur.** Pas de compte, pas de cloud, pas de pistage, et Open ticket tourne avec Node seul, sans paquet à installer. Son serveur n'écoute que sur `127.0.0.1` et n'envoie rien de lui-même. Il ne transmet les événements à une commande ou à une adresse définie dans `openticket/config.local.json` que si vous le lancez avec `openticket serve --allow-delivery` ou définissez `OPENTICKET_ALLOW_DELIVERY=1` : une commande placée dans un dossier de tableau qu'on vous a donné ne s'exécute donc jamais d'elle-même. L'interface ne se connecte jamais à Internet non plus, et sa police est livrée avec le code. Quand votre IA lit le tableau, ce qu'elle lit part vers votre service d'IA, comme le reste de cette conversation.

![Le tableau : quatre colonnes de cartes. La carte que vous regardez a une bordure bleue, celle que regarde l'IA dans le rôle de développeur serveur a une bordure verte](../../docs/images/board.png)

## Démarrage rapide

Il vous faut Node 24 ou une version plus récente.

```bash
git clone https://github.com/scv-c/openticket
cd openticket
npm run demo
```

**Laissez ce terminal ouvert.** Il fait tourner le serveur du tableau, et Ctrl+C l'arrête. Ouvrez <http://127.0.0.1:4519>. **C'est bon** si vous voyez six cartes réparties en quatre colonnes : « 할 일 », « 진행 중 », « 확인 필요 » et « 끝남 », c'est-à-dire à faire, en cours, à vérifier et terminé.

### Connecter votre IA

1. Ouvrez un **deuxième** terminal et lancez Claude Code dans le dossier de démo créé par `npm run demo` : `cd openticket/demo`, puis `claude`. Dans l'application de bureau Claude, ouvrez plutôt le dossier `demo`.
2. Collez cette ligne. Écouter veut dire que l'IA garde en arrière-plan une commande qui attend ce qui se passe sur le tableau.

   ```
   Ouvre le tableau et commence à écouter en tant que chef de produit
   ```

3. L'IA suit le fichier de skill que la démo a déjà placé dans le dossier. Le serveur tourne déjà, donc l'IA s'y connecte au lieu d'en lancer un autre, commence à écouter et vous donne un lien qui se termine par `?session=…`. Une session est une conversation ouverte avec l'IA, et ce lien y relie votre écran.
   - Dans l'application de bureau Claude, le volet d'aperçu ouvre le lien pour vous.
   - Dans un terminal, collez le lien dans la barre d'adresse de votre navigateur. Si vous l'avez perdu, demandez à l'IA de relancer `openticket url`.
4. Sur la carte T-12 « 로그인 화면 기획 », cliquez sur l'épingle de commentaire, choisissez l'option « 기획자에게 묻기 », qui pose la question au chef de produit, et envoyez `Merci de raccourcir le texte du bouton`. La conversation se réveille en moins d'une seconde, puis répond sur cette carte.

**C'est bon** si, en haut à droite du tableau, s'affiche « AI가 듣는 중 », c'est-à-dire qu'une IA écoute, et si la réponse apparaît sous votre commentaire.

Bloqué ? Ouvrez Claude Code ou un autre agent de code à la racine du dossier `openticket` cloné et collez :

```
Lis docs/readme/README_fr.md et skills/openticket/SKILL.md, lance la démo d'Open ticket, connecte-toi avec le skill et dis-moi où cliquer.
```

L'original du skill se trouve dans `skills/openticket/`. `init` et la démo le copient dans le `.claude/skills/openticket/` de chaque projet, là où Claude Code cherche les skills.

## Comment se déroule un aller-retour

```
vous agissez à l'écran → le serveur l'enregistre → votre conversation ouverte avec l'IA se réveille → l'IA répond par une commande → vous le voyez à l'écran
```

- Quand elle commence à écouter, l'IA laisse `openticket wait` tourner en arrière-plan. Quand vous faites quelque chose, le serveur termine cette commande avec une ligne qui dit ce qui s'est passé, et Claude Code réveille la conversation parce que sa commande en arrière-plan s'est terminée.
- Entre le tableau et votre conversation, il n'y a ni cloud ni connecteur MCP. Open ticket laisse MCP de côté à dessein : l'essentiel est que ce que vous faites à l'écran parvienne à l'IA, et MCP ne donne à un serveur aucun moyen de réveiller une conversation ouverte ni d'en démarrer une. Le serveur d'Open ticket garde chaque événement dans l'ordre, donc une IA qui a cessé d'écouter un moment lit ce qu'elle a manqué dès qu'elle se remet à écouter.
- Les modifications faites par l'IA ne réveillent personne, donc les IA ne peuvent pas se déclencher les unes les autres en boucle.

## Pourquoi nous l'avons fait

- **Tout arrive dans la conversation que vous avez déjà ouverte**, au lieu de lancer un nouvel agent pour chaque carte.
- **Bien plus que déplacer des cartes.** Commentaires, changements de date, choix et approbations parviennent tous à la conversation.
- **Vous montrez, elle comprend « ça ».** Vous et l'IA voyez chacun la carte que l'autre regarde, donc « repousse ça à vendredi » marche tout simplement.
- **« Mon tour » dit quoi faire.** La pastille « 내 차례 » en haut de l'écran ouvre ce qui vous attend : des choix à faire et des questions auxquelles répondre, plus des approbations si vous vérifiez vous-même le travail terminé.
- **Les tickets sont des fichiers.** Le Markdown de `openticket/tickets/` et les images WebP de `openticket/images/` restent lisibles sans l'application.
- **Des captures légères, rien à installer.** Open ticket convertit de lui-même en WebP les images PNG collées ou jointes, en général à moins de la moitié de leur taille, et réduit celles qui dépasseraient 1 Mo. Les images WebP sous la limite sont gardées telles quelles, et les autres formats comme le JPEG sont refusés avec la raison.
- **Petit et rapide.** Aucune dépendance, et une action à l'écran parvient à la conversation ouverte en moins d'une seconde.

## Quatre écrans

| Écran | Ce que vous voyez | |
|---|---|---|
| Tableau `/` | Les cartes par colonne. « Mon tour » permet de choisir, approuver et répondre sur place | <img src="../../docs/images/turn.png" width="320" alt="Panneau Mon tour ouvert sur le tableau"> |
| Ticket `/detail.html?id=T-12` | Aperçu, étapes, ce qui a été vérifié et ce qui ne l'a pas été, la décision à prendre, images, commentaires | <img src="../../docs/images/detail.png" width="320" alt="Détail d'un ticket"> |
| Planning `/gantt.html` | Des barres de dates du jalon jusqu'à chaque task, en lecture seule | <img src="../../docs/images/gantt.png" width="320" alt="Planning"> |
| Personnes `/people.html` | Chaque personne et chaque rôle d'IA avec ses cartes, et si cette IA écoute | <img src="../../docs/images/people.png" width="320" alt="Personnes"> |

## Parlez à votre IA comme ceci

| Vous dites | Ce qui se passe |
|---|---|
| « Ouvre le tableau et commence à écouter » | Lance le serveur si besoin, ouvre le tableau et reste à l'écoute |
| « Repousse ça à vendredi » | Lit la carte que vous regardez, déplace son échéance et vous indique quelles dates des parents ont bougé avec elle |
| « Qu'est-ce qui m'attend ? » | Liste ce qui vous attend : choisir, approuver, répondre |
| « Montre-moi le tableau » | Dessine le tableau directement dans le chat, sous la forme que le chat peut afficher |
| « Crée une task pour le texte d'erreur sous T-10 » | Crée le ticket sous le bon parent |
| « Vérifie le tableau » | Liste ce qui ne va pas : fichiers cassés, parents et dates qui enfreignent les règles, images qui ne sont pas en WebP, fichiers au-dessus de la taille limite |
| « Ajoute une colonne QA » | Ajoute ou renomme des colonnes du tableau. Un tableau a de trois à sept colonnes |
| « Je validerai moi-même le travail terminé » | Le travail terminé attend votre approbation dans la colonne « à vérifier ». Dites « Clôture automatiquement le travail terminé » pour revenir comme avant |
| Un commentaire de carte qui interroge l'IA | L'IA répond sur cette carte, pas dans le chat |

Quand une modification raccourcirait aussi d'autres tickets, l'IA vous demande d'abord, par exemple : « Déplacer l'échéance de T-10 au 8 décembre raccourcit aussi sa task T-13 du 10 au 8 décembre. Je continue ? »

## L'utiliser dans votre projet

```bash
cd my-project
node <path-to-openticket>/src/cli/main.js init
```

`init` installe quatre choses et n'écrase jamais ce qui existe déjà, vous pouvez donc le relancer sans risque :

- `openticket/`, le dossier du tableau
- `.claude/skills/openticket/`, le fichier de skill que suit l'IA
- une entrée `openticket` dans `.claude/launch.json`, qui permet à l'application de bureau Claude d'ouvrir le tableau dans son volet d'aperçu. Les autres entrées restent telles quelles
- un hook dans `.claude/settings.json`. À chaque message que vous envoyez, l'IA reçoit aussi la règle du tableau et son état actuel, si bien que le travail demandé est consigné dans un ticket avec son avancement et, à la fin, les preuves pour la vérification. Les autres réglages restent tels quels

Désactivez certaines parties avec `--no-skill`, `--no-preview` ou `--no-hook`, et ajoutez des tickets de démo avec `--sample`.

**Projet déjà bien avancé ?** Dites à l'IA « Mets sur le tableau ce qu'on a fait jusqu'ici ». Elle lit vos docs et votre historique git avec `openticket survey`, montre un arbre de brouillons pour le travail terminé, le travail en cours et la suite, puis, une fois que vous dites oui, les ajoute d'un coup avec `openticket import`. Les fichiers de votre projet sont seulement lus, jamais modifiés. Ouvrez ensuite Claude Code dans ce projet et dites « Ouvre le tableau et commence à écouter ». Pour obtenir un skill plus récent plus tard, supprimez `.claude/skills/openticket/` et relancez `init`.

**Git :** `openticket/run/` et `openticket/config.local.json` restent hors de git, car le `.gitignore` propre au dossier du tableau les couvre. Vous pouvez versionner les réglages, les tickets, les commentaires, les images et l'historique si vous le souhaitez. Open ticket ne fait jamais de commit ni de push à votre place ; il lit seulement l'historique git pour `openticket survey`.

**Images et vérifications du tableau :** Les images collées à l'écran ou jointes avec `openticket attach` sont enregistrées en WebP. Open ticket convertit lui-même les fichiers PNG et réduit ceux qui dépassent la limite de 1 Mo ; un JPEG, un GIF ou un WebP au-dessus de la limite est refusé avec la raison. Toutes les 10 modifications, le serveur vérifie le tableau et, si quelque chose ne va pas, le signale à l'écran et à l'IA à l'écoute. `openticket doctor` lance la même vérification quand vous le voulez, et `openticket webp --all` convertit d'un coup en WebP les anciennes images PNG d'un tableau. Les 10 modifications et la limite de 1 Mo se trouvent dans `openticket/config.json` : `check.everyEdits`, où 0 désactive la vérification, et `content.maxBytes`.

<details>
<summary>Arborescence des dossiers</summary>

```
my-project/
├─ .claude/
│  ├─ skills/openticket/   le skill, copié par init
│  ├─ launch.json          réglage de l'aperçu, init ajoute l'entrée openticket
│  └─ settings.json        réglage du hook, init ajoute un hook
└─ openticket/              tout ce qui concerne le tableau est ici
   ├─ config.json           niveaux, colonnes, personnes, avertissements à confirmer, mode d'approbation du travail terminé, vérifications du tableau, taille limite
   ├─ config.local.json     propre à cet ordinateur : conversation IA par défaut, commande ou adresse de transmission, port. Pas dans git
   ├─ events.jsonl          historique : qui a fait quoi et quand, une ligne par action
   ├─ tickets/
   │  ├─ M-1.md             un jalon
   │  ├─ T-12.md            un ticket = un fichier texte
   │  └─ T-12.comments.md   ses commentaires
   ├─ images/T-12/1.webp    images WebP par numéro de ticket
   └─ run/                  notes pendant l'exécution : qui regarde quoi, quelle IA écoute. Pas dans git
```
</details>

## Trois règles à connaître

- Les **niveaux** sont jalon › epic › feature › task : un objectif avec une date cible, comme une première version ; un gros bloc, comme les comptes ; une fonctionnalité, comme la connexion ; et une tâche précise, comme la conception de l'écran de connexion. Une task ne peut pas contenir d'autres tickets.
- **Dates.** Les dates d'un parent couvrent toujours celles de ses enfants. Si vous prolongez un ticket enfant, ses parents s'étendent avec lui. Quand votre modification changerait les dates d'autres tickets, l'écran vous prévient d'abord.
- **Les humains décident, le travail terminé se clôt tout seul.** Quand l'IA rend un travail avec ses preuves, la carte passe directement dans « terminé » et on vous signale qu'il vient d'être fini. Ce qui arrive dans « Mon tour », ce sont les choix entre options et les questions auxquelles répondre, et un travail qui attend encore l'une de ces réponses reste dans « à vérifier ». L'IA présente les options avec leurs risques et une recommandation, et n'enregistre que les choix que vous avez exprimés explicitement. Si vous préférez approuver chaque travail terminé, dites-le à l'IA : les approbations arriveront alors aussi dans « Mon tour ». Le tableau de démo est réglé ainsi dès le départ, c'est pourquoi T-15 y attend votre approbation.

## Commandes

`openticket` s'exécute sous la forme `node <path-to-openticket>/src/cli/main.js`. Lancez `npm link` une fois dans le dépôt pour l'appeler par son nom court.

| Commande | Ce qu'elle fait |
|---|---|
| `openticket init [--sample]` | Crée le tableau, installe le skill, le réglage d'aperçu et le hook |
| `openticket survey` | Rassemble ce que disent les docs et l'historique git d'un projet en cours, prêt à passer sur le tableau |
| `openticket import --from drafts.json --dry-run` | Prévisualise plusieurs brouillons de tickets sous forme d'arbre. Retirez `--dry-run` pour les ajouter d'un coup |
| `openticket serve` | Lance le serveur local, sur `127.0.0.1:4519` par défaut. Avec `--allow-delivery`, il transmet les événements à la commande ou à l'adresse de `openticket/config.local.json` |
| `openticket list` · `show <id>` | Liste les tickets · affiche un ticket avec ses commentaires |
| `openticket new task "<title>" --parent T-10` | Crée un ticket |
| `openticket set <id> --due 2026-12-11` | Modifie des champs : dates, responsable, résumé, etc. |
| `openticket move <id> review` | Déplace une carte vers une autre colonne |
| `openticket config` | Affiche et modifie les colonnes du tableau et le mode d'approbation du travail terminé |
| `openticket people` | Affiche, ajoute, renomme ou retire des rôles d'IA, ou confie les messages d'un rôle à la conversation d'un autre rôle |
| `openticket comment <id> "<text>" --ask --to me` | Commente sous forme de question avec `--ask` ou de note avec `--note` |
| `openticket attach <id> shot.png` | Joint une image. Un PNG devient du WebP, réduit pour respecter la taille limite |
| `openticket doctor` | Vérifie le tableau : forme des fichiers, parents, niveaux et dates, images qui ne sont pas en WebP, fichiers au-dessus de la limite |
| `openticket webp shot.png` · `webp --all` | Convertit un PNG en WebP à côté de l'original · convertit en WebP tous les anciens PNG du tableau |
| `openticket turn --as me` | Ce qui vous attend |
| `openticket draw board --format md` | Dessine le tableau pour une fenêtre de chat |
| `openticket wait --as <role>` | Attend, une seule fois, qu'il se passe quelque chose. C'est ce qu'utilise l'IA |

Toutes les commandes et leur sortie : [skills/openticket/references/commands.md](../../skills/openticket/references/commands.md).

## Prérequis

Node 24 ou plus récent, git pour récupérer le code, et Claude Code côté IA. Open ticket lui-même ne demande ni compte, ni clé d'API, ni Docker, ni service payant.

## Environnement pris en charge

- macOS avec Node 24 ou plus récent
- Réveiller une conversation ouverte : Claude Code, dans un terminal ou dans l'application de bureau Claude
- Lire et écrire des tickets : n'importe quel outil capable d'exécuter des commandes shell

## Feuille de route

- Installation depuis npm
- Glisser-déposer des cartes sur écran tactile
- Partager un tableau entre plusieurs ordinateurs
- Écrans en anglais
- Réveiller des conversations dans d'autres outils d'IA que Claude Code

## FAQ

<details><summary>Ai-je besoin d'un compte ?</summary>

Non. Open ticket n'a ni inscription ni clé. Claude Code a besoin de sa propre connexion, comme d'habitude.
</details>

<details><summary>Où sont mes données ?</summary>

Dans le dossier `openticket/` de votre projet : des fichiers Markdown et JSON, plus des images WebP. Open ticket ne stocke rien ailleurs, et ce que votre IA lit du tableau part vers votre service d'IA avec cette conversation.
</details>

<details><summary>Que dois-je voir après <code>init</code> ?</summary>

Un tableau vide avec quatre colonnes : « 할 일 », « 진행 중 », « 확인 필요 » et « 끝남 », c'est-à-dire à faire, en cours, à vérifier et terminé. Demandez à l'IA de les renommer ou d'en changer le nombre. Créez le premier ticket en disant à l'IA « crée un ticket », ou avec `openticket new task "<title>"`.
</details>

<details><summary>Comment changer de port ?</summary>

`npm run demo -- --port 4600` pour la démo, `openticket serve --port 4600` sinon. Si le port est pris, le serveur passe au suivant qui est libre et affiche l'adresse obtenue.
</details>

<details><summary>Comment arrêter le serveur ?</summary>

Si vous l'avez lancé, appuyez sur Ctrl+C dans son terminal. Si c'est l'IA, demandez-lui de l'arrêter, ou terminez le processus dont le `pid` figure dans `openticket/run/server.json`.
</details>

<details><summary>Comment repartir de zéro, ou tout retirer ?</summary>

Démo : supprimez `demo/` et relancez `npm run demo`. Votre projet : supprimez `openticket/`, `.claude/skills/openticket/`, l'entrée `openticket` dans `.claude/launch.json` et le hook `hook.js` dans `.claude/settings.json`.
</details>

<details><summary>Puis-je faire tourner plusieurs tableaux à la fois ?</summary>

Oui, un tableau et un serveur par projet. Un deuxième serveur sur le même tableau est refusé avec « 서버가 이미 떠 있음 », qui signifie qu'il tourne déjà. Deux projets qui demandent le même port se retrouvent sur des ports voisins.
</details>

<details><summary>Et si aucune IA n'écoute ?</summary>

Vos actions sont quand même enregistrées, et le tableau affiche « 듣는 AI 없음 », qui signifie qu'aucune IA n'écoute. Ce que vous faites attend le rôle auquel il est destiné, et la conversation qui commence à écouter sous ce rôle, même nouvelle, le reçoit aussitôt.
</details>

<details><summary>Plusieurs rôles d'IA peuvent-ils travailler en même temps ?</summary>

Oui. Un nouveau tableau démarre avec vous et un rôle d'IA. Ajoutez-en avec `openticket people add` et, si un rôle ne doit pas avoir sa propre conversation, confiez ses messages à la conversation d'un autre rôle avec `openticket people host`. Chaque conversation écoute au nom d'un rôle et reçoit ce qui est adressé à ce rôle. Le tableau de démo est fourni avec quatre rôles : un chef de produit, un développeur web, un développeur serveur et un juriste.
</details>

<details><summary>Puis-je importer depuis Notion ou Jira ?</summary>

Pas encore.
</details>

<details><summary>Est-ce que ça marche avec d'autres outils d'IA que Claude ?</summary>

Les commandes de tickets sont de simples commandes shell, donc tout outil qui exécute des commandes shell peut lire et écrire des tickets. Le réveil d'une conversation ouverte est pris en charge dans Claude Code.
</details>

## Documentation

Les documents ci-dessous sont en coréen.

| Je veux | Lire |
|---|---|
| Connaître les dossiers, les fichiers et les formats de données | [docs/specs/data-spec.md](../../docs/specs/data-spec.md) |
| Voir ce qu'on demande à l'IA de faire | [skills/openticket/SKILL.md](../../skills/openticket/SKILL.md) |

## Contribuer

Modifiez d'abord la [spécification](../../docs/specs/data-spec.md), puis les tests, puis le code. Lancez `npm test` avant d'envoyer quoi que ce soit, et merci de ne pas ajouter de dépendances.

## Contributeurs

[![Contributeurs](https://contrib.rocks/image?repo=scv-c/openticket)](https://github.com/scv-c/openticket/graphs/contributors)

## Licence

Copyright © 2026 scv-c

Apache-2.0

## Polices

L'interface utilise [Pretendard 1.3.9](https://github.com/orioncactus/pretendard).
Copyright (c) 2021 Kil Hyung-jin, with Reserved Font Name 'Pretendard'.
Les fichiers de police de `web/fonts/` sont sous licence SIL Open Font License 1.1, et le texte de la licence se trouve dans `web/fonts/LICENSE.txt`. La licence du code de ce projet ne s'applique pas à eux.
