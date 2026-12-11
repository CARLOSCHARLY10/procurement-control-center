const formato = new Intl.DateTimeFormat("es", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: process.env.NEXT_PUBLIC_ZONA_HORARIA || "America/Guayaquil",
});

export function fechaHora(valor: string | null | undefined) {
  return valor ? formato.format(new Date(valor)) : "—";
}
