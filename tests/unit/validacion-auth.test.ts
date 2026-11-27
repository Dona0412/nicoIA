import { describe, expect, it } from "vitest";
import {
  erroresPorCampo,
  esquemaConfirmacion,
  esquemaIngresoMagicLink,
  esquemaRegistro,
} from "@/lib/validacion/auth";

const registroValido = {
  email: "  Mama@Ejemplo.com ",
  contrasena: "Libros2026xx",
  repetirContrasena: "Libros2026xx",
  soyAdulto: "si",
};

describe("esquemaRegistro", () => {
  it("acepta un registro válido y normaliza el email", () => {
    const r = esquemaRegistro.parse(registroValido);
    expect(r.email).toBe("mama@ejemplo.com");
  });

  it.each([
    ["corta", "Ab1"],
    ["sin mayúscula", "libros2026xx"],
    ["sin minúscula", "LIBROS2026XX"],
    ["sin número", "LibrosLibros"],
  ])("rechaza una contraseña %s", (_caso, contrasena) => {
    const r = esquemaRegistro.safeParse({ ...registroValido, contrasena, repetirContrasena: contrasena });
    expect(r.success).toBe(false);
    if (!r.success) expect(erroresPorCampo(r.error).contrasena).toBeDefined();
  });

  it("exige que las contraseñas coincidan", () => {
    const r = esquemaRegistro.safeParse({ ...registroValido, repetirContrasena: "Otra2026xxxx" });
    expect(r.success).toBe(false);
    if (!r.success) expect(erroresPorCampo(r.error).repetirContrasena).toBe("Las contraseñas no coinciden.");
  });

  it("exige confirmar que es una persona adulta", () => {
    const r = esquemaRegistro.safeParse({ ...registroValido, soyAdulto: "" });
    expect(r.success).toBe(false);
    if (!r.success) expect(erroresPorCampo(r.error).soyAdulto).toBeDefined();
  });

  it("muestra los mensajes en castellano con voseo", () => {
    const r = esquemaIngresoMagicLink.safeParse({ email: "no-es-un-email" });
    expect(r.success).toBe(false);
    if (!r.success) expect(erroresPorCampo(r.error).email).toMatch(/Revisá/);
  });
});

describe("esquemaConfirmacion", () => {
  it("acepta un token_hash con tipo válido", () => {
    expect(
      esquemaConfirmacion.safeParse({ token_hash: "pkce_abcdef0123456789", type: "email" }).success,
    ).toBe(true);
  });

  it.each([
    [{ token_hash: "abc", type: "email" }],
    [{ token_hash: "abcdefghijkl<script>", type: "email" }],
    [{ token_hash: "abcdefghijklmn", type: "recovery" }],
    [{ token_hash: null, type: null }],
  ])("rechaza entradas inválidas %#", (entrada) => {
    expect(esquemaConfirmacion.safeParse(entrada).success).toBe(false);
  });
});
