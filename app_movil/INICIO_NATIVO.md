# Inicio nativo y transiciones de UAM Connect

El splash conserva el fondo blanco solicitado. Al terminar, el jaguar hace un
zoom de avance completo y revela la pantalla **Ingresar con su video original
`assets/videos/fondo_uam.mp4` y su overlay institucional**. No vuelve a encogerse
para aterrizar en el logo de la portada. El video anterior
`assets/videos/splashconnect.mov` se eliminó tras validar el reemplazo nativo.

## Recursos de marca

- `assets/logos/logoapp.png`: original de 1254 × 1254, conserva colores y degradados.
- `assets/logos/logo_outline.svg`: silueta con trazados reales, sin PNG incrustado.
- `assets/logos/logo_details.svg`: seis manchas del jaguar con sus huecos originales.
- `tool/generate_logo_outline.py`: extracción reproducible de ambos SVG.
- `assets/logos/logo.svg`: exportación monocroma recibida, incompleta; no se usa.
- `assets/fonts/`: cinco pesos locales de Poppins y licencia OFL.

Los trazos y el recorte son vectoriales. El relleno conserva el PNG de alta
resolución: no se dispone todavía del original vectorial oficial a color con
sus degradados. La silueta extraída coincide un 99,24% con el recurso original
(muestreo cada cuatro píxeles; salvo una muestra, diferencias a menos de 2 px del
borde). No se inventaron partes del jaguar.

## Secuencia

`BrandMotion` coordina el dibujo durante 1800 ms y la llegada durante 1100 ms:

1. Rejilla y guías discretas sobre blanco.
2. Contorno progresivo con `PathMetric.extractPath`, punta luminosa y estela.
3. Trazado de las manchas interiores y barrido diagonal opaco de color.
4. Brillo breve, retirada de las guías, nombre y texto secundario escalonados.
5. Anticipación y zoom continuo hacia una región sólida del jaguar. Su tamaño
   solo aumenta hasta cubrir el viewport, en orientación vertical u horizontal.
6. Fundido de la tinta ampliada hacia el video y su overlay; después aparecen
   título, descripción, logo, botón Ingresar y acceso Sobre Nosotros, en ese orden.
   Un reloj independiente de 1400 ms comienza al 78% del vuelo: cada elemento
   inicia 182 ms después del anterior y desacelera durante 672 ms. El logo también
   aparece con opacidad, desplazamiento y escala suave; ninguno queda estático
   mientras aparece el resto. El reloj continúa al terminar la ruta, sin comprimir
   cinco entradas en los últimos fotogramas del zoom.

El trazado y el zoom rondan 2,9 segundos, además de la precarga. La entrada
escalonada de la portada termina aproximadamente a los 4,1 segundos.
El zoom usa un pintor
con una capa acotada al viewport, sin crear un widget ni una textura del tamaño
del logo ampliado. Si la restauración de sesión tarda, la marca completa espera
el resultado. STUDENT, ALUMNI y COMPANY mantienen sus destinos habituales.

Los dos logins conservan su foto y diseño. El panel asciende desde el borde
inferior, seguido por los campos y botones, con un reloj compartido de 650 ms.
La transición de ruta usa opacidad para no duplicar ese desplazamiento. El panel
se adapta al espacio que deja el teclado y permite desplazar sus campos.

## Navegación de participantes y empresas

- `MotionRoute` y `MotionPage` aplican una política común a todas las rutas del
  router: avance lateral corto, formularios ascendentes, detalles como paneles
  y confirmaciones con escala sutil. El retorno también tiene transición.
- El tema aplica la misma política a los `MaterialPageRoute` fuera de GoRouter.
  Los flujos de foto de empresa y confirmación de postulación están integrados.
- `RetainedTabStack` mezcla opacidad y desplazamientos de 9 px durante 340 ms.
  Conserva formularios, filtros y scroll de las pestañas visitadas, y permite
  interrumpir una transición sin saltar de opacidad.
- Participantes usan esa pila en su panel. Empresas usan un `StatefulShellRoute`
  con navegadores por pestaña y la misma pila; la barra inferior permanece fija.
  Los Heroes de las pestañas inactivas se deshabilitan para evitar duplicados.
- Las raíces de las ramas de empresa no duplican la animación de la pila.

## Inicialización y movimiento reducido

`startupProvider` configura la red en paralelo con la animación. `sessionProvider`
espera la configuración antes de restaurar y validar el token. Se mantiene la
recuperación de errores y la protección de rutas.

Los pintores y las transiciones repintan sus capas sin reconstruir todos los
controles por fotograma. SVG, métricas, fuente e imagen se precargan. El video de Ingresar también se
inicializa durante el splash cuando no hay sesión; ambos comparten un proveedor
que libera su controlador al abandonar esas pantallas. Imagen,
códec, controladores, escuchas y temporizadores respetan sus ciclos de vida.

`MediaQuery.disableAnimations` elimina trazado, guías, brillo, zoom y entradas
escalonadas; muestra el contenido directamente y pausa el video y el carrusel.
El splash inicial de Flutter, Android (incluido Android 12+), iOS y web es blanco.
La portada que sigue utiliza el video, con texto e iconos del sistema claros.

## Validación

- Sesión tardía, roles, movimiento reducido, desmontaje y continuidad del zoom.
- Zoom monótono y cobertura de la silueta en pantallas pequeñas, grandes,
  horizontales y cuadradas; trazos y barrido de color opaco.
- Logins a 320×568, 375×667, 390×844, 430×932 y 768×1024, con teclado simulado
  de 280 px, campos editables y sin desbordamientos.
- Inventario de rutas, entrada/retorno a mitad de transición, cambios rápidos
  de pestaña, conservación de estado y barra de empresa persistente.
- Suite completa: **255 pruebas correctas**. Análisis estático sin incidencias
  y compilación web de depuración correcta. Grabación de Chrome sin excepciones
  de ejecución, con reproducción del video y su overlay comprobadas.

La continuidad con el splash del sistema, el rendimiento y el teclado real
requieren comprobación final en Android/iOS físico; no hay un dispositivo
conectado en este entorno Windows.

## Archivos principales

- `lib/features/auth/splash_screen.dart` y los widgets `brand_motion.dart`,
  `splash_blueprint.dart`, `uam_connect_mark.dart`, `welcome_transition.dart`,
  `auth_entrance.dart` y `brand_logo_data.dart`.
- `welcome_screen.dart`, `welcome_page_view.dart`, `login_screen_student.dart`
  y `company_login_screen.dart`.
- `lib/core/motion.dart`, `lib/core/widgets/retained_tab_stack.dart`,
  `lib/core/router.dart` y `lib/core/theme.dart`.
- Paneles de participante/empresa, catálogo de vacantes de participante,
  detalle de postulación y edición de foto de empresa.
- Proveedores de arranque/sesión y `welcome_video_provider.dart`, `lib/main.dart`,
  recursos de lanzamiento,
  fuentes, geometrías del logo y pruebas de inicio, movimiento y navegación.

En `test/student_settings_test.dart` se espera el renderizado del aviso antes
de desplazar su botón, evitando un clic fuera de pantalla. El resto de cambios
ajenos a este trabajo se conserva.
