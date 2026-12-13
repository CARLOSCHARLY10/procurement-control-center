import "server-only";
import nodemailer from "nodemailer";

/**
 * Envío de correos de la plataforma por SMTP (Microsoft 365, Google Workspace u otro servidor corporativo).
 * Se configura solo con variables de entorno del servidor; sin SMTP_HOST no se envía nada.
 *
 *   SMTP_HOST, SMTP_PORT (587 por defecto), SMTP_SECURE ("true" para el puerto 465),
 *   SMTP_USER, SMTP_PASS, SMTP_FROM (remitente, por ejemplo "Compras <compras@empresa.com>")
 */
export function correoConfigurado() {
  return !!process.env.SMTP_HOST && !!process.env.SMTP_FROM;
}

export type ResultadoEnvio = { estado: "ENVIADO" } | { estado: "PENDIENTE_CONFIGURACION" } | { estado: "ERROR"; detalle: string };

export async function enviarCorreo(m: { para: string[]; asunto: string; texto: string; html: string }): Promise<ResultadoEnvio> {
  if (!correoConfigurado()) return { estado: "PENDIENTE_CONFIGURACION" };
  const puerto = Number(process.env.SMTP_PORT ?? 587);
  const transporte = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: puerto,
    secure: process.env.SMTP_SECURE === "true",
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS ?? "" } : undefined,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
  try {
    // Cada destinatario recibe el correo sin ver a los demás (copia oculta)
    await transporte.sendMail({ from: process.env.SMTP_FROM, to: process.env.SMTP_FROM, bcc: m.para, subject: m.asunto, text: m.texto, html: m.html });
    return { estado: "ENVIADO" };
  } catch (err) {
    return { estado: "ERROR", detalle: (err instanceof Error ? err.message : "Error de envío").slice(0, 300) };
  }
}
