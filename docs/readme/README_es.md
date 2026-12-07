<div align="center">

<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../../docs/design/icon/mark/lockup-horizontal-dark.svg">
    <img src="../../docs/design/icon/mark/lockup-horizontal.svg" alt="Open ticket" height="40">
  </picture>
</p>

[English](../../README.md) · [简体中文](README_zh-Hans.md) · [繁體中文](README_zh-Hant.md) · **Español** · [Français](README_fr.md) · [Bahasa Indonesia](README_id.md) · [日本語](README_ja.md) · [한국어](README_ko.md) · [Русский](README_ru.md) · [Tiếng Việt](README_vi.md) <!-- synced with README.md blob faa34e521ff16ab982bc41fc50a4016178632a74 -->

[![Docs](https://img.shields.io/badge/docs-scv--c.github.io%2Fopenticket-1f6feb)](https://scv-c.github.io/openticket/) [![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue)](../../LICENSE) [![Node 24 or newer](https://img.shields.io/badge/node-%3E%3D24-339933)](../../package.json) [![Tests](https://github.com/scv-c/openticket/actions/workflows/test.yml/badge.svg)](https://github.com/scv-c/openticket/actions/workflows/test.yml)

Open ticket, Manage projects with AI!

**[Leer la documentación](https://scv-c.github.io/openticket/)** (en inglés)

</div>

# Open ticket

**Open ticket** es un tablero de tareas en el que trabajas junto a Claude Code. El tablero se abre en el panel de vista previa de la app de escritorio de Claude o en una pestaña del navegador, y una conversación de Claude Code que ya tienes en marcha lo escucha, a la espera de lo que ocurra en él. Comenta una tarjeta, muévela o cámbiale la fecha límite, y esa conversación se entera, así que no tienes que explicar en el chat lo que acabas de hacer en la pantalla. La IA también responde en el tablero. Trabaja con los comandos de Open ticket, y sus comentarios, sus tickets nuevos y sus cambios de estado aparecen en tu pantalla a medida que los hace.

Un tablero tiene una sola persona, tú, y tantos roles de IA como configures, por ejemplo un planificador y un desarrollador de backend. Cada rol escucha en su propia conversación, o una conversación puede encargarse también del trabajo de otro rol. Lo que haces en una tarjeta va al rol que se encarga de ella, o al rol al que diriges un comentario, así que llega a quien ya tiene el contexto. Además, la IA ve qué tarjeta estás mirando y tú ves la suya (para la IA, el ticket que leyó o cambió por última vez), de modo que "pasa esto al viernes" funciona sin número de ticket. Cuando la IA necesita una decisión o una respuesta, te la pide en la tarjeta, y la etiqueta **Waiting on me** de la parte superior de la pantalla reúne todo lo que te espera.

Los tickets son archivos Markdown en una carpeta `openticket/` dentro de tu proyecto. Puedes leerlos, compararlos con diff y hacer commit de ellos igual que con el resto de tu código, y seguirán siendo legibles si algún día dejas de usar Open ticket. A Open ticket le basta con Node para funcionar, sin paquetes que instalar.

![El tablero: cuatro columnas de tarjetas. Tu tarjeta tiene borde azul; la tarjeta en la que está la IA Backend, borde verde](../../docs/images/board.png)

Este es el tablero de demo. El contorno azul marcado con **Me** es la tarjeta que estás mirando, y el verde es la que está mirando la IA Backend. Los pines de las esquinas de las tarjetas guardan hilos de comentarios, y un ! rojo en un pin indica que uno de sus comentarios sigue sin leer.

<br>

# Por qué Open ticket está pensado para la IA

La mayoría de las herramientas y consolas de IA que hemos usado funcionan en un solo sentido: te muestran lo que hizo la IA y lo mantienen al día. Falta el otro sentido: cuando cambias algo en esa pantalla, nada lo lleva de vuelta a la conversación en la que trabaja la IA. Casi todas son productos SaaS, o servicios de gestión de proyectos con una forma de trabajar ya fijada; una IA puede enviarles actualizaciones, pero ellas no tienen forma de entrar en su conversación. Open ticket añade ese sentido que faltaba: del tablero de vuelta a la conversación que hace el trabajo.

Queríamos que cualquier persona, se dedique a lo que se dedique, pudiera llevar su propio tablero kanban para un proyecto con solo hablar con su IA, sin tener que aprender antes una herramienta de gestión de proyectos. Por ahora, instalar Open ticket todavía requiere una terminal, pero a partir de ahí la IA se encarga del papeleo con comandos sencillos: crea los tickets, los mueve y anota el avance, mientras tú miras el tablero, señalas tarjetas, comentas y tomas las decisiones.

Open ticket también está pensado para la forma en que cada vez más gente trabaja con la IA: repartiendo el trabajo entre varios roles de IA o con un entorno de IA propio. Cada rol de IA escucha en su propia conversación y aprende a usar el tablero con un archivo de skill. Cada acción es un simple comando de shell y cada ticket un archivo de texto de tu proyecto, y eso es lo que permite que el tablero conviva con una configuración así.

<br>

# Inicio rápido

Necesitas Node 24 o posterior y Claude Code. Open ticket es compatible con macOS. Sus pantallas están en coreano y en inglés: un tablero nuevo empieza en coreano, salvo que le pidas a la IA un tablero en inglés o agregues `--lang en` a `openticket init`, como hacen los pasos de abajo. La skill que le enseña a la IA a usar el tablero se instala en el idioma del tablero, y puedes cambiar el idioma del tablero más adelante en la pantalla de ajustes del tablero. Primero consigue el código, en la carpeta que quieras:

```bash
git clone https://github.com/scv-c/openticket
```

Después configura un tablero en el proyecto que quieras gestionar, ya sea pidiéndoselo a Claude Code o a mano. Los dos caminos terminan en el mismo sitio: un tablero, los roles que elegiste y una conversación que recibe el trabajo de cada rol. A continuación, `<openticket>` es la carpeta que clonaste, y `openticket` en un comando es la forma corta de `node <openticket>/src/cli/main.js` (ejecuta `npm link` una vez en esa carpeta para escribir `openticket` tal cual).

| | Pídeselo a la IA | O hazlo por tu cuenta |
|---|---|---|
| Crear el tablero | Abre Claude Code en tu proyecto (`claude` en una terminal, o abre la carpeta en la app de escritorio de Claude) y pega:<br>`Lee <openticket>/skills/openticket/en/SKILL.md y configura un tablero de Open ticket en inglés en este proyecto` | En tu proyecto, ejecuta `openticket init --lang en` |
| Abrirlo | La IA inicia el servidor del tablero y abre el tablero | Ejecuta `openticket serve` en tu proyecto y abre la dirección que imprime. La primera vez, un breve recorrido muestra dónde está cada cosa |
| Roles | La IA pregunta si una sola conversación con la IA debe encargarse de todo o si prefieres repartir el trabajo en roles, y usa los nombres que le des. No hay ningún nombre predefinido | Agrega cada rol con el nombre que elijas en la pantalla de ajustes del tablero, que se abre con el botón de engranaje de la parte superior, o con un comando como `openticket people add design Designer` |
| Conversaciones | La IA escucha en esta conversación y, para los roles que agregues, o bien se encarga aquí de su trabajo, o bien te ayuda a abrir una conversación para cada uno | Para cada rol, abre Claude Code en tu proyecto y pega `Empieza a escuchar en el tablero de openticket como Designer (design)`, o haz que un rol que ya escucha se encargue de él con `openticket people host design ai`. La pantalla Personas muestra qué roles están escuchando |
| Primeros pasos | La IA pone en el tablero una tarjeta llamada "Getting started with Open ticket" y te guía por sus cinco pasos, desde poner tu trabajo en tarjetas hasta preguntar por una tarjeta en la que acabas de hacer clic | Di "Abre el tablero y empieza a escuchar" en esa conversación y, en un tablero que aún no tiene tickets, la IA te ofrece la misma tarjeta |

Cuando la IA abre el tablero por ti, usa un enlace que termina en `?session=…`. Una sesión es una conversación abierta con la IA, y si abres el tablero con este enlace, este sabe a qué conversación pertenece tu pantalla, así que todo lo que hagas allí que no vaya dirigido a un rol concreto llega a esa conversación. La app de escritorio de Claude abre el enlace en su panel de vista previa. En una terminal, pégalo en la barra de direcciones del navegador y, si lo pierdes, pídele a la IA que vuelva a ejecutar `openticket url`.

Si te atascas, abre Claude Code en la raíz de la carpeta `openticket` que clonaste y pega:

```
Lee docs/readme/README_es.md y skills/openticket/en/SKILL.md, luego ayúdame a configurar Open ticket en mi proyecto, que está en <ruta>, y dime dónde tengo que hacer clic.
```

## Mira primero las pantallas

Para echar un vistazo antes de conectar una IA, inicia el tablero de demo. Sus tickets, comentarios y cuatro roles de IA (un planificador, un desarrollador de frontend, un desarrollador de backend y un revisor legal) están inventados para la demo. Un tablero en tu propio proyecto empieza solo contigo y una IA, y los demás roles los agregas y nombras tú.

```bash
cd openticket
node src/cli/main.js init --sample --lang en --board demo/openticket
npm run demo
```

La segunda línea crea un tablero de demo en inglés en `demo/openticket`, y después `npm run demo` inicia el servidor del tablero en esta terminal. Deja esa terminal en marcha (Ctrl+C detiene el servidor) y abre <http://127.0.0.1:4519>. Deberías ver seis tarjetas en cuatro columnas: To do, Doing, Review y Done. La etiqueta **Waiting on me** de arriba muestra cuatro elementos, porque la demo empieza con una decisión que te toca tomar, dos preguntas por responder y una tarea terminada, T-15, a la espera de tu aprobación.

Sin la segunda línea, `npm run demo` crea el tablero de demo en coreano. Si ya habías ejecutado la demo, borra antes `demo/`.

<br>

# Dos formas de usarlo

Puedes poner el trabajo en el tablero tú mismo o pedírselo a la IA en el chat. Las dos formas crean las mismas tarjetas, y puedes combinarlas en un mismo tablero.

- **En el tablero.** Al final de la columna To do, haz clic en **+ Add a card**, escribe el trabajo en una línea y elige un responsable. Elige **Me** y haz clic en **Add** para dejarla como tarjeta tuya. Elige un rol de IA y haz clic en **Hand over**, y la tarjeta pasa a ese rol con un comentario que le pide encargarse del trabajo. La conversación que escucha a ese rol empieza a trabajar en ella de inmediato.
- **En el chat.** Dile a la IA con tus propias palabras lo que necesitas. Ella crea la tarjeta, o retoma la que ya existe, anota su avance mientras trabaja y la entrega con lo que verificó.

Lo que haces en la pantalla va al rol de IA que se encarga de la tarjeta, o al rol al que diriges un comentario. Lo que hace la IA aparece en tu pantalla de inmediato y no despierta a nadie.

<br>

# Cómo funciona una vuelta

<p align="center"><img src="../../docs/images/how-it-works.svg" width="560" alt="Una vuelta: lo que haces en el tablero pasa por el servidor local hasta la conversación de IA a la que va dirigido, la IA responde con un comando que aparece al instante en tu tablero, y cada ticket sigue siendo un archivo de texto plano en tu proyecto"></p>

Entre el tablero y tu conversación solo hay un pequeño servidor en tu propia computadora. Cuando la IA empieza a escuchar, deja `openticket wait` ejecutándose en segundo plano, y ese comando espera a que hagas algo en el tablero. Entonces el servidor registra lo que hiciste, imprime una línea que lo describe y termina el comando. Claude Code despierta una conversación cada vez que termina uno de sus comandos en segundo plano, así que la IA lee esa línea, responde con comandos de Open ticket y vuelve a esperar, mientras el servidor muestra el resultado en tu pantalla.

Los comentarios, las elecciones, las aprobaciones y las devoluciones despiertan la conversación de inmediato. Los movimientos de tarjetas, los cambios de fecha y otras ediciones esperan a que lleves un rato sin hacer nada (tres segundos por defecto) y entonces llegan todos juntos, así que reordenar cinco tarjetas despierta una sola vez a una conversación que escucha. En cambio, un comando o una dirección web configurados para recibir eventos (consulta "Qué sale de tu computadora") reciben cada cambio por separado. Esperar no cuesta nada, y cada despertar es un turno normal de esa conversación que cuenta para tu uso como cualquier otro mensaje.

Los cambios que hace una IA nunca despiertan a nadie, lo que evita que dos roles de IA se activen mutuamente en un bucle sin fin. Aun así, los roles de IA pueden dejarse comentarios en las tarjetas, y el otro rol los lee la próxima vez que se despierta.

El servidor escribe cada evento, en orden, en `openticket/events.jsonl` y recuerda hasta dónde ha leído cada rol. Una conversación que dejó de escuchar un rato, o una nueva para el mismo rol, recibe lo que se perdió en cuanto vuelve a escuchar.

Open ticket no usa MCP. MCP permite que una IA llame a las herramientas de un servidor, pero no le da al servidor ninguna forma de iniciar un turno en una conversación inactiva, ni de abrir una nueva. Con MCP, la IA solo se enteraría de lo que hiciste en la pantalla la próxima vez que decidiera mirar el tablero.

<br>

# Qué sale de tu computadora

El servidor del tablero solo escucha en `127.0.0.1`, así que otras máquinas no pueden llegar a él, y no envía nada por su cuenta. Las pantallas tampoco hacen peticiones a internet, y hasta su fuente tipográfica viene incluida en el código. Lo que sí sale de tu computadora es lo que tu IA lee del tablero: va a tu servicio de IA junto con el resto de la conversación, y eso incluye las líneas breves que el hook agrega a cada mensaje que envías (consulta "Úsalo en tu proyecto").

Para los eventos que no recoge ninguna conversación a la escucha, también puedes hacer que Open ticket los pase a un comando o a una dirección web fijados en `openticket/config.local.json`. Ejecuta el comando pasándole el evento como JSON por su entrada estándar, o envía ese mismo JSON a la dirección con un POST. Si el rol al que va dirigido un evento tiene una conversación de los últimos siete días que ahora no está escuchando, el JSON lleva su ID en `roles[].session`, y un comando lo recibe además en la variable de entorno `OPENTICKET_SESSION`, así que el programa puede continuar esa conversación en lugar de abrir una nueva. Haz que el programa agregue `--as <role>` a cada comando que escribe en el tablero. Sin eso, una escritura se rechaza o se cuenta como tuya y se vuelve a enviar. Open ticket solo pasa los eventos después de que se lo permitas, iniciando el servidor con `openticket serve --allow-delivery` o definiendo `OPENTICKET_ALLOW_DELIVERY=1`. Ese archivo podría venir dentro de una carpeta de tablero que te pase otra persona, y un comando que esté ahí nunca debería ejecutarse por el simple hecho de abrir su tablero.

<br>

# Reglas que conviene conocer

Los tickets tienen cuatro niveles: hito › epic › feature › task. Un hito es una meta con fecha objetivo, como un primer lanzamiento. Una epic es una parte grande del hito, como las cuentas de usuario; una feature es una funcionalidad, como el inicio de sesión; y una task es una pieza de trabajo, como el plan de la pantalla de inicio de sesión. La task es la unidad más pequeña y no puede contener otros tickets.

Las fechas de un ticket padre siempre cubren las de sus hijos. Si alargas un hijo más allá de su padre, el padre se alarga con él, y así hasta el nivel más alto. Un padre cuyas fechas coincidían exactamente con las de sus hijos también se ajusta a ellos cuando se acortan, mientras que un padre al que le diste margen extra conserva ese margen. Cuando un cambio que hagas en la pantalla vaya a mover las fechas de otros tickets, la pantalla te muestra cuáles antes de guardarlo.

Cuando la IA termina una tarea, mueve la tarjeta a revisión junto con su evidencia, es decir, lo que verificó y lo que no pudo verificar. En un tablero nuevo, la tarjeta pasa entonces directamente a terminado y aparece en **Recently finished**, salvo que aún tenga pendiente una elección o una respuesta tuya, en cuyo caso espera en revisión. Las decisiones quedan en tus manos. Lo que llega a **Waiting on me** son las elecciones y las respuestas, y aunque la IA presenta las opciones con sus riesgos y una recomendación, solo registra la opción que tú hayas elegido de verdad. Si prefieres aprobar tú el trabajo terminado, díselo a la IA, y las aprobaciones también llegarán a **Waiting on me**. El tablero de demo empieza así, y por eso T-15 espera tu aprobación.

<br>

# Cuatro pantallas

Las cuatro pantallas muestran los mismos tickets y se actualizan en cuanto cambia algo.

| Pantalla | Qué ves | |
|---|---|---|
| Tablero `/` | Tarjetas por columna. **Waiting on me** te deja elegir, aprobar y responder ahí mismo, y la etiqueta **Overdue** muestra solo las tarjetas sin terminar cuya fecha límite ya pasó | <img src="../../docs/images/turn.png" width="320" alt="Panel Waiting on me abierto en el tablero"> |
| Ticket `/detail.html?id=T-12` | Resumen, pasos, lo que se verificó y lo que no, la decisión pendiente, imágenes, comentarios | <img src="../../docs/images/detail.png" width="320" alt="Detalle de un ticket"> |
| Cronograma `/gantt.html` | Barras de fechas desde el hito hasta cada task, solo para consultar. Las etiquetas de arriba filtran el trabajo por **All**, **Open**, **Finished** u **Overdue** | <img src="../../docs/images/gantt.png" width="320" alt="Cronograma"> |
| Personas `/people.html` | Cada persona y cada rol de IA con sus tarjetas, y si esa IA está escuchando | <img src="../../docs/images/people.png" width="320" alt="Personas"> |

Un sprint es un rango de fechas con nombre que agrupa tasks. Cuando un tablero tiene sprints, un botón de sprint al principio de la fila de filtros de Tablero, Cronograma y Personas muestra el trabajo de un solo sprint, empezando por el sprint que incluye hoy. Agrega y edita los sprints en **Sprints**, en la pantalla de ajustes del tablero, o pídeselo a la IA. [Board tour](https://scv-c.github.io/openticket/board-tour.html#choosing-a-sprint) y [Settings](https://scv-c.github.io/openticket/settings.html#sprints) de la documentación (en inglés) dan los detalles.

<br>

# Háblale así a tu IA

No necesitas aprenderte los comandos, porque la skill se los enseña a la IA. Pídeselo con tus propias palabras:

| Tú dices | Qué pasa |
|---|---|
| "Abre el tablero y empieza a escuchar" | Inicia el servidor si hace falta, abre el tablero y se queda escuchando |
| "Pasa esto al viernes" | Lee la tarjeta que estás mirando, mueve su fecha límite y te dice qué fechas de los tickets padre se movieron con ella |
| "¿Qué está esperando por mí?" | Lista lo que te espera: elegir, aprobar, responder |
| "Muéstrame el tablero" | Dibuja el tablero en el propio chat, en el formato que el chat pueda mostrar |
| "Crea una task para el texto del error debajo de T-10" | Crea el ticket bajo el padre correcto |
| "Revisa el tablero" | Lista lo que está mal: archivos rotos, padres y fechas que rompen las reglas, imágenes que no son WebP, archivos que superan el límite de tamaño |
| "Agrega una columna de QA" | Agrega o renombra columnas del tablero. Un tablero tiene de tres a siete columnas |
| "Define la próxima semana como un sprint" | Agrega un sprint con las fechas de la próxima semana. Los sprints solo cambian cuando tú lo pides, y antes de quitar uno, la IA te muestra qué tarjetas pasarían a **Not in a sprint** |
| "Quiero aprobar yo el trabajo terminado" | El trabajo terminado espera tu aprobación en revisión. Di "Cierra el trabajo terminado automáticamente" para volver al cierre automático |
| Un comentario de tarjeta que le pregunta a la IA | La IA responde en esa tarjeta, no en el chat |

Si un cambio también va a acortar otros tickets, la IA te pregunta antes, por ejemplo: "Mover la fecha límite de T-10 al 8 de diciembre también acorta su task T-13 del 10 al 8 de diciembre. ¿Sigo adelante?"

<br>

# Úsalo en tu proyecto

En "Inicio rápido", la IA ejecuta `init` por ti. Para ejecutarlo por tu cuenta, ve a la raíz de tu proyecto:

```bash
cd my-project
node <path-to-openticket>/src/cli/main.js init --lang en
```

Instala cuatro cosas y nunca sobrescribe lo que ya existe, así que puedes volver a ejecutarlo sin riesgo:

- `openticket/`, la carpeta del tablero.
- `.claude/skills/openticket/`, la skill en el idioma del tablero: una copia de `skills/openticket/en/` de este repositorio para un tablero en inglés, o de `skills/openticket/` para uno en coreano. Claude Code busca las skills de un proyecto en `.claude/skills/`, y es esta skill la que le enseña a la IA los comandos y las reglas del tablero.
- Una entrada `openticket` en `.claude/launch.json`, que permite a la app de escritorio de Claude abrir el tablero en su panel de vista previa. La IA también encuentra el comando `openticket` a través de esta entrada, así que no hace falta agregar nada a tu PATH.
- Un hook en `.claude/settings.json` que agrega tres líneas breves a cada mensaje que envías: qué es el tablero, la regla para registrar el trabajo en él y su estado actual, es decir, la tarjeta que estás mirando, el trabajo en curso y cuántas cosas esperan por ti y por la IA. Si esa conversación escucha como un rol que tiene una nota sobre lo que hace o un agente o skill que seguir, una cuarta línea los muestra. Así es como el trabajo que pides en el chat termina en un ticket, con el avance anotado por el camino y la evidencia adjunta cuando la IA lo entrega para revisión.

`init` deja como están las demás entradas y ajustes de esos archivos. Desactiva partes con `--no-skill`, `--no-preview` o `--no-hook`, y agrega los tickets y roles de demo ficticios con `--sample`. Después abre Claude Code en el proyecto y di "Abre el tablero y empieza a escuchar". En un tablero que aún no tiene tickets, la IA primero te pregunta cómo quieres configurar los roles y luego te guía por la tarjeta Getting started. Para actualizar la skill más adelante, o para tenerla en otro idioma después de cambiar el idioma del tablero, borra `.claude/skills/openticket/` y vuelve a ejecutar `init`.

Cuando la IA agrega un rol a partir de uno de tus agentes de Claude Code, por ejemplo uno de la carpeta `.claude/agents/` de tu proyecto, anota el nombre de ese agente en el rol como el agente o skill que sigue. Una conversación que más adelante escuche como ese rol sigue el mismo agente o skill, así que no hace falta que lo nombres al abrir la conversación. Los detalles están en las preguntas frecuentes sobre los roles de IA.

## Un proyecto que ya está en marcha

Dile a la IA "Pasa al tablero lo que hemos hecho hasta ahora". La IA lee tus documentos y tu historial de git con `openticket survey` y te muestra un árbol de borradores de tickets con el trabajo terminado, el trabajo en curso y lo que viene. Cuando dices que sí, los agrega todos de una vez con `openticket import`. Los archivos de tu proyecto solo se leen, nunca se cambian. Si `init` encuentra un repositorio git o archivos Markdown en la raíz de tu proyecto, te lo sugiere al terminar, y en un tablero nuevo la IA lo ofrece como uno de los pasos de la tarjeta Getting started.

## Git

La carpeta del tablero tiene su propio `.gitignore`, que deja dos cosas fuera de git: `openticket/run/`, donde el servidor guarda notas mientras está en marcha, y `openticket/config.local.json`, que guarda ajustes solo para esta computadora. Los ajustes, los tickets, los comentarios, las imágenes y el historial son tuyos: haz commit de ellos si quieres tenerlos en tu repositorio. Open ticket nunca hace commit ni push por ti, y solo lee tu historial de git para `openticket survey`.

## Imágenes y revisiones del tablero

Las imágenes que pegas en la pantalla o adjuntas con `openticket attach` se guardan como WebP, un formato que suele ocupar menos de la mitad que el mismo PNG y que mantiene ligero el tablero si haces commit de él. Open ticket convierte los PNG por sí solo, sin ninguna biblioteca de imágenes, y si una imagen convertida sigue superando el límite de 1 MB, la reduce hasta que quepa. No puede convertir JPEG ni GIF, así que esos formatos se rechazan indicando el motivo, igual que una WebP que supere el límite.

Como los tickets son archivos normales que las personas y las IA también pueden editar directamente, el servidor revisa todo el tablero cada 10 cambios y avisa a la pantalla y a la IA que está escuchando cuando algo está mal. Puedes hacer la misma revisión cuando quieras con `openticket doctor`, y `openticket webp --all` convierte de una vez a WebP las imágenes PNG antiguas de un tablero. Los dos números son ajustes de `openticket/config.json`: `check.everyEdits` son los 10 cambios, y 0 desactiva la revisión, mientras que `content.maxBytes` es el límite de 1 MB. Cámbialos en la pantalla de ajustes del tablero o con `openticket config`.

<details>
<summary>Estructura de carpetas</summary>

```
my-project/
├─ .claude/
│  ├─ skills/openticket/   la skill, copiada por init
│  ├─ launch.json          ajuste de vista previa, init agrega la entrada openticket
│  └─ settings.json        ajuste del hook, init agrega un hook
└─ openticket/              todo lo del tablero vive aquí
   ├─ config.json           niveles, columnas, personas, sprints, qué avisos consultar, cómo se aprueba el trabajo terminado, revisiones del tablero, límite de tamaño
   ├─ config.local.json     solo para esta computadora: conversación de IA predeterminada, comando o dirección de envío, puerto. No va a git
   ├─ events.jsonl          historial: quién hizo qué y cuándo, una línea por acción
   ├─ tickets/
   │  ├─ M-1.md             un hito
   │  ├─ T-12.md            un ticket = un archivo de texto
   │  └─ T-12.comments.md   sus comentarios
   ├─ images/T-12/1.webp    imágenes WebP por número de ticket
   └─ run/                  notas mientras está en marcha: quién mira qué, qué IA escucha. No va a git
```
</details>

<br>

# Comandos

La IA ejecuta estos comandos, y tú también puedes ejecutarlos; desde tu propia terminal actúan en tu nombre. Aquí `openticket` equivale a `node <path-to-openticket>/src/cli/main.js`, y si ejecutas `npm link` una vez en el repositorio, podrás usar el nombre corto.

| Comando | Qué hace |
|---|---|
| `openticket init [--sample] [--lang en] [--port <n>]` | Crea el tablero e instala la skill, el ajuste de vista previa y el hook. `--lang en` crea un tablero en inglés con la skill en inglés, y `--port` fija el puerto del tablero |
| `openticket survey` | Reúne lo que dicen los documentos y el historial de git de un proyecto en marcha, listo para pasarlo al tablero |
| `openticket import --from drafts.json --dry-run` | Previsualiza muchos borradores de tickets como un árbol. Quita `--dry-run` para agregarlos de una vez |
| `openticket serve` | Inicia el servidor local, en `127.0.0.1:4519` de forma predeterminada. Con `--allow-delivery` pasa los eventos al comando o a la dirección de `openticket/config.local.json` |
| `openticket url` | Imprime el enlace al tablero de esta conversación, que termina en `?session=…` |
| `openticket list` · `show <id>` | Lista los tickets · muestra uno con sus comentarios. `list` filtra por columna, responsable, nivel, padre o sprint, y rechaza un valor que el tablero no tiene en lugar de mostrar una lista vacía |
| `openticket new task "<title>" --parent T-10` | Crea un ticket |
| `openticket set <id> --due 2026-12-11` | Cambia los campos de un ticket: fechas, responsable, sprint, resumen y más |
| `openticket move <id> review` | Mueve una tarjeta a otra columna. `review` es la columna Review |
| `openticket config` | Muestra y cambia los ajustes del tablero: columnas, nombres de los niveles, idioma, cómo se aprueba el trabajo terminado y más |
| `openticket people` | Muestra, agrega, renombra o quita roles de IA, anota lo que hace un rol y qué agente o skill sigue, o hace que la conversación de otro rol se encargue de un rol |
| `openticket sprint` | Muestra, agrega, cambia o quita sprints |
| `openticket comment <id> "<text>" --ask --to me` | Comenta como pregunta con `--ask` o como nota con `--note` |
| `openticket attach <id> shot.png` | Adjunta una imagen. Un PNG se convierte en WebP, reducido para caber en el límite de tamaño |
| `openticket doctor` | Revisa el tablero: forma de los archivos, padres, niveles y fechas, imágenes que no son WebP, archivos que superan el límite |
| `openticket webp shot.png` · `webp --all` | Convierte un PNG a WebP junto al original · convierte a WebP todos los PNG antiguos del tablero |
| `openticket turn --as me` | Lo que te espera |
| `openticket draw board --format md` | Dibuja el tablero para una ventana de chat |
| `openticket wait --as <role>` | Espera una vez a que pase algo. Lo usa la IA |

Todos los comandos y su salida: [skills/openticket/en/references/commands.md](../../skills/openticket/en/references/commands.md).

<br>

# Requisitos

Necesitas Node 24 o posterior, git para obtener el código y Claude Code para la parte de la IA. Open ticket en sí no necesita cuenta, clave de API, Docker ni ningún servicio de pago.

El sistema compatible es macOS. Despertar una conversación que ya está abierta funciona con Claude Code, en una terminal o en la app de escritorio de Claude, y cualquier herramienta que pueda ejecutar comandos de shell puede leer y escribir tickets.

<br>

# Hoja de ruta

- Instalar desde npm
- Arrastrar tarjetas en pantallas táctiles
- Compartir un tablero entre varias computadoras
- Despertar conversaciones en herramientas de IA distintas de Claude Code

<br>

# Preguntas frecuentes

<details><summary>¿Asigno yo el trabajo o lo hace todo la IA?</summary>

Puedes hacer las dos cosas. Agrega una tarjeta con **+ Add a card** al final de la columna To do y hazla tú o pásasela a un rol de IA, o díselo a la IA en el chat y ella crea la tarjeta y la mantiene al día. En los dos casos el trabajo queda en el mismo tablero. "Dos formas de usarlo" da los detalles.
</details>

<details><summary>¿Qué pasa cuando muevo una tarjeta a Doing?</summary>

Si la tarjeta es de un rol de IA y la mueves ahí desde To do, ese rol empieza el trabajo y lo dice en la tarjeta. Úsalo para poner en marcha una tarjeta de la IA que sigue esperando, como una que la IA planificó antes. Una tarjeta que pasas con **Hand over** empieza de inmediato sin necesidad de esto. Mover una tarjeta de Review a Done la aprueba, y devolverla a Doing la devuelve con un motivo de una línea que escribes tú. Los demás movimientos solo mantienen informada a la IA, que pregunta únicamente cuando un movimiento la deja con dudas, como una tarjeta en la que trabajaba y que vuelve a To do.
</details>

<details><summary>¿Necesito una cuenta?</summary>

No. Open ticket no tiene registro ni claves, y Claude Code necesita su propio inicio de sesión, como siempre.
</details>

<details><summary>¿Dónde están mis datos?</summary>

En la carpeta `openticket/` de tu proyecto, como archivos Markdown y JSON, más imágenes WebP. Open ticket no guarda nada en ningún otro lugar.
</details>

<details><summary>¿Qué debería ver después de <code>init</code>?</summary>

Un tablero vacío con las mismas cuatro columnas que la demo, en el que solo estás tú y un rol de IA. Cuando después dices "Abre el tablero y empieza a escuchar" en Claude Code, la IA te pregunta cómo quieres configurar los roles y agrega la tarjeta Getting started. Pídele a la IA que cambie el nombre de las columnas o que cambie cuántas hay.
</details>

<details><summary>¿Cómo cambio el puerto?</summary>

Usa `npm run demo -- --port 4600` para la demo y `openticket serve --port 4600` en los demás casos. Un tablero nuevo puede recibir su puerto desde el principio con `openticket init --port 4600`. Si el puerto está ocupado, el servidor pasa al siguiente libre e imprime la dirección que obtuvo.
</details>

<details><summary>¿Cómo detengo el servidor?</summary>

Si lo iniciaste tú, presiona Ctrl+C en su terminal. Si lo inició la IA, pídele que lo detenga, o termina el proceso cuyo `pid` está en `openticket/run/server.json`.
</details>

<details><summary>¿Cómo empiezo de cero o lo quito?</summary>

Para la demo, borra `demo/` y vuelve a ejecutar `npm run demo`. Para tu proyecto, borra `openticket/`, `.claude/skills/openticket/`, la entrada `openticket` de `.claude/launch.json` y el hook `hook.js` de `.claude/settings.json`.
</details>

<details><summary>¿Qué hago después de actualizar Open ticket?</summary>

Actualiza con `git pull` en la carpeta donde clonaste el código y después:

1. Reinicia el servidor del tablero, porque un servidor que ya está en marcha conserva el código antiguo. Deténlo como se explica en "¿Cómo detengo el servidor?" y vuelve a iniciarlo, o pídele a la IA que lo reinicie. Si usas Open ticket en Linux, hazlo antes de volver a usar el tablero, porque los comandos nuevos pueden no reconocer lo que el servidor antiguo guarda en `openticket/run/`.
2. Borra `.claude/skills/openticket/` en tu proyecto y vuelve a ejecutar `openticket init`. Eso copia la skill nueva y deja tu tablero y tus ajustes como están.

El primer inicio tras una actualización puede imprimir una línea que dice que `run/` se reinició. Los tickets y los comentarios siguen como estaban. Lo que seguía esperando a un rol se queda en el tablero, pero llega a la IA solo como un recuento, no con tus palabras.
</details>

<details><summary>¿Puedo tener varios tableros a la vez?</summary>

Sí, con un tablero y un servidor por proyecto. Un segundo servidor sobre el mismo tablero se rechaza con "The server is already running", y dos proyectos que piden el mismo puerto acaban en puertos vecinos.
</details>

<details><summary>¿Qué pasa si ninguna IA está escuchando?</summary>

Lo que haces se guarda igual y espera al rol al que va dirigido, y el tablero muestra **No AI listening** hasta que una conversación vuelva a escuchar como ese rol.
</details>

<details><summary>¿Pueden trabajar varios roles de IA al mismo tiempo?</summary>

Sí. Hay cuatro formas de configurarlo, y cada una exige un poco más de preparación que la anterior:

1. Una sola IA. La conversación que tienes abierta se encarga de todo. Un tablero nuevo empieza así, y para esto no necesitas roles.
2. Roles de los que se encarga una sola conversación. Agrega roles como Design y Dev, y haz que la conversación que tienes abierta se encargue también de su trabajo. Las tarjetas y los comentarios van a un rol, y esa única conversación responde como ese rol.
3. Una conversación para cada rol. Abre una conversación de Claude Code para cada rol y haz que escuche como ese rol.
4. Un comando o una dirección web. Cuando ninguna conversación está a la escucha de un rol, un programa fijado en `openticket/config.local.json` recibe sus eventos, una vez que lo permitas al iniciar el servidor.

Agrega, renombra o quita roles pidiéndoselo a la IA, en la pantalla de ajustes del tablero o con `openticket people`. Un rol es una etiqueta con nombre en el tablero: solo recibe trabajo cuando una conversación escucha como ese rol, o cuando la conversación de otro rol se encarga de él. Open ticket nunca abre una conversación por sí solo. Los cuatro roles del tablero de demo, un planificador, un desarrollador de frontend, un desarrollador de backend y un revisor legal, están inventados para la demo.

Un rol también puede tener una nota de una línea sobre lo que hace y el nombre del agente o skill que sigue: uno de tus agentes, skills o comandos personalizados de Claude Code, como `researcher-agent`. Pídele a la IA que los configure, o usa `openticket people about` y `openticket people harness`. Siguiendo la skill de Open ticket, una conversación que empieza a escuchar como ese rol busca ese agente o skill en tu computadora, te dice qué archivo sigue y trabaja conforme a él, o te dice que no encuentra ninguno. Una conversación que abriste con un agente o skill propio conserva ese agente o skill, y lo que dices en la conversación tiene prioridad. Open ticket guarda solo el nombre y la nota, nunca el agente o skill en sí. En herramientas de IA distintas de Claude Code, cargarlo le corresponde a esa herramienta. Un programa que recibe eventos por comando o por dirección encuentra los dos valores en el JSON y debe tratarlos como datos que vienen del tablero.
</details>

<details><summary>¿Puedo importar desde Notion o Jira?</summary>

Todavía no.
</details>

<details><summary>¿Funciona con herramientas de IA distintas de Claude?</summary>

Los comandos de tickets son comandos de shell normales, así que cualquier herramienta que ejecute comandos de shell puede leer y escribir tickets. Despertar una conversación abierta funciona en Claude Code.
</details>

<br>

# Documentación

La especificación de abajo está en coreano.

| Quiero | Leer |
|---|---|
| Conocer las carpetas, los archivos y los formatos de datos | [docs/specs/data-spec.md](../../docs/specs/data-spec.md) |
| Ver qué se le pide hacer a la IA | [skills/openticket/en/SKILL.md](../../skills/openticket/en/SKILL.md) |

<br>

# Cómo contribuir

La [especificación](../../docs/specs/data-spec.md) define los archivos y los mensajes que comparten las pantallas, el servidor y los comandos, así que un cambio empieza ahí, pasa después a las pruebas y solo entonces llega al código. Ejecuta `npm test` antes de enviar nada, y por favor no agregues dependencias: Open ticket no tiene ninguna y la idea es que siga así.

<br>

# Colaboradores

[![Colaboradores](https://contrib.rocks/image?repo=scv-c/openticket)](https://github.com/scv-c/openticket/graphs/contributors)

<br>

# Licencia

Copyright © 2026 scv-c

Apache-2.0

<br>

# Tipografía

La interfaz usa [Pretendard 1.3.9](https://github.com/orioncactus/pretendard).
Copyright (c) 2021 Kil Hyung-jin, with Reserved Font Name 'Pretendard'.
Los archivos de fuente de `web/fonts/` tienen licencia SIL Open Font License 1.1, y el texto de la licencia está en `web/fonts/LICENSE.txt`. La licencia del código de este proyecto no se aplica a ellos.
