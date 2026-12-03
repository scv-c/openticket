<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../../docs/design/icon/mark/lockup-horizontal-dark.svg">
    <img src="../../docs/design/icon/mark/lockup-horizontal.svg" alt="Open ticket" height="40">
  </picture>
</p>

[English](../../README.md) · [简体中文](README_zh-Hans.md) · [繁體中文](README_zh-Hant.md) · **Español** · [Français](README_fr.md) · [Bahasa Indonesia](README_id.md) · [日本語](README_ja.md) · [한국어](README_ko.md) · [Русский](README_ru.md) · [Tiếng Việt](README_vi.md) <!-- synced with README.md blob ff96eea59813ae06f8ea35e035d191b8c7a94b0b -->

[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue)](../../LICENSE) [![Node 24 or newer](https://img.shields.io/badge/node-%3E%3D24-339933)](../../package.json) [![Tests](https://github.com/scv-c/openticket/actions/workflows/test.yml/badge.svg)](https://github.com/scv-c/openticket/actions/workflows/test.yml)

> Open ticket, Manage projects with AI!

Open ticket es un tablero de tareas que compartes con tu IA, en el panel de vista previa de la app de escritorio de Claude o en tu navegador. Lo que haces en el tablero, ya sea un comentario, mover una tarjeta o cambiar una fecha límite, llega en menos de un segundo a la conversación con la IA que **ya tienes abierta**, mientras esté escuchando. La IA trabaja en el tablero llamando a los comandos que describe su archivo de skill, y lo que hace aparece en tu pantalla al instante. Cada ticket es un archivo de texto plano dentro de tu propio proyecto.

<p align="center"><img src="../../docs/images/how-it-works.svg" width="560" alt="Una vuelta: lo que haces en el tablero pasa por el servidor local hasta la conversación de IA a la que va dirigido, la IA responde con un comando que aparece al instante en tu tablero, y cada ticket sigue siendo un archivo de texto plano en tu proyecto"></p>

**Tus tickets y tu historial son archivos de texto plano en tu propia computadora.** No hay cuenta, ni nube, ni rastreo, y Open ticket funciona solo con Node, sin paquetes que instalar. Su servidor solo escucha en `127.0.0.1` y no envía nada por su cuenta. Solo pasa los eventos a un comando o a una dirección fijados en `openticket/config.local.json` cuando lo inicias con `openticket serve --allow-delivery` o defines `OPENTICKET_ALLOW_DELIVERY=1`, así que un comando dentro de una carpeta de tablero que te pasó otra persona nunca se ejecuta solo. Las pantallas tampoco se conectan a internet, y la fuente tipográfica viene incluida en el código. Cuando tu IA lee el tablero, lo que lee va a tu servicio de IA, como el resto de esa conversación.

![El tablero: cuatro columnas de tarjetas. La tarjeta que estás mirando tiene borde azul; la que mira la IA con el rol de desarrollador de servidor, borde verde](../../docs/images/board.png)

## Inicio rápido

Necesitas Node 24 o posterior.

```bash
git clone https://github.com/scv-c/openticket
cd openticket
npm run demo
```

**Deja esta terminal abierta.** Es el servidor del tablero, y Ctrl+C lo detiene. Abre <http://127.0.0.1:4519>. **Todo va bien** si ves seis tarjetas en cuatro columnas: "할 일", "진행 중", "확인 필요" y "끝남", es decir, por hacer, en curso, en revisión y terminado.

### Conecta tu IA

1. Abre una **segunda** terminal e inicia Claude Code en la carpeta de demo que creó `npm run demo`: `cd openticket/demo` y luego `claude`. En la app de escritorio de Claude, abre en su lugar la carpeta `demo`.
2. Pega esta línea. Escuchar significa que la IA mantiene en segundo plano un comando que espera a que pase algo en el tablero.

   ```
   Abre el tablero y empieza a escuchar como planificador
   ```

3. La IA sigue el archivo de la skill que la demo ya dejó en la carpeta. Como el servidor ya está en marcha, la IA se conecta a él en lugar de iniciar otro, empieza a escuchar y te da un enlace que termina en `?session=…`. Una sesión es una conversación abierta con la IA, y este enlace une tu pantalla a ella.
   - En la app de escritorio de Claude, el panel de vista previa abre el enlace por ti.
   - En una terminal, pega el enlace en la barra de direcciones del navegador. Si lo perdiste, pídele a la IA que vuelva a ejecutar `openticket url`.
4. En la tarjeta T-12 "로그인 화면 기획", haz clic en el icono de comentario, elige la opción "기획자에게 묻기", que significa preguntarle al planificador, y envía `Acorta el texto del botón, por favor`. La conversación se despierta en menos de un segundo y luego responde en esa tarjeta.

**Todo va bien** si arriba a la derecha del tablero aparece "AI가 듣는 중", que significa que una IA está escuchando, y la respuesta sale debajo de tu comentario.

¿Te atascaste? Abre Claude Code u otro agente de programación en la raíz de la carpeta `openticket` que clonaste y pega:

```
Lee docs/readme/README_es.md y skills/openticket/SKILL.md, inicia la demo de Open ticket, conéctate con la skill y dime dónde tengo que hacer clic.
```

El original de la skill está en `skills/openticket/`. `init` y la demo lo copian en `.claude/skills/openticket/` de cada proyecto, que es donde Claude Code busca las skills.

## Cómo funciona el ciclo

```
actúas en la pantalla → el servidor lo registra → tu conversación abierta con la IA se despierta → la IA responde con un comando → lo ves en la pantalla
```

- Al empezar a escuchar, la IA deja `openticket wait` ejecutándose en segundo plano. Cuando haces algo, el servidor termina ese comando con una línea que dice qué pasó, y Claude Code despierta la conversación porque su comando en segundo plano terminó.
- Entre el tablero y tu conversación no hay nube ni conector MCP. Open ticket deja MCP fuera a propósito: lo más importante es que lo que haces en la pantalla llegue a la IA, y MCP no le da al servidor ninguna forma de despertar una conversación abierta ni de iniciar una nueva. El servidor de Open ticket guarda cada evento en orden, así que una IA que dejó de escuchar un rato lee lo que se perdió en cuanto vuelve a escuchar.
- Los cambios que hace la propia IA no despiertan a nadie, así que las IA no pueden activarse unas a otras en un bucle.

## Por qué lo hicimos

- **Todo llega a la conversación que ya tienes abierta**, en lugar de iniciar un agente nuevo para cada tarjeta.
- **Más que mover tarjetas.** Los comentarios, los cambios de fecha, lo que eliges y lo que apruebas llegan a la conversación.
- **Señalas y la IA entiende "esto".** La IA ve qué tarjeta estás mirando y tú ves la suya, así que "pasa esto al viernes" funciona sin más.
- **"Mi turno" te dice qué hacer.** La etiqueta "내 차례" de la parte superior de la pantalla abre lo que te espera: elegir y responder, y también aprobar si revisas tú el trabajo terminado.
- **Los tickets son archivos.** El Markdown de `openticket/tickets/` y las imágenes WebP de `openticket/images/` se pueden leer sin la app.
- **Capturas ligeras, nada que instalar.** Open ticket convierte por sí solo a WebP las imágenes PNG que pegas o adjuntas, normalmente a menos de la mitad del tamaño, y reduce las que pasarían de 1 MB. Las WebP que caben en el límite entran tal cual, y otros formatos como JPEG se rechazan indicando el motivo.
- **Pequeño y rápido.** Cero dependencias, y una acción en la pantalla llega a la conversación abierta en menos de un segundo.

## Cuatro pantallas

| Pantalla | Qué ves | |
|---|---|---|
| Tablero `/` | Tarjetas por columna. "Mi turno" te deja elegir, aprobar y responder ahí mismo | <img src="../../docs/images/turn.png" width="320" alt="Panel Mi turno abierto en el tablero"> |
| Ticket `/detail.html?id=T-12` | Resumen, pasos, lo que se comprobó y lo que no, la decisión pendiente, imágenes, comentarios | <img src="../../docs/images/detail.png" width="320" alt="Detalle de un ticket"> |
| Cronograma `/gantt.html` | Barras de fechas desde el hito hasta cada task, solo para consultar | <img src="../../docs/images/gantt.png" width="320" alt="Cronograma"> |
| Personas `/people.html` | Cada persona y cada rol de IA con sus tarjetas, y si esa IA está escuchando | <img src="../../docs/images/people.png" width="320" alt="Personas"> |

## Háblale así a tu IA

| Tú dices | Qué pasa |
|---|---|
| "Abre el tablero y empieza a escuchar" | Inicia el servidor si hace falta, abre el tablero y se queda escuchando |
| "Pasa esto al viernes" | Lee la tarjeta que estás mirando, mueve su fecha límite y te dice qué fechas de los tickets padre se movieron con ella |
| "¿Qué hay en mi turno?" | Lista lo que te espera: elegir, aprobar, responder |
| "Muéstrame el tablero" | Dibuja el tablero en el propio chat, en el formato que el chat pueda mostrar |
| "Crea una task para el texto del error debajo de T-10" | Crea el ticket bajo el padre correcto |
| "Revisa el tablero" | Lista lo que está mal: archivos rotos, padres y fechas que rompen las reglas, imágenes que no son WebP, archivos que superan el límite de tamaño |
| "Agrega una columna de QA" | Agrega o renombra columnas del tablero. Un tablero tiene de tres a siete columnas |
| "Quiero aprobar yo el trabajo terminado" | El trabajo terminado espera tu aprobación en revisión. Di "Cierra el trabajo terminado automáticamente" para volver al cierre automático |
| Un comentario de tarjeta que le pregunta a la IA | La IA responde en esa tarjeta, no en el chat |

Cuando un cambio también acortaría otros tickets, la IA te pregunta primero, por ejemplo: "Mover la fecha límite de T-10 al 8 de diciembre también acorta su task T-13 del 10 al 8 de diciembre. ¿Sigo adelante?"

## Úsalo en tu proyecto

```bash
cd my-project
node <path-to-openticket>/src/cli/main.js init
```

`init` instala cuatro cosas y nunca sobrescribe lo que ya existe, así que volver a ejecutarlo es seguro:

- `openticket/`, la carpeta del tablero
- `.claude/skills/openticket/`, el archivo de la skill que sigue la IA
- una entrada `openticket` en `.claude/launch.json`, que permite a la app de escritorio de Claude abrir el tablero en su panel de vista previa. Las demás entradas quedan como están
- un hook en `.claude/settings.json`. Cada vez que hablas, la IA también recibe la regla del tablero y su estado actual, así que el trabajo que pides acaba en un ticket con su avance y, al final, con la evidencia para revisarlo. Los demás ajustes quedan como están

Desactiva partes con `--no-skill`, `--no-preview` o `--no-hook`, y agrega tickets de demo con `--sample`.

**¿Ya vas muy avanzado en un proyecto?** Dile a la IA "Pasa al tablero lo que hemos hecho hasta ahora". La IA lee tus documentos y el historial de git con `openticket survey`, te muestra un árbol de borradores con el trabajo terminado, el trabajo en curso y lo que viene, y cuando dices que sí, los agrega de una vez con `openticket import`. Los archivos de tu proyecto solo se leen, nunca se cambian. Después abre Claude Code en ese proyecto y di "Abre el tablero y empieza a escuchar". Para actualizar la skill más adelante, borra `.claude/skills/openticket/` y vuelve a ejecutar `init`.

**Git:** `openticket/run/` y `openticket/config.local.json` quedan fuera de git, porque el propio `.gitignore` de la carpeta del tablero los cubre. Si quieres, haz commit de los ajustes, los tickets, los comentarios, las imágenes y el historial. Open ticket nunca hace commit ni push por ti; solo lee el historial de git para `openticket survey`.

**Imágenes y revisiones del tablero:** Las imágenes que pegas en la pantalla o adjuntas con `openticket attach` se guardan como WebP. Open ticket convierte los archivos PNG por sí solo y reduce hasta caber los que superan el límite de 1 MB; un JPEG, un GIF o una WebP que supera el límite se rechazan indicando el motivo. Cada 10 cambios, el servidor revisa el tablero y avisa a la pantalla y a la IA que está escuchando cuando algo está mal. `openticket doctor` hace la misma revisión cuando quieras, y `openticket webp --all` convierte de una vez a WebP las imágenes PNG antiguas de un tablero. Los 10 cambios y el límite de 1 MB están en `openticket/config.json`: `check.everyEdits`, donde 0 desactiva la revisión, y `content.maxBytes`.

<details>
<summary>Estructura de carpetas</summary>

```
my-project/
├─ .claude/
│  ├─ skills/openticket/   la skill, copiada por init
│  ├─ launch.json          ajuste de vista previa, init agrega la entrada openticket
│  └─ settings.json        ajuste del hook, init agrega un hook
└─ openticket/              todo lo del tablero vive aquí
   ├─ config.json           niveles, columnas, personas, qué avisos consultar, cómo se aprueba el trabajo terminado, revisiones del tablero, límite de tamaño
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

## Tres reglas que conviene saber

- Los **niveles** son hito › epic › feature › task: una meta con fecha objetivo, como un primer lanzamiento; un bloque grande, como las cuentas de usuario; una funcionalidad, como el inicio de sesión; y una pieza de trabajo, como el plan de la pantalla de inicio de sesión. Una task no puede contener otros tickets.
- **Fechas.** Las fechas de un ticket padre siempre cubren las de sus hijos. Si alargas un hijo, los padres se alargan con él. Cuando tu cambio vaya a mover las fechas de otros tickets, la pantalla te avisa primero.
- **Las personas deciden; el trabajo terminado se cierra solo.** Cuando la IA entrega un trabajo con su evidencia, la tarjeta pasa directamente a terminado y se te avisa de que acaba de terminarse. Lo que llega a tu turno es elegir entre opciones y responder preguntas, y el trabajo que aún espera una de esas cosas se queda en revisión. La IA presenta las opciones con sus riesgos y una recomendación, y solo registra la opción que le indiques expresamente. Si prefieres aprobar cada trabajo terminado, díselo a la IA, y las aprobaciones también llegarán a tu turno. El tablero de demo empieza así, por eso T-15 espera ahí tu aprobación.

## Comandos

`openticket` se ejecuta como `node <path-to-openticket>/src/cli/main.js`. Ejecuta `npm link` una vez en el repositorio para llamarlo por el nombre corto.

| Comando | Qué hace |
|---|---|
| `openticket init [--sample]` | Crea el tablero e instala la skill, el ajuste de vista previa y el hook |
| `openticket survey` | Reúne lo que dicen los documentos y el historial de git de un proyecto en marcha, listo para pasarlo al tablero |
| `openticket import --from drafts.json --dry-run` | Previsualiza muchos borradores de tickets como un árbol. Quita `--dry-run` para agregarlos de una vez |
| `openticket serve` | Inicia el servidor local, en `127.0.0.1:4519` de forma predeterminada. Con `--allow-delivery` pasa los eventos al comando o a la dirección de `openticket/config.local.json` |
| `openticket list` · `show <id>` | Lista los tickets · muestra uno con sus comentarios |
| `openticket new task "<title>" --parent T-10` | Crea un ticket |
| `openticket set <id> --due 2026-12-11` | Cambia campos: fechas, responsable, resumen y más |
| `openticket move <id> review` | Mueve una tarjeta a otra columna |
| `openticket config` | Muestra y cambia las columnas del tablero y cómo se aprueba el trabajo terminado |
| `openticket people` | Muestra, agrega, renombra o quita roles de IA, o hace que la conversación de otro rol reciba los mensajes de un rol |
| `openticket comment <id> "<text>" --ask --to me` | Comenta como pregunta con `--ask` o como nota con `--note` |
| `openticket attach <id> shot.png` | Adjunta una imagen. Un PNG se convierte en WebP, reducido para caber en el límite de tamaño |
| `openticket doctor` | Revisa el tablero: forma de los archivos, padres, niveles y fechas, imágenes que no son WebP, archivos que superan el límite |
| `openticket webp shot.png` · `webp --all` | Convierte un PNG a WebP junto al original · convierte a WebP todos los PNG antiguos del tablero |
| `openticket turn --as me` | Lo que te espera |
| `openticket draw board --format md` | Dibuja el tablero para una ventana de chat |
| `openticket wait --as <role>` | Espera una vez a que pase algo. Lo usa la IA |

Todos los comandos y su salida: [skills/openticket/references/commands.md](../../skills/openticket/references/commands.md).

## Requisitos

Node 24 o posterior, git para obtener el código y Claude Code para la parte de la IA. Open ticket en sí no necesita cuenta, clave de API, Docker ni ningún servicio de pago.

## Entorno compatible

- macOS con Node 24 o posterior
- Despertar una conversación abierta: Claude Code, en una terminal o en la app de escritorio de Claude
- Leer y escribir tickets: cualquier herramienta que pueda ejecutar comandos de shell

## Hoja de ruta

- Instalar desde npm
- Arrastrar tarjetas en pantallas táctiles
- Compartir un tablero entre varias computadoras
- Pantallas en inglés
- Despertar conversaciones en herramientas de IA distintas de Claude Code

## Preguntas frecuentes

<details><summary>¿Necesito una cuenta?</summary>

No. Open ticket no tiene registro ni claves. Claude Code necesita su propio inicio de sesión, como siempre.
</details>

<details><summary>¿Dónde están mis datos?</summary>

En la carpeta `openticket/` de tu proyecto: archivos Markdown y JSON, más imágenes WebP. Open ticket no guarda nada en ningún otro lugar, y lo que tu IA lee del tablero va a tu servicio de IA junto con esa conversación.
</details>

<details><summary>¿Qué debería ver después de <code>init</code>?</summary>

Un tablero vacío con cuatro columnas: "할 일", "진행 중", "확인 필요" y "끝남", es decir, por hacer, en curso, en revisión y terminado. Pídele a la IA que les cambie el nombre o que cambie cuántas hay. Crea el primer ticket diciéndole a la IA "crea un ticket", o con `openticket new task "<title>"`.
</details>

<details><summary>¿Cómo cambio el puerto?</summary>

`npm run demo -- --port 4600` para la demo, `openticket serve --port 4600` en los demás casos. Si el puerto está ocupado, el servidor pasa al siguiente libre e imprime la dirección que obtuvo.
</details>

<details><summary>¿Cómo detengo el servidor?</summary>

Si lo iniciaste tú, presiona Ctrl+C en su terminal. Si lo inició la IA, pídele que lo detenga, o termina el proceso cuyo `pid` está en `openticket/run/server.json`.
</details>

<details><summary>¿Cómo empiezo de cero o lo quito?</summary>

Demo: borra `demo/` y vuelve a ejecutar `npm run demo`. Tu proyecto: borra `openticket/`, `.claude/skills/openticket/`, la entrada `openticket` de `.claude/launch.json` y el hook `hook.js` de `.claude/settings.json`.
</details>

<details><summary>¿Puedo tener varios tableros a la vez?</summary>

Sí, un tablero y un servidor por proyecto. Un segundo servidor sobre el mismo tablero se rechaza con "서버가 이미 떠 있음", que significa que ya está en marcha. Dos proyectos que piden el mismo puerto terminan en puertos vecinos.
</details>

<details><summary>¿Qué pasa si ninguna IA está escuchando?</summary>

Tus acciones se guardan igual, y el tablero muestra "듣는 AI 없음", que significa que ninguna IA está escuchando. Lo que haces queda esperando al rol al que va dirigido, y la conversación que empieza a escuchar como ese rol, aunque sea nueva, lo recibe enseguida.
</details>

<details><summary>¿Pueden trabajar varios roles de IA al mismo tiempo?</summary>

Sí. Un tablero nuevo empieza contigo y un rol de IA. Agrega más con `openticket people add` y, si un rol no debe tener conversación propia, haz que la conversación de otro rol reciba sus mensajes con `openticket people host`. Cada conversación escucha como un rol y recibe lo que va dirigido a ese rol. El tablero de demo trae cuatro roles: un planificador, un desarrollador web, un desarrollador de servidor y un revisor legal.
</details>

<details><summary>¿Puedo importar desde Notion o Jira?</summary>

Todavía no.
</details>

<details><summary>¿Funciona con herramientas de IA distintas de Claude?</summary>

Los comandos de tickets son comandos de shell normales, así que cualquier herramienta que ejecute comandos de shell puede leer y escribir tickets. Despertar una conversación abierta funciona con Claude Code.
</details>

## Documentación

Los documentos de abajo están en coreano.

| Quiero | Leer |
|---|---|
| Conocer las carpetas, los archivos y los formatos de datos | [docs/specs/data-spec.md](../../docs/specs/data-spec.md) |
| Ver qué se le pide hacer a la IA | [skills/openticket/SKILL.md](../../skills/openticket/SKILL.md) |

## Cómo contribuir

Cambia primero la [especificación](../../docs/specs/data-spec.md), luego las pruebas y después el código. Ejecuta `npm test` antes de enviar nada, y por favor no agregues dependencias.

## Colaboradores

[![Colaboradores](https://contrib.rocks/image?repo=scv-c/openticket)](https://github.com/scv-c/openticket/graphs/contributors)

## Licencia

Copyright © 2026 scv-c

Apache-2.0

## Tipografía

La interfaz usa [Pretendard 1.3.9](https://github.com/orioncactus/pretendard).
Copyright (c) 2021 Kil Hyung-jin, with Reserved Font Name 'Pretendard'.
Los archivos de fuente de `web/fonts/` tienen licencia SIL Open Font License 1.1, y el texto de la licencia está en `web/fonts/LICENSE.txt`. La licencia del código de este proyecto no se aplica a ellos.
