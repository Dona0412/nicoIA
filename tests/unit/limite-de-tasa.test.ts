import { describe, expect, it } from "vitest";
import { AlmacenEnMemoria, crearLimitador } from "@/lib/seguridad/limite-de-tasa";

function reloj(inicio = 0) {
  let t = inicio;
  return { ahora: () => t, avanzar: (ms: number) => (t += ms) };
}

describe("crearLimitador", () => {
  it("permite hasta el máximo y después rechaza", () => {
    const r = reloj();
    const limitar = crearLimitador({ maximo: 3, ventanaMs: 1000, ahora: r.ahora });
    expect([1, 2, 3].map(() => limitar("ip").permitido)).toEqual([true, true, true]);
    const rechazo = limitar("ip");
    expect(rechazo.permitido).toBe(false);
    expect(rechazo.reintentarEnMs).toBeGreaterThan(0);
    expect(rechazo.reintentarEnMs).toBeLessThanOrEqual(1000);
  });

  it("vuelve a permitir cuando pasa la ventana", () => {
    const r = reloj();
    const limitar = crearLimitador({ maximo: 2, ventanaMs: 1000, ahora: r.ahora });
    limitar("ip");
    limitar("ip");
    expect(limitar("ip").permitido).toBe(false);
    r.avanzar(1001);
    expect(limitar("ip").permitido).toBe(true);
  });

  it("el tiempo de espera informado alcanza para volver a entrar", () => {
    const r = reloj();
    const limitar = crearLimitador({ maximo: 2, ventanaMs: 10, ahora: r.ahora });
    limitar("ip");
    r.avanzar(1);
    limitar("ip");
    r.avanzar(1);
    const { reintentarEnMs } = limitar("ip");
    r.avanzar(reintentarEnMs);
    expect(limitar("ip").permitido).toBe(true);
  });

  it("cuenta por separado cada clave", () => {
    const r = reloj();
    const limitar = crearLimitador({ maximo: 1, ventanaMs: 1000, ahora: r.ahora });
    expect(limitar("a").permitido).toBe(true);
    expect(limitar("b").permitido).toBe(true);
    expect(limitar("a").permitido).toBe(false);
  });
});

describe("AlmacenEnMemoria", () => {
  it("no guarda más claves que el máximo", () => {
    const almacen = new AlmacenEnMemoria(3);
    for (const clave of ["a", "b", "c", "d", "e"]) almacen.registrar(clave, 0, 1000);
    // "a" y "b" se descartaron: registrar de nuevo arranca de cero.
    expect(almacen.registrar("a", 1, 1000)).toEqual([1]);
    expect(almacen.registrar("e", 1, 1000)).toEqual([0, 1]);
  });
});
