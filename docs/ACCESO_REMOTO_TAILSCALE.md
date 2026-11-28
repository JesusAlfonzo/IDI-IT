# Guía de Acceso Remoto Seguro con Tailscale (Sin abrir puertos)

Tailscale crea una red privada cifrada (VPN) entre la PC donde corre IDI-IT y tu celular o laptop. Es **gratuito** para uso personal / equipo pequeño y **no requiere abrir puertos en el router** ni configurar IP fija.

---

## Paso 1: Crear cuenta en Tailscale
1. Entra a [https://tailscale.com](https://tailscale.com) y pulsa **Get Started**.
2. Inicia sesión con tu cuenta de **Google / Google Workspace** (es lo más rápido).

## Paso 2: Instalar en la PC servidor de IDI-IT
1. Descarga Tailscale para Windows desde [https://tailscale.com/download/windows](https://tailscale.com/download/windows).
2. Instálalo y haz clic en el ícono de Tailscale (junto al reloj de Windows) → **Log in**.
3. Inicia sesión con la misma cuenta del Paso 1.
4. En el panel de Tailscale verás el nombre de tu PC (ejemplo: `pc-sistemas`) y una IP tipo `100.x.y.z`.

## Paso 3: Instalar en tu celular (y en el del técnico de apoyo)
1. Instala la app **Tailscale** desde Google Play o App Store.
2. Inicia sesión con la misma cuenta (o invita al técnico desde *Users* en la web de Tailscale) y activa el interruptor **Connected**.

## Paso 4: Abrir IDI-IT desde cualquier lugar
1. En el navegador de tu celular, escribe:
   ```
   http://NOMBRE-DE-TU-PC:3000
   ```
   (o usa la IP `100.x.y.z:3000` que muestra Tailscale).
2. Para que los **enlaces que llegan por Telegram** te abran directo desde fuera de la oficina, abre el archivo `.env` de IDI-IT y cambia:
   ```env
   APP_PUBLIC_URL="http://NOMBRE-DE-TU-PC:3000"
   ```
   Luego reinicia el sistema ejecutando `npm run start:win` (`scripts\start.bat` en Windows) o `npm run start:linux` (`scripts/start.sh` en Linux).

## Opcional: Activar HTTPS automático
Si quieres candado verde HTTPS dentro de tu red Tailscale, ejecuta una sola vez en la PC servidor:
```powershell
tailscale serve --bg 3000
```
Tailscale te dará una dirección `https://nombre-pc.tailXXXX.ts.net` que puedes poner en `APP_PUBLIC_URL`.
