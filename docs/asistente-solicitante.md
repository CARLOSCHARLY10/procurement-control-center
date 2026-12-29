# Asistente guiado del solicitante

Módulo que convierte el registro de una solicitud de compra en un asistente paso a paso.
Se integra sobre las mismas tablas, permisos y flujos existentes. No reemplaza nada:
el formulario completo sigue disponible en *Nueva solicitud → Usar el formulario completo*.

## 1. Diagnóstico de la implementación existente (13/12/2026)

| Aspecto | Situación encontrada |
| --- | --- |
| Tecnología | Next.js 16.5 (App Router, Server Actions), React 19.3, Tailwind 4, Supabase (PostgreSQL 17, Auth, Storage), Zod 4. |
| Solicitudes | Tabla `solicitudes` + `solicitud_lineas`; monto calculado por la base de datos; envío por `solicitud_enviar()` con aprobación por niveles. |
| Formulario | Una sola pantalla con 4 secciones y todos los campos visibles; exigía monto > 0 y ficha técnica completa. |
| Autenticación y roles | Supabase Auth, MFA para roles críticos, roles por área; RLS en todas las tablas; validación en servidor y base de datos. |
| Archivos | Bucket privado `adjuntos`, rutas reservadas por la base de datos, 10 MB, tipos MIME permitidos, descarga con enlace de 60 s, sin borrado físico, auditoría. Solo se adjuntaba de a uno y después de guardar. |
| Faltaba | Planificación anual, disponibilidad presupuestaria, marca de licitación, expectativa de apoyo de Compras, tipo Proyecto / inversión, borradores incompletos, descripción por archivo. |

## 2. Integración

- `/solicitudes/nueva` abre el asistente. `?modo=formulario` abre el formulario completo.
- `/solicitudes/[id]/editar` abre el asistente si el borrador nació en el asistente (`origen = 'ASISTENTE'`).
- El asistente guarda en `solicitudes` y `solicitud_lineas` (mismas columnas que el formulario): aprobaciones,
  gestión de compras, cotizaciones, comparativo, OC, recepciones, indicadores y reportes funcionan sin cambios.
- Los adjuntos usan la misma tabla `adjuntos` y el mismo bucket privado.

### Etapas

1. **¿Qué necesitas?** 7 tarjetas + "No estoy seguro" (3 preguntas sencillas que sugieren la opción).
2. **Tu necesidad**: preguntas comunes + preguntas por tipo (producto, servicio, renovación, estudio, comparación, proyecto) + preguntas por tema detectado (computadoras, mantenimiento, impresión, mobiliario, software, limpieza, seguridad, capacitación, obra, vehículos). Ejemplos de buenas descripciones. "No lo sé" marca el dato como *Pendiente de confirmar*.
3. **Tipo y plazo**: clasificación recomendada (Recurrente, No recurrente, Proyecto / inversión) con motivo, editable; urgencia como pregunta aparte (mantiene criterio, justificación, impacto y respaldo); fecha con la fecha mínima real.
4. **Presupuesto**: A planificación anual, B conocimiento del valor (total o mensual × meses, o precio por ítem), C disponibilidad, D centro de costo, partida, respaldo, y si es parte de una necesidad mayor. Mensajes de ayuda obligatorios.
5. **Apoyo de Compras**: 9 opciones, recomendación automática, estudio de mercado y "sin intención de compra inmediata".
6. **Adjuntos**: varios archivos, arrastrar y soltar, cámara del móvil, tipo y descripción por archivo, reemplazar y eliminar antes de enviar.
7. **Resumen**: ficha consolidada con "Editar" por sección, descripción estructurada editable, información pendiente, contradicciones y confirmación.

El panel **Asistente de Compras** revisa en vivo cada etapa: datos faltantes, contradicciones
(p. ej. "no planificada pero con presupuesto confirmado", "urgente con fecha en 2 meses", "contrato ya vencido"),
sugerencias y documentos recomendados.

### Sin IA

No hay ninguna API de IA configurada. Todo es determinístico (`src/lib/asistente/`), probado con Vitest.
No se inventan especificaciones, proveedores, precios ni aprobaciones: lo que falta se muestra como
"Pendiente de confirmar". Si en el futuro se integra un modelo, debe ser con una API autorizada y sus
sugerencias deben pasar por la misma confirmación del solicitante.

## 3. Reglas de negocio

| Regla | Dónde se aplica |
| --- | --- |
| La falta de presupuesto o de valor no impide registrar ni enviar | `solicitud_enviar()`: monto 0 permitido si `conocimiento_valor` es DESCONOCIDO o EVALUACION |
| Planificación ≠ estimación ≠ disponibilidad ≠ autorización | Columnas separadas; la autorización es el flujo de aprobación |
| Licitación no es tipo de compra | `tipo_compra` y `necesidad_tipo` no aceptan LICITACION |
| Umbral USD 50.000 sobre el valor total | `app.evaluar_licitacion()` + trigger `zz_licitacion`: REQUIERE (≥ 50.000), NO_REQUIERE, POR_DETERMINAR |
| Valor desconocido no se asume bajo el umbral | Queda POR_DETERMINAR |
| Servicio mensual | Valor total = mensual × meses |
| Fraccionamiento | Pregunta "¿es parte de una necesidad mayor?" (cuenta el total) y, al enviar, alerta si con otras solicitudes de la misma área y categoría de los últimos 90 días se alcanza el umbral |
| Aviso a Compras | La Jefatura recibe notificación de cada solicitud marcada para licitación o con alerta de fraccionamiento |
| Nada se adjudica ni se emite solo | Sin cambios en adjudicación ni OC; el resumen lo recuerda |
| Moneda | La plataforma registra en USD. Otra moneda queda POR_DETERMINAR (sin conversiones inventadas) |
| Información incompleta | Especificaciones, criterios y lugar pueden quedar "pendientes de confirmar"; centro de costo, categoría, fecha, necesidad y tipo de compra siguen siendo obligatorios para enviar |

## 4. Seguridad documental

- Validación en el navegador (tipo, extensión y tamaño) y en el servidor (Zod).
- Base de datos: tipo MIME permitido, tamaño ≤ 10 MB y **extensión coherente con el tipo** (rechaza `factura.pdf.exe`).
- Servidor: antes de confirmar, se leen los primeros bytes del archivo y deben corresponder a su formato (un ejecutable renombrado a `.pdf` se rechaza y se retira).
- Almacenamiento privado `adjuntos` (Supabase Storage), ruta `solicitud/<id>/<adjunto>`, asociada al identificador de la solicitud, con autor y fecha; RLS: solo lo ve quien puede ver la solicitud.
- Eliminar o reemplazar retira el archivo (no lo borra) y queda en la auditoría.
- Nada se guarda solo en el navegador: el navegador guarda una copia de las respuestas aún no enviadas al servidor (nunca archivos) para poder recuperarlas.

**Repositorio corporativo:** el repositorio de la aplicación es Supabase Storage del proyecto de Supabase de la empresa. Si Grupo Consenso define otro repositorio (p. ej. SharePoint), queda pendiente la migración: copiar los objetos del bucket `adjuntos` conservando `adjuntos.ruta` y cambiar `SubirAdjunto`, `AdjuntosAsistente` y `/adjuntos/[id]`. No se usaron archivos reales ni repositorios corporativos.

## 5. Base de datos

Migración `supabase/migrations/20261213000011_asistente_solicitante.sql` (solo agrega; no borra datos ni columnas):

- `solicitudes`: `origen`, `asistente_paso`, `necesidad_tipo`, `respuestas_asistente` (jsonb ≤ 20 KB), `justificacion`,
  `planificacion_anual`, `conocimiento_valor`, `disponibilidad_presupuesto`, `partida_presupuestaria`, `referencia_monto`,
  `valor_total_necesidad`, `apoyo_compras[]`, `estudio_mercado`, `sin_intencion_compra`, `pendientes_confirmar[]`,
  y calculadas (sin permiso de escritura): `licitacion`, `licitacion_motivo`, `alerta_fragmentacion`.
- `area_id`, `centro_costo_id`, `categoria_id`, `fecha_requerida` admiten vacío solo en BORRADOR o ANULADA (restricción `solicitudes_datos_basicos_envio`).
- `tipo_compra`, `tipo_compra_defecto` y `plazos_compra` aceptan `PROYECTO_INVERSION` (15 días hábiles por defecto, ajustable en *Tipos y tiempos de compra*).
- `adjuntos`: `descripcion`, `tipo_documento`; nuevas funciones `adjunto_describir`, `adjunto_por_confirmar`, `app.extension_permitida`; `adjunto_preparar` acepta descripción y tipo.
- Las solicitudes existentes quedan con `origen = 'FORMULARIO'` y su marca de licitación calculada según su monto.

Al ejecutarla en el SQL Editor, Supabase muestra el aviso de "destructive operations" porque reemplaza reglas
(`drop constraint`) y la función `adjunto_preparar`. No se borra ninguna fila ni columna.

## 6. Archivos

| Archivo | Contenido |
| --- | --- |
| `src/lib/asistente/catalogo.ts` | Opciones, preguntas condicionales, temas, ejemplos y mensajes |
| `src/lib/asistente/motor.ts` | Recomendaciones, revisión, licitación, descripción estructurada, mapeo a la base de datos |
| `src/lib/asistente/motor.test.ts` | 18 pruebas del motor |
| `src/lib/archivos.ts` | Validación de archivos y firma de contenido |
| `src/app/(app)/solicitudes/asistente/*` | Pantallas del asistente, adjuntos y acciones de servidor |
| `src/app/(app)/solicitudes/[id]/Requerimiento.tsx` | Tarjeta "Requerimiento y presupuesto" en la ficha |
| `src/components/MarcaLicitacion.tsx` | Marcas de licitación / fraccionamiento / valor por determinar en bandejas |
| `supabase/tests/fase8_asistente.test.sql` | 28 pruebas de base de datos |

## 6 bis. Calidad de los textos libres (13/12/2026)

Objetivo: guiar al solicitante para que no escriba texto que Compras no pueda entender, sin bloquear a quien escribe con sus palabras.
Todo es determinista (`src/lib/asistente/calidad.ts`); no hay IA ni se inventan datos.

| Nivel | Cuándo | ¿Bloquea el envío? |
|---|---|---|
| No se entiende | Texto al azar: secuencias de teclado (asdf, qwe), letras repetidas (jjjj), palabras sin vocales o con 5+ consonantes seguidas, la misma palabra repetida, solo números o símbolos. Se excluyen siglas (SSD, UPS) y códigos con números (RTX4090). | Sí |
| Respuesta sin información | «nada», «x», «N/A», «lo de siempre», «varios», «compra», «ver adjunto», etc. | Sí (si no sabe el dato, debe marcar «No lo sé todavía») |
| Guía sin completar | Quedan textos [entre corchetes] de la guía. | Sí |
| Muy general / Aceptable | Faltan elementos clave o el texto es muy corto. | No: solo consejos |
| Clara | Tiene la longitud mínima y los elementos clave. | No |

Elementos clave por campo: **problema** (situación actual + para qué/impacto), **características** (producto: medidas o números + garantía; servicio: frecuencia u horario + qué incluye o entrega), **criterios de aceptación** (qué se revisa + que sea medible), **justificación de urgencia** (cuándo ocurrió + hecho concreto), **impacto de no comprar** (consecuencia concreta), **alcance** (actividades + dónde o cuánto), **título** (no solo palabras genéricas como «compra» o «servicio»). También avisa de términos vagos («cosas», «varios», «etc.») y de texto todo en mayúsculas.

En pantalla, bajo cada campo de texto: botón «Escribir con una guía» (frases con [espacios] para completar según el tipo de necesidad), barra de claridad, consejos y «Redacción ordenada», que solo corrige espacios, mayúsculas, puntuación y abreviaturas de chat (xq, q, tb) y se aplica únicamente si el solicitante pulsa «Usar esta redacción». Los campos cortos (ubicación, usuarios, proveedor) solo avisan si el texto no se entiende.

Dónde se aplica: asistente (todas las etapas, preguntas condicionales y descripción editada del resumen) y formulario clásico. El envío se bloquea en pantalla y también en el servidor (`enviarAsistente`, `guardarSolicitud` y `enviarSolicitud`). Los borradores siempre se pueden guardar.

## 6 ter. No avanzar con obligatorios incompletos o poco claros (13/12/2026)

- **Por etapa:** «Siguiente» no avanza si falta un dato obligatorio de la etapa o si un texto obligatorio no se entiende o es muy general. Se muestra la lista de lo que falta, se marca en rojo cada campo y se lleva el cursor al primero. El avance se guarda igual como borrador.
- **Saltos hacia adelante** desde la barra de etapas: se detienen en la primera etapa incompleta. Volver atrás siempre está permitido.
- **Siguen siendo respuestas válidas:** «No lo sé todavía» (especificaciones, lugar, criterios y vencimiento; desde el 13/12 ya no para cantidad ni alcance, ver 6 quater), «No conozco el costo de mercado», «No estoy seguro» en la planificación y «Todavía no se ha evaluado» en la disponibilidad. No tener presupuesto ni conocer el costo nunca bloquea.
- **Obligatorios por etapa:** 1) qué necesitas. 2) título, problema, cantidad, alcance o proveedor y vencimiento según el caso, características, ubicación, criterios de aceptación y categoría. 3) tipo, fecha alcanzable y, si es urgente, criterio, hechos e impacto. 4) las preguntas A, B y C, el monto si dijo que lo conoce, el centro de costo y si es la necesidad completa. 5) qué espera de Compras.
- **Ayudas para avanzar rápido:** criterios de aceptación con un clic según el tipo de necesidad, lista de unidades, ubicaciones usadas antes por el solicitante, guía para escribir, fecha más temprana con un clic, categoría y centro de costo sugeridos, y un contador de lo que falta en el panel del asistente.
- **Servidor:** `enviarAsistente` aplica la misma revisión (`revisar`) antes de enviar.

## 6 quater. Tipo automático, urgencia rápida, informe por correo y frases rápidas (13/12/2026)

- **Tipo de compra automático:** el asistente lo identifica con las respuestas (necesidad, recurrencia, valor) y lo muestra como «Tipo de compra identificado: … · Automático». El solicitante puede cambiarlo con «¿No es correcto? Cambiar el tipo» y volver al automático. Si no lo cambia, se actualiza solo cuando cambian las respuestas.
- **Urgencia más rápida:** sin plantillas con corchetes. Se arma con opciones de un clic: qué ocurrió, fecha, detalle, quién lo reportó y respaldo; y para el impacto, la consecuencia, la fecha límite y a quién afecta. Los textos se componen solos y siguen siendo editables.
- **Aprobación de la alta gerencia:** al marcar «urgente» se avisa que la compra debe contar con la aprobación de la Gerencia General o de la Gerencia Financiera. Hay que indicar si ya se tiene (General, Financiera o «La estoy gestionando») y adjuntar un respaldo en la etapa 6; sin él no se puede enviar (la base de datos ya lo exigía y ahora se explica antes).
- **Guías copiadas:** un texto que conserva frases de la guía aunque se borren los corchetes («El fecha o día ocurrió hecho concreto…») se marca como «Completa la guía» y bloquea. La guía para escribir ahora es un mini formulario: una casilla corta por dato, vista previa y «Usar este texto».
- **Personas a informar por correo:** campo para hasta 10 correos (etapa 3 y resumen). Al enviar la solicitud, se manda automáticamente un informe (código, título, problema, cantidad o alcance, fechas, urgencia y aprobación, valor, categoría, área y enlace) con copia oculta. Solo se envía a usuarios activos de la plataforma o a dominios corporativos configurados en `CORREO_DOMINIOS_PERMITIDOS`; los demás se registran como omitidos. Cada envío queda en la tabla `correos_resumen` (estado ENVIADO, PENDIENTE_CONFIGURACION, SIN_DESTINATARIOS o ERROR), visible para quien puede ver la solicitud. Si falla el correo, la solicitud se envía igual.
- **Formulario clásico:** «Nueva solicitud» abre siempre el asistente. Los borradores antiguos creados con el formulario se siguen pudiendo ver y editar con él; no se borró ningún dato, tabla ni función del servidor. «Duplicar» crea ahora un borrador del asistente.
- **Cantidad y alcance obligatorios:** la cantidad de un producto (cada ítem de la lista) y el alcance de un servicio o proyecto ya no pueden quedar «Pendiente de confirmar». Una solicitud nueva empieza sin cantidad para que el solicitante la indique.
- **Frases rápidas:** botones «+ …» de un clic en título, problema, uso, usuarios, cantidad, características, ubicación (incluidas las usadas antes), criterios de aceptación y urgencia. Las frases son genéricas y editables; el asistente no inventa especificaciones, proveedores, precios ni aprobaciones.

### Configuración del correo (servidor)

Variables (solo servidor, sin valores reales en el código): `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE` (`true` para 465), `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` y `CORREO_DOMINIOS_PERMITIDOS` (lista separada por comas, por ejemplo `empresa.com`). Sin `SMTP_HOST` el informe queda como PENDIENTE_CONFIGURACION. En local se usa Mailpit de Supabase (puerto SMTP 54325, ver `supabase/config.jsonc`).

### Base de datos

Migración `20261213000012_informar_por_correo.sql` (ejecutar después de la 11): columna `solicitudes.correos_informar` (lista con formato validado, por defecto vacía) y tabla `correos_resumen` con RLS (lectura según la solicitud, inserción solo del solicitante después de enviar, sin edición ni borrado) y auditoría. Compatible con los datos existentes.

### Autocompletado siempre disponible (13/12/2026, sin IA)

Por decisión del usuario, por ahora no se incorpora IA: el ayudante de compras completa con sugerencias determinísticas (`src/lib/asistente/autocompletar.ts`).

- **Siempre visibles:** las sugerencias ya no se ocultan cuando el campo tiene respuesta; si ya se usaron todas, se indica «✓ Ya usaste todas las sugerencias de este campo».
- **Armadas con lo respondido:** el título propone el tema detectado en el problema; «para qué» se deduce del problema; «quién» usa el área del solicitante y la cantidad; la **cantidad** propone primero los números que ya mencionó (ej.: «12 asesores» → 12, licencias, participantes) y luego valores frecuentes, siempre para el primer ítem sin cantidad; la **unidad** se adapta a lo que compra (papel → RESMA, tóner → CAJA); el nombre del producto toma el título.
- **Historial del solicitante:** ubicaciones, usos, usuarios y proveedores que usó en solicitudes anteriores.
- **Preguntas condicionales y de temas:** todas las de texto, número o fecha tienen sugerencias (alcance armado con título y ubicación, entregables, horario, superficie, norma, responsable con su nombre y área, fechas de vencimiento, número de licencias o participantes, etc.).
- **Urgencia:** fecha del hecho (hoy, ayer), detalle, quién lo reportó, fecha límite y a quién afecta.
- **Presupuesto y fechas:** fechas rápidas desde la fecha mínima, meses frecuentes, respaldo del monto y partida.
- **Límites:** no se sugieren precios ni montos, ni proveedores que el solicitante no haya mencionado o usado, ni especificaciones técnicas ni aprobaciones.

### «No lo sé» solo donde tiene sentido (14/12/2026)

- Los datos esenciales (título, problema, cantidad, alcance, urgencia, fecha, categoría) no admiten «No lo sé». Si el solicitante escribe «no sé», «ni idea», «desconozco», «por confirmar», etc., el aviso le pide una respuesta real y lo dirige a las sugerencias de un clic.
- «No lo sé todavía» se mantiene en características, ubicación, criterios de aceptación y vencimiento del contrato (`CAMPOS_CON_NO_SE` en `calidad.ts`), y en el presupuesto («No conozco el valor», «Todavía no se ha evaluado»).
- Las alertas de la etapa y del envío explican, según los datos que faltan, dónde se puede usar «No lo sé todavía» y dónde no.

### Ayuda técnica según el contexto de la compra (14/12/2026, sin IA)

Base de conocimiento de Compras en `src/lib/asistente/conocimiento.ts`, ligada a los temas que el asistente reconoce en lo que escribe el solicitante (`TEMAS` en `catalogo.ts`). Temas cubiertos: equipos de cómputo, mantenimiento, impresión y consumibles, mobiliario, software y licencias, limpieza, seguridad y protección, capacitación, obra o adecuación, vehículos y transporte, y los nuevos útiles y suministros de oficina, eventos y alimentación, y consultoría y estudios.

Para cada tema:
- **Opciones técnicas típicas** (ej.: memoria RAM 8 / 16 / 32 GB; frecuencia diaria / semanal; modalidad presencial / virtual). Cada clic escribe «Atributo: opción» en las características; otro valor del mismo atributo lo reemplaza y un segundo clic lo quita. El texto sigue siendo editable.
- **Unidades de compra**, **actividades típicas del alcance** (servicios), **criterios de aceptación** y **documentos que conviene adjuntar** (se muestran en la etapa 6).
- Son menús genéricos: sin marcas, modelos, precios ni proveedores. El solicitante elige y confirma todo.

**Cómo lo amplía Compras:** agregar o editar una entrada de `CONOCIMIENTO` con el `id` del tema (o crear el tema en `TEMAS` con su patrón de palabras). Las pruebas `conocimiento.test.ts` verifican que cada tema tenga su ficha, que no haya opciones vacías ni repetidas, que no haya precios, que una opción no active otro tema por error y que las características armadas pasen la revisión de claridad.

### Necesidad clara como especialista de Compras (14/12/2026, sin IA)

- **Motivo de la compra:** en «¿Qué problema o necesidad buscas resolver?» el solicitante elige por qué lo necesita (reemplazo, crecimiento, norma, consumo, continuidad de un servicio, mejora o proyecto), qué está pasando (varias opciones) y qué pasa si no se compra. Con eso se arma el texto del problema, que sigue siendo editable (`src/lib/asistente/especialista.ts`).
- **Requisitos mínimos:** al final de la etapa 2 y en el resumen se muestra la necesidad ordenada como lo haría un comprador: qué se requiere y cuánto, por qué, para qué y quién lo usará, requisitos técnicos mínimos, alcance (servicios), entrega, cómo se recibirá conforme y documentos de respaldo. Lo que falta aparece como «Pendiente de confirmar», junto con lo que un especialista también definiría, por ejemplo los atributos técnicos del tema que aún no se eligieron o la garantía. No se inventan valores.
- **Cantidad en todos los caminos:**
  - Producto, cotización de precios y «otro»: lista de ítems con cantidad obligatoria y precio por ítem en el presupuesto. Un borrador anterior con un monto global lo conserva.
  - Servicio y renovación: «¿Qué cantidad o volumen se necesita?» es obligatorio (número y medida: equipos, personas, m², visitas…, sugerida según el tema). En un proyecto es opcional.
  - En todos los casos la cantidad va a la descripción, a la línea de la solicitud y al informe por correo.
- Sin cambios de base de datos: el volumen y el motivo se guardan en las respuestas del asistente.

### Correcciones del documento «Oportunidades de mejora herramienta digital» (14/12/2026)

1. **Textos armados con la guía pero sin sentido.** «Actualmente nuevos equipos. Esto provoca ninguno. Lo necesitamos para para el area.» salía como «Clara» porque tenía las palabras de la guía. Ahora cada oración se revisa sin sus conectores («Actualmente», «Esto provoca», «Lo necesitamos para»…): si a una oración no le queda contenido, o lo que queda es «ninguno», «nada», «no sé»…, el texto se marca como respuesta evasiva y no deja avanzar. Las palabras repetidas («para para») se señalan y el botón «Ordenar redacción» las corrige (`src/lib/asistente/calidad.ts`).
2. **Correo obligatorio en compras urgentes.** En una compra urgente «¿A quién debemos informar?» deja de ser opcional: sin al menos un correo no se avanza de la etapa 3, el servidor no envía si ningún correo es corporativo (usuario activo de la plataforma o dominio de `CORREO_DOMINIOS_PERMITIDOS`) y la base de datos rechaza el envío sin correos. El resumen se envía automáticamente al confirmar; si el SMTP aún no está configurado queda registrado como pendiente de configuración.
3. **¿Cómo saber que el adjunto es una aprobación?** El sistema no puede saberlo solo, así que se hace en dos pasos:
   - Nuevo tipo de documento «Aprobación de la gerencia». Si el solicitante responde que ya tiene la aprobación de la Gerencia General o Financiera, debe adjuntarla con ese tipo; con un «Otro documento» no avanza ni se envía.
   - La Jefatura de Compras abre el documento y marca «Verifiqué la aprobación de la gerencia» (con una casilla de confirmación) en la ficha de la solicitud. Queda registrado quién y cuándo, en el historial y la auditoría. Hasta entonces no se puede asignar comprador: lo impide la base de datos, la ficha muestra el aviso y «Gestión de compras» marca la solicitud con «Verificar aprobación de la gerencia». Si el documento no es válido, la Jefatura no lo verifica y anula la solicitud indicando el motivo.
   - Si el solicitante respondió «La estoy gestionando», basta un documento de respaldo y la solicitud sigue el flujo normal de aprobaciones.
- **Base de datos:** migración `20261214000013_urgente_aprobacion_correo.sql` (aditiva): amplía los tipos de documento, agrega `aprobacion_gerencia_requiere_verificar`, `aprobacion_gerencia_verificada_por` y `aprobacion_gerencia_verificada_en` a `solicitudes` (sin permiso de escritura para los usuarios), la función `solicitud_verificar_aprobacion` (solo Jefatura) y dos disparadores (envío urgente y paso a gestión). Las solicitudes ya enviadas no cambian: la exigencia solo se marca en los envíos nuevos.

### Sugerencias que se actualizan y ayuda experta para más tipos de compra (14/12/2026, sin IA)

- **Error corregido:** al cambiar el título (por ejemplo, de «Propuestas de capacitación» a sillas) o las opciones del motivo, el texto del problema se quedaba con los datos anteriores. Ahora todo cambio pasa por `reconciliar` (`src/lib/asistente/derivados.ts`): el problema, la justificación y el impacto de la urgencia se vuelven a armar mientras sean los que armó el asistente. Si el solicitante los escribió a mano no se tocan: aparece «¿Lo actualizo?» con la propuesta y los botones «Actualizar el texto» y «Mantener el mío».
- **Restos de otro tema:** si las características o los criterios de aceptación tienen opciones elegidas para otro tipo de compra (por ejemplo «Modalidad: Presencial» de una capacitación), se avisa y se quitan con un clic.
- **Ejemplo y situaciones según el tipo de compra:** el ejemplo de buena descripción y las opciones de «¿Qué está pasando?» corresponden al tema detectado. Las situaciones que ya no aplican no se arrastran al texto.
- **14 tipos de compra nuevos** con preguntas, opciones técnicas, unidades, alcance, criterios de aceptación, documentos, ejemplo y autollenado: climatización, telefonía móvil, redes e internet, uniformes, cafetería y agua, viajes, mensajería y mudanzas, publicidad e imprenta, herramientas, iluminación y energía, seguros, salud ocupacional, control de plagas y equipos audiovisuales (27 en total).
- **Recomendaciones de especialista** basadas en guías de especificación de compras: nivel de servicio medible (horario, frecuencia y tiempo de respuesta), duración del servicio, aceptar equivalentes cuando se menciona una marca y retiro de lo anterior y limpieza al instalar.
- **Reconocimiento más preciso:** «cobranzas» ya no activa «obra», «recursos» no activa «curso», «distinta» no activa «tinta» y «convencional» no activa «eventos».
- Fuentes consultadas para el contenido: guía de redacción de especificaciones del gobierno de Victoria (Australia), manual de fichas técnicas del SERCOP (Ecuador) y el manual de gestión de categorías indirectas de Umbrex. Son menús genéricos: sin marcas, precios ni proveedores.
- Sin cambios de base de datos.

### Registro abierto para solicitantes (14/12/2026, etapa de pruebas)

- **Crear cuenta** (`/registro`, enlace en la pantalla de ingreso): nombre, correo y contraseña segura. Entra directo a «Nueva solicitud», sin código de verificación.
- **Rol automático:** la base de datos asigna solo el rol Solicitante a quien se registra solo. No puede elegir su área ni su cargo. Aprobador, Analista de Compras, Jefatura, Auditor y Administración los sigue asignando el administrador, con verificación en dos pasos obligatoria. Los usuarios invitados o creados desde el panel no reciben rol automático.
- **Antes de producción (pendiente):** restringir el registro a los correos de la empresa. Basta un dominio en `registro_dominios`, desde el SQL Editor de Supabase:
  `insert into public.registro_dominios (dominio) values ('miempresa.com');`
  Con la tabla vacía se acepta cualquier correo, que es lo que rige en la etapa de pruebas. La regla se valida en la base de datos, así que también aplica si alguien llama a la API de Auth directamente. Conviene además volver a activar «Confirm email» cuando el SMTP corporativo esté configurado.
- **Supabase (panel):** Authentication → Sign In / Providers → activar «Allow new users to sign up». Para que entren sin confirmar el correo durante las pruebas, desactivar «Confirm email». Si se deja activo, se envía un enlace de confirmación que lleva directo a «Nueva solicitud».
- **Base de datos:** migración `20261214000014_autorregistro_solicitantes.sql` (aditiva). Agrega la tabla `registro_dominios` (solo administradores, con auditoría), la validación previa a crear el usuario, el rol automático en `app.crear_perfil_desde_auth` y la función `registro_permitido`.

### App en el teléfono y nombre «Analista de Compras» (14/12/2026)

- **App instalable (PWA):** la plataforma se puede instalar en el teléfono como una app, sin tiendas ni costos. Tiene manifiesto (`src/app/manifest.ts`), íconos, color de la barra, accesos directos a «Nueva solicitud» y «Mis solicitudes», y una página sin conexión (`public/offline.html`). El service worker (`public/sw.js`) solo guarda esa página y el ícono: nunca guarda páginas privadas ni datos de solicitudes.
- **Cómo instalarla:** en Android (Chrome), botón «📲 Instalar la app en el teléfono» en la pantalla de ingreso o en el menú, o en el menú de Chrome → «Instalar app». En iPhone (Safari), Compartir → «Agregar a inicio»; la app muestra esas instrucciones.
- **Diseño móvil:** encabezado fijo, menú en botones con contadores y márgenes para el área segura del teléfono.
- **Nombre del rol:** «Comprador» se muestra ahora como «Analista de Compras» en toda la plataforma. El código interno del rol (`COMPRADOR`) no cambia, así que los usuarios, permisos y datos existentes siguen igual. Migración `20261214000015_rol_analista_compras.sql` (solo actualiza el nombre y la descripción del rol).

### El Analista de Compras revisa y aprueba (14/12/2026)

- **Nuevo flujo:** al enviarse, la solicitud ya no pasa por el Aprobador. Va al Analista de Compras por defecto de su categoría (Categorías de compra → «Analista por defecto»). Si la categoría no tiene uno, la Jefatura lo asigna desde «Gestión de compras» → «Por revisar sin analista».
- **Decisión del analista** (bandeja «Por revisar y aprobar»):
  - **Aprobar y pasar a gestión:** la solicitud queda en gestión de compra con ese analista y ya puede cotizar.
  - **Devolver con preguntas:** vuelve a borrador del solicitante con las preguntas. Al reenviarla regresa al mismo analista.
  - **Rechazar**, con el motivo.
- **Compra urgente:** la Jefatura sigue verificando la aprobación de la gerencia. Si el analista aprueba antes, la solicitud queda «Aprobada» y pasa sola a gestión cuando la Jefatura verifica.
- **Ayuda de Compras para el analista** (`src/lib/asistente/analista.ts`, sin IA) en la ficha de la solicitud:
  - lista de verificación de los requisitos mínimos (qué, cuánto, por qué, quién, requisitos técnicos, alcance, entrega, aceptación) y de los datos de la compra (categoría, fecha alcanzable, valor, presupuesto, respaldos, aprobación de la gerencia);
  - lo que falta, está pendiente de confirmar, es contradictorio o está redactado de forma poco clara, con los mismos criterios que vio el solicitante. Si las especificaciones son muy generales (por ejemplo, faltan memoria, procesador y almacenamiento de unas laptops), lo marca como esencial;
  - próximos pasos: licitación (desde USD 50.000) o referencias de precio para determinarla, estudio de mercado, cotizaciones comparables (buena práctica: al menos 3), posible fraccionamiento, marca sin equivalentes, renovación de contrato, presupuesto por confirmar y lo que el solicitante pidió a Compras;
  - preguntas para el solicitante que el analista marca y agrega al comentario para devolverla.
  Es orientativa: no inventa especificaciones, proveedores ni precios, y la decisión es del analista.
- **Compatibilidad:** no se borra nada. Las solicitudes que ya estaban en aprobación terminan con los aprobadores. El rol Aprobador, las reglas y el historial se conservan. El administrador puede volver al flujo anterior en «Reglas de aprobación» → «Quién aprueba las solicitudes», o con `update public.configuracion_flujo set aprobacion_por_analista = false;`.
- **Base de datos:** migración `20261214000016_aprobacion_por_analista.sql`. Agrega la tabla `configuracion_flujo` (una fila, solo el administrador la cambia, con auditoría) y el tipo de nivel `ANALISTA_COMPRAS`. Actualiza `solicitud_enviar`, `solicitud_decidir`, `solicitud_asignar` y `solicitud_verificar_aprobacion`, y agrega `solicitudes_sin_analista`.

### Sugerencias según la palabra que se escribe (29/12/2026, sin IA)

- Mientras el solicitante escribe qué necesita, el asistente reconoce la palabra, también por su inicio, sin tildes, mayúsculas ni plural («MES», «mesas», «toner»). En lugar de los ejemplos genéricos, ofrece opciones más precisas, por ejemplo «Mesas de reunión», «Mesas de trabajo» o «Mesas plegables».
- El catálogo `src/lib/asistente/productos.ts` tiene 40 productos y servicios frecuentes de compras indirectas, con nombres genéricos, sin marcas, proveedores ni precios. Cada uno pertenece a un tema: al elegir una opción, las preguntas siguientes (tipo, material, medidas, criterios de aceptación y adjuntos) se adaptan a ese tema.
- Se ampliaron los temas: mobiliario reconoce mesas, sofás, lockers y pizarras (no «mesa de ayuda»), y cómputo reconoce monitores. «Computadoras de escritorio» ya no se confunde con mobiliario.
- Para agregar productos, se suma una entrada en `PRODUCTOS`. Una prueba exige que cada opción se reconozca con su tema y no traiga preguntas de otro.

### Todos los bienes y servicios indirectos (29/12/2026, sin IA)

- El catálogo de palabras se amplió a 69 familias, 257 opciones y 364 palabras clave, ordenadas como los segmentos de la clasificación estándar UNSPSC para compras indirectas: cómputo y tecnología, material de oficina, limpieza, embalaje, insumos industriales y químicos, maquinaria, herramientas y ferretería, electrodomésticos, alimentación, seguridad, salud, vehículos y fletes, inmuebles, obra y adecuaciones, jardinería, residuos, servicios legales, selección de personal, marketing, artículos promocionales, gestión documental y calibración o certificación.
- Hay 13 tipos de compra nuevos, cada uno con su pregunta y su ficha técnica (atributos, unidades, criterios de aceptación y adjuntos): embalaje, insumos químicos, alimentación del personal, servicios legales, selección de personal, marketing digital, jardinería, arriendo de inmuebles, maquinaria, electrodomésticos, gestión documental, gestión de residuos y calibración o certificación. Son 40 tipos en total.
- Una palabra que no está en el catálogo («bebederos») recibe «Ideas con «bebederos»»: frases armadas solo con lo que escribió, según el tipo de necesidad («Compra de…», «Servicio de…», «Implementación de…»). No agrega marcas, medidas, precios ni proveedores.
- Se corrigieron confusiones: «preparación» ya no activa mantenimiento, «inmuebles» ya no activa mobiliario, «hoja de seguridad» ya no activa seguridad y «toallas de papel» va a limpieza.
- Una prueba exige que cada tipo de compra tenga al menos una familia en el catálogo de palabras.

## 7. Pruebas

- Base de datos (pgTAP): 370 de 370 (32 nuevas de la aprobación por el analista).
- Motor, calidad de textos, bloqueo por etapa, correo y textos derivados (Vitest): 165 de 165 (`npm test`).
- Navegador (Playwright, local): 40 de 40 verificaciones de los 13 escenarios + 9 de 9 de permisos por API + 23 de 23 de calidad de textos y bloqueo por etapa + 16 de 16 de tipo automático, urgencia y correo + 16 de 16 de frases rápidas, cantidad, autocompletado y «No lo sé» en datos esenciales + 9 de 9 de ayuda técnica por tema + 12 de 12 de motivo, requisitos mínimos y cantidad en todos los caminos + 15 de 15 de las correcciones del documento de mejoras (texto sin sentido, correo obligatorio, aprobación clasificada y verificada por la Jefatura) + 14 de 14 de sugerencias que se actualizan y nuevos tipos de compra + 5 de 5 de registro abierto + 7 de 7 de app instalable y diseño móvil + 17 de 17 de revisión y aprobación por el Analista de Compras + 9 de 9 de sugerencias según la palabra escrita (familias nuevas y palabras fuera del catálogo).
- `npm run lint` y `npm run build` sin errores.

## 8. Pendientes

- Multimoneda con tipo de cambio oficial (hoy solo USD).
- Antivirus del lado del servidor para adjuntos (hoy: tipo, extensión, tamaño y firma de contenido).
- Repositorio documental corporativo definitivo, si se decide distinto de Supabase Storage.
- Integración con un modelo de IA autorizado (opcional), detrás de la misma confirmación del solicitante.
- Configurar el umbral de licitación desde pantalla (hoy está en `app.umbral_licitacion()`).
- Validar el alcance de la regla de fraccionamiento (90 días, misma área y categoría) con la Jefatura.
- Calidad de textos: el diccionario de respuestas evasivas y los elementos clave se ajustan en `src/lib/asistente/calidad.ts`; convendría revisarlos con Compras tras las primeras semanas de uso.
- Registro abierto: antes de producción, agregar el dominio de la empresa en `registro_dominios` y reactivar «Confirm email».
- Correo corporativo: TI debe configurar el SMTP corporativo y `CORREO_DOMINIOS_PERMITIDOS` en producción; hasta entonces los informes quedan como pendientes de configuración.
- Frases rápidas: conviene revisar con Compras la lista de `MULETILLAS` en `src/lib/asistente/catalogo.ts`.
- Empresa del grupo: la plataforma aún no maneja varias empresas; el resumen muestra "Grupo Consenso".
