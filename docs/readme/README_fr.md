<div align="center">

<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../../docs/design/icon/mark/lockup-horizontal-dark.svg">
    <img src="../../docs/design/icon/mark/lockup-horizontal.svg" alt="Open ticket" height="40">
  </picture>
</p>

[English](../../README.md) · [简体中文](README_zh-Hans.md) · [繁體中文](README_zh-Hant.md) · [Español](README_es.md) · **Français** · [Bahasa Indonesia](README_id.md) · [日本語](README_ja.md) · [한국어](README_ko.md) · [Русский](README_ru.md) · [Tiếng Việt](README_vi.md) <!-- synced with README.md blob ef9a996d8a7168a37bf882ff9a16493dcfbca4b1 -->

[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue)](../../LICENSE) [![Node 24 or newer](https://img.shields.io/badge/node-%3E%3D24-339933)](../../package.json) [![Tests](https://github.com/scv-c/openticket/actions/workflows/test.yml/badge.svg)](https://github.com/scv-c/openticket/actions/workflows/test.yml)

Open ticket, Manage projects with AI!

</div>

# Open ticket

**Open ticket** est un tableau de tâches sur lequel vous travaillez avec Claude Code. Le tableau s'ouvre dans le volet d'aperçu de l'application de bureau Claude ou dans un onglet du navigateur, et une conversation Claude Code déjà en cours l'écoute, à l'affût de tout ce qui s'y passe. Commentez une carte, déplacez-la ou changez son échéance, et cette conversation en est avertie, si bien que vous n'avez pas à raconter dans le chat ce que vous venez de faire à l'écran. L'IA répond elle aussi sur le tableau. Elle passe par les commandes d'Open ticket, et ses commentaires, ses nouveaux tickets et ses changements de statut s'affichent sur votre écran au fur et à mesure qu'elle les fait.

Un tableau compte une seule personne, vous, et autant de rôles d'IA que vous en mettez en place, par exemple un chef de produit et un développeur serveur. Chaque rôle écoute dans sa propre conversation, ou une conversation peut aussi recevoir les messages d'un autre rôle. Ce que vous faites sur une carte est transmis au rôle qui en a la charge, ou au rôle à qui vous adressez un commentaire, et aboutit ainsi là où se trouve déjà le contexte. Vous et l'IA voyez aussi chacun la carte que l'autre regarde (pour l'IA, le ticket qu'elle a lu ou modifié en dernier), si bien que « repousse ça à vendredi » fonctionne sans numéro de ticket. Quand l'IA a besoin d'une décision ou d'une réponse, elle pose la question sur la carte, et la pastille « 내 차례 » (mon tour) en haut de l'écran rassemble tout ce qui vous attend.

Les tickets sont des fichiers Markdown rangés dans un dossier `openticket/` à l'intérieur de votre projet. Vous pouvez les lire, les comparer avec diff et les versionner comme le reste de votre code, et ils restent lisibles si vous arrêtez un jour d'utiliser Open ticket. Open ticket lui-même tourne avec Node seul, sans aucun paquet à installer.

![Le tableau : quatre colonnes de cartes. Votre carte a une bordure bleue, celle où se trouve l'IA dans le rôle de développeur serveur a une bordure verte](../../docs/images/board.png)

Voici le tableau de démo. Le contour bleu marqué 나 (« moi ») est la carte que vous regardez, et le vert, celle que regarde l'IA dans le rôle de développeur serveur. Les épingles aux coins des cartes contiennent des fils de commentaires, et un ! rouge sur une épingle signale qu'un de ses commentaires n'a pas encore été lu.

<br>

# Pourquoi Open ticket est pensé pour l'IA

La plupart des outils et consoles d'IA que nous avons utilisés ne fonctionnent que dans un sens : ils vous montrent ce que l'IA a fait et le tiennent à jour. L'autre sens manque : quand vous changez quelque chose sur cet écran, rien ne le ramène dans la conversation où l'IA travaille. Ce sont pour la plupart des produits SaaS, ou des services de gestion de projet avec une façon de travailler déjà fixée ; une IA peut y publier ses mises à jour, mais eux n'ont aucun moyen d'entrer dans sa conversation. Open ticket ajoute ce sens qui manquait, du tableau vers la conversation qui fait le travail.

Nous voulions que n'importe qui, quel que soit son métier, puisse tenir son propre tableau kanban pour un projet simplement en parlant à son IA, sans devoir d'abord apprendre un outil de gestion de projet. L'installation d'Open ticket demande encore un terminal pour l'instant, mais ensuite l'IA s'occupe de l'intendance avec de simples commandes : elle crée les tickets, les déplace et note l'avancement, pendant que vous suivez le tableau, désignez des cartes, commentez et prenez les décisions.

Open ticket est aussi pensé pour la façon dont de plus en plus de gens travaillent avec l'IA, en répartissant le travail entre plusieurs rôles d'IA ou avec un environnement d'IA bien à eux. Chaque rôle d'IA écoute dans sa propre conversation et apprend le fonctionnement du tableau grâce à un fichier de skill. Chaque action est une simple commande shell et chaque ticket un fichier texte de votre projet : c'est ce qui permet au tableau de trouver sa place à côté d'une telle configuration.

<br>

# Démarrage rapide

Le tableau de démo est le moyen le plus rapide de l'essayer, puisqu'il est livré avec des tickets d'exemple, quelques commentaires et quatre rôles d'IA déjà configurés. Il vous faut Node 24 ou une version plus récente, ainsi que Claude Code. Open ticket est pris en charge sur macOS, et ses écrans sont pour l'instant en coréen.

```bash
git clone https://github.com/scv-c/openticket
cd openticket
npm run demo
```

`npm run demo` crée le tableau dans `demo/openticket`, puis lance le serveur du tableau dans ce terminal. Gardez ce terminal ouvert (Ctrl+C arrête le serveur) et allez sur <http://127.0.0.1:4519>. Vous devriez voir six cartes réparties en quatre colonnes : « 할 일 », « 진행 중 », « 확인 필요 » et « 끝남 », c'est-à-dire à faire, en cours, à vérifier et terminé. La pastille « 내 차례 » en haut affiche quatre éléments, car la démo commence avec une décision à prendre, deux questions auxquelles répondre et une tâche terminée, T-15, qui attend votre approbation.

## Connecter votre IA

Connectez ensuite une conversation Claude Code pour qu'elle puisse écouter le tableau.

1. Ouvrez un deuxième terminal et allez dans le dossier `demo` du dépôt cloné ; depuis le dossier où vous avez lancé `git clone`, c'est `cd openticket/demo`. Lancez-y Claude Code avec `claude`. Dans l'application de bureau Claude, ouvrez plutôt le dossier `demo`.
2. Collez cette ligne :

   ```
   Ouvre le tableau et commence à écouter en tant que chef de produit
   ```

   La démo a déjà placé le skill Open ticket dans ce dossier, l'IA connaît donc les commandes. Elle voit que le serveur tourne et s'y connecte au lieu d'en lancer un second. Puis elle commence à écouter : elle exécute en arrière-plan une commande qui rend la main dès qu'il se passe quelque chose sur le tableau, et la conversation reste libre pour tout ce que vous voudriez lui demander entre-temps.
3. L'IA vous donne un lien qui se termine par `?session=…`. Une session est une conversation ouverte avec l'IA, et, en ouvrant le tableau par ce lien, vous lui indiquez à quelle conversation appartient votre écran. Tout ce que vous y faites et qui ne s'adresse pas à un rôle précis, comme une modification sur une carte sans responsable, arrive alors dans cette conversation. L'application de bureau Claude ouvre le lien pour vous dans son volet d'aperçu. Dans un terminal, collez-le dans la barre d'adresse de votre navigateur et, si vous le perdez, demandez à l'IA de relancer `openticket url`.
4. Sur la carte T-12, « 로그인 화면 기획 » (conception de l'écran de connexion), cliquez sur l'épingle de commentaire, choisissez « 기획자에게 묻기 » (demander au chef de produit) et envoyez `Merci de raccourcir le texte du bouton`.

En moins d'une seconde, la conversation se réveille et se met à rédiger une réponse, qu'elle publie sous votre commentaire sur la carte. Quand vous voyez la réponse à cet endroit et « AI가 듣는 중 » (une IA écoute) en haut à droite du tableau, tout est connecté.

En cas de blocage, ouvrez Claude Code ou un autre agent de code à la racine du dossier `openticket` cloné et collez :

```
Lis docs/readme/README_fr.md et skills/openticket/SKILL.md, lance la démo d'Open ticket, connecte-toi avec le skill et dis-moi où cliquer.
```

<br>

# Comment se déroule un aller-retour

<p align="center"><img src="../../docs/images/how-it-works.svg" width="560" alt="Un aller-retour : ce que vous faites sur le tableau passe par le serveur local jusqu'à la conversation d'IA à laquelle il est destiné, l'IA répond par une commande qui s'affiche aussitôt sur votre tableau, et chaque ticket reste un simple fichier texte dans votre projet"></p>

Entre le tableau et votre conversation, il n'y a qu'un petit serveur sur votre propre ordinateur. Quand l'IA commence à écouter, elle laisse `openticket wait` tourner en arrière-plan, et cette commande attend que vous fassiez quelque chose sur le tableau. Le serveur enregistre alors ce que vous avez fait, écrit une ligne qui le décrit et met fin à la commande. Claude Code réveille une conversation chaque fois que l'une de ses commandes en arrière-plan se termine : l'IA lit donc cette ligne, répond avec des commandes Open ticket et se remet à attendre, pendant que le serveur affiche le résultat sur votre écran.

Les commentaires, les choix entre options et les approbations réveillent la conversation tout de suite. Les déplacements de cartes, les changements de date et les autres modifications attendent que vous ayez marqué une pause de trois secondes, puis arrivent ensemble : réorganiser cinq cartes ne réveille donc l'IA qu'une seule fois. L'attente ne coûte rien, et chaque réveil est un tour de parole ordinaire dans cette conversation, qui compte dans votre utilisation comme n'importe quel autre message.

Les modifications faites par une IA ne réveillent jamais personne, ce qui empêche deux rôles d'IA de se relancer l'un l'autre dans une boucle sans fin. Les rôles d'IA peuvent tout de même se laisser des commentaires sur les cartes, et l'autre rôle les lit à son prochain réveil.

Le serveur écrit chaque événement, dans l'ordre, dans `openticket/events.jsonl` et retient jusqu'où chaque rôle a lu. Une conversation qui a cessé d'écouter un moment, ou une nouvelle conversation pour le même rôle, récupère ce qu'elle a manqué dès qu'elle se remet à écouter.

Open ticket n'utilise pas MCP. MCP permet à une IA d'appeler les outils d'un serveur, mais ne donne au serveur aucun moyen de lancer un tour de parole dans une conversation au repos, ni d'en ouvrir une nouvelle. Avec MCP, l'IA n'apprendrait ce que vous avez fait à l'écran que la prochaine fois qu'elle déciderait de consulter le tableau.

<br>

# Ce qui quitte votre ordinateur

Le serveur du tableau n'écoute que sur `127.0.0.1`, si bien que les autres machines ne peuvent pas l'atteindre, et il n'envoie rien de lui-même. Les écrans ne font aucune requête vers Internet non plus, et même leur police est livrée avec le code. Ce que votre IA lit sur le tableau, en revanche, quitte bien votre ordinateur : cela part vers votre service d'IA avec le reste de la conversation, y compris les trois courtes lignes que le hook ajoute à chaque message que vous envoyez (voir « L'utiliser dans votre projet »).

Vous pouvez aussi demander à Open ticket de transmettre à une commande ou à une adresse web définie dans `openticket/config.local.json` les événements qu'aucune conversation à l'écoute ne prend en charge. Il exécute la commande en lui passant l'événement en JSON sur son entrée standard, ou envoie ce même JSON à l'adresse par une requête POST. Il ne le fait que si vous l'y autorisez, en lançant le serveur avec `openticket serve --allow-delivery` ou en définissant `OPENTICKET_ALLOW_DELIVERY=1`. Ce fichier pourrait arriver dans un dossier de tableau que quelqu'un d'autre vous a donné, et une commande qui s'y trouve ne devrait jamais s'exécuter du seul fait que vous avez ouvert son tableau.

<br>

# Règles à connaître

Les tickets se répartissent en quatre niveaux : jalon › epic › feature › task. Un jalon est un objectif avec une date cible, comme une première version. Un epic en est une grande partie, comme les comptes ; une feature est une fonctionnalité, comme la connexion ; et une task est un travail précis, comme la conception de l'écran de connexion. La task est la plus petite unité et ne peut pas contenir d'autres tickets.

Les dates d'un ticket parent couvrent toujours celles de ses enfants. Si vous prolongez un enfant au-delà de son parent, le parent s'allonge avec lui, et ainsi de suite jusqu'en haut. Un parent dont les dates correspondaient exactement à celles de ses enfants les suit aussi quand ils raccourcissent, tandis qu'un parent auquel vous avez laissé de la marge garde cette marge. Si une modification faite à l'écran doit déplacer les dates d'autres tickets, l'écran vous montre lesquels avant d'enregistrer.

Quand l'IA termine une tâche, elle déplace la carte dans « à vérifier » avec ses preuves, c'est-à-dire ce qu'elle a contrôlé et ce qu'elle n'a pas pu contrôler. Sur un nouveau tableau, la carte passe ensuite directement dans « terminé » et apparaît parmi les travaux tout juste achevés, sauf si elle attend encore un choix ou une réponse de votre part, auquel cas elle reste dans « à vérifier ». Les décisions restent entre vos mains. Ce qui arrive dans « Mon tour », ce sont les choix et les réponses, et même si l'IA présente les options avec leurs risques et une recommandation, elle n'enregistre que le choix que vous avez réellement fait. Si vous préférez approuver vous-même le travail terminé, dites-le à l'IA : les approbations arriveront alors aussi dans « Mon tour ». Le tableau de démo est réglé ainsi dès le départ, c'est pourquoi T-15 attend votre approbation.

<br>

# Quatre écrans

Les quatre écrans affichent les mêmes tickets et se mettent à jour dès que quelque chose change.

| Écran | Ce que vous voyez | |
|---|---|---|
| Tableau `/` | Les cartes par colonne. « Mon tour » permet de choisir, approuver et répondre sur place | <img src="../../docs/images/turn.png" width="320" alt="Panneau Mon tour ouvert sur le tableau"> |
| Ticket `/detail.html?id=T-12` | Aperçu, étapes, ce qui a été vérifié et ce qui ne l'a pas été, la décision à prendre, images, commentaires | <img src="../../docs/images/detail.png" width="320" alt="Détail d'un ticket"> |
| Planning `/gantt.html` | Des barres de dates du jalon jusqu'à chaque task, en lecture seule | <img src="../../docs/images/gantt.png" width="320" alt="Planning"> |
| Personnes `/people.html` | Chaque personne et chaque rôle d'IA avec ses cartes, et si cette IA écoute | <img src="../../docs/images/people.png" width="320" alt="Personnes"> |

<br>

# Parlez à votre IA comme ceci

Vous n'avez pas besoin d'apprendre les commandes, puisque le skill les enseigne à l'IA. Demandez avec vos propres mots :

| Vous dites | Ce qui se passe |
|---|---|
| « Ouvre le tableau et commence à écouter » | Lance le serveur si besoin, ouvre le tableau et reste à l'écoute |
| « Repousse ça à vendredi » | Lit la carte que vous regardez, déplace son échéance et vous indique quelles dates des parents ont bougé avec elle |
| « Qu'est-ce qui m'attend ? » | Liste ce qui vous attend : choisir, approuver, répondre |
| « Montre-moi le tableau » | Dessine le tableau directement dans le chat, sous la forme que le chat peut afficher |
| « Crée une task pour le texte d'erreur sous T-10 » | Crée le ticket sous le bon parent |
| « Vérifie le tableau » | Liste ce qui ne va pas : fichiers cassés, parents et dates qui enfreignent les règles, images qui ne sont pas en WebP, fichiers au-dessus de la taille limite |
| « Ajoute une colonne QA » | Ajoute ou renomme des colonnes du tableau. Un tableau a de trois à sept colonnes |
| « Je validerai moi-même le travail terminé » | Le travail terminé attend votre approbation dans « à vérifier ». Dites « Clôture automatiquement le travail terminé » pour revenir en arrière |
| Un commentaire de carte qui interroge l'IA | L'IA répond sur cette carte, pas dans le chat |

Si une modification doit aussi raccourcir d'autres tickets, l'IA vous consulte d'abord, par exemple : « Déplacer l'échéance de T-10 au 8 décembre raccourcit aussi sa task T-13 du 10 au 8 décembre. Je continue ? »

<br>

# L'utiliser dans votre projet

Lancez `init` à la racine de votre projet :

```bash
cd my-project
node <path-to-openticket>/src/cli/main.js init
```

Il installe quatre choses et n'écrase jamais ce qui existe déjà, vous pouvez donc le relancer sans risque :

- `openticket/`, le dossier du tableau.
- `.claude/skills/openticket/`, une copie du dossier `skills/openticket/` de ce dépôt. Claude Code cherche les skills d'un projet dans `.claude/skills/`, et c'est ce skill qui apprend à l'IA les commandes et les règles du tableau.
- Une entrée `openticket` dans `.claude/launch.json`, qui permet à l'application de bureau Claude d'ouvrir le tableau dans son volet d'aperçu. L'IA trouve aussi la commande `openticket` grâce à cette entrée, si bien que rien n'a besoin de figurer dans votre PATH.
- Un hook dans `.claude/settings.json` qui ajoute trois courtes lignes à chaque message que vous envoyez : ce qu'est le tableau, la règle pour y consigner le travail et son état actuel, c'est-à-dire la carte que vous regardez, le travail en cours et le nombre d'éléments qui attendent après vous et après l'IA. C'est ainsi que le travail que vous demandez dans le chat finit dans un ticket, avec l'avancement noté en cours de route et les preuves jointes quand l'IA le remet pour vérification.

`init` laisse tels quels les autres entrées et réglages de ces fichiers. Désactivez certaines parties avec `--no-skill`, `--no-preview` ou `--no-hook`, et ajoutez les tickets de démo avec `--sample`. Ouvrez ensuite Claude Code dans le projet et dites « Ouvre le tableau et commence à écouter ». Pour obtenir un skill plus récent par la suite, supprimez `.claude/skills/openticket/` et relancez `init`.

## Un projet déjà en cours

Dites à l'IA « Mets sur le tableau ce qu'on a fait jusqu'ici ». Elle lit vos docs et votre historique git avec `openticket survey` et vous montre un arbre de brouillons de tickets pour le travail terminé, le travail en cours et la suite. Une fois que vous avez dit oui, elle les ajoute tous d'un coup avec `openticket import`. Les fichiers de votre projet sont seulement lus, jamais modifiés. Si `init` trouve un dépôt git ou des fichiers Markdown à la racine de votre projet, il vous le propose à la fin.

## Git

Le dossier du tableau a son propre `.gitignore`, qui garde deux choses hors de git : `openticket/run/`, où le serveur prend des notes pendant qu'il tourne, et `openticket/config.local.json`, qui contient des réglages propres à cet ordinateur. Les réglages, les tickets, les commentaires, les images et l'historique, c'est à vous de les versionner si vous voulez les avoir dans votre dépôt. Open ticket ne fait jamais de commit ni de push à votre place, et il ne lit votre historique git que pour `openticket survey`.

## Images et vérifications du tableau

Les images que vous collez à l'écran ou joignez avec `openticket attach` sont enregistrées en WebP, un format qui pèse en général moins de la moitié de la même image en PNG et qui garde léger un tableau que vous versionnez. Open ticket convertit lui-même les PNG, sans aucune bibliothèque d'images, et si une image convertie dépasse encore la limite de 1 Mo, il la réduit jusqu'à ce qu'elle tienne. Il ne sait pas convertir le JPEG ni le GIF : ces formats sont donc refusés avec la raison, tout comme un WebP au-dessus de la limite.

Comme les tickets sont de simples fichiers que les humains et les IA peuvent aussi modifier directement, le serveur vérifie tout le tableau toutes les 10 modifications et, si quelque chose ne va pas, le signale à l'écran et à l'IA à l'écoute. Vous pouvez lancer la même vérification à tout moment avec `openticket doctor`, et `openticket webp --all` convertit d'un coup en WebP les anciennes images PNG d'un tableau. Ces deux nombres sont des réglages de `openticket/config.json` : `check.everyEdits` correspond aux 10 modifications, et 0 désactive la vérification, tandis que `content.maxBytes` correspond à la limite de 1 Mo.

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

<br>

# Commandes

L'IA exécute ces commandes, et vous pouvez les lancer vous aussi ; depuis votre propre terminal, elles agissent en votre nom. Ici, `openticket` désigne `node <path-to-openticket>/src/cli/main.js`, et lancer `npm link` une fois dans le dépôt vous permet d'utiliser le nom court.

| Commande | Ce qu'elle fait |
|---|---|
| `openticket init [--sample]` | Crée le tableau, installe le skill, le réglage d'aperçu et le hook |
| `openticket survey` | Rassemble ce que disent les docs et l'historique git d'un projet en cours, prêt à passer sur le tableau |
| `openticket import --from drafts.json --dry-run` | Prévisualise plusieurs brouillons de tickets sous forme d'arbre. Retirez `--dry-run` pour les ajouter d'un coup |
| `openticket serve` | Lance le serveur local, sur `127.0.0.1:4519` par défaut. Avec `--allow-delivery`, il transmet les événements à la commande ou à l'adresse de `openticket/config.local.json` |
| `openticket url` | Affiche le lien du tableau pour cette conversation, qui se termine par `?session=…` |
| `openticket list` · `show <id>` | Liste les tickets · affiche un ticket avec ses commentaires |
| `openticket new task "<title>" --parent T-10` | Crée un ticket |
| `openticket set <id> --due 2026-12-11` | Modifie les champs d'un ticket : dates, responsable, résumé, etc. |
| `openticket move <id> review` | Déplace une carte vers une autre colonne. `review` est la colonne « 확인 필요 » |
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

<br>

# Prérequis

Il vous faut Node 24 ou une version plus récente, git pour récupérer le code et Claude Code côté IA. Open ticket lui-même ne demande ni compte, ni clé d'API, ni Docker, ni service payant.

macOS est le système pris en charge. Le réveil d'une conversation déjà ouverte fonctionne avec Claude Code, dans un terminal ou dans l'application de bureau Claude, et tout outil capable d'exécuter des commandes shell peut lire et écrire des tickets.

<br>

# Feuille de route

- Installer depuis npm
- Glisser-déposer des cartes sur écran tactile
- Partager un tableau entre plusieurs ordinateurs
- Écrans en anglais
- Réveiller des conversations dans d'autres outils d'IA que Claude Code

<br>

# FAQ

<details><summary>Ai-je besoin d'un compte ?</summary>

Non. Open ticket n'a ni inscription ni clé, et Claude Code a besoin de sa propre connexion, comme d'habitude.
</details>

<details><summary>Où sont mes données ?</summary>

Dans le dossier `openticket/` de votre projet, sous forme de fichiers Markdown et JSON, plus des images WebP. Open ticket ne stocke rien ailleurs.
</details>

<details><summary>Que dois-je voir après <code>init</code> ?</summary>

Un tableau vide avec les mêmes quatre colonnes que la démo. Demandez à l'IA de les renommer ou d'en changer le nombre, et créez le premier ticket en disant à l'IA « crée un ticket » ou avec `openticket new task "<title>"`.
</details>

<details><summary>Comment changer de port ?</summary>

Utilisez `npm run demo -- --port 4600` pour la démo et `openticket serve --port 4600` sinon. Si le port est pris, le serveur passe au port libre suivant et affiche l'adresse obtenue.
</details>

<details><summary>Comment arrêter le serveur ?</summary>

Si vous l'avez lancé, appuyez sur Ctrl+C dans son terminal. Si c'est l'IA qui l'a lancé, demandez-lui de l'arrêter, ou terminez le processus dont le `pid` figure dans `openticket/run/server.json`.
</details>

<details><summary>Comment repartir de zéro, ou tout retirer ?</summary>

Pour la démo, supprimez `demo/` et relancez `npm run demo`. Pour votre projet, supprimez `openticket/`, `.claude/skills/openticket/`, l'entrée `openticket` dans `.claude/launch.json` et le hook `hook.js` dans `.claude/settings.json`.
</details>

<details><summary>Puis-je faire tourner plusieurs tableaux à la fois ?</summary>

Oui, avec un tableau et un serveur par projet. Un deuxième serveur sur le même tableau est refusé avec « 서버가 이미 떠 있음 », qui signifie qu'un serveur tourne déjà, et deux projets qui demandent le même port se retrouvent sur des ports voisins.
</details>

<details><summary>Et si aucune IA n'écoute ?</summary>

Ce que vous faites est quand même enregistré et attend le rôle auquel il est destiné, et le tableau affiche « 듣는 AI 없음 » (aucune IA n'écoute) jusqu'à ce qu'une conversation écoute de nouveau sous ce rôle.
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

<br>

# Documentation

Les documents ci-dessous sont en coréen.

| Je veux | Lire |
|---|---|
| Connaître les dossiers, les fichiers et les formats de données | [docs/specs/data-spec.md](../../docs/specs/data-spec.md) |
| Voir ce qu'on demande à l'IA de faire | [skills/openticket/SKILL.md](../../skills/openticket/SKILL.md) |

<br>

# Contribuer

La [spécification](../../docs/specs/data-spec.md) définit les fichiers et les messages que partagent les écrans, le serveur et les commandes : une modification commence donc par elle, passe ensuite par les tests, et n'arrive qu'en dernier dans le code. Lancez `npm test` avant d'envoyer quoi que ce soit, et merci de ne pas ajouter de dépendances : Open ticket n'en a aucune et doit rester ainsi.

<br>

# Contributeurs

[![Contributeurs](https://contrib.rocks/image?repo=scv-c/openticket)](https://github.com/scv-c/openticket/graphs/contributors)

<br>

# Licence

Copyright © 2026 scv-c

Apache-2.0

<br>

# Polices

L'interface utilise [Pretendard 1.3.9](https://github.com/orioncactus/pretendard).
Copyright (c) 2021 Kil Hyung-jin, with Reserved Font Name 'Pretendard'.
Les fichiers de police de `web/fonts/` sont sous licence SIL Open Font License 1.1, et le texte de la licence se trouve dans `web/fonts/LICENSE.txt`. La licence du code de ce projet ne s'applique pas à eux.
