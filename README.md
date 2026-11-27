# Leé con Nico

Tutor de lectura con IA para chicos de 6 a 8 años (1º a 3º grado). Next.js (App Router) + TypeScript
estricto + Tailwind, Supabase (Postgres, Auth, Storage) y Vercel.

> Estado: **etapa 0** — estructura, calidad, CI, cabeceras de seguridad, base de datos con RLS y login
> del adulto. La experiencia del chico arranca en la etapa 1.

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

1. Entrá a http://localhost:3000 → "Soy una persona adulta" → "Creala acá".
2. Registrate. Abrí Mailpit, buscá "Confirmá tu email" y tocá el botón.
3. Llegás al panel. Tocá "Salir" y volvé a entrar con contraseña o con "Con un link por email".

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
    adulto/               login, registro y panel del adulto (candado en (protegido)/layout.tsx)
    auth/confirm/         destino de los links de los emails
  componentes/            componentes de interfaz
  lib/
    env.ts                variables de entorno validadas con Zod (solo servidor)
    seguridad/            CSP, cabeceras y límite de intentos
    supabase/             clientes de Supabase para servidor y proxy
    validacion/           esquemas Zod
    proveedores/          interfaces VisionProvider, SpeechToTextProvider, TextToSpeechProvider
  proxy.ts                nonce + CSP por request, refresco de sesión y candado de /adulto
supabase/
  migrations/             migraciones SQL versionadas
  templates/              emails en castellano
tests/
  unit/  rls/  e2e/
```

## Seguridad (lo que ya está en la etapa 0)

- **Claves solo en el servidor.** Ninguna variable lleva `NEXT_PUBLIC_`; el navegador nunca habla
  directo con Supabase. Ver `.env.example`.
- **RLS activado y forzado en todas las tablas.** Cada adulto ve solo su familia; `anon` no tiene
  permisos. El adulto no puede cambiar su email ni su id, ni crear o borrar familias. Probado en
  `tests/rls/`.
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
