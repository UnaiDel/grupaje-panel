import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE_SESION, huella, iguales } from "@/lib/auth";

async function entrar(formData: FormData) {
  "use server";
  const password = process.env.APP_PASSWORD ?? "";
  const escrita = String(formData.get("password") ?? "");
  if (!password || !iguales(await huella(escrita), await huella(password))) {
    redirect("/login?error=1");
  }
  (await cookies()).set(COOKIE_SESION, await huella(password), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  redirect("/");
}

export default async function Login({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="login">
      <form action={entrar} className="tarjeta login-form">
        <h1>Pedidos de grupaje</h1>
        <label htmlFor="password">Contraseña</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required autoFocus />
        {error && <p className="aviso aviso-error" role="alert">Contraseña incorrecta.</p>}
        <button type="submit" className="boton boton-primario">Entrar</button>
      </form>
    </main>
  );
}
