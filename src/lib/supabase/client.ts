"use client";
import { createBrowserClient } from "@supabase/ssr";

/** Cliente del navegador: solo usa la llave pública; todo acceso a datos pasa por RLS. */
export function crearClienteNavegador() {
  return createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);
}
