# Cómo probar UAM Connect en cualquier red Wi-Fi o Hotspot (Modo Desarrollo)

Esta guía explica cómo conectar la aplicación Android **UAM Connect (compilación DEBUG)** en tu teléfono físico **Samsung SM-A155M** al servidor local `backend_api` desde casa, un hotspot de Windows, el hotspot de otro teléfono o una red local compatible, **sin modificar el código fuente ni recompilar la app**.

> **Nota de seguridad:** La pantalla **Conexión de desarrollo** solo existe en compilaciones **DEBUG**. En compilaciones **RELEASE** queda deshabilitada y se exige HTTPS válido.

---

## 1. Cómo iniciar PostgreSQL

Verifica si PostgreSQL corre como servicio local de Windows o en Docker usando **PowerShell**:

### Opción A: Servicio de PostgreSQL en Windows
```powershell
Get-Service -Name "*postgres*"
```
Si el estado no es `Running`, inícialo (en una ventana de PowerShell con permisos adecuados):
```powershell
Start-Service -Name "postgresql-x64-16" # Usa el nombre exacto devuelto arriba
```

### Opción B: Contenedor Docker
Si utilizas contenedor local para PostgreSQL:
```powershell
docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"
```
Si está detenido, inicia únicamente tu servicio de base de datos sin borrar volúmenes (`docker start <nombre_contenedor>`).

---

## 2. Cómo iniciar `backend_api`

Abre **PowerShell** en la carpeta raíz del proyecto e inicia el backend:

```powershell
Set-Location D:\bolsa_trabajo_uam\backend_api
npm run dev
```

Al iniciar, `backend_api` escucha en todas las interfaces locales (`0.0.0.0:5000`) e imprime en consola las direcciones IPv4 activas, por ejemplo:

```text
Server is running on http://0.0.0.0:5000
Local network access:
 - http://192.168.1.12:5000
```

Para comprobar localmente en la laptop que responde antes de probar en el teléfono:

```powershell
Invoke-RestMethod -Uri "http://127.0.0.1:5000/api/auth/privacy-policy"
```

---

## 3. Cómo activar el Hotspot en Windows

1. Presiona `Win + I` para abrir **Configuración** → **Red e Internet** → **Zona con cobertura inalámbrica móvil**.
2. En **Compartir mi conexión de Internet desde**, elige tu conexión actual (o actívala si estás sin internet solo para probar red local).
3. Activa el interruptor **Zona con cobertura inalámbrica móvil**.
4. Haz clic en **Propiedades** / **Editar** si deseas ver el nombre de red Wi-Fi y su clave de acceso.

*(Si usas el hotspot de un segundo teléfono, simplemente enciéndelo y conecta tanto tu laptop como el Samsung a esa misma red).*

---

## 4. Cómo conectar el Samsung

1. En tu Samsung SM-A155M, abre **Ajustes → Conexiones → Wi-Fi**.
2. Conéctate a la misma red que tu laptop (tu Wi-Fi de casa, el Hotspot de Windows, el hotspot de otro teléfono o una red local compatible).
3. Desactiva temporalmente datos móviles si notas que Android prefiere datos móviles cuando el hotspot no tiene acceso a internet.

---

## 5. Cómo identificar la IPv4 correcta con `ipconfig`

Cuando cambias de red, **Windows asigna una IPv4 diferente** a cada adaptador. Ejecuta en PowerShell:

```powershell
ipconfig
```

Busca la sección del adaptador que corresponde a la red que estás usando:
- **Wi-Fi doméstico / Hotspot de otro teléfono / Wi-Fi compartido:** busca `Adaptador de LAN inalámbrica Wi-Fi` → `Dirección IPv4` (por ejemplo, `192.168.1.12` o `192.168.43.X`).
- **Hotspot móvil creado desde Windows:** busca `Adaptador de LAN inalámbrica Conexión de área local* ...` → `Dirección IPv4` (no asumas siempre la misma IP; copia exactamente la que muestre `ipconfig`).

> Ignora adaptadores `vEthernet (WSL)` o direcciones `169.254.x.x`.

También puedes listar rápidamente todas las IPv4 activas de la laptop en PowerShell:

```powershell
Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' } | Select-Object InterfaceAlias, IPAddress
```

---

## 6. Cómo introducir esa IP en la aplicación

1. Abre **UAM Connect (DEBUG)** en tu Samsung.
2. Toca el botón discreto **`DEV · ...`** (visible en Bienvenida, Selección de rol, Login de Participante y Login de Empresa) o entra a **Configuración → Desarrollo → Conexión de desarrollo**.
3. Selecciona un perfil según el entorno:
   - **Predeterminado**: comportamiento estándar de casa / detección automática.
   - **Casa**: tu red Wi-Fi doméstica (`http://192.168.1.12:5000/api/`).
   - **iPhone**: perfil preconfigurado para hotspot de iPhone (`http://172.20.10.2:5000/api/`).
   - **Hotspot**: punto de acceso Windows o de otro teléfono.
   - **Otra red**: red universitaria u otra LAN compatible.
4. Escribe la IPv4 obtenida con `ipconfig` usando el formato `http://<IPv4>:5000/api/` (también puedes escribir solo `<IPv4>:5000` y la app la normaliza automáticamente a `http://<IPv4>:5000/api/`).

---

## 7. Cómo comprobar conectividad

1. Dentro de **Conexión de desarrollo**, pulsa **Comprobar conexión** antes de guardar.
2. La app consulta el endpoint público `GET /api/auth/privacy-policy` **sin enviar tokens ni credenciales** y te indicará:
   - **Servidor conectado correctamente:** listo para usar.
   - **El servidor respondió, pero el registro no está disponible actualmente:** hay comunicación con el backend, aunque el registro esté pausado por aviso de privacidad.
   - **Backend no disponible / Servidor inaccesible / Tiempo de espera agotado:** revisa los pasos de la sección 10.
3. Cuando la prueba sea exitosa, pulsa **Guardar y usar**.

---

## 8. Cómo iniciar sesión

1. Regresa al login de **Participante** o **Empresa** y accede normalmente con tu cuenta de prueba.
2. Por seguridad, si ya tenías una sesión iniciada en otro servidor y cambias la IP del backend, la app cerrará la sesión anterior localmente para no enviar tu JWT a un servidor distinto; vuelve a iniciar sesión en el nuevo entorno.

---

## 9. Cómo regresar al perfil doméstico

Cuando vuelvas a tu casa:
1. Abre **Conexión de desarrollo**.
2. Selecciona **Casa** (o pulsa **Restaurar predeterminado** para limpiar el override DEBUG y volver a la configuración estándar `http://192.168.1.12:5000/api/`).
3. Pulsa **Comprobar conexión** para confirmar alcance y guarda.

---

## 10. Qué hacer si el servidor no responde

1. **Verifica que ambos dispositivos estén en la misma red Wi-Fi / Hotspot.**
2. **Verifica que `backend_api` siga ejecutándose** en el puerto `5000` (`Invoke-RestMethod http://127.0.0.1:5000/api/auth/privacy-policy`).
3. **Comprueba la IPv4 actual** con `ipconfig`; en algunos routers/hotspots cambia al reconectarse.
4. **Firewall de Windows:** cuando conectas una red nueva, Windows suele marcarla como *Pública* y bloquear puertos entrantes. Revisa si tu perfil de red de desarrollo permite tráfico local o permite Node.js en redes privadas.
5. **Redes universitarias o públicas (aislamiento de clientes):** muchas redes Wi-Fi institucionales bloquean la comunicación directa entre dos dispositivos (*AP / Client Isolation*). Si el ping o la prueba desde el Samsung falla aun con la IP correcta y el backend encendido, esa red no permite arquitectura local directa entre laptop y teléfono: usa **Hotspot** en su lugar.

---

## 11. Qué hacer si cambia la IP

1. Ejecuta `ipconfig` (o mira la consola de `npm run dev`) para ver la nueva IPv4.
2. En el Samsung abre **Conexión de desarrollo**, actualiza el campo del perfil activo (**Hotspot**, **Casa** u **Otra red**), toca **Comprobar conexión** y luego **Guardar y usar**. No necesitas recompilar ni reinstalar la app.

---

## 12. Qué funciones necesitan internet externo

En modo local (sin salida a internet, por ejemplo un hotspot sin datos), siguen funcionando:
- Registro, inicio de sesión, perfiles, vacantes, pasantías, postulaciones, notificaciones internas y flujos manuales.

Requieren conexión a internet externa desde el servidor o dispositivo:
- Asistencia de IA con **Gemini** (por ejemplo, mejorar descripciones). Si no hay internet o el proveedor devuelve indisponibilidad (como HTTP 503), la creación y edición manual de vacantes sigue funcionando normalmente.
- Envío real de correos **SMTP**, almacenamiento externo en **Cloudinary** o notificaciones push **Firebase/FCM**.

---

## 13. Cómo detener el entorno al terminar

1. En la terminal donde corre `backend_api`, presiona `Ctrl + C` (y confirma `S` si PowerShell lo solicita).
2. Si activaste el **Hotspot móvil** en Windows y ya no lo necesitas, desactívalo en **Configuración → Red e Internet → Zona con cobertura inalámbrica móvil**.
3. Si dejaste un perfil temporal seleccionado en la app y volverás al entorno de casa, toca **Restaurar predeterminado** en **Conexión de desarrollo**.
