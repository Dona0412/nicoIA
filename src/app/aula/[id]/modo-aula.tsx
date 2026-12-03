"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AvatarCirculo } from "@/componentes/avatar";
import { Nico } from "@/componentes/nico";
import { calcularMetricas, estrellas, type Metricas } from "@/lib/lectura/metricas";
import { referencia } from "@/lib/lectura/referencias";
import { SeguidorLectura, type PalabraSeguida } from "@/lib/lectura/seguidor";
import { palabrasDelTexto, type Linea, type PalabraDelTexto } from "@/lib/lectura/texto";
import {
  decir,
  EscuchaNavegador,
  hayVozEnElNavegador,
  type EstadoEscucha,
} from "@/lib/lectura/voz-navegador";
import { guardarLectura, type DatosLectura } from "../acciones";

export interface AlumnoAula {
  id: string;
  apodo: string;
  grado: number;
  avatar: string;
}
export interface ActividadAula {
  asignacionId: string;
  textoId: string;
  titulo: string;
  nivel: number;
  lineas: Linea[];
}

type Pantalla = "grilla" | "hola" | "leer" | "festejo";
type EstadoGuardado = "guardando" | "guardado" | "error";

const FRASES_ANIMO = ["¡Muy bien!", "¡Eso!", "¡Genial!", "¡Vas re bien!", "¡Seguí así!", "¡Bárbaro!"];
const TAMANO_TEXTO: Record<number, string> = {
  1: "text-3xl leading-[2.3] sm:text-5xl sm:leading-[2.2]",
  2: "text-2xl leading-[2.2] sm:text-4xl",
  3: "text-xl leading-[2.1] sm:text-3xl",
};

function detectarDispositivo(): DatosLectura["dispositivo"] {
  const ua = navigator.userAgent;
  if (/iPad|Tablet/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "tablet";
  if (/Android/i.test(ua)) return /Mobile/i.test(ua) ? "celular" : "tablet";
  if (/iPhone|Mobi/i.test(ua)) return "celular";
  return "computadora";
}

const copiar = (s: SeguidorLectura) => s.palabras.map((p) => ({ ...p }));

export function ModoAula({
  aula,
  alumnos,
  actividades,
  leidas,
}: {
  aula: { id: string; nombre: string; grado: number };
  alumnos: AlumnoAula[];
  actividades: ActividadAula[];
  leidas: Record<string, string[]>;
}) {
  const router = useRouter();
  const [pantalla, setPantalla] = useState<Pantalla>("grilla");
  const [alumno, setAlumno] = useState<AlumnoAula | null>(null);
  const [actividad, setActividad] = useState<ActividadAula | null>(null);
  const [hechas, setHechas] = useState(leidas);

  // Lectura en curso
  const [texto, setTexto] = useState<PalabraDelTexto[]>([]);
  const [palabras, setPalabras] = useState<PalabraSeguida[]>([]);
  const [indice, setIndice] = useState(0);
  const [burbuja, setBurbuja] = useState("");
  const [hablando, setHablando] = useState(false);
  const [escucha, setEscucha] = useState<EstadoEscucha>("detenido");
  const [empezo, setEmpezo] = useState(false);
  const [vozDisponible, setVozDisponible] = useState(false);
  const seguidor = useRef<SeguidorLectura | null>(null);
  const escuchador = useRef<EscuchaNavegador | null>(null);
  const silenciado = useRef(false);
  const turnoDeNico = useRef(0);
  const inicio = useRef(0);
  const usoVoz = useRef(false);
  const ultimaPista = useRef(0);
  const ultimoAnimo = useRef(0);

  // Resultado
  const [metricas, setMetricas] = useState<Metricas | null>(null);
  const [guardado, setGuardado] = useState<EstadoGuardado>("guardando");
  const pendiente = useRef<DatosLectura | null>(null);

  useEffect(() => {
    // Se detecta en el cliente: en el servidor no hay window.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setVozDisponible(hayVozEnElNavegador());
  }, []);

  const hablar = useCallback(async (frase: string) => {
    // Cada frase tiene su número: si Nico empieza otra antes de que venza el
    // margen de la anterior, ese margen no debe reabrir el micrófono.
    const turno = ++turnoDeNico.current;
    silenciado.current = true;
    setHablando(true);
    await decir(frase);
    if (turno !== turnoDeNico.current) return;
    setHablando(false);
    // Un margen para que el micrófono no tome el final de la voz de Nico.
    setTimeout(() => {
      if (turno === turnoDeNico.current) silenciado.current = false;
    }, 400);
  }, []);

  const refrescar = useCallback(() => {
    const s = seguidor.current;
    if (!s) return;
    setPalabras(copiar(s));
    setIndice(s.indiceActual);
  }, []);

  // ------------------------------------------------------------ fin de la lectura

  const enviar = useCallback(async (datos: DatosLectura) => {
    setGuardado("guardando");
    const r = await guardarLectura(datos).catch(() => ({ ok: false }));
    setGuardado(r.ok ? "guardado" : "error");
    if (r.ok && datos.asignacionId) {
      setHechas((h) => ({ ...h, [datos.alumnoId]: [...(h[datos.alumnoId] ?? []), datos.asignacionId!] }));
    }
  }, []);

  const terminar = useCallback(() => {
    const s = seguidor.current;
    escuchador.current?.detener();
    if (!s || !alumno || !actividad) return;
    const resultado = s.resultado();
    if (resultado.length === 0 || !inicio.current) {
      setPantalla("hola");
      return;
    }
    const fin = Date.now();
    const segundos = Math.max(1, (fin - inicio.current) / 1000);
    const m = calcularMetricas(resultado, segundos);
    setMetricas(m);
    const datos: DatosLectura = {
      alumnoId: alumno.id,
      textoId: actividad.textoId,
      asignacionId: actividad.asignacionId,
      inicio: new Date(inicio.current).toISOString(),
      fin: new Date(fin).toISOString(),
      segundos,
      proveedor: usoVoz.current ? "voz_navegador" : "toque",
      dispositivo: detectarDispositivo(),
      palabras: resultado.map((p) => ({
        posicion: p.posicion,
        esperada: p.esperada,
        oida: p.oida,
        estado: p.estado,
        intentos: p.intentos,
        pista: p.pista,
        ms: p.ms,
      })),
    };
    pendiente.current = datos;
    setPantalla("festejo");
    void enviar(datos);
    const n = estrellas(m);
    const frase =
      n === 3
        ? `¡Bravo, ${alumno.apodo}! ¡Leíste todo casi sin ayuda!`
        : n === 2
          ? `¡Muy bien, ${alumno.apodo}! Algunas palabras costaron, pero las sacaste.`
          : `¡Llegaste al final, ${alumno.apodo}! Cada vez te va a salir más fácil.`;
    void hablar(frase);
  }, [actividad, alumno, enviar, hablar]);

  const despuesDeAvanzar = useCallback(() => {
    const s = seguidor.current;
    if (!s) return;
    refrescar();
    ultimaPista.current = 0;
    if (s.terminado) {
      setTimeout(terminar, 500);
    } else if (s.indiceActual - ultimoAnimo.current >= 8) {
      ultimoAnimo.current = s.indiceActual;
      setBurbuja(FRASES_ANIMO[s.indiceActual % FRASES_ANIMO.length]!);
    }
  }, [refrescar, terminar]);

  const marcarComienzo = useCallback(() => {
    if (inicio.current) return;
    inicio.current = Date.now();
    seguidor.current?.marcarInicio(inicio.current);
    setEmpezo(true);
  }, []);

  // ------------------------------------------------------------ pistas

  const darPista = useCallback(() => {
    const s = seguidor.current;
    if (!s || s.terminado) return;
    const paso = s.pedirPista();
    const p = s.palabraActual!;
    const silabas = texto[s.indiceActual]?.silabas ?? [p.esperada];
    ultimaPista.current = Date.now();
    refrescar();
    let frase: string;
    if (paso === 1) {
      frase = silabas.length > 1 ? `Empieza con… ${silabas[0]!.toLowerCase()}` : `Probá despacito.`;
      setBurbuja(silabas.length > 1 ? `Empieza con “${silabas[0]!.toLowerCase()}”…` : "Probá despacito.");
    } else if (paso === 2) {
      frase = silabas.map((x) => x.toLowerCase()).join("… ");
      setBurbuja(`Por partes: ${silabas.map((x) => x.toLowerCase()).join(" · ")}`);
    } else {
      frase = `Dice ${p.esperada}. ¡Ahora vos!`;
      setBurbuja(`Dice “${p.esperada}”. ¡Ahora vos!`);
    }
    void hablar(frase);
  }, [hablar, refrescar, texto]);

  // Si el chico se traba (no avanza por un rato), Nico ayuda solo, en 3 pasos.
  useEffect(() => {
    if (pantalla !== "leer" || !empezo || !alumno) return;
    const ref = referencia(alumno.grado);
    const reloj = setInterval(() => {
      const s = seguidor.current;
      if (!s || s.terminado || silenciado.current) return;
      const pista = s.palabraActual?.pista ?? 0;
      if (pista >= 3) return;
      const desde = Math.max(Date.now() - s.msDesdeUltimoAvance(), ultimaPista.current);
      const espera = pista === 0 ? ref.esperaPrimeraPistaMs : ref.esperaSiguientePistaMs;
      if (Date.now() - desde >= espera) darPista();
    }, 400);
    return () => clearInterval(reloj);
  }, [pantalla, empezo, alumno, darPista]);

  // ------------------------------------------------------------ micrófono

  const alOir = useCallback(
    (oido: string) => {
      if (silenciado.current) return;
      const s = seguidor.current;
      if (!s || s.terminado) return;
      usoVoz.current = true;
      s.escuchar(oido);
      despuesDeAvanzar();
    },
    [despuesDeAvanzar],
  );

  const alternarMicrofono = useCallback(() => {
    if (escucha === "escuchando") {
      escuchador.current?.detener();
      return;
    }
    marcarComienzo();
    escuchador.current ??= new EscuchaNavegador(
      (t) => alOirRef.current(t),
      (e) => setEscucha(e),
    );
    escuchador.current.iniciar();
  }, [escucha, marcarComienzo]);
  const alOirRef = useRef(alOir);
  useEffect(() => {
    alOirRef.current = alOir;
  }, [alOir]);

  useEffect(() => () => escuchador.current?.detener(), []);

  // ------------------------------------------------------------ navegación

  function elegirAlumno(a: AlumnoAula) {
    setAlumno(a);
    setPantalla("hola");
    const frase =
      actividades.length === 0
        ? `¡Hola, ${a.apodo}! Hoy no hay lecturas. Avisale a tu seño.`
        : `¡Hola, ${a.apodo}! ¿Leemos juntos?`;
    setBurbuja(frase);
    void hablar(frase);
  }

  function empezarLectura(act: ActividadAula) {
    const t = palabrasDelTexto(act.lineas);
    const s = new SeguidorLectura(t);
    seguidor.current = s;
    inicio.current = 0;
    usoVoz.current = false;
    ultimaPista.current = 0;
    ultimoAnimo.current = 0;
    setActividad(act);
    setTexto(t);
    setEmpezo(false);
    setMetricas(null);
    refrescar();
    setPantalla("leer");
    const frase = vozDisponible
      ? "Tocá el micrófono y leé en voz alta. Yo te escucho."
      : "Leé en voz alta y tocá cada palabra cuando la leas.";
    setBurbuja(frase);
    void hablar(frase);
  }

  function tocarPalabra(i: number) {
    const s = seguidor.current;
    if (!s) return;
    marcarComienzo();
    if (s.tocar(i)) despuesDeAvanzar();
  }

  function volverAGrilla() {
    escuchador.current?.detener();
    setPantalla("grilla");
    setAlumno(null);
    setActividad(null);
  }

  // Después del festejo, si ya se guardó, vuelve sola a la grilla para el próximo chico.
  useEffect(() => {
    if (pantalla !== "festejo" || guardado !== "guardado") return;
    const t = setTimeout(volverAGrilla, 15_000);
    return () => clearTimeout(t);
  }, [pantalla, guardado]);

  // ------------------------------------------------------------ render

  return (
    <div className="min-h-full flex-1 touch-manipulation bg-cielo text-tinta-nico select-none">
      <div className="mx-auto flex min-h-full w-full max-w-4xl flex-col gap-4 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        {pantalla === "grilla" && (
          <Grilla
            aula={aula}
            alumnos={alumnos}
            alElegir={elegirAlumno}
            alSalir={() => router.push(`/docente/aulas/${aula.id}`)}
          />
        )}

        {pantalla === "hola" && alumno && (
          <section className="flex flex-1 flex-col gap-5" aria-label="Elegir lectura">
            <BarraSuperior alVolver={volverAGrilla} />
            <Escena burbuja={burbuja} hablando={hablando} />
            <div className="flex items-center gap-3">
              <AvatarCirculo clave={alumno.avatar} tamano="medio" />
              <h1 className="font-nico text-4xl font-bold">¡Hola, {alumno.apodo}!</h1>
            </div>
            {actividades.length === 0 ? (
              <p className="rounded-3xl bg-white p-6 text-xl">
                Hoy no hay lecturas asignadas para esta aula.
              </p>
            ) : (
              <ul className="grid gap-4 sm:grid-cols-2">
                {actividades.map((a) => {
                  const yaLeida = hechas[alumno.id]?.includes(a.asignacionId);
                  return (
                    <li key={a.asignacionId}>
                      <button
                        type="button"
                        onClick={() => empezarLectura(a)}
                        className="flex w-full flex-col gap-2 rounded-3xl bg-white p-6 text-left shadow-[0_5px_0_var(--color-cielo-oscuro)] active:translate-y-1 active:shadow-none"
                      >
                        <span className="font-nico text-lg text-tinta-nico-suave">
                          {yaLeida ? "⭐ Ya la leíste · ¡otra vez!" : "Hoy leemos"}
                        </span>
                        <span className="font-nico text-3xl font-bold">{a.titulo}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}

        {pantalla === "leer" && actividad && (
          <section className="flex flex-1 flex-col gap-4" aria-label="Leer">
            <BarraSuperior
              alVolver={() => (empezo ? terminar() : setPantalla("hola"))}
              textoVolver={empezo ? "Terminé" : "‹ Atrás"}
            />
            <Escena burbuja={burbuja} hablando={hablando} chica />
            <Progreso valor={indice} total={palabras.length} />
            <div
              className={`rounded-3xl bg-white px-4 py-5 font-lectura shadow-[0_4px_0_var(--color-cielo-oscuro)] sm:px-8 ${TAMANO_TEXTO[actividad.nivel] ?? TAMANO_TEXTO[2]}`}
              aria-label="Texto para leer"
            >
              {actividad.lineas.map((l) => (
                <p key={l.numero}>
                  {texto
                    .filter((p) => p.linea === l.numero)
                    .map((p) => (
                      <PalabraEnPagina
                        key={p.posicion}
                        texto={p}
                        seguida={palabras[p.posicion]}
                        actual={p.posicion === indice}
                        alTocar={() => tocarPalabra(p.posicion)}
                      />
                    ))}
                </p>
              ))}
            </div>
            <div className="mt-auto grid grid-cols-[1fr_auto] items-center gap-4">
              <EstadoMicrofono voz={vozDisponible} escucha={escucha} empezo={empezo} />
              {vozDisponible && (
                <button
                  type="button"
                  onClick={alternarMicrofono}
                  aria-label={escucha === "escuchando" ? "Dejar de escuchar" : "Escuchar"}
                  aria-pressed={escucha === "escuchando"}
                  className={`grid size-24 place-items-center rounded-full bg-coral shadow-[0_5px_0_var(--color-coral-oscuro)] active:translate-y-1 active:shadow-none ${
                    escucha === "escuchando" ? "animate-pulse" : ""
                  }`}
                >
                  <svg viewBox="0 0 40 40" aria-hidden="true" className="size-11">
                    <rect x="14" y="5" width="12" height="20" rx="6" fill="#fff" />
                    <path
                      d="M9 19a11 11 0 0 0 22 0M20 30v6M14 36h12"
                      stroke="#fff"
                      strokeWidth="3"
                      fill="none"
                      strokeLinecap="round"
                    />
                  </svg>
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => {
                marcarComienzo();
                darPista();
              }}
              className="min-h-16 rounded-3xl bg-white font-nico text-2xl font-semibold shadow-[0_5px_0_var(--color-cielo-oscuro)] active:translate-y-1 active:shadow-none"
            >
              Me trabé, ayudame
            </button>
          </section>
        )}

        {pantalla === "festejo" && alumno && metricas && (
          <Festejo
            apodo={alumno.apodo}
            metricas={metricas}
            guardado={guardado}
            hablando={hablando}
            alReintentar={() => pendiente.current && void enviar(pendiente.current)}
            alLeerOtraVez={() => actividad && empezarLectura(actividad)}
            alTerminar={volverAGrilla}
          />
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------ piezas

function Grilla({
  aula,
  alumnos,
  alElegir,
  alSalir,
}: {
  aula: { nombre: string };
  alumnos: AlumnoAula[];
  alElegir: (a: AlumnoAula) => void;
  alSalir: () => void;
}) {
  return (
    <section className="flex flex-1 flex-col gap-5" aria-label="¿Quién lee?">
      <div className="flex items-center justify-between gap-3">
        <span className="rounded-full bg-white px-3 py-1.5 font-nico text-sm font-semibold tracking-wide text-tinta-nico-suave uppercase">
          {aula.nombre}
        </span>
        <BotonSalirAdulto alSalir={alSalir} />
      </div>
      <Escena burbuja="¿Quién va a leer conmigo? Tocá tu animalito." />
      {alumnos.length === 0 ? (
        <p className="rounded-3xl bg-white p-6 text-xl">
          Todavía no hay chicos en esta aula. La seño los carga desde su panel.
        </p>
      ) : (
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-5">
          {alumnos.map((a) => (
            <li key={a.id}>
              <button
                type="button"
                onClick={() => alElegir(a)}
                className="flex w-full flex-col items-center gap-2 rounded-3xl bg-white p-3 shadow-[0_5px_0_var(--color-cielo-oscuro)] active:translate-y-1 active:shadow-none"
              >
                <AvatarCirculo clave={a.avatar} tamano="grande" />
                <span className="font-nico text-xl font-semibold">{a.apodo}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Salida para el adulto: mantener apretado 3 segundos (un chico no sale sin querer). */
function BotonSalirAdulto({ alSalir }: { alSalir: () => void }) {
  const [apretando, setApretando] = useState(false);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  const soltar = () => {
    setApretando(false);
    if (temporizador.current) clearTimeout(temporizador.current);
  };
  return (
    <button
      type="button"
      onPointerDown={() => {
        setApretando(true);
        temporizador.current = setTimeout(alSalir, 3000);
      }}
      onPointerUp={soltar}
      onPointerLeave={soltar}
      onPointerCancel={soltar}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => e.key === "Enter" && e.shiftKey && alSalir()}
      className="relative overflow-hidden rounded-full bg-white/70 px-3 py-2 text-sm font-semibold text-tinta-nico-suave"
    >
      <span
        aria-hidden="true"
        className={`absolute inset-y-0 left-0 bg-sol/70 transition-[width] ease-linear ${
          apretando ? "w-full duration-[3000ms]" : "w-0 duration-0"
        }`}
      />
      <span className="relative">Docente: mantené 3 s para salir</span>
    </button>
  );
}

function BarraSuperior({
  alVolver,
  textoVolver = "‹ Atrás",
}: {
  alVolver: () => void;
  textoVolver?: string;
}) {
  return (
    <div className="flex">
      <button type="button" onClick={alVolver} className="min-h-11 px-1 font-nico text-lg font-semibold">
        {textoVolver}
      </button>
    </div>
  );
}

function Escena({
  burbuja,
  hablando = false,
  chica = false,
}: {
  burbuja: string;
  hablando?: boolean;
  chica?: boolean;
}) {
  return (
    <div className="flex items-end gap-3">
      <Nico hablando={hablando} className={chica ? "w-20 shrink-0 sm:w-24" : "w-28 shrink-0 sm:w-36"} />
      <p
        aria-live="polite"
        className="relative mb-6 flex-1 rounded-3xl bg-white px-4 py-3 font-nico text-xl font-medium shadow-[0_3px_0_var(--color-cielo-oscuro)] sm:text-2xl"
      >
        {burbuja}
      </p>
    </div>
  );
}

function Progreso({ valor, total }: { valor: number; total: number }) {
  const pct = total ? Math.round((100 * valor) / total) : 0;
  return (
    <svg
      viewBox="0 0 100 4"
      preserveAspectRatio="none"
      className="h-3.5 w-full"
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label="Avance de la lectura"
    >
      <rect x="0" y="0" width="100" height="4" rx="2" fill="#fff" />
      <rect x="0" y="0" width={pct} height="4" rx="2" fill="#22A355" />
    </svg>
  );
}

function PalabraEnPagina({
  texto,
  seguida,
  actual,
  alTocar,
}: {
  texto: PalabraDelTexto;
  seguida: PalabraSeguida | undefined;
  actual: boolean;
  alTocar: () => void;
}) {
  const estado = seguida?.estado ?? "pendiente";
  const pista = seguida?.pista ?? 0;
  const leida = estado === "leida" || estado === "repetida" || estado === "autocorregida";
  const separar = actual && pista > 0 && texto.silabas.length > 1;
  const clases = leida
    ? `bg-hoja-suave text-hoja-oscuro ${pista ? "shadow-[inset_0_-3px_0_var(--color-sol)]" : ""}`
    : estado === "mal_leida" || estado === "salteada"
      ? "text-tinta-nico-suave"
      : actual
        ? "bg-pista shadow-[inset_0_-4px_0_var(--color-sol-oscuro)]"
        : "";
  return (
    <>
      {texto.antes}
      <button
        type="button"
        onClick={alTocar}
        className={`mx-px inline rounded-xl px-1 transition-colors ${clases}`}
        aria-current={actual ? "true" : undefined}
      >
        {separar
          ? texto.silabas.map((s, i) => (
              <span
                key={i}
                className={i < (pista === 1 ? 1 : texto.silabas.length) ? "font-bold text-coral-oscuro" : ""}
              >
                {i > 0 && <span className="font-normal text-tinta-nico-suave">·</span>}
                {s}
              </span>
            ))
          : texto.palabra}
      </button>
      {texto.despues}{" "}
    </>
  );
}

function EstadoMicrofono({
  voz,
  escucha,
  empezo,
}: {
  voz: boolean;
  escucha: EstadoEscucha;
  empezo: boolean;
}) {
  let titulo: string;
  let detalle: string;
  if (!voz) {
    titulo = "Leé en voz alta y tocá cada palabra.";
    detalle = "En este navegador Nico todavía no puede escucharte: la palabra se pone verde cuando la tocás.";
  } else if (escucha === "escuchando") {
    titulo = "Te estoy escuchando…";
    detalle = "Leé tranquilo. Si te trabás, te ayudo.";
  } else if (escucha === "sin_permiso") {
    titulo = "No me dejaron usar el micrófono.";
    detalle = "La seño puede darle permiso en el navegador. Mientras, tocá cada palabra.";
  } else if (escucha === "sin_microfono") {
    titulo = "No encuentro el micrófono.";
    detalle =
      "Revisá que el dispositivo tenga micrófono y que no lo esté usando otra app. Mientras, tocá cada palabra.";
  } else if (escucha === "sin_servicio") {
    titulo = "En este navegador no puedo escucharte.";
    detalle = "Probá con Chrome o Safari (en Brave y Firefox no funciona). Mientras, tocá cada palabra.";
  } else if (escucha === "error") {
    titulo = "El micrófono se cortó.";
    detalle = "Tocá el micrófono de nuevo, o tocá cada palabra.";
  } else {
    titulo = empezo ? "Tocá el micrófono para seguir." : "Tocá el micrófono y empezá a leer.";
    detalle = "Las palabras se ponen verdes cuando las leés.";
  }
  return (
    <p className="font-nico text-lg font-semibold" aria-live="polite">
      {titulo}
      <small className="mt-1 block font-sans text-sm font-normal text-tinta-nico-suave">{detalle}</small>
    </p>
  );
}

function Festejo({
  apodo,
  metricas,
  guardado,
  hablando,
  alReintentar,
  alLeerOtraVez,
  alTerminar,
}: {
  apodo: string;
  metricas: Metricas;
  guardado: EstadoGuardado;
  hablando: boolean;
  alReintentar: () => void;
  alLeerOtraVez: () => void;
  alTerminar: () => void;
}) {
  const n = estrellas(metricas);
  const mensaje = useMemo(
    () =>
      n === 3
        ? "¡Leíste todo casi sin ayuda!"
        : n === 2
          ? "Algunas palabras costaron, pero las sacaste."
          : "¡Llegaste al final! Cada vez te va a salir más fácil.",
    [n],
  );
  return (
    <section className="flex flex-1 flex-col items-center gap-5 text-center" aria-label="Festejo">
      <Nico hablando={hablando} className="w-40 motion-safe:animate-bounce" />
      <h1 className="font-nico text-5xl font-bold">¡Bravo, {apodo}!</h1>
      <div className="flex gap-3" role="img" aria-label={`${n} de 3 estrellas`}>
        {[0, 1, 2].map((i) => (
          <svg key={i} viewBox="0 0 24 24" className="size-16" aria-hidden="true">
            <path
              d="M12 2l3 6.6 7.2.8-5.4 4.9 1.5 7.1L12 17.8 5.7 21.4l1.5-7.1L1.8 9.4 9 8.6z"
              fill={i < n ? "#FFC83D" : "#ffffff"}
              stroke="#E9A800"
              strokeWidth="1.2"
              strokeLinejoin="round"
            />
          </svg>
        ))}
      </div>
      <p className="font-nico text-2xl">
        <span className="block text-6xl font-bold tabular-nums">{metricas.palabrasTotales}</span>
        palabras leídas
      </p>
      <p className="font-nico text-xl">{mensaje}</p>
      <p className="text-sm text-tinta-nico-suave" aria-live="polite">
        {guardado === "guardando" && "Guardando…"}
        {guardado === "guardado" && "✓ Guardado para tu seño."}
        {guardado === "error" && (
          <>
            No se pudo guardar.{" "}
            <button type="button" onClick={alReintentar} className="font-bold underline">
              Probar de nuevo
            </button>
          </>
        )}
      </p>
      <div className="flex w-full max-w-md flex-col gap-3">
        <button
          type="button"
          onClick={alTerminar}
          disabled={guardado === "guardando"}
          className="min-h-16 rounded-3xl bg-sol font-nico text-2xl font-semibold shadow-[0_5px_0_var(--color-sol-oscuro)] active:translate-y-1 active:shadow-none disabled:opacity-60"
        >
          ¡Listo! Que lea otro
        </button>
        <button
          type="button"
          onClick={alLeerOtraVez}
          className="min-h-14 rounded-3xl bg-white font-nico text-xl font-semibold shadow-[0_5px_0_var(--color-cielo-oscuro)] active:translate-y-1 active:shadow-none"
        >
          Leer otra vez
        </button>
      </div>
    </section>
  );
}
