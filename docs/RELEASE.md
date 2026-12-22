# Release de Forward Mobile

Este documento describe cómo se verifica, se publica y se versiona la app: la integración continua (CI), las actualizaciones por aire (OTA), la construcción del APK y la numeración de versiones. Secciones: CI, actualizaciones OTA, build del APK y versión.

## CI

En cada pull request hacia `main` y en cada push a `main`, GitHub Actions ejecuta el job `check` (archivo `.github/workflows/ci.yml`) con Node 24, una vez por huso horario (matriz de tres zonas), con estos pasos, en este orden:

1. `npm ci`: instala exactamente lo que dice `package-lock.json`.
2. `npm run lint`: ejecuta `tsc --noEmit` (chequeo de tipos).
3. `npm test -- --ci`: ejecuta la suite de jest.

Un push nuevo a la misma pull request cancela la corrida anterior. El job tiene un límite de 25 minutos.

### Dónde verlo

- En la pestaña "Checks" de la pull request, o al pie de la pull request como los tres checks `check (UTC)`, `check (America/Argentina/Buenos_Aires)` y `check (Asia/Tokyo)`.
- En la pestaña "Actions" del repositorio, para las corridas de `main`.

Los tests corren en tres husos horarios (UTC, Argentina y Tokio) porque un error de fechas puede ser invisible en un solo huso; los checks requeridos son las tres entradas `check (UTC)`, `check (America/Argentina/Buenos_Aires)` y `check (Asia/Tokyo)`. El job `publish-update` solo corre en push a `main` y no es un check requerido.

### Si el check está en rojo

La pull request no se mergea. Para ver qué test falló, abrir la corrida y descargar el artefacto del huso que falló: `junit-0` (UTC), `junit-1` (America/Argentina/Buenos_Aires) o `junit-2` (Asia/Tokyo), cada uno con el `junit.xml` de jest de ese huso. Se conservan 7 días y se suben también cuando la corrida falla.

### Paso único del dueño del repositorio

Para que GitHub impida mergear con el check en rojo: Settings → Branches → regla para `main` → "Require status checks to pass" → seleccionar los tres checks `check (UTC)`, `check (America/Argentina/Buenos_Aires)` y `check (Asia/Tokyo)`. Los agentes no pueden modificar la protección de rama.

### Equivalente local

Para trabajar sin esperar a CI:

```
npm run lint && npm test
```

`npm test` reescribe `junit.xml`, que está versionado: descartar ese cambio antes de commitear (`git checkout -- junit.xml`).

## Actualizaciones OTA

La app usa EAS Update (`expo-updates`): un cambio que es solo JavaScript, estilos o imágenes llega a los teléfonos sin instalar un APK nuevo. La app descarga la actualización en segundo plano al abrirse y la aplica la próxima vez que se abre (puede hacer falta cerrarla del todo y volver a abrirla hasta dos veces).

### Qué puede cambiar una actualización y qué no

- **Puede:** pantallas, textos, lógica en TypeScript, estilos, imágenes y otros archivos que viajan dentro del bundle.
- **No puede:** agregar o actualizar una dependencia con código nativo (por ejemplo un paquete `expo-*` nuevo), cambiar permisos, el ícono, el splash, `android.package`, plugins de `app.config.ts` ni la versión del SDK de Expo. Eso exige un build nativo nuevo.

### Reglas

- Un cambio de dependencia nativa siempre implica un build nativo nuevo antes de cualquier actualización.
- Los teléfonos quedan fijos en vertical y las tablets giran libres con la opción `orientation` de `react-native-screens`, que la app ya trae (`src/core/orientacion/`): es solo JavaScript y llega por OTA, sin `expo-screen-orientation`.
- El primer build `preview` y el primer build `production` después de esta tanda son builds nativos nuevos: los APK anteriores no traen `expo-updates` y no reciben actualizaciones.

Motivo: el 2026-11-02 el dev client instalado en el emulador se cerró al abrir con "Cannot find native module 'ExpoCrypto'", porque `expo-crypto` entró en #170 y ese build era anterior. Una actualización OTA sobre un build así lo rompería de la misma forma.

### Cómo protege `fingerprint` a los builds viejos

`app.config.ts` define `runtimeVersion: { policy: 'fingerprint' }`. La versión de runtime es una huella calculada sobre la parte nativa del proyecto (dependencias nativas, plugins y configuración nativa). Cada build lleva su huella y solo recibe actualizaciones publicadas con la misma huella. Si un cambio toca algo nativo, la huella cambia y la actualización queda para los builds nuevos: los teléfonos con el build viejo la ignoran en lugar de romperse. Por eso un cambio nativo sin build nuevo no rompe a nadie, pero tampoco le llega a nadie hasta que se instala el build nuevo.

Para que no pase en silencio, el job `publish-update` del CI compara, después de publicar, la versión de runtime de la última actualización de la rama `production` (no de otras ramas) con la del último build `production` de Android terminado. Si difieren, escribe un `::warning::` y una línea en el resumen del job: "hace falta un APK nuevo". No falla el job (la actualización queda publicada para cuando se instale el build nuevo). Un cambio de dependencia nativa (agregar, sacar o subir un paquete con código nativo) siempre exige un APK nuevo; mientras no se reparta, el aviso sigue apareciendo en cada merge.

### Canales

| Canal | Builds que lo escuchan | API |
| --- | --- | --- |
| `preview` | perfil `preview` de `eas.json` | producción |
| `production` | perfil `production` de `eas.json` | producción |

Los dos canales apuntan a la API de producción (no hay entorno de staging). El perfil `development` no tiene canal. El perfil `development` apunta a la API local (`http://10.0.2.2:5000`, OPS-09): nunca a producción.

### Publicación automática en cada merge a `main`

El job `publish-update` de `.github/workflows/ci.yml` corre en cada push a `main`, después de que el job `check` termina en verde, y publica en el canal `production`:

```
eas update --channel production --environment production --message "<mensaje del commit>" --rollout-percentage 20 --non-interactive
```

### Rollout por etapas (MS-01)

Cada merge llega primero al 20 % de los teléfonos (`OTA_ROLLOUT_PERCENTAGE` en el job `publish-update`), no a todos. El resto sigue con la actualización anterior hasta que alguien decide. El flujo es:

1. Se mergea a `main` y `publish-update` publica al 20 %.
2. Se mira Sentry un rato (errores nuevos en los teléfonos que ya la tienen).
3. En GitHub → Actions → `ota-rollout` → "Run workflow":
   - `promover` con `porcentaje` 100 la manda a todos (con un número menor la sube de a poco).
   - `revertir` la saca de los teléfonos que ya la tenían.

   Las dos acciones recorren Android y iOS: cada plataforma tiene su propio grupo y su propio rollout.

Mientras una actualización espera esa decisión, EAS no deja publicar otra: el job `publish-update` de un segundo merge queda en rojo con un mensaje que lo dice, hasta que se promueva o se revierta la primera. Es a propósito: el CI nunca usa `--force-end-active-rollout`, que mandaría la nueva a todos de golpe. `ota-rollout` necesita el mismo secreto `EXPO_TOKEN`.

### Sourcemaps de las OTA en Sentry (MS-02)

`metro.config.js` usa `getSentryExpoConfig`, que agrega Debug IDs a cada bundle. Después de publicar, `publish-update` sube lo exportado en `dist/` con `sentry-expo-upload-sourcemaps` y el secreto `SENTRY_AUTH_TOKEN` (`gh secret set SENTRY_AUTH_TOKEN --repo DamianBosatta/forward-mobile`). Sin ese secreto el paso solo avisa, y si falla no tumba el job: la actualización ya salió.

Antes de publicar carga las variables `EXPO_PUBLIC_*` del perfil `production` de `eas.json` (URL de la API, de SignalR y Sentry), porque `eas update` no lee el `env` de los perfiles de build. Si en el futuro se crean variables de entorno en EAS (expo.dev → proyecto → Environment variables, entorno `production`) con el mismo nombre, esas tienen prioridad.

El CI fija la versión de eas-cli en 27.2.0 (`eas-version` en `.github/workflows/ci.yml`). Para actualizarla, cambiar esa línea en una pull request y verificar que el job `publish-update` siga en verde.

Mientras no exista el secreto `EXPO_TOKEN`, el job termina en verde con el aviso "EXPO_TOKEN is not set: no update was published" y no publica nada.

### Paso único del dueño: crear `EXPO_TOKEN`

1. En expo.dev → Account settings → Access tokens, crear un token (por ejemplo "github-actions-forward-mobile").
2. Guardarlo como secreto del repositorio, escribiéndolo cuando el comando lo pida:

```
gh secret set EXPO_TOKEN --repo DamianBosatta/forward-mobile
```

El token lo crea y lo pega el dueño; los agentes no lo leen ni lo manejan. Para revocarlo, borrarlo en Access tokens y con `gh secret delete EXPO_TOKEN --repo DamianBosatta/forward-mobile`.

### Publicar a mano

Para probar un cambio en un build `preview` antes de mergearlo, desde la rama y con sesión iniciada en `eas` (`eas login`):

```
eas update --channel preview --message "..."
```

`eas update` no lee el `env` de `eas.json`: antes de publicar, definir en la terminal las variables de `build.preview.env` (`EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_SIGNALR_URL`, `EXPO_PUBLIC_SENTRY_DSN`, `EXPO_PUBLIC_SENTRY_ENVIRONMENT`). Sin ellas la app igual usa la API de producción, que es su valor por defecto, pero el bundle sale sin Sentry.

### Revertir una actualización

Dos caminos, según la documentación de Expo (https://docs.expo.dev/eas-update/rollbacks/):

- Volver a publicar la actualización anterior: buscar su grupo en expo.dev → proyecto → Updates (o con `eas update:list --branch production`) y correr `eas update:republish --group <id-anterior>`.
- Usar el asistente `eas update:rollback`, que permite volver a una actualización anterior o al bundle que vino dentro del build.

### Firma de las actualizaciones (preparada, sin activar)

La firma de punta a punta hace que la app solo aplique actualizaciones firmadas con la clave privada de Forward: ni la CDN ni Expo pueden meter un bundle propio. Documentación: https://docs.expo.dev/eas-update/code-signing/

**Requisito previo:** Expo solo ofrece la firma en los planes pagos Production o Enterprise (https://expo.dev/pricing). Con el plan gratis no se puede activar.

**Estado (2026-11-19):** el par de claves y el certificado ya están generados, fuera del repositorio:

- `C:/dev/secretos/forward-mobile-ota-firma/keys/private-key.pem`: clave privada. Solo la puede leer el usuario de Windows del dueño. Nunca se commitea ni se pega en un chat.
- `C:/dev/secretos/forward-mobile-ota-firma/keys/public-key.pem`: clave pública (no es secreta).
- `C:/dev/secretos/forward-mobile-ota-firma/certs/certificate.pem`: certificado autofirmado, válido por 10 años (`Forward ERP`). Este sí va al repositorio cuando se active.

Guardar una copia de la carpeta `keys` en un gestor de contraseñas: si se pierde la clave privada, no se pueden publicar más actualizaciones para los APK que tengan el certificado, y hay que sacar un APK nuevo.

**Pasos para activarla, junto con el próximo APK:**

1. Pasar al plan Production de Expo.
2. Cargar la clave privada como secreto del repositorio. El dueño lo hace desde su terminal; el contenido no se muestra:

   ```
   gh secret set EXPO_CODE_SIGNING_KEY --repo DamianBosatta/forward-mobile < C:/dev/secretos/forward-mobile-ota-firma/keys/private-key.pem
   ```

3. En una rama nueva, copiar el certificado a `certs/certificate.pem` y sumar a `updates` en `app.config.ts`:

   ```ts
   codeSigningCertificate: './certs/certificate.pem',
   codeSigningMetadata: { keyid: 'main', alg: 'rsa-v1_5-sha256' },
   ```

4. En el job `publish-update` de `.github/workflows/ci.yml`, escribir la clave en un archivo temporal antes de publicar y pasarla a `eas update`:

   ```
   printf '%s
' "$EXPO_CODE_SIGNING_KEY" > "$RUNNER_TEMP/ota-key.pem"
   eas update ... --private-key-path "$RUNNER_TEMP/ota-key.pem"
   ```

   con `EXPO_CODE_SIGNING_KEY: ${{ secrets.EXPO_CODE_SIGNING_KEY }}` en el `env` de ese paso.
5. Mergear y sacar un APK nuevo (ver "Build del APK"). El certificado cambia el `fingerprint`, así que el APK nuevo es un runtime nuevo: los APK viejos siguen recibiendo solo las actualizaciones de su runtime, sin firma.
6. Probar en un teléfono con el APK nuevo que una actualización firmada se aplica. Una publicada sin firma, o con otra clave, la app la rechaza.

Para rotar la clave o quitar la firma, seguir las secciones "Key rotation" y "Removing code signing" de la documentación. En los dos casos hace falta un APK nuevo.

## Build del APK

Los APK los construye EAS Build, no la máquina de nadie. Los dos perfiles (`preview` y `production` en `eas.json`) producen un APK instalable (`android.buildType: "apk"`). EAS instala las dependencias desde el lockfile con `npm ci`, así que el build sale de lo que está commiteado.

### Comandos

Los corre el dueño, después de iniciar sesión con `eas login`:

```
eas build -p android --profile preview
eas build -p android --profile production
```

Cada build suma uno al `versionCode` (`autoIncrement`, ver "Versión"). El primer build `preview` y el primer `production` de esta tanda son builds nativos nuevos, porque `expo-updates` es un módulo nativo nuevo (ver "Actualizaciones OTA"). Cada corrida consume cuota del plan de Expo.

Los builds de los perfiles `preview` y `production` suben sus source maps a Sentry, así los stack traces muestran el archivo y la línea reales en vez del bundle minificado (el perfil `development` arma un build de depuración, que no sube nada). La subida usa `SENTRY_AUTH_TOKEN`, una variable de entorno de EAS (expo.dev → proyecto → Environment variables, visibilidad secret) que el dueño cargó en los entornos `preview` y `production`. Cada perfil de `eas.json` nombra su entorno con `environment`: sin ese campo, EAS usa `preview` para todo perfil que no sea de tienda ni de dev client, también para `production`. Si el token falta en el entorno de un build, el build de Android falla en la tarea de Gradle de Sentry con "Auth token is required"; para construir sin subida, agregar `SENTRY_DISABLE_AUTO_UPLOAD: "true"` al `env` de ese perfil. Las actualizaciones OTA (`eas update`) no suben source maps: los errores de un bundle publicado por OTA siguen viéndose minificados. Los agentes nunca crean ni leen ese token.

### Dónde bajar el APK

Al terminar, EAS muestra un enlace y un código QR en la terminal. El mismo build queda en expo.dev → proyecto → Builds: abrir la página del build y descargar el APK o escanear el QR desde el teléfono. Para instalarlo, el teléfono debe permitir instalar apps de orígenes desconocidos.

### Keystore

La firma usa un keystore administrado por Expo (credenciales administradas). Se crea en el primer build de Android y queda en los servidores de Expo; no vive en el repositorio ni hay que crearlo a mano. Todos los builds siguientes lo reutilizan: un APK firmado con otro keystore no se instala como actualización del anterior.

Conviene bajar una copia de respaldo y guardarla fuera de git y fuera del repositorio (por ejemplo en un gestor de contraseñas o un disco cifrado):

```
eas credentials -p android
```

Elegir el perfil, luego "Keystore: Manage everything needed to build your project" y la opción de descargar el keystore. Si se pierde y Expo tampoco lo tiene, no se puede publicar una versión que reemplace a la instalada.

### Historia: scripts locales eliminados

Se borraron `docker_build.sh` (corría `npm install --legacy-peer-deps`, `expo prebuild --clean` y `gradlew assembleRelease` en un contenedor, sin keystore de firma) y `patch-prefab.ps1` (un bucle que parcheaba `graphicsConversions.h` en la caché de Gradle de una máquina puntual). Ninguno era reproducible ni firmaba; los reemplaza EAS Build.

## Versión

La app tiene dos números:

- **Versión** (campo `version` de `package.json`, hoy `1.0.0`): la que ve la gente. `app.config.ts` la lee de ahí, así que hay un solo lugar donde cambiarla (OPS-07). Esquema: versión semántica estricta, sin ceros a la izquierda. Se sube en cada release, en un commit propio, antes del build: `npm version 1.0.1 --no-git-tag-version` (cambia `package.json` y `package-lock.json`). `1.0.1` para correcciones, `1.1.0` para funciones nuevas.
- **Build** (`versionCode` de Android): lo pone EAS. `eas.json` usa `cli.appVersionSource: "remote"` y `autoIncrement: true` en los perfiles `preview` y `production`, así que cada build suma uno al número guardado en EAS. No se edita a mano ni vive en el repositorio.

La versión se cambia solo en `package.json` (`app.config.ts` la lee de ahí). No hay una medición de si subirla cambia la huella de runtime; antes de un release, correr `npx expo-updates fingerprint:generate` antes y después del cambio de versión para saberlo.

### Versión mínima: bloquear versiones viejas (OPS-03)

La app pregunta al servidor, antes del login y al volver a primer plano, cuál es la versión mínima que soporta (`GET` anónimo de `AppMovil`, `data.versionMinima`). Si la instalada es menor, muestra la pantalla "Actualización requerida" y no deja pasar.

- **Dónde se fija**: en el servidor, sección `AppMovil`, clave `VersionMinima` (en el contenedor, la variable de entorno `AppMovil__VersionMinima`). Debe ser versión semántica estricta (`1.4.0`, sin ceros a la izquierda). **Está vacía por defecto en producción: sin bloqueo.** Un valor inválido el servidor lo trata como vacío.
- **Contra qué compara**: la `version` de la app, o sea la de `package.json` (la que se ve en "Mi cuenta"), no el build ni la huella de runtime. Mientras `version` siga en `1.0.0` no hay forma de distinguir un APK de otro, así que subir la mínima por encima de `1.0.0` bloquea a todos. Antes de usar el bloqueo hay que subir `version` en un release (ver "Versión") y repartir ese APK.

  Pasos para activar el bloqueo: (1) subir `version` en `package.json` y construir el APK nuevo (ver "Versión"); (2) repartirlo y esperar a que los teléfonos lo instalen; (3) recién entonces el dueño define `AppMovil__VersionMinima` en el servidor con esa versión (por ejemplo `1.1.0`) y reinicia el contenedor. Para levantar el bloqueo, vaciar la variable. Este repositorio nunca fija ese valor.
- **Cuándo usarlo**: solo cuando el servidor deja de soportar una versión (un contrato que cambió sin compatibilidad hacia atrás). Una actualización OTA corrige el JavaScript pero no el APK: si el cambio exige un APK nuevo (huella distinta), publicar el APK, esperar a que se reparta y recién después subir la mínima.
- **Falla abierta**: sin respuesta (sin red, 404 de un servidor viejo, plazo de 4 s vencido, valor inválido) la app sigue. El chofer sin señal nunca queda bloqueado por esto.

### Dónde verlas en la app

Al pie de "Mi cuenta":

- `Forward Mobile 1.0.0 (build 12) · conectado a producción`: versión y build.
- `Actualización a1b2c3d4 del 02/11/2026`: solo cuando corre una actualización OTA; muestra los primeros 8 caracteres de su id (el mismo que figura en expo.dev → Updates) y el día en que se publicó, en hora de Argentina.

En Expo Go o en el dev client puede faltar el build y no aparece la línea de actualización.
