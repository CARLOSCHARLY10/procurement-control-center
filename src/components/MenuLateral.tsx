"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function MenuLateral({ items }: { items: { href: string; etiqueta: string; contador?: number }[] }) {
  const ruta = usePathname();
  return (
    <nav className="flex-1 space-y-1 px-3 py-4">
      {items.map((i) => {
        const activo = i.href === "/" ? ruta === "/" : ruta.startsWith(i.href);
        return (
          <Link
            key={i.href}
            href={i.href}
            aria-current={activo ? "page" : undefined}
            className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm ${activo ? "bg-blue-50 font-medium text-blue-800" : "text-slate-700 hover:bg-slate-100"}`}
          >
            <span>{i.etiqueta}</span>
            {!!i.contador && <span className="rounded-full bg-red-600 px-2 text-xs font-semibold text-white" aria-label={`${i.contador} pendientes`}>{i.contador}</span>}
          </Link>
        );
      })}
    </nav>
  );
}
