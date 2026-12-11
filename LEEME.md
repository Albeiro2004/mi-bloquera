# Mi Bloquera · App Android

App para administrar la bloquera: ventas, producción, compras de cemento y arena, gastos, inventario, fiados y ganancia del mes.

- **Login** con usuario y contraseña.
- **Funciona sin internet.** Todo se guarda primero en el teléfono.
- **Se sincroniza sola** con tu base de datos **Neon (PostgreSQL)** cuando vuelve la señal.

```
mi-bloquera/
├── api/   → API pequeña que va en Vercel y habla con Neon (aquí vive la contraseña de la BD, nunca en el teléfono)
└── app/   → La app (Capacitor). Dentro está el proyecto Android que abres en Android Studio
```

---

## 0. Lo que necesitas instalar (una sola vez)

1. **Node.js 24 LTS**: https://nodejs.org (Capacitor 9 lo exige)
2. **Android Studio**, la versión más reciente: https://developer.android.com/studio
3. Cuentas gratis en **Neon** (https://neon.tech) y en **Vercel** (https://vercel.com)

---

## 1. Crear la base de datos en Neon

1. En Neon crea un proyecto, por ejemplo `mi-bloquera`.
2. Botón **Connect** → copia la **connection string**. Se ve así:
   `postgresql://usuario:clave@ep-xxxx.aws.neon.tech/neondb?sslmode=require`

## 2. Crear las tablas y tu usuario

En una terminal, desde la carpeta `api`:

```bash
cd api
npm install
cp .env.example .env        # en Windows: copy .env.example .env
```

Abre `api/.env` y llena las dos variables:

- `DATABASE_URL` → la connection string de Neon
- `JWT_SECRET` → una clave larga y secreta. Puedes generarla con:
  `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`

Después crea las tablas y tu usuario (cambia el nombre y la contraseña):

```bash
node scripts/setup.mjs albeiro MiClaveSegura123
```

Debe mostrar `✓ Tablas listas` y `✓ Usuario "albeiro" listo`.
Para **cambiar la contraseña** más adelante, corre el mismo comando con la clave nueva.

## 3. Subir la API a Vercel

Desde la carpeta `api`:

```bash
npx vercel          # inicia sesión y responde las preguntas (acepta los valores por defecto)
```

En el panel de Vercel, abre el proyecto → **Settings → Environment Variables** y agrega las mismas dos variables: `DATABASE_URL` y `JWT_SECRET`.

Después publica en producción:

```bash
npx vercel --prod
```

Copia la dirección que te da Vercel, por ejemplo `https://mi-bloquera-api.vercel.app`.

> Si prefieres hacerlo desde GitHub: sube el proyecto, impórtalo en Vercel y en **Root Directory** pon `api`.

## 4. Configurar y abrir la app en Android Studio

Desde la carpeta `app`:

```bash
cd ../app
npm install
cp .env.example .env        # en Windows: copy .env.example .env
```

Abre `app/.env` y pon la dirección de tu API (sin `/` al final):

```
VITE_API_URL=https://mi-bloquera-api.vercel.app
```

Luego:

```bash
npm run android
```

Este comando arma la app, la copia al proyecto Android y abre Android Studio.

## 5. Generar la APK en Android Studio

1. Espera a que termine **Gradle Sync** (la primera vez tarda varios minutos porque descarga cosas).
2. Menú **Build → Generate App Bundles or APKs → Generate APKs**.
   En versiones anteriores de Android Studio se llama **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
3. Cuando termine, toca **locate**. La APK queda en:
   `app/android/app/build/outputs/apk/debug/app-debug.apk`
4. Pasa ese archivo al celular por WhatsApp, cable o Drive, y ábrelo. Android te va a pedir permiso para **instalar apps de fuentes desconocidas**: acéptalo.

**APK firmada (opcional, recomendada para uso diario):** usa **Build → Generate Signed App Bundle or APK → APK**, crea una llave (*keystore*) y **guárdala bien**. Sin esa misma llave no podrás instalar actualizaciones encima de la app.

**Cada vez que cambies algo de la app**, corre `npm run android` y vuelve a generar la APK.

---

## Cómo funciona sin internet

- La **primera vez** que entras en un teléfono necesitas internet. Después puedes entrar sin señal, incluso si cerraste sesión.
- Todo lo que registras se guarda en el teléfono. Arriba a la derecha ves el estado:
  - 🟢 **Sincronizado**: todo está en Neon.
  - 🟠 **Sin internet · 3 por subir**: está guardado en el teléfono y se sube solo cuando vuelva la señal.
  - 🔴 **Error al sincronizar**: toca el botón para reintentar. El detalle aparece en **Ajustes**.
- En el **Historial**, lo que todavía no se ha subido tiene la etiqueta **Sin subir**.
- Si usas la app en dos teléfonos, los dos se ponen al día solos. Si editas lo mismo en los dos, queda la edición más reciente.
- Borrar un registro también se sincroniza.
- La sesión dura 180 días. Si vence, **Ajustes** te avisa que cierres sesión y entres de nuevo. Lo que esté sin subir **no se pierde**.

## Ver tus datos directamente en Neon

En el **SQL Editor** de Neon ya tienes vistas listas para consultar:

```sql
-- Ventas por mes
select date_trunc('month', fecha) as mes, sum(bloques) as bloques, sum(total) as vendido
from v_ventas group by 1 order by 1 desc;

-- Quién debe (fiados)
select cliente, sum(total) as debe from v_ventas where not pagado group by cliente order by debe desc;

-- Producción del mes
select sum(bultos) as bultos, sum(bloques - partidos) as bloques_buenos
from v_produccion where fecha >= date_trunc('month', current_date);
```

También están `v_compras` y `v_gastos`. La tabla con todo es `registros`.

## Problemas comunes

| Problema | Solución |
|---|---|
| `The Capacitor CLI requires NodeJS >=24` | Instala Node.js 24 LTS |
| La app dice "Falta configurar la dirección de la API" | Revisa `app/.env` y vuelve a correr `npm run android` |
| "No hay conexión con el servidor" teniendo internet | Abre `https://TU-API.vercel.app/api/login` en el navegador. Debe responder *Método no permitido*, lo que significa que la API está viva. Si no responde así, revisa el despliegue en Vercel |
| "Error del servidor" al entrar | Faltan `DATABASE_URL` o `JWT_SECRET` en Vercel, o no corriste el paso 2. Después de agregar variables, vuelve a correr `npx vercel --prod` |
| Gradle falla en Android Studio | Actualiza Android Studio y acepta las actualizaciones del SDK que te proponga |
