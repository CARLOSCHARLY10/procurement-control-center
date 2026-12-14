# Procurement Control Center – Grupo Consenso

Plataforma web para gestionar solicitudes de compra, órdenes de compra, aprobaciones, proveedores y trazabilidad.

**Estado:** Fase 1 – Base segura (acceso, usuarios y roles, catálogos, RLS y auditoría).

## Tecnología

| Pieza | Uso |
| --- | --- |
| Next.js 16 + TypeScript | Pantallas y lógica de servidor |
| Tailwind CSS 4 | Diseño |
| Supabase (PostgreSQL, Auth, Storage) | Datos, usuarios, archivos |
| Row Level Security | Permisos por fila en la base de datos |
| Vercel | Publicación |

## Qué incluye la Fase 1

- Inicio de sesión con usuario personal. Los solicitantes pueden **crear su cuenta** en `/registro` (rol Solicitante automático; se puede limitar a los dominios de la empresa en `registro_dominios`); los demás roles los asigna el administrador.
- **App instalable en el teléfono (PWA)**: Android (botón «Instalar la app» o menú de Chrome) e iPhone (Safari → Compartir → «Agregar a inicio»).
- Definición y recuperación de contraseña por correo (mín. 10 caracteres, mayúscula, minúscula y número).
- **Verificación en dos pasos (MFA)** obligatoria para Administrador, Jefatura, Aprobador y Analista de Compras.
- Usuarios y roles: invitar, asignar o revocar roles (con alcance por área y vigencia), desactivar usuarios (bloquea el acceso de inmediato).
- Catálogos: áreas, centros de costo y categorías de compra.
- Auditoría automática e inalterable de todos los cambios y de inicios/cierres de sesión.
- Menú según el perfil y validación de permisos en servidor y base de datos.

### Reglas de seguridad aplicadas en la base de datos

- RLS activado en todas las tablas; el usuario anónimo no tiene acceso a nada.
- Solo el Administrador crea o modifica catálogos, usuarios y roles.
- Nadie puede asignarse o modificarse sus propios roles, ni desactivarse a sí mismo.
- Un Administrador no puede tener roles operativos de compras (separación de funciones).
- Siempre queda al menos un Administrador activo.
- No hay borrados físicos: los registros se desactivan.
- La auditoría no se puede modificar ni borrar, ni siquiera con privilegios de base de datos.
- La llave secreta de Supabase solo existe en el servidor y solo se usa para invitar y bloquear accesos.

## Qué incluye la Fase 2

- **Solicitudes de compra** con líneas (descripción, cantidad, unidad, precio estimado) y monto calculado automáticamente en USD.
- **Código único** `SOL-AAAA-NNNNNN`, asignado por la base de datos al enviar a aprobación (no se repite ni se reutiliza; el año se toma en hora de Ecuador).
- Borradores editables solo por su autor; al enviar, la solicitud queda bloqueada.
- **Aprobación por el Analista de Compras** (flujo activo): al enviarse, la solicitud la revisa el analista de su categoría (o el que asigne la Jefatura) con la ayuda de Compras: lista de verificación de requisitos mínimos, pendientes, próximos pasos y preguntas para el solicitante. El analista la aprueba (pasa directo a gestión de compra), la devuelve con preguntas o la rechaza.
- **Reglas de aprobación configurables** (Administrador, flujo anterior que se puede reactivar en «Reglas de aprobación»): por área, categoría y rango de monto, hasta 5 niveles; el aprobador puede ser el Aprobador del área, la Jefatura o un usuario específico. Sin reglas, aplica un nivel con el Aprobador del área.
- **Bandeja «Por revisar y aprobar»**: aprobar, rechazar o devolver para corregir (motivo obligatorio al rechazar o devolver). Al devolver, la solicitud conserva su código.
- Separación de funciones: nadie aprueba su propia solicitud ni dos niveles de la misma ronda.
- Anulación con motivo (el solicitante mientras no esté aprobada; la Jefatura también aprobadas).
- Historial de estados inalterable y **notificaciones** en la aplicación; al aprobarse, la Jefatura recibe aviso para asignar comprador.
- El solicitante solo ve sus solicitudes; el aprobador ve las de su área enviadas a aprobación; Jefatura y Auditor ven todas.

## Qué incluye la Fase 3

- **Asignación de comprador**: la Jefatura asigna (o reasigna) un comprador a cada solicitud aprobada; se sugiere el comprador por defecto de la categoría. La solicitud pasa a *En gestión de compra*. El comprador no puede ser quien pidió la compra.
- **Proveedores**: registro con RUC (13 dígitos), cédula, pasaporte o proveedor del exterior; activar/desactivar. Lo gestionan Analistas de Compras y Jefatura; el Auditor consulta.
- **Cotizaciones** por solicitud y proveedor (monto, validez, plazo, condiciones de pago), con documento adjunto. Solo las ven el comprador asignado, la Jefatura y el Auditor.
- **Órdenes de compra** con código único `OC-AAAA-NNNNNN` al emitirse, líneas copiadas de la solicitud y cotización de respaldo. Una solicitud puede tener varias OC.
- Si el total de las OC **supera el monto aprobado**, la OC pasa a aprobación de la Jefatura (que no puede ser el comprador ni el solicitante).
- **Adjuntos protegidos** en un almacenamiento privado: solo se suben a rutas reservadas para el usuario con permiso, se descargan con enlaces de 60 segundos, nunca se borran (se retiran) y cada descarga queda en auditoría. Máximo 10 MB; PDF, imagen, Word, Excel o texto.
- El Administrador ya no ve información de compras (separación de funciones).
- Campos `referencia_externa` reservados para una futura integración autorizada con SAP/Ariba (ningún usuario puede escribirlos).

## Qué incluye la Fase 4

- **Recepción por el área**: el solicitante o el Aprobador del área confirma lo recibido de cada OC (total o parcial), con código `REC-AAAA-NNNNNN`, observaciones por línea, marca de *no conforme* y guía de remisión adjunta. El comprador no puede confirmar recepciones (separación de funciones). Nunca se recibe más de lo pendiente.
- **Seguimiento de entregas**: el comprador registra confirmación del proveedor, envío, retrasos (con nueva fecha) y notas; el solicitante recibe aviso. Tablero con órdenes pendientes y atrasadas.
- **Cierre**: la OC se cierra cuando está recibida (o con saldo pendiente indicando el motivo); la solicitud se cierra cuando todas sus OC están cerradas o anuladas.
- Una OC con recepciones ya no se puede anular. Recepciones y seguimiento son inalterables.

## Qué incluye la Fase 5

- **Tablero de indicadores** (Jefatura, Auditor y Analista de Compras) con filtro de periodo: situación actual (por asignar, en gestión, pendientes y atrasadas), monto aprobado vs. comprometido en OC, entregas a tiempo, recepciones no conformes, tiempos promedio de cada etapa y gráficos por mes, área, categoría, proveedor y analista.
- Los indicadores se calculan **con los permisos de quien consulta**: Jefatura y Auditor ven toda la empresa; el comprador, solo lo suyo; el Administrador, nada de compras.
- **Reportes en Excel (.xlsx) con formato**: el *Reporte completo de compras* trae una hoja Resumen (indicadores, barras por área, categoría, centro de costo, solicitante, proveedor y comprador) y hojas de solicitudes, órdenes de compra, líneas de OC, recepciones y proveedores, cada una como tabla con filtros, totales, encabezados fijos y colores por estado. Las hojas incluyen solicitante, centro de costo y categoría de compra. Cada descarga queda en auditoría y solo muestra lo que el usuario tiene permitido ver.


## Qué incluye la Fase 6

- **Cuadro comparativo** por solicitud (Gestión de compras → solicitud → *Cuadro comparativo*): ofertas lado a lado con monto, diferencia vs. mejor precio, oferta inicial y descuento, plazo, garantía, pago, especificaciones y exclusiones; el mejor valor de cada fila en verde. Se descarga en Excel.
- **Matriz de evaluación** con criterios y pesos configurables (la Jefatura mantiene el catálogo en *Criterios de evaluación*; el comprador ajusta los pesos de cada solicitud, que deben sumar 100). Precio y plazo se puntúan solos; los demás de 0 a 10.
- **Validación técnica del área**: el solicitante o el Aprobador del área marca cada oferta como *Cumple* / *No cumple* viendo especificaciones, **sin ver precios**. Las que no cumplen quedan fuera del ranking.
- **Adjudicación** por el comprador asignado, solo de ofertas que *Cumplen*, con justificación obligatoria (queda registrado el puesto que tenía en el ranking). La nueva OC parte de la oferta adjudicada.
- **Ahorros** por OC emitida: negociado (oferta inicial − precio final), frente al presupuesto, frente al precio histórico y **realizado** (según lo recibido), con evidencia adjunta. Sin doble conteo: una ficha por OC y la suma de presupuestos no puede pasar lo aprobado. La Jefatura valida o rechaza (nunca quien lo registró). Página *Ahorros* con indicadores y hoja de Ahorros en el reporte Excel.


## Ficha técnica, prioridades y tiempos de compra

- **Ficha técnica guiada** en la solicitud: necesidad, especificaciones, alcance, marca de referencia (y si acepta equivalentes), criterios de aceptación, garantía, normas, instalación/capacitación, lugar de entrega y contacto técnico. Necesidad, especificaciones, criterios de aceptación y lugar de entrega son obligatorios para enviar. Cada categoría puede tener su propia guía.
- **Un solo selector de tipo de compra** (*Tipos y tiempos de compra*): Recurrente, No recurrente o Urgente. Urgente exige elegir el criterio, justificar con hechos, explicar el impacto de no comprar y adjuntar un documento de respaldo. Reemplaza el correo de justificación de urgencia.
- **Tiempos de compra** en días hábiles según el tipo de compra: Urgente 2 (manda sobre todo), Recurrente 7 y No recurrente 15, configurables por la Jefatura. La categoría sugiere el tipo y puede imponer un plazo propio mayor (p. ej. importaciones). Las antiguas prioridades Alta, Media y Baja se eliminaron. El formulario muestra la fecha más temprana posible y la base de datos rechaza fechas anteriores.

## Asistente guiado del solicitante

- **Nueva solicitud** abre un asistente de 7 etapas (¿qué necesitas?, tu necesidad, tipo y plazo, presupuesto, apoyo de Compras, adjuntos y resumen) con preguntas que cambian según la necesidad y lo que escribe el solicitante. El formulario completo sigue disponible.
- Recomendaciones sin IA: tipo de compra (Recurrente, No recurrente o **Proyecto / inversión**), estudio de mercado, apoyo de Compras, datos faltantes y contradicciones. Nada se inventa: lo que falta queda *Pendiente de confirmar*.
- Presupuesto separado en planificación anual, estimación y disponibilidad; la falta de valor o de presupuesto no impide registrar. La autorización es el flujo de aprobación.
- **Licitación** calculada por la base de datos: valor total ≥ USD 50.000; valor desconocido queda por determinar; alerta de posible fraccionamiento.
- Varios adjuntos por solicitud (arrastrar, cámara del móvil, descripción y tipo por archivo), validados en navegador, servidor (incluido el contenido) y base de datos.
- Borradores guardados en cada etapa y recuperables. Detalle técnico en [docs/asistente-solicitante.md](docs/asistente-solicitante.md).

## Estructura

```
src/
  app/
    login/, recuperar/, auth/confirmar/, cuenta/   Acceso, contraseña y MFA
    (app)/                                         Área privada (exige sesión)
      admin/usuarios, admin/areas, admin/centros-costo, admin/categorias
      auditoria/
  components/                                      Componentes de interfaz
  lib/                                             Sesión, roles, clientes de Supabase
  proxy.ts                                         Renueva la sesión y protege rutas
supabase/
  migrations/                                      Esquema, reglas RLS y auditoría
  tests/                                           Pruebas automáticas de seguridad (pgTAP)
  templates/                                       Correos de invitación y recuperación
scripts/crear-administrador.mjs                    Alta del primer administrador
```

## Desarrollo local

Requisitos: Node.js 22+, Docker.

```bash
npm install
npx supabase start          # base de datos local con Auth y correo de prueba
cp .env.example .env.local  # complete las llaves que muestra "npx supabase status"
npm run dev                 # http://localhost:3000
```

Primer administrador:

```bash
node --env-file=.env.local scripts/crear-administrador.mjs admin@empresa.com "Nombre Apellido"
```

Los correos locales se ven en http://127.0.0.1:54324 (Mailpit).

## Pruebas

```bash
npm test               # 150 pruebas del motor del asistente, la calidad de los textos, el bloqueo por etapa, el informe por correo y el autocompletado
npx supabase test db   # 370 pruebas de seguridad de la base de datos (RLS, roles, auditoría, solicitudes, aprobaciones, compras, adjuntos, recepción, comparador, ahorros, ficha técnica, prioridades, correos, compras urgentes, autorregistro y aprobación por el analista)
npm run lint
npm run build
```

## Publicación (entorno de Pruebas y Producción)

1. Crear un proyecto en Supabase (plan Pro para Producción) con cuenta corporativa.
2. Aplicar las migraciones: `npx supabase link --project-ref <ref>` y `npx supabase db push`.
3. En Supabase → Authentication:
   - Desactivar "Allow new users to sign up".
   - Activar MFA (TOTP).
   - Site URL = URL de la aplicación; agregar `https://<dominio>/**` a Redirect URLs.
   - Copiar las plantillas de `supabase/templates/` en *Invite user* y *Reset password*.
   - Configurar un SMTP propio (por ejemplo, Resend) para enviar correos.
4. En Vercel, importar el repositorio y definir las variables de `.env.example`.
   `SUPABASE_SECRET_KEY` solo como variable de servidor (nunca con prefijo `NEXT_PUBLIC_`).
5. Crear el primer administrador con el script.

## Integraciones futuras

SAP y Ariba no están conectados. El diseño deja preparada una capa de integración para una conexión futura autorizada.
