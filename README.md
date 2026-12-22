# Academy SBA

Portal del team hecho con HTML, CSS, JavaScript, Firebase y PWA.

## Cambio de nombre a Academy SBA

Copia el contenido de esta carpeta sobre tu copia de trabajo y publica al mismo repositorio de GitHub Pages para conservar la URL de la app. No reemplaces la carpeta `.git` de tu repositorio. El ZIP no incluye el historial de Git.

No necesitas migrar Firebase, volver a publicar reglas ni crear cuentas nuevas por este cambio. El identificador técnico `academy-bans` sigue apuntando al proyecto existente. La app conserva el tema y el tamaño elegidos. Si ves el nombre anterior, cierra todas las ventanas y pestañas de la app y vuelve a abrirla. El nombre o icono guardados por el sistema en la pantalla de inicio pueden tardar en actualizarse.

## Academy SBA 1.5 — exámenes del viernes y acceso a Tareas

1. Haz una copia de las reglas publicadas. En Firebase → Firestore Database → Reglas, publica el `firestore.rules` de este ZIP. Si tienes cambios propios, combina las secciones de Examen, Tareas y premio de examen en Monederos sin perderlos.
2. Copia el proyecto al repositorio y publica en GitHub Pages. Tareas sigue filtrando por casa y grado.
3. Con una cuenta de profesor, entra a **Examen → Editor**, selecciona un viernes futuro y guarda el borrador o publícalo. Máximo 16 preguntas y hasta 10 opciones por pregunta. A partir de las 8:00 a. m. de ese viernes (CDMX), el editor queda bloqueado.
4. El alumno entra desde **Calendario → Examen semanal**. Se acepta un envío por alumno y fecha, sin cronómetro, desde las 8:00 a. m. y antes de las 11:00 p. m. del viernes (CDMX).
5. En **Examen → Respuestas**, cualquier profe elige la fecha y califica cada pregunta de 0 a 100. La nota final es el promedio de preguntas; no modifica el promedio de Tareas. El profe puede agregar retroalimentación y elegir un total de 0 a 1000 monedas. El premio se guarda una sola vez y paga la deuda antes de sumarse al saldo.
6. El alumno consulta su nota en **Examen → Mi resultado**, eligiendo la fecha. La prueba del 7 de diciembre de 2026 queda en el historial y no acepta más entregas.

No crees colecciones a mano. Para conceder otra oportunidad mientras el horario siga abierto, elimina la entrega solo si aún no ha sido calificada. No elimines el registro de calificación: hacerlo no revierte el premio. El ID de cada examen identifica la fecha (por ejemplo, 2026-12-11 corresponde a 20798).

Mensaje para WhatsApp:

> 📅 Horario semanal SBA · Todas las casas y grados
> Lunes: entrega de actividad.
> Miércoles: solo dudas.
> Viernes: examen de 8:00 a. m. a 11:00 p. m. (hora de CDMX).
> Entra a Calendario → Examen semanal. Solo hay una entrega por alumno.

## Academy SBA 1.3 — nuevo diseño

- **Ajustes** reúne la credencial, el tema Sistema/Claro/Oscuro, el tamaño de la interfaz (90–130 %), la instalación y el cierre de sesión. El tema y el tamaño se guardan en el navegador del dispositivo.
- **Dirección** abre un borrador de WhatsApp para el contacto elegido. Los contactos se editan en `js/settings.js`; como el sitio es estático, los números son visibles en su código público.
- **Inicio** tiene un banner nuevo con el logo y los cuatro palos. Las imágenes personalizadas de `assets/images/members/` siguen teniendo prioridad si existen.
- En celular, **Más** reúne el resto de los enlaces. La navegación muestra **Casa** para alumnos y **Alumnos** para profes.

## Abrirlo en VS Code

1. Abre esta carpeta completa en Visual Studio Code.
2. Abre `index.html` con **Live Server**.
3. Inicia sesión escribiendo solo el usuario y la contraseña. El código añade `@team.invalid` internamente.

No abras `index.html` con doble clic: la navegación interna y la PWA necesitan un servidor como Live Server o GitHub Pages.

## Estructura

```text
AcademySBA/
├── index.html                 Login y estructura principal
├── css/                       Diseño
├── js/                        Firebase, sesión, navegación y PWA
├── pages/                     Contenido editable de cada sección
├── assets/
│   ├── icons/                 Iconos de la PWA
│   └── images/
│       ├── logo.png           Escudo principal
│       ├── coin.png           Moneda usada por la tienda
│       └── members/           Fotos de los integrantes
├── pwa/                       Manifest y página sin conexión
├── sw.js                      Service worker (debe permanecer en la raíz)
└── firestore.rules            Reglas actuales de Firestore
```

## Poner el banner

Para un banner personalizado, guarda la imagen como `assets/images/members/usuario-banner.png`, con el usuario en minúsculas. Si no existe, Inicio muestra el banner general de Academy SBA. El banner general se edita en `index.html` y `css/academia.css`.

## Fotos de integrantes

Guárdalas en `assets/images/members/`. El archivo se elige usando el campo `usuario` de Firestore:

- `flins-icon.png`
- `neuvillete-icon.png`
- `lumine-icon.png`

Los nombres deben estar en minúsculas. Si falta una foto, aparecerá el icono genérico.

## Editar las páginas

- `pages/home.html`: tablón general con publicaciones, respuestas y likes.
- `pages/reglas.html`: reglas del team.
- `pages/lore.html`: lore de Academy SBA.
- `pages/calendario.html`: horario y examen de los viernes.
- `pages/tareas.html`: espacio preparado para el sistema de tareas.
- `pages/casa.html`: información e integrantes de la casa asignada.
- `pages/tienda.html`: saldo, transferencias y beneficios canjeables.
- `pages/solicitudes.html`: solicitudes de la tienda, visible solo para Dirección.
- `pages/alumnos.html`: expedientes y ranking de las casas asignadas al profesor.
- `pages/reportes.html`: publicaciones reportadas por alumnos estrella.
- `pages/ajustes.html`: credencial, apariencia, instalación, contacto y cierre de sesión.

## Publicar en GitHub Pages

Sube **el contenido de esta carpeta** a la raíz del repositorio. En GitHub abre `Settings → Pages` y selecciona:

- Branch: `main`
- Folder: `/ (root)`

El archivo `index.html` debe quedar en la raíz. La PWA necesita HTTPS, que GitHub Pages proporciona automáticamente.

## Firebase y seguridad

La configuración pública de Firebase está en `js/firebase-config.js`. Las contraseñas pertenecen únicamente a Firebase Authentication: nunca las guardes en Firestore ni dentro de estos archivos.

Cada documento de `usuarios` debe usar el UID de Authentication como ID y contener `usuario`, `nombre`, `grado`, `casa` y `rol`.

Para dar acceso de Dirección a una persona, añade el campo booleano `esAdmin: true`. Es independiente de `rol`, así que esa persona puede seguir siendo `alumno` o `profesor`. Nunca uses el texto `"true"`: debe ser un booleano.

Cloudinary recibe únicamente las entregas hechas mediante foto: cloud name `djbnw9tl`, upload preset `tareas_team`. Nunca pongas el API Secret de Cloudinary en HTML o JavaScript.

## Actualizar la PWA

Después de cambios importantes, aumenta la versión del caché en `sw.js` (por ejemplo, de `v33` a `v34`). Esto obliga a la app instalada a preparar la nueva versión.

## Sistema de tareas

La sección `Tareas` cambia según el campo `rol` del perfil:

- `profesor`: publica tareas para B, A, S o Todos y solo para sus casas asignadas; ve únicamente sus propias tareas y califica sus entregas.
- `alumno`: ve las tareas de su grado y su casa, puede subir una foto o marcar que la entregó por WhatsApp, y consulta su nota, comentario y monedas obtenidas.

En cada perfil de profesor añade `casasACargo` como **array**. Ejemplo para Boosaurus:

```text
casasACargo: ["Fatum", "Concordia"]
```

Al otro profesor puedes asignarle, por ejemplo, `["Divitiae", "Virtus"]`. El formulario solo permitirá marcar las casas de ese array. Las tareas antiguas que no tengan `casasDestino` no aparecerán a los alumnos; las nuevas ya guardan ese campo automáticamente.

Las imágenes se comprimen antes de subirlas a Cloudinary. El proyecto usa el cloud name `djbnw9tl` y el upload preset sin firma `tareas_team`; nunca añadas un API Secret al navegador.

Antes de probar el sistema, copia el contenido actualizado de `firestore.rules` en `Firestore Database → Reglas` y pulsa `Publicar`.

Las colecciones `tareas`, `entregas`, `monederos`, `transferenciasMonedas` y `solicitudesTienda` se crean automáticamente al usarse. No es necesario crearlas manualmente.

## Tienda y monedas

Cada integrante recibe un monedero con saldo inicial `0` la primera vez que abre esta versión de la app. Por eso, antes de transferirle monedas o calificarle una tarea, esa persona debe haber iniciado sesión al menos una vez.

Los profesores no gastan monedas al calificar: la recompensa se genera automáticamente según la nota:

- 100: 25 monedas
- 90–99: 20 monedas
- 80–89: 15 monedas
- 70–79: 10 monedas
- 1–69: 5 monedas
- Entrega a tiempo: 5 monedas adicionales

La tienda contiene inicialmente `Cambio de personaje` por 120 monedas, con espera de 30 días, y `Volver a hacer el test` por 450 monedas, con espera de 60 días. La compra descuenta el saldo y crea una solicitud para Dirección. Si Dirección la rechaza, las monedas se devuelven y la espera se deshace; si la acepta, no hay devolución automática.

Las transferencias buscan el campo `usuario` de `perfilesPublicos`. Conserva cada usuario en minúsculas, exactamente igual que en su perfil privado.

## Casas

En cada documento privado de `usuarios` agrega el campo `casa` con uno de estos valores exactos, sin escribir el prefijo `Casa`:

- `Concordia` para Casa Concordia ♥
- `Divitiae` para Casa Divitiae ♦
- `Fatum` para Casa Fatum ♣
- `Virtus` para Casa Virtus ♠

La app crea o sincroniza automáticamente un documento en `perfilesPublicos` con el mismo UID y los campos seguros `usuario`, `nombre`, `casa`, `grado` y `rol`. Así los rankings y los paneles de profesores pueden identificar correctamente a cada alumno sin exponer su perfil privado completo. La foto se toma de `assets/images/members/usuario-icon.png`.

## Comunidad, disciplina y alumnos estrella

El Home funciona como un tablón general. Alumnos y profesores pueden publicar texto, responder y dar like. Los alumnos estrella pueden reportar publicaciones hechas por alumnos, pero nunca publicaciones de profesores.

Los profesores ven `Alumnos` y `Reportes` en lugar de `Casa` y `Calendario`. Solo pueden moderar alumnos pertenecientes a las casas incluidas en su campo `casasACargo`.

- Cada tarjeta amarilla `🏷️` cuenta para alcanzar el rango de alumno estrella.
- Con 5 tarjetas, el alumno obtiene `⭐` y permiso para reportar posts.
- Si un alumno normal recibe una advertencia y tiene tarjetas, pierde una tarjeta y no recibe deuda.
- Si un alumno estrella recibe una advertencia, pierde la estrella y todas sus tarjetas; esa medida no genera deuda.
- Sin protección, una advertencia añade `🔖`, dura los días elegidos por el profesor y genera una deuda de 100 monedas.
- Con 3 advertencias activas, el acceso queda suspendido hasta que expire la primera.

Las recompensas de tareas pagan primero cualquier deuda. El alumno también puede abonar total o parcialmente desde la Tienda. Las colecciones `estadoAcademico`, `accionesDisciplina`, `publicaciones` y `reportesPosts` se crean automáticamente.

Después de reemplazar el proyecto, publica también el nuevo archivo `firestore.rules`. Sin esas reglas, las funciones nuevas aparecerán en pantalla pero Firebase rechazará sus operaciones.

## Eventos y elecciones

**Eventos** aparece junto a **Solicitudes** en el menú **Más** del celular y en el menú lateral de escritorio. Los dos profesores pueden publicar y editar avisos, revisar inscripciones y programar las votaciones. Todos los alumnos pueden abrir los avisos.

- **Crear evento:** escribe el título y la descripción. Activa Enlace, Inscripciones o Votación según lo que necesites. Las inscripciones pueden ser gratuitas o de pago, con revisión opcional. Las votaciones generales admiten de 2 a 15 opciones.
- **Candidatos por casa:** en Crear evento activa Inscripciones y elige **Candidatos por casa**. Si también activas Votación, las boletas se llenarán con las candidaturas aceptadas de cada casa. Para una sola lista, elige **Candidatos en general**; con votación puedes escribir las opciones o usar los candidatos aceptados. Explica en el aviso qué evidencia deben enviar y agrega el enlace si corresponde.
- **Inscripciones:** el profesor elige fecha y hora de cierre en horario de CDMX. En eventos anteriores aparece como punto de partida el cierre que ya tenían. Los profesores pueden aceptar candidaturas sin cupo fijo; cada alumno puede postularse una vez. Las coins se descuentan al inscribirse y, si se rechaza la solicitud, regresan a su saldo. Los profesores pueden revisar solicitudes pendientes después del cierre.
- **Boletas:** tras el cierre de inscripciones y la revisión de todas las pendientes, programa la apertura y el cierre en hora de CDMX. Se generan las boletas con los candidatos aceptados. Cualquier alumno puede votar una vez en cada casa. Si su candidatura fue aceptada, se bloquea la boleta de esa casa. Los rechazados pueden votar en las cuatro. En las encuestas generales se permite un voto.
- **Quién puede votar:** en el editor elige **Todos los alumnos**, **Todos excepto…** o **Solo permitir a…**. Busca por nombre o usuario y marca las cuentas. La lista muestra alumnos con perfil público, que se genera al entrar en la app. Al programar la votación se fijan las opciones, los horarios y los participantes. En las elecciones por casa sigue aplicándose la restricción de los candidatos aceptados.
- **Registro de votos:** las votaciones programadas con esta versión muestran a los profes el usuario y su elección, incluso durante la votación. Los alumnos reciben un aviso antes de votar y ven solo los resultados agregados al cierre. Las votaciones programadas con la versión anterior conservan su privacidad en la app. Si hay empate, la app lo muestra para que lo resuelvan los profesores.
- **Eliminar evento:** cualquiera de los profesores puede retirarlo del listado y cerrar sus formularios. Primero debe resolver las postulaciones pendientes. El historial se conserva y los cobros de las postulaciones aceptadas no se reembolsan al eliminar el evento.

### Probar antes de publicar

Usa una copia local conectada a un proyecto de prueba o al emulador de Firestore. Prueba con dos profesores y alumnos de casas distintas. Comprueba que los dos profes puedan editar el mismo evento, que una segunda inscripción se rechace, que se cumpla la fecha de cierre elegida, que el reembolso solo ocurra una vez y que una candidatura aceptada bloquee únicamente la boleta correspondiente. Usa **Actualizar** si la pantalla se quedó abierta mientras cambió la etapa.

Para activar Eventos en el sitio público, revisa primero que `firestore.rules` incluya cualquier cambio propio que se haya publicado después del respaldo, y publica las reglas junto con esta versión de la web. La app crea los documentos de Eventos al usarse. No hay que crear colecciones a mano.

## Entregas escritas y recompensas de tareas

En **Tareas**, el alumno puede entregar con una foto, marcar que ya entregó por WhatsApp o elegir **Responder con texto**. La respuesta escrita admite hasta 4,000 caracteres y se muestra en la entrega del alumno y en la revisión de su profesor.

Al calificar una entrega, el profesor guarda la nota de **0 a 100** y elige cómo otorgar las monedas:

- **Según calificación:** aplica la tabla que ya usaba la app, conserva la bonificación por puntualidad en notas mayores a cero y deja añadir monedas de bonus. Una nota de cero tiene base de cero.
- **Total personalizado:** el profesor escribe el total que quiere entregar, de 0 a 1,000 monedas. El total no depende de la nota ni de la hora de entrega.

El total de la recompensa tiene un máximo de 1,000 monedas en ambos modos. La recompensa se guarda junto con la calificación y paga primero la deuda del alumno. Para habilitar las entregas escritas y la recompensa configurable, carga el `firestore.rules` de esta versión antes de probarlas contra Firebase.
