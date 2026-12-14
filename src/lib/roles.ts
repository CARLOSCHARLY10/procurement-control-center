export const ROLES = ["ADMIN", "JEFATURA", "COMPRADOR", "SOLICITANTE", "APROBADOR", "AUDITOR"] as const;
export type Rol = (typeof ROLES)[number];

export const NOMBRE_ROL: Record<Rol, string> = {
  ADMIN: "Administrador",
  JEFATURA: "Jefatura de Compras",
  COMPRADOR: "Analista de Compras",
  SOLICITANTE: "Solicitante",
  APROBADOR: "Aprobador",
  AUDITOR: "Auditor",
};

/** Roles que deben usar doble factor (MFA) obligatoriamente. */
export const ROLES_CON_MFA: Rol[] = ["ADMIN", "JEFATURA", "APROBADOR", "COMPRADOR"];

export function esRol(valor: unknown): valor is Rol {
  return typeof valor === "string" && (ROLES as readonly string[]).includes(valor);
}

/** Opciones de menú visibles por rol (la seguridad real está en servidor y base de datos). */
export type ItemMenu = { href: string; etiqueta: string; roles: Rol[] | "todos" };

export const MENU: ItemMenu[] = [
  { href: "/", etiqueta: "Inicio", roles: "todos" },
  { href: "/solicitudes", etiqueta: "Solicitudes", roles: ["SOLICITANTE", "JEFATURA", "APROBADOR", "AUDITOR", "COMPRADOR"] },
  { href: "/aprobaciones", etiqueta: "Por revisar y aprobar", roles: ["COMPRADOR", "APROBADOR", "JEFATURA"] },
  { href: "/compras", etiqueta: "Gestión de compras", roles: ["JEFATURA", "COMPRADOR", "AUDITOR"] },
  { href: "/ordenes", etiqueta: "Órdenes de compra", roles: ["JEFATURA", "COMPRADOR", "AUDITOR", "SOLICITANTE", "APROBADOR"] },
  { href: "/recepciones", etiqueta: "Recepciones", roles: ["SOLICITANTE", "APROBADOR"] },
  { href: "/seguimiento", etiqueta: "Seguimiento de entregas", roles: ["JEFATURA", "COMPRADOR", "AUDITOR"] },
  { href: "/ahorros", etiqueta: "Ahorros", roles: ["JEFATURA", "COMPRADOR", "AUDITOR"] },
  { href: "/proveedores", etiqueta: "Proveedores", roles: ["JEFATURA", "COMPRADOR", "AUDITOR"] },
  { href: "/indicadores", etiqueta: "Indicadores y reportes", roles: ["JEFATURA", "COMPRADOR", "AUDITOR"] },
  { href: "/notificaciones", etiqueta: "Notificaciones", roles: "todos" },
  { href: "/admin/usuarios", etiqueta: "Usuarios y roles", roles: ["ADMIN", "JEFATURA", "AUDITOR"] },
  { href: "/admin/areas", etiqueta: "Áreas", roles: "todos" },
  { href: "/admin/centros-costo", etiqueta: "Centros de costo", roles: "todos" },
  { href: "/admin/categorias", etiqueta: "Categorías de compra", roles: "todos" },
  { href: "/compras/prioridades", etiqueta: "Tipos y tiempos de compra", roles: "todos" },
  { href: "/compras/criterios", etiqueta: "Criterios de evaluación", roles: ["JEFATURA", "COMPRADOR", "AUDITOR"] },
  { href: "/admin/reglas-aprobacion", etiqueta: "Reglas de aprobación", roles: ["ADMIN", "JEFATURA", "AUDITOR"] },
  { href: "/auditoria", etiqueta: "Auditoría", roles: ["ADMIN", "JEFATURA", "AUDITOR"] },
  { href: "/cuenta/seguridad", etiqueta: "Mi seguridad", roles: "todos" },
];

export function menuPara(roles: Rol[]): ItemMenu[] {
  return MENU.filter((i) => i.roles === "todos" || i.roles.some((r) => roles.includes(r)));
}
