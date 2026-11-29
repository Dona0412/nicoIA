# Leé con Nico

Fluidez lectora para escuelas: el docente asigna textos y cada chico (1º a 3º grado) los lee en voz alta
con Nico desde una tablet o celular. Next.js (App Router) + TypeScript
estricto + Tailwind, Supabase (Postgres, Auth, Storage) y Vercel.

> Estado: **MVP para escuelas**.
>
> - **Plataforma docente** (`/docente`): organización con código de invitación, aulas, alumnos (apodo +
>   animalito, sin datos personales), textos (pegados, o leídos de una foto/PDF con Claude y revisados por
>   el docente), asignaciones, resultados por alumno (PPM correctas, precisión, palabras difíciles),
>   corrección palabra por palabra, alertas y exportación CSV.
> - **Modo aula** (`/aula/[id]`, para iPad o celular): el chico toca su animalito, elige la lectura, lee
>   en voz alta, Nico ayuda en 3 pasos si se traba (primera sílaba → sílabas → palabra) y festeja.
>
> Las tablas de la etapa 0 (`familias`, `chicos`, `sesiones`…) quedan congeladas: no se usan ni se borran.

## Privacidad: qué hay que saber del MVP

- **Voz**: el MVP usa el reconocimiento de voz del navegador (Web Speech API). En Chrome/Safari el audio
  lo procesa **Google o Apple**, fuera de nuestro control. Antes de usarlo con chicos reales hay que
  informarlo en el consentimiento o cambiar a un proveedor con contrato (la interfaz
  `SpeechToTextProvider` ya está). Si el navegador no tiene voz, el chico toca cada palabra.
- **Audio**: no se graba ni se guarda audio. Solo se guarda qué palabra se leyó bien, mal o con ayuda.
- **Fotos y PDFs** de textos: se procesan en memoria y no se guardan.
- **Borrado automático**: `private.borrar_vencidos()` borra audios y archivos vencidos. En producción
  hay que programarla con pg_cron (por ejemplo, cada noche).
- **Referencias por grado** (PPM meta y de alerta): son **provisorias**, en
  `src/lib/lectura/referencias.ts`; hay que validarlas con una fonoaudióloga o psicopedagoga.

## Requisitos

- Node 22 (`nvm use` toma la versión de `.nvmrc`)
- Docker (para Supabase local)

## Correr en tu máquina

```bash
npm install
npm run db:start      # levanta Supabase local y aplica las migraciones (la primera vez tarda)
npm run env:local     # crea .env.local con las claves de Supabase LOCAL
npm run dev           # http://localhost:3000
```

Los emails (confirmación de cuenta y magic link) no salen a internet: los ves en **Mailpit**,
en http://localhost:54324.

Para probar a mano:

1. Entrá a http://localhost:3000 → "Soy docente" → "Creala acá" y registrate.
2. Abrí Mailpit, buscá "Confirmá tu email" y tocá el botón.
3. Creá la organización, un aula, un par de alumnos y un texto (pegado), y asignalo al aula.
4. En la ficha del aula tocá "Abrir modo aula": es la pantalla que usa el chico en la tablet o el celular.
   El micrófono necesita https o localhost; si no hay voz, el chico toca cada palabra.

## Tests

| Comando            | Qué prueba                                         | Necesita           |
| ------------------ | -------------------------------------------------- | ------------------ |
| `npm test`         | Unitarios (CSP, límite de intentos, validaciones)  | nada               |
| `npm run test:rls` | Row Level Security de las 6 tablas                 | `npm run db:start` |
| `npm run test:e2e` | Login completo, cabeceras y CSP en Chrome y Safari | Supabase + build   |
| `npm run check`    | lint + tipos + formato + unitarios                 | nada               |
| `npm run audit`    | `npm audit` (falla con vulnerabilidades altas)     | nada               |

Los tests de RLS y e2e leen `.env.local`:

```bash
set -a; . ./.env.local; set +a
npm run test:rls
npm run build && npx playwright install chromium webkit && npm run test:e2e
```

## Estructura

```
src/
  app/                    rutas (App Router)
    docente/              login, registro y panel del docente (candado en (con-sesion)/layout.tsx)
    aula/[id]/            modo aula: la pantalla del chico (tablet o celular)
    auth/confirm/         destino de los links de los emails
  componentes/            componentes de interfaz
  lib/
    lectura/              motor de lectura: normalizar, sílabas, seguidor, métricas, voz del navegador
    datos/                sesión del docente, auditoría, avatares, formatos
    env.ts                variables de entorno validadas con Zod (solo servidor)
    seguridad/            CSP, cabeceras y límite de intentos
    supabase/             clientes de Supabase para servidor y proxy
    validacion/           esquemas Zod
    proveedores/          interfaces de proveedores + VisionClaude (fotos/PDF → texto)
  proxy.ts                nonce + CSP por request, refresco de sesión y candado de /docente y /aula
supabase/
  migrations/             migraciones SQL versionadas
  templates/              emails en castellano
tests/
  unit/  rls/  e2e/
```

## Seguridad (lo que ya está en la etapa 0)

- **Claves solo en el servidor.** Ninguna variable lleva `NEXT_PUBLIC_`; el navegador nunca habla
  directo con Supabase. Ver `.env.example`.
- **RLS activado y forzado en todas las tablas.** Cada organización ve solo lo suyo; un docente ve solo
  las aulas que tiene asignadas y el admin, toda su organización. `anon` no tiene permisos. Las métricas
  las calcula la base (el cliente no puede inventar PPM). Probado en `tests/rls/` (100 tests).
- **Cabeceras:** CSP con nonce por request y `strict-dynamic` (sin `unsafe-inline` ni `unsafe-eval` en
  producción), HSTS, `X-Frame-Options: DENY` + `frame-ancestors 'none'`, `Referrer-Policy`,
  `Permissions-Policy` (cámara y micrófono solo en el propio origen), `nosniff`, COOP/CORP.
- **Login:** cookies httpOnly vía `@supabase/ssr`, verificación de email obligatoria, contraseñas de 10+
  caracteres con mayúsculas, minúsculas y números, mensajes que no revelan si un email existe y links de
  un solo uso.
- **CSRF:** las Server Actions de Next.js solo aceptan POST y verifican que el `Origin` coincida con el
  host.
- **Límite de intentos:** 5 por minuto por IP y por acción en login, magic link y registro (además de
  los límites de Supabase Auth). Es en memoria, por instancia de Vercel.
- **Lint:** prohibido `dangerouslySetInnerHTML`, `eval` y `console.log`; reglas de accesibilidad
  `jsx-a11y`.
- **Dependencias:** `npm audit` en CI y Dependabot semanal.

## Poner en producción (cuando lo quieras probar online)

1. **Supabase:** creá un proyecto (región São Paulo, la más cercana). Después:
   ```bash
   npx supabase login
   npx supabase link --project-ref TU_PROJECT_REF
   npx supabase db push        # aplica las migraciones
   ```
   En el panel de Supabase → Authentication:
   - **URL Configuration:** Site URL = tu dominio de Vercel; agregá `https://TU-DOMINIO/auth/confirm` en
     Redirect URLs.
   - **Email Templates:** pegá el contenido de `supabase/templates/confirmacion.html` en "Confirm signup" y
     el de `magic-link.html` en "Magic Link" (usan `token_hash`, que es lo que espera `/auth/confirm`).
   - **Providers → Email:** dejá activado "Confirm email". En **Policies** de contraseña, mínimo 10 y
     "lowercase, uppercase and digits".
   - Configurá un SMTP propio (el de Supabase tiene un límite muy bajo de emails por hora).
2. **Vercel:** importá el repo y cargá `SUPABASE_URL` y `SUPABASE_PUBLISHABLE_KEY` en Settings →
   Environment Variables.
