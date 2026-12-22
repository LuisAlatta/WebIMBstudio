# IMB Studio

Sitio web de portafolio y servicios de **IMB Studio** construido con Astro 7.5.1. Las páginas en inglés y español se generan como HTML estático. Las animaciones y los controles interactivos se ejecutan en el navegador.

## Abrir en Windows

Haz doble clic en `Iniciar.cmd` y deja abierta la consola mientras uses la página. El iniciador instala las dependencias si faltan. Para detener el servidor usa Ctrl+C.

## Trabajar desde la terminal

Con Node.js 24 y npm instalados, ejecuta desde la carpeta del proyecto:

```sh
npm ci
npm run dev -- --open
```

- Inglés en [http://127.0.0.1:4321/](http://127.0.0.1:4321/) y [http://127.0.0.1:4321/en/](http://127.0.0.1:4321/en/)
- Español en [http://127.0.0.1:4321/es/](http://127.0.0.1:4321/es/)

## Compilar

```sh
npm run build
npm run preview
```

El resultado queda en `dist/`.

## Estructura

- `src/pages/` y `src/layouts/Studio.astro` definen las rutas (`/`, `/en/`, `/es/`) y el orden de las secciones.
- `src/components/` contiene las secciones y sus textos en inglés y español.
- `src/data/site.ts`, `src/data/en.json` y `src/data/es.json` contienen los datos de marca, contacto, proyectos, servicios, etapas, testimonios y preguntas frecuentes.
- `src/styles/global.css` controla los estilos en escritorio y móvil.
- `src/scripts/` gestiona la navegación, los carruseles, las animaciones, las partículas del footer (`imb studio`) y el asistente.
- `public/assets/` contiene el isotipo (`imb-mark.svg`) y los recursos gráficos.
