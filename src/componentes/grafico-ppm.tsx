/**
 * Evolución de palabras correctas por minuto de un alumno (una sola serie).
 * SVG renderizado en el servidor, sin atributos style (la CSP no los permite).
 * Cada punto tiene un <title> como tooltip; la tabla de lecturas de la página
 * es la vista accesible de los mismos datos.
 */
export function GraficoPpm({ puntos, meta }: { puntos: { fecha: string; ppm: number }[]; meta: number }) {
  const ancho = 640;
  const alto = 220;
  const m = { izq: 36, der: 12, arr: 12, aba: 28 };
  const maximo = Math.max(meta * 1.2, ...puntos.map((p) => p.ppm), 10);
  const paso = maximo > 80 ? 20 : maximo > 40 ? 10 : 5;
  const tope = Math.ceil(maximo / paso) * paso;
  const x = (i: number) =>
    puntos.length === 1
      ? (m.izq + ancho - m.der) / 2
      : m.izq + (i * (ancho - m.izq - m.der)) / (puntos.length - 1);
  const y = (v: number) => alto - m.aba - (v / tope) * (alto - m.arr - m.aba);
  const marcas = Array.from({ length: tope / paso + 1 }, (_, i) => i * paso);
  const camino = puntos.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.ppm).toFixed(1)}`).join(" ");
  const etiquetas =
    puntos.length <= 6
      ? puntos.map((_, i) => i)
      : [0, Math.floor((puntos.length - 1) / 2), puntos.length - 1];

  return (
    <svg
      viewBox={`0 0 ${ancho} ${alto}`}
      role="img"
      aria-label={`Palabras correctas por minuto en las últimas ${puntos.length} lecturas; meta ${meta}.`}
      className="h-auto w-full"
    >
      {marcas.map((v) => (
        <g key={v}>
          <line x1={m.izq} x2={ancho - m.der} y1={y(v)} y2={y(v)} stroke="#ece3d6" strokeWidth="1" />
          <text x={m.izq - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fill="#5c4a3a">
            {v}
          </text>
        </g>
      ))}
      <line
        x1={m.izq}
        x2={ancho - m.der}
        y1={y(meta)}
        y2={y(meta)}
        stroke="#5c4a3a"
        strokeWidth="1.5"
        strokeDasharray="6 5"
      />
      <text x={ancho - m.der} y={y(meta) - 6} textAnchor="end" fontSize="11" fill="#5c4a3a">
        meta {meta}
      </text>
      <path
        d={camino}
        fill="none"
        stroke="#b8420a"
        strokeWidth="2"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {puntos.map((p, i) => (
        <g key={i}>
          <circle cx={x(i)} cy={y(p.ppm)} r="5" fill="#b8420a" stroke="#ffffff" strokeWidth="2" />
          {/* Área de toque más grande que el punto. */}
          <circle cx={x(i)} cy={y(p.ppm)} r="14" fill="transparent">
            <title>{`${p.fecha}: ${p.ppm} ppm correctas`}</title>
          </circle>
        </g>
      ))}
      {etiquetas.map((i) => (
        <text key={i} x={x(i)} y={alto - 8} textAnchor="middle" fontSize="11" fill="#5c4a3a">
          {puntos[i]!.fecha}
        </text>
      ))}
    </svg>
  );
}
