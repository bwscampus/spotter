// next/font/google is filled in by Next's own compiler; in Vitest (vitest.config.ts) each font is just its name.
const named = (family: string) => () => ({ className: "", style: { fontFamily: family } });
export const Archivo = named("Archivo");
export const Archivo_Black = named("Archivo Black");
export const Bebas_Neue = named("Bebas Neue");
export const Comfortaa = named("Comfortaa");
export const Lato = named("Lato");
export const Merriweather = named("Merriweather");
export const Montserrat = named("Montserrat");
export const Open_Sans = named("Open Sans");
export const Oswald = named("Oswald");
export const Roboto = named("Roboto");
export const Roboto_Condensed = named("Roboto Condensed");
export const Barlow_Condensed = named("Barlow Condensed");
