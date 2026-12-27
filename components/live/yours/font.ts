import { Archivo } from "next/font/google";

/** The wide, heavy names some boards use. Its width axis is what lets a long name narrow instead of shrink. */
export const archivo = Archivo({ subsets: ["latin", "latin-ext"], weight: "variable", axes: ["wdth"], preload: false });
