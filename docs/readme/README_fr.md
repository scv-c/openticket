<div align="center">

<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../../docs/design/icon/mark/lockup-horizontal-dark.svg">
    <img src="../../docs/design/icon/mark/lockup-horizontal.svg" alt="Open ticket" height="40">
  </picture>
</p>

[English](../../README.md) · [简体中文](README_zh-Hans.md) · [繁體中文](README_zh-Hant.md) · [Español](README_es.md) · **Français** · [Bahasa Indonesia](README_id.md) · [日本語](README_ja.md) · [한국어](README_ko.md) · [Русский](README_ru.md) · [Tiếng Việt](README_vi.md) <!-- synced with README.md blob faa34e521ff16ab982bc41fc50a4016178632a74 -->

[![Docs](https://img.shields.io/badge/docs-scv--c.github.io%2Fopenticket-1f6feb)](https://scv-c.github.io/openticket/) [![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue)](../../LICENSE) [![Node 24 or newer](https://img.shields.io/badge/node-%3E%3D24-339933)](../../package.json) [![Tests](https://github.com/scv-c/openticket/actions/workflows/test.yml/badge.svg)](https://github.com/scv-c/openticket/actions/workflows/test.yml)

Open ticket, Manage projects with AI!

**[Lire la documentation](https://scv-c.github.io/openticket/)** (en anglais)

</div>

# Open ticket

**Open ticket** est un tableau de tâches sur lequel vous travaillez avec Claude Code. Le tableau s'ouvre dans le volet d'aperçu de l'application de bureau Claude ou dans un onglet du navigateur, et une conversation Claude Code déjà en cours l'écoute, à l'affût de tout ce qui s'y passe. Commentez une carte, déplacez-la ou changez son échéance, et cette conversation en est avertie, si bien que vous n'avez pas à raconter dans le chat ce que vous venez de faire à l'écran. L'IA répond elle aussi sur le tableau. Elle passe par les commandes d'Open ticket, et ses commentaires, ses nouveaux tickets et ses changements de statut s'affichent sur votre écran au fur et à mesure qu'elle les fait.

Un tableau compte une seule personne, vous, et autant de rôles d'IA que vous en mettez en place, par exemple un chef de produit et un développeur backend. Chaque rôle écoute dans sa propre conversation, ou une conversation peut aussi prendre en charge le travail d'un autre rôle. Ce que vous faites sur une carte est transmis au rôle qui en a la charge, ou au rôle à qui vous adressez un commentaire, et aboutit ainsi là où se trouve déjà le contexte. Vous et l'IA voyez aussi chacun la carte que l'autre regarde (pour l'IA, le ticket qu'elle a lu ou modifié en dernier), si bien que « repousse ça à vendredi » fonctionne sans numéro de ticket. Quand l'IA a besoin d'une décision ou d'une réponse, elle pose la question sur la carte, et la pastille **Waiting on me** en haut de l'écran rassemble tout ce qui vous attend.

Les tickets sont des fichiers Markdown rangés dans un dossier `openticket/` à l'intérieur de votre projet. Vous pouvez les lire, les comparer avec diff et les versionner comme le reste de votre code, et ils restent lisibles si vous arrêtez un jour d'utiliser Open ticket. Open ticket lui-même tourne avec Node seul, sans aucun paquet à installer.

![Le tableau : quatre colonnes de cartes. Votre carte a une bordure bleue, celle où se trouve l'IA Backend a une bordure verte](../../docs/images/board.png)

Voici le tableau de démo. Le contour bleu marqué **Me** est la carte que vous regardez, et le vert, celle que regarde l'IA Backend. Les épingles aux coins des cartes contiennent des fils de commentaires, et un ! rouge sur une épingle signale qu'un de ses commentaires n'a pas encore été lu.

<br>

# Pourquoi Open ticket est pensé pour l'IA

La plupart des outils et consoles d'IA que nous avons utilisés ne fonctionnent que dans un sens : ils vous montrent ce que l'IA a fait et le tiennent à jour. L'autre sens manque : quand vous changez quelque chose sur cet écran, rien ne le ramène dans la conversation où l'IA travaille. Ce sont pour la plupart des produits SaaS, ou des services de gestion de projet avec une façon de travailler déjà fixée ; une IA peut y publier ses mises à jour, mais eux n'ont aucun moyen d'entrer dans sa conversation. Open ticket ajoute ce sens qui manquait, du tableau vers la conversation qui fait le travail.

Nous voulions que n'importe qui, quel que soit son métier, puisse tenir son propre tableau kanban pour un projet simplement en parlant à son IA, sans devoir d'abord apprendre un outil de gestion de projet. L'installation d'Open ticket demande encore un terminal pour l'instant, mais ensuite l'IA s'occupe de l'intendance avec de simples commandes : elle crée les tickets, les déplace et note l'avancement, pendant que vous suivez le tableau, désignez des cartes, commentez et prenez les décisions.

Open ticket est aussi pensé pour la façon dont de plus en plus de gens travaillent avec l'IA, en répartissant le travail entre plusieurs rôles d'IA ou avec un environnement d'IA bien à eux. Chaque rôle d'IA écoute dans sa propre conversation et apprend le fonctionnement du tableau grâce à un fichier de skill. Chaque action est une simple commande shell et chaque ticket un fichier texte de votre projet : c'est ce qui permet au tableau de trouver sa place à côté d'une telle configuration.

<br>

# Démarrage rapide

Il vous faut Node 24 ou une version plus récente, ainsi que Claude Code. Open ticket est pris en charge sur macOS. Ses écrans existent en coréen et en anglais : un nouveau tableau démarre en coréen, sauf si vous demandez à l'IA un tableau en anglais ou ajoutez `--lang en` à `openticket init`, comme le font les étapes ci-dessous. Le skill qui apprend à l'IA à utiliser le tableau est installé dans la langue du tableau, et vous pouvez changer la langue du tableau plus tard dans l'écran des réglages du tableau. Commencez par récupérer le code, dans le dossier de votre choix :

```bash
git clone https://github.com/scv-c/openticket
```

Mettez ensuite en place un tableau dans le projet que vous voulez gérer, soit en demandant à Claude Code de le faire, soit à la main. Les deux voies aboutissent au même résultat : un tableau, les rôles que vous avez choisis et une conversation qui reçoit le travail de chaque rôle. Ci-dessous, `<openticket>` désigne le dossier que vous avez cloné, et `openticket` dans une commande est l'abréviation de `node <openticket>/src/cli/main.js` (lancez `npm link` une fois dans ce dossier pour pouvoir taper `openticket` tel quel).

| | Demander à l'IA | Ou le faire vous-même |
|---|---|---|
| Créer le tableau | Ouvrez Claude Code dans votre projet (`claude` dans un terminal, ou ouvrez le dossier dans l'application de bureau Claude) et collez :<br>`Lis <openticket>/skills/openticket/en/SKILL.md et mets en place un tableau Open ticket en anglais dans ce projet` | Dans votre projet, lancez `openticket init --lang en` |
| L'ouvrir | L'IA lance le serveur du tableau et ouvre le tableau | Lancez `openticket serve` dans votre projet et ouvrez l'adresse qu'il affiche. La première fois, une courte visite guidée montre où tout se trouve |
| Rôles | L'IA demande si une seule conversation avec l'IA doit tout prendre en charge ou si vous préférez répartir le travail en rôles, et utilise les noms que vous donnez. Aucun nom n'est fixé à l'avance | Ajoutez chaque rôle sous le nom de votre choix sur l'écran des réglages du tableau, qu'ouvre le bouton d'engrenage en haut, ou avec une commande comme `openticket people add design Designer` |
| Conversations | L'IA écoute dans cette conversation et, pour les rôles que vous ajoutez, soit elle y prend en charge leur travail, soit elle vous aide à ouvrir une conversation pour chacun | Pour chaque rôle, ouvrez Claude Code dans votre projet et collez `Commence à écouter sur le tableau openticket en tant que Designer (design)`, ou faites-le prendre en charge par un rôle déjà à l'écoute avec `openticket people host design ai`. L'écran Personnes montre quels rôles écoutent |
| Premiers pas | L'IA place sur le tableau une carte intitulée « Getting started with Open ticket » et vous guide à travers ses cinq étapes, de la mise de votre travail sur des cartes à une question sur la carte où vous venez de cliquer | Dites « Ouvre le tableau et commence à écouter » dans cette conversation ; sur un tableau qui n'a pas encore de tickets, l'IA propose la même carte |

Quand l'IA ouvre le tableau pour vous, elle utilise un lien qui se termine par `?session=…`. Une session est une conversation ouverte avec l'IA, et, en ouvrant le tableau par ce lien, vous lui indiquez à quelle conversation appartient votre écran, si bien que tout ce que vous y faites et qui ne s'adresse pas à un rôle précis arrive dans cette conversation. L'application de bureau Claude ouvre le lien dans son volet d'aperçu. Dans un terminal, collez-le dans la barre d'adresse de votre navigateur et, si vous le perdez, demandez à l'IA de relancer `openticket url`.

En cas de blocage, ouvrez Claude Code à la racine du dossier `openticket` cloné et collez :

```
Lis docs/readme/README_fr.md et skills/openticket/en/SKILL.md, puis aide-moi à mettre en place Open ticket dans mon projet situé à <chemin> et dis-moi où cliquer.
```

## Voir d'abord les écrans

Pour jeter un coup d'œil avant de connecter une IA, lancez le tableau de démo. Ses tickets, ses commentaires et ses quatre rôles d'IA (un chef de produit, un développeur frontend, un développeur backend et un juriste) sont inventés pour la démo. Un tableau dans votre propre projet démarre avec vous et une seule IA, et les autres rôles, c'est à vous de les ajouter et de les nommer.

```bash
cd openticket
node src/cli/main.js init --sample --lang en --board demo/openticket
npm run demo
```

La deuxième ligne crée un tableau de démo en anglais dans `demo/openticket`, puis `npm run demo` lance le serveur du tableau dans ce terminal. Gardez ce terminal ouvert (Ctrl+C arrête le serveur) et allez sur <http://127.0.0.1:4519>. Vous devriez voir six cartes réparties en quatre colonnes : To do, Doing, Review et Done. La pastille **Waiting on me** en haut affiche quatre éléments, car la démo commence avec une décision à prendre, deux questions auxquelles répondre et une tâche terminée, T-15, qui attend votre approbation.

Sans la deuxième ligne, `npm run demo` crée le tableau de démo en coréen. Si vous avez déjà lancé la démo, supprimez d'abord `demo/`.

<br>

# Deux façons de l'utiliser

Vous pouvez mettre le travail sur le tableau vous-même ou le demander à l'IA dans le chat. Les deux créent les mêmes cartes, et vous pouvez les mêler sur un même tableau.

- **Sur le tableau.** À la fin de la colonne To do, cliquez sur **+ Add a card**, écrivez le travail en une ligne et choisissez un responsable. Choisissez **Me** et cliquez sur **Add** pour garder la carte pour vous. Choisissez un rôle d'IA et cliquez sur **Hand over** : la carte passe à ce rôle avec un commentaire lui demandant de prendre le travail en charge. La conversation qui écoute ce rôle s'y met aussitôt.
- **Dans le chat.** Dites à l'IA ce dont vous avez besoin avec vos propres mots. Elle crée la carte, ou reprend celle qui existe déjà, y note son avancement en travaillant et la rend avec ce qu'elle a vérifié.

Ce que vous faites à l'écran va au rôle d'IA qui a la charge de la carte, ou au rôle à qui vous adressez un commentaire. Ce que fait l'IA s'affiche tout de suite à votre écran et ne réveille personne.

<br>

# Comment se déroule un aller-retour

<p align="center"><img src="../../docs/images/how-it-works.svg" width="560" alt="Un aller-retour : ce que vous faites sur le tableau passe par le serveur local jusqu'à la conversation d'IA à laquelle il est destiné, l'IA répond par une commande qui s'affiche aussitôt sur votre tableau, et chaque ticket reste un simple fichier texte dans votre projet"></p>

Entre le tableau et votre conversation, il n'y a qu'un petit serveur sur votre propre ordinateur. Quand l'IA commence à écouter, elle laisse `openticket wait` tourner en arrière-plan, et cette commande attend que vous fassiez quelque chose sur le tableau. Le serveur enregistre alors ce que vous avez fait, écrit une ligne qui le décrit et met fin à la commande. Claude Code réveille une conversation chaque fois que l'une de ses commandes en arrière-plan se termine : l'IA lit donc cette ligne, répond avec des commandes Open ticket et se remet à attendre, pendant que le serveur affiche le résultat sur votre écran.

Les commentaires, les choix, les approbations et les renvois réveillent la conversation tout de suite. Les déplacements de cartes, les changements de date et les autres modifications attendent que vous ayez marqué une pause (trois secondes par défaut), puis arrivent ensemble : réorganiser cinq cartes ne réveille donc qu'une seule fois une conversation à l'écoute. Une commande ou une adresse web configurée pour recevoir les événements (voir « Ce qui quitte votre ordinateur ») reçoit en revanche chaque modification séparément. L'attente ne coûte rien, et chaque réveil est un tour de parole ordinaire dans cette conversation, qui compte dans votre utilisation comme n'importe quel autre message.

Les modifications faites par une IA ne réveillent jamais personne, ce qui empêche deux rôles d'IA de se relancer l'un l'autre dans une boucle sans fin. Les rôles d'IA peuvent tout de même se laisser des commentaires sur les cartes, et l'autre rôle les lit à son prochain réveil.

Le serveur écrit chaque événement, dans l'ordre, dans `openticket/events.jsonl` et retient jusqu'où chaque rôle a lu. Une conversation qui a cessé d'écouter un moment, ou une nouvelle conversation pour le même rôle, récupère ce qu'elle a manqué dès qu'elle se remet à écouter.

Open ticket n'utilise pas MCP. MCP permet à une IA d'appeler les outils d'un serveur, mais ne donne au serveur aucun moyen de lancer un tour de parole dans une conversation au repos, ni d'en ouvrir une nouvelle. Avec MCP, l'IA n'apprendrait ce que vous avez fait à l'écran que la prochaine fois qu'elle déciderait de consulter le tableau.

<br>

# Ce qui quitte votre ordinateur

Le serveur du tableau n'écoute que sur `127.0.0.1`, si bien que les autres machines ne peuvent pas l'atteindre, et il n'envoie rien de lui-même. Les écrans ne font aucune requête vers Internet non plus, et même leur police est livrée avec le code. Ce que votre IA lit sur le tableau, en revanche, quitte bien votre ordinateur : cela part vers votre service d'IA avec le reste de la conversation, y compris les courtes lignes que le hook ajoute à chaque message que vous envoyez (voir « L'utiliser dans votre projet »).

Vous pouvez aussi demander à Open ticket de transmettre à une commande ou à une adresse web définie dans `openticket/config.local.json` les événements qu'aucune conversation à l'écoute ne prend en charge. Il exécute la commande en lui passant l'événement en JSON sur son entrée standard, ou envoie ce même JSON à l'adresse par une requête POST. Si le rôle visé par un événement a eu une conversation au cours des sept derniers jours qui n'écoute pas en ce moment, le JSON porte son identifiant dans `roles[].session`, et une commande le reçoit aussi dans la variable d'environnement `OPENTICKET_SESSION`, ce qui permet au programme de reprendre cette conversation au lieu d'en ouvrir une nouvelle. Faites ajouter `--as <role>` par le programme à chaque commande qui écrit sur le tableau. Sans cela, une écriture est refusée ou comptée comme la vôtre et renvoyée. Open ticket ne transmet les événements que si vous l'y autorisez, en lançant le serveur avec `openticket serve --allow-delivery` ou en définissant `OPENTICKET_ALLOW_DELIVERY=1`. Ce fichier pourrait arriver dans un dossier de tableau que quelqu'un d'autre vous a donné, et une commande qui s'y trouve ne devrait jamais s'exécuter du seul fait que vous avez ouvert son tableau.

<br>

# Règles à connaître

Les tickets se répartissent en quatre niveaux : jalon › epic › feature › task. Un jalon est un objectif avec une date cible, comme une première version. Un epic en est une grande partie, comme les comptes ; une feature est une fonctionnalité, comme la connexion ; et une task est un travail précis, comme la conception de l'écran de connexion. La task est la plus petite unité et ne peut pas contenir d'autres tickets.

Les dates d'un ticket parent couvrent toujours celles de ses enfants. Si vous prolongez un enfant au-delà de son parent, le parent s'allonge avec lui, et ainsi de suite jusqu'en haut. Un parent dont les dates correspondaient exactement à celles de ses enfants les suit aussi quand ils raccourcissent, tandis qu'un parent auquel vous avez laissé de la marge garde cette marge. Si une modification faite à l'écran doit déplacer les dates d'autres tickets, l'écran vous montre lesquels avant d'enregistrer.

Quand l'IA termine une tâche, elle déplace la carte dans « à vérifier » avec ses preuves, c'est-à-dire ce qu'elle a vérifié et ce qu'elle n'a pas pu vérifier. Sur un nouveau tableau, la carte passe ensuite directement dans « terminé » et apparaît sous **Recently finished**, sauf si elle attend encore un choix ou une réponse de votre part, auquel cas elle reste dans « à vérifier ». Les décisions restent entre vos mains. Ce qui arrive dans **Waiting on me**, ce sont les choix et les réponses, et même si l'IA présente les options avec leurs risques et une recommandation, elle n'enregistre que le choix que vous avez réellement fait. Si vous préférez approuver vous-même le travail terminé, dites-le à l'IA : les approbations arriveront alors aussi dans **Waiting on me**. Le tableau de démo est réglé ainsi dès le départ, c'est pourquoi T-15 attend votre approbation.

<br>

# Quatre écrans

Les quatre écrans affichent les mêmes tickets et se mettent à jour dès que quelque chose change.

| Écran | Ce que vous voyez | |
|---|---|---|
| Tableau `/` | Les cartes par colonne. **Waiting on me** permet de choisir, approuver et répondre sur place, et la pastille **Overdue** n'affiche que les cartes non terminées dont l'échéance est dépassée | <img src="../../docs/images/turn.png" width="320" alt="Panneau Waiting on me ouvert sur le tableau"> |
| Ticket `/detail.html?id=T-12` | Aperçu, étapes, ce qui a été vérifié et ce qui ne l'a pas été, la décision à prendre, images, commentaires | <img src="../../docs/images/detail.png" width="320" alt="Détail d'un ticket"> |
| Planning `/gantt.html` | Des barres de dates du jalon jusqu'à chaque task, en lecture seule. Les pastilles du haut filtrent le travail affiché : **All**, **Open**, **Finished** ou **Overdue** | <img src="../../docs/images/gantt.png" width="320" alt="Planning"> |
| Personnes `/people.html` | Chaque personne et chaque rôle d'IA avec ses cartes, et si cette IA écoute | <img src="../../docs/images/people.png" width="320" alt="Personnes"> |

Un sprint est une plage de dates nommée qui regroupe des tasks. Quand un tableau a des sprints, un bouton de sprint en tête de la ligne de filtres de Tableau, Planning et Personnes affiche le travail d'un seul sprint, en commençant par le sprint qui inclut aujourd'hui. Ajoutez et modifiez les sprints sous **Sprints**, dans l'écran des réglages du tableau, ou demandez-le à l'IA. [Board tour](https://scv-c.github.io/openticket/board-tour.html#choosing-a-sprint) et [Settings](https://scv-c.github.io/openticket/settings.html#sprints) dans la documentation (en anglais) en donnent les détails.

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
| « Définis la semaine prochaine comme un sprint » | Ajoute un sprint avec les dates de la semaine prochaine. Les sprints ne changent que lorsque vous le demandez, et avant d'en retirer un, l'IA vous montre quelles cartes passeraient dans **Not in a sprint** |
| « Je validerai moi-même le travail terminé » | Le travail terminé attend votre approbation dans « à vérifier ». Dites « Clôture automatiquement le travail terminé » pour revenir en arrière |
| Un commentaire de carte qui interroge l'IA | L'IA répond sur cette carte, pas dans le chat |

Si une modification doit aussi raccourcir d'autres tickets, l'IA vous consulte d'abord, par exemple : « Déplacer l'échéance de T-10 au 8 décembre raccourcit aussi sa task T-13 du 10 au 8 décembre. Je continue ? »

<br>

# L'utiliser dans votre projet

Dans « Démarrage rapide », l'IA lance `init` à votre place. Pour le lancer vous-même, allez à la racine de votre projet :

```bash
cd my-project
node <path-to-openticket>/src/cli/main.js init --lang en
```

Il installe quatre choses et n'écrase jamais ce qui existe déjà, vous pouvez donc le relancer sans risque :

- `openticket/`, le dossier du tableau.
- `.claude/skills/openticket/`, le skill dans la langue du tableau : une copie du dossier `skills/openticket/en/` de ce dépôt pour un tableau en anglais, ou de `skills/openticket/` pour un tableau en coréen. Claude Code cherche les skills d'un projet dans `.claude/skills/`, et c'est ce skill qui apprend à l'IA les commandes et les règles du tableau.
- Une entrée `openticket` dans `.claude/launch.json`, qui permet à l'application de bureau Claude d'ouvrir le tableau dans son volet d'aperçu. L'IA trouve aussi la commande `openticket` grâce à cette entrée, si bien que rien n'a besoin de figurer dans votre PATH.
- Un hook dans `.claude/settings.json` qui ajoute trois courtes lignes à chaque message que vous envoyez : ce qu'est le tableau, la règle pour y consigner le travail et son état actuel, c'est-à-dire la carte que vous regardez, le travail en cours et le nombre d'éléments qui attendent après vous et après l'IA. Si le rôle sous lequel cette conversation écoute a une note sur ce qu'il fait ou un agent ou un skill à suivre, une quatrième ligne les affiche. C'est ainsi que le travail que vous demandez dans le chat finit dans un ticket, avec l'avancement noté en cours de route et les preuves jointes quand l'IA le remet pour vérification.

`init` laisse tels quels les autres entrées et réglages de ces fichiers. Désactivez certaines parties avec `--no-skill`, `--no-preview` ou `--no-hook`, et ajoutez les tickets et rôles de démo fictifs avec `--sample`. Ouvrez ensuite Claude Code dans le projet et dites « Ouvre le tableau et commence à écouter ». Sur un tableau qui n'a pas encore de tickets, l'IA vous demande d'abord comment vous voulez organiser les rôles, puis vous guide à travers la carte Getting started. Pour obtenir un skill plus récent par la suite, ou le skill dans une nouvelle langue après avoir changé la langue du tableau, supprimez `.claude/skills/openticket/` et relancez `init`.

Quand l'IA ajoute un rôle à partir de l'un de vos agents Claude Code, par exemple un agent du dossier `.claude/agents/` de votre projet, elle inscrit le nom de cet agent dans le rôle, comme l'agent ou le skill qu'il suit. Une conversation qui écoute ensuite sous ce rôle suit le même agent ou skill, si bien que vous n'avez pas à le nommer quand vous ouvrez la conversation. La FAQ sur les rôles d'IA en donne les détails.

## Un projet déjà en cours

Dites à l'IA « Mets sur le tableau ce qu'on a fait jusqu'ici ». Elle lit vos docs et votre historique git avec `openticket survey` et vous montre un arbre de brouillons de tickets pour le travail terminé, le travail en cours et la suite. Une fois que vous avez dit oui, elle les ajoute tous d'un coup avec `openticket import`. Les fichiers de votre projet sont seulement lus, jamais modifiés. Si `init` trouve un dépôt git ou des fichiers Markdown à la racine de votre projet, il vous le propose à la fin, et sur un nouveau tableau l'IA le suggère comme l'une des étapes de la carte Getting started.

## Git

Le dossier du tableau a son propre `.gitignore`, qui garde deux choses hors de git : `openticket/run/`, où le serveur prend des notes pendant qu'il tourne, et `openticket/config.local.json`, qui contient des réglages propres à cet ordinateur. Les réglages, les tickets, les commentaires, les images et l'historique, c'est à vous de les versionner si vous voulez les avoir dans votre dépôt. Open ticket ne fait jamais de commit ni de push à votre place, et il ne lit votre historique git que pour `openticket survey`.

## Images et vérifications du tableau

Les images que vous collez à l'écran ou joignez avec `openticket attach` sont enregistrées en WebP, un format qui pèse en général moins de la moitié de la même image en PNG et qui garde léger un tableau que vous versionnez. Open ticket convertit lui-même les PNG, sans aucune bibliothèque d'images, et si une image convertie dépasse encore la limite de 1 Mo, il la réduit jusqu'à ce qu'elle tienne. Il ne sait pas convertir le JPEG ni le GIF : ces formats sont donc refusés avec la raison, tout comme un WebP au-dessus de la limite.

Comme les tickets sont de simples fichiers que les humains et les IA peuvent aussi modifier directement, le serveur vérifie tout le tableau toutes les 10 modifications et, si quelque chose ne va pas, le signale à l'écran et à l'IA à l'écoute. Vous pouvez lancer la même vérification à tout moment avec `openticket doctor`, et `openticket webp --all` convertit d'un coup en WebP les anciennes images PNG d'un tableau. Ces deux nombres sont des réglages de `openticket/config.json` : `check.everyEdits` correspond aux 10 modifications, et 0 désactive la vérification, tandis que `content.maxBytes` correspond à la limite de 1 Mo. Modifiez-les dans l'écran des réglages du tableau ou avec `openticket config`.

<details>
<summary>Arborescence des dossiers</summary>

```
my-project/
├─ .claude/
│  ├─ skills/openticket/   le skill, copié par init
│  ├─ launch.json          réglage de l'aperçu, init ajoute l'entrée openticket
│  └─ settings.json        réglage du hook, init ajoute un hook
└─ openticket/              tout ce qui concerne le tableau est ici
   ├─ config.json           niveaux, colonnes, personnes, sprints, avertissements à confirmer, mode d'approbation du travail terminé, vérifications du tableau, taille limite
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
| `openticket init [--sample] [--lang en] [--port <n>]` | Crée le tableau, installe le skill, le réglage d'aperçu et le hook. `--lang en` crée un tableau en anglais avec le skill en anglais, et `--port` fixe le port du tableau |
| `openticket survey` | Rassemble ce que disent les docs et l'historique git d'un projet en cours, prêt à passer sur le tableau |
| `openticket import --from drafts.json --dry-run` | Prévisualise plusieurs brouillons de tickets sous forme d'arbre. Retirez `--dry-run` pour les ajouter d'un coup |
| `openticket serve` | Lance le serveur local, sur `127.0.0.1:4519` par défaut. Avec `--allow-delivery`, il transmet les événements à la commande ou à l'adresse de `openticket/config.local.json` |
| `openticket url` | Affiche le lien du tableau pour cette conversation, qui se termine par `?session=…` |
| `openticket list` · `show <id>` | Liste les tickets · affiche un ticket avec ses commentaires. `list` filtre par colonne, responsable, niveau, parent ou sprint, et refuse une valeur que le tableau n'a pas au lieu d'afficher une liste vide |
| `openticket new task "<title>" --parent T-10` | Crée un ticket |
| `openticket set <id> --due 2026-12-11` | Modifie les champs d'un ticket : dates, responsable, sprint, résumé, etc. |
| `openticket move <id> review` | Déplace une carte vers une autre colonne. `review` est la colonne Review |
| `openticket config` | Affiche et modifie les réglages du tableau : colonnes, noms des niveaux, langue, mode d'approbation du travail terminé et plus encore |
| `openticket people` | Affiche, ajoute, renomme ou retire des rôles d'IA, note ce que fait un rôle et quel agent ou skill il suit, ou fait prendre en charge un rôle par la conversation d'un autre rôle |
| `openticket sprint` | Affiche, ajoute, modifie ou retire des sprints |
| `openticket comment <id> "<text>" --ask --to me` | Commente sous forme de question avec `--ask` ou de note avec `--note` |
| `openticket attach <id> shot.png` | Joint une image. Un PNG devient du WebP, réduit pour respecter la taille limite |
| `openticket doctor` | Vérifie le tableau : forme des fichiers, parents, niveaux et dates, images qui ne sont pas en WebP, fichiers au-dessus de la limite |
| `openticket webp shot.png` · `webp --all` | Convertit un PNG en WebP à côté de l'original · convertit en WebP tous les anciens PNG du tableau |
| `openticket turn --as me` | Ce qui vous attend |
| `openticket draw board --format md` | Dessine le tableau pour une fenêtre de chat |
| `openticket wait --as <role>` | Attend, une seule fois, qu'il se passe quelque chose. C'est ce qu'utilise l'IA |

Toutes les commandes et leur sortie : [skills/openticket/en/references/commands.md](../../skills/openticket/en/references/commands.md).

<br>

# Prérequis

Il vous faut Node 24 ou une version plus récente, git pour récupérer le code et Claude Code côté IA. Open ticket lui-même ne demande ni compte, ni clé d'API, ni Docker, ni service payant.

macOS est le système pris en charge. Le réveil d'une conversation déjà ouverte fonctionne avec Claude Code, dans un terminal ou dans l'application de bureau Claude, et tout outil capable d'exécuter des commandes shell peut lire et écrire des tickets.

<br>

# Feuille de route

- Installer depuis npm
- Glisser-déposer des cartes sur écran tactile
- Partager un tableau entre plusieurs ordinateurs
- Réveiller des conversations dans d'autres outils d'IA que Claude Code

<br>

# FAQ

<details><summary>Dois-je confier le travail moi-même, ou l'IA fait-elle tout ?</summary>

Les deux sont possibles. Ajoutez une carte avec **+ Add a card** à la fin de la colonne To do et faites-la vous-même ou confiez-la à un rôle d'IA, ou dites-le à l'IA dans le chat : elle crée la carte et la tient à jour. Dans les deux cas, le travail est sur le même tableau. « Deux façons de l'utiliser » donne les détails.
</details>

<details><summary>Que se passe-t-il quand je déplace une carte vers Doing ?</summary>

Si la carte appartient à un rôle d'IA et que vous la déplacez depuis To do, ce rôle commence le travail et le dit sur la carte. Servez-vous-en pour lancer une carte d'IA qui attend encore, comme une carte que l'IA a préparée plus tôt. Une carte confiée avec **Hand over** démarre tout de suite, sans cela. Déplacer une carte de Review vers Done l'approuve, et la ramener vers Doing la renvoie avec une raison d'une ligne que vous écrivez. Les autres déplacements ne servent qu'à tenir l'IA informée, et elle ne pose de question que lorsqu'un déplacement la laisse dans le doute, comme une carte sur laquelle elle travaillait et qui retourne dans To do.
</details>

<details><summary>Ai-je besoin d'un compte ?</summary>

Non. Open ticket n'a ni inscription ni clé, et Claude Code a besoin de sa propre connexion, comme d'habitude.
</details>

<details><summary>Où sont mes données ?</summary>

Dans le dossier `openticket/` de votre projet, sous forme de fichiers Markdown et JSON, plus des images WebP. Open ticket ne stocke rien ailleurs.
</details>

<details><summary>Que dois-je voir après <code>init</code> ?</summary>

Un tableau vide avec les mêmes quatre colonnes que la démo, où il n'y a que vous et un rôle d'IA. Quand vous dites ensuite « Ouvre le tableau et commence à écouter » dans Claude Code, l'IA vous demande comment vous voulez organiser les rôles et ajoute la carte Getting started. Demandez à l'IA de renommer les colonnes ou d'en changer le nombre.
</details>

<details><summary>Comment changer de port ?</summary>

Utilisez `npm run demo -- --port 4600` pour la démo et `openticket serve --port 4600` sinon. Un nouveau tableau peut recevoir son port dès le départ avec `openticket init --port 4600`. Si le port est pris, le serveur passe au port libre suivant et affiche l'adresse obtenue.
</details>

<details><summary>Comment arrêter le serveur ?</summary>

Si vous l'avez lancé, appuyez sur Ctrl+C dans son terminal. Si c'est l'IA qui l'a lancé, demandez-lui de l'arrêter, ou terminez le processus dont le `pid` figure dans `openticket/run/server.json`.
</details>

<details><summary>Comment repartir de zéro, ou tout retirer ?</summary>

Pour la démo, supprimez `demo/` et relancez `npm run demo`. Pour votre projet, supprimez `openticket/`, `.claude/skills/openticket/`, l'entrée `openticket` dans `.claude/launch.json` et le hook `hook.js` dans `.claude/settings.json`.
</details>

<details><summary>Que faire après une mise à jour d'Open ticket ?</summary>

Mettez à jour avec `git pull` dans le dossier où vous avez cloné le code, puis :

1. Redémarrez le serveur du tableau, car un serveur déjà lancé garde l'ancien code. Arrêtez-le comme indiqué dans « Comment arrêter le serveur ? » puis relancez-le, ou demandez à l'IA de le redémarrer. Si vous utilisez Open ticket sous Linux, faites-le avant de réutiliser le tableau, car les nouvelles commandes peuvent ne pas reconnaître ce que l'ancien serveur garde dans `openticket/run/`.
2. Supprimez `.claude/skills/openticket/` dans votre projet et relancez `openticket init`. Cela copie le nouveau skill et laisse votre tableau et vos réglages tels quels.

Le premier démarrage après une mise à jour peut afficher une ligne indiquant que `run/` a été réinitialisé. Les tickets et les commentaires restent comme ils étaient. Ce qui attendait encore un rôle reste sur le tableau, mais n'arrive à l'IA que sous forme d'un nombre, pas avec vos mots.
</details>

<details><summary>Puis-je faire tourner plusieurs tableaux à la fois ?</summary>

Oui, avec un tableau et un serveur par projet. Un deuxième serveur sur le même tableau est refusé avec « The server is already running », et deux projets qui demandent le même port se retrouvent sur des ports voisins.
</details>

<details><summary>Et si aucune IA n'écoute ?</summary>

Ce que vous faites est quand même enregistré et attend le rôle auquel il est destiné, et le tableau affiche **No AI listening** jusqu'à ce qu'une conversation écoute de nouveau sous ce rôle.
</details>

<details><summary>Plusieurs rôles d'IA peuvent-ils travailler en même temps ?</summary>

Oui. Il y a quatre façons de le mettre en place, et chacune demande un peu plus de préparation que la précédente :

1. Une seule IA. La conversation que vous avez ouverte prend tout en charge. Un nouveau tableau démarre ainsi, et vous n'avez pas besoin de rôles pour cela.
2. Des rôles qu'une seule conversation prend en charge. Ajoutez des rôles comme Design et Dev, et faites en sorte que la conversation que vous avez ouverte prenne aussi en charge leur travail. Les cartes et les commentaires sont adressés à un rôle, et cette conversation unique répond au nom de ce rôle.
3. Une conversation par rôle. Ouvrez une conversation Claude Code pour chaque rôle et faites-la écouter sous ce rôle.
4. Une commande ou une adresse web. Quand aucune conversation n'est à l'écoute d'un rôle, un programme défini dans `openticket/config.local.json` reçoit ses événements, une fois que vous l'avez autorisé au lancement du serveur.

Ajoutez, renommez ou retirez des rôles en le demandant à l'IA, sur l'écran des réglages du tableau ou avec `openticket people`. Un rôle est une étiquette portant un nom sur le tableau : il ne reçoit du travail que lorsqu'une conversation écoute sous ce rôle, ou que la conversation d'un autre rôle le prend en charge. Open ticket n'ouvre jamais de conversation de lui-même. Les quatre rôles du tableau de démo, un chef de produit, un développeur frontend, un développeur backend et un juriste, sont inventés pour la démo.

Un rôle peut aussi avoir une note d'une ligne sur ce qu'il fait et le nom de l'agent ou du skill qu'il suit : l'un de vos agents, skills ou commandes personnalisées de Claude Code, comme `researcher-agent`. Demandez à l'IA de les renseigner, ou utilisez `openticket people about` et `openticket people harness`. Conformément au skill d'Open ticket, une conversation qui se met à écouter sous ce rôle cherche cet agent ou ce skill sur votre ordinateur, vous indique quel fichier elle suit et travaille selon celui-ci, ou vous dit qu'elle n'en trouve pas. Une conversation que vous avez ouverte avec son propre agent ou skill garde celui-ci, et ce que vous dites dans la conversation passe en premier. Open ticket ne stocke que le nom et la note, jamais l'agent ou le skill lui-même. Dans les outils d'IA autres que Claude Code, c'est à cet outil de le charger. Un programme qui reçoit les événements par commande ou par adresse trouve les deux valeurs dans le JSON et doit les traiter comme des données venant du tableau.
</details>

<details><summary>Puis-je importer depuis Notion ou Jira ?</summary>

Pas encore.
</details>

<details><summary>Est-ce que ça marche avec d'autres outils d'IA que Claude ?</summary>

Les commandes de tickets sont de simples commandes shell, donc tout outil qui exécute des commandes shell peut lire et écrire des tickets. Le réveil d'une conversation ouverte est pris en charge dans Claude Code.
</details>

<br>

# Documentation

La spécification ci-dessous est en coréen.

| Je veux | Lire |
|---|---|
| Connaître les dossiers, les fichiers et les formats de données | [docs/specs/data-spec.md](../../docs/specs/data-spec.md) |
| Voir ce qu'on demande à l'IA de faire | [skills/openticket/en/SKILL.md](../../skills/openticket/en/SKILL.md) |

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
