import { Archivo_Black, Bebas_Neue, Comfortaa, Lato, Merriweather, Montserrat, Open_Sans, Oswald, Roboto, Roboto_Condensed } from "next/font/google";
import type { SheetFont } from "@/lib/live/sheet";

// The typefaces an uploaded sheet can be drawn in (lib/live/sheet.ts). Served
// by us (next/font), and fetched only by a board that uses one (preload off).
const archivoBlack = Archivo_Black({ subsets: ["latin"], weight: "400", preload: false });
const bebasNeue = Bebas_Neue({ subsets: ["latin"], weight: "400", preload: false });
const comfortaa = Comfortaa({ subsets: ["latin"], weight: ["400", "700"], preload: false });
const lato = Lato({ subsets: ["latin"], weight: ["400", "700"], preload: false });
const merriweather = Merriweather({ subsets: ["latin"], weight: ["400", "700"], preload: false });
const montserrat = Montserrat({ subsets: ["latin"], weight: ["400", "700"], preload: false });
const openSans = Open_Sans({ subsets: ["latin"], weight: ["400", "700"], preload: false });
const oswald = Oswald({ subsets: ["latin"], weight: ["400", "700"], preload: false });
const roboto = Roboto({ subsets: ["latin"], weight: ["400", "700"], preload: false });
const robotoCondensed = Roboto_Condensed({ subsets: ["latin"], weight: ["400", "700"], preload: false });

export const SHEET_FONTS: Record<SheetFont, string | undefined> = {
  plain: undefined,
  arial: "Arial, Helvetica, sans-serif",
  verdana: "Verdana, Geneva, sans-serif",
  georgia: "Georgia, serif",
  times: '"Times New Roman", Times, serif',
  courier: '"Courier New", Courier, monospace',
  impact: "Impact, Haettenschweiler, sans-serif",
  "comic-sans": '"Comic Sans MS", "Comic Sans", cursive',
  "archivo-black": archivoBlack.style.fontFamily,
  oswald: oswald.style.fontFamily,
  "bebas-neue": bebasNeue.style.fontFamily,
  roboto: roboto.style.fontFamily,
  "roboto-condensed": robotoCondensed.style.fontFamily,
  "open-sans": openSans.style.fontFamily,
  lato: lato.style.fontFamily,
  montserrat: montserrat.style.fontFamily,
  comfortaa: comfortaa.style.fontFamily,
  merriweather: merriweather.style.fontFamily,
};
