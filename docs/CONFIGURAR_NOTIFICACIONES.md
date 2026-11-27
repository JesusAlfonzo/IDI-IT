# Guía: Configurar Notificaciones (Telegram + Gmail)

Puedes hacer todo desde la pantalla **Configuración** dentro de IDI-IT, sin editar código.

---

## 1. Bot de Telegram (alertas al instante en tu celular)

1. Abre Telegram y busca a **@BotFather** (cuenta verificada con tilde azul).
2. Envíale `/newbot`.
3. Te pedirá un nombre visible (ejemplo: `Alertas IDI-IT`) y un usuario terminado en `bot` (ejemplo: `mi_empresa_idi_it_bot`).
4. @BotFather te responderá con un **Token** parecido a:
   `7123456789:AAHxxxxxxxxxxxxxxxxxxxxxxxxxxxxx`
5. En IDI-IT, ve a **Configuración → Telegram**, pega ese Token y pulsa **Guardar Bot**.
6. Pulsa **Vincular mi Telegram**, abre el enlace que aparece (o busca tu bot y envía `/start IDI-XXXXXX`) y luego pulsa **Verificar ahora**.
7. Pulsa **Enviar mensaje de prueba**. Deberías recibir un mensaje al segundo.

> **Nota para el técnico de apoyo:** cuando entre con su usuario, puede vincular su propio Telegram para recibir alertas también.

---

## 2. Correo Gmail / Google Workspace (respaldo y resumen diario)

Google no permite usar tu contraseña normal en aplicaciones externas; necesitas una **Contraseña de aplicación**:

1. Asegúrate de tener activa la **Verificación en 2 pasos** en tu cuenta Google (Seguridad → Verificación en 2 pasos).
2. Entra a [https://myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords).
3. Escribe el nombre `IDI-IT` y pulsa **Crear**.
4. Google te mostrará una clave de **16 letras** (ejemplo: `abcd efgh ijkl mnop`).
5. En IDI-IT, ve a **Configuración → Correo Gmail**, escribe tu correo y pega esa clave de 16 letras.
6. Pulsa **Guardar Gmail** y luego **Enviar correo de prueba**.

> Si usas Google Workspace y la página de Contraseñas de aplicación dice que no está disponible, el administrador de Google Workspace debe habilitar "Permitir que los usuarios activen la verificación en 2 pasos" en la Consola de Administración.
