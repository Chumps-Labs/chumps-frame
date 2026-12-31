import { isHouseStyle, isMedium, MEDIUM_BY_ID, type HouseStyleId, type StyleId } from "@/presets/styles";

/**
 * The engine look behind each house style. Four of them are made of hand-drawn,
 * sewn, printed or cut pictures, which the engine only gets right when a model
 * writes each shot's drawing; "drawn" turns that on.
 */
export const STYLE_LOOK: Record<HouseStyleId, { look: string; name: string; drawn: boolean }> = {
  draw: { look: "sketchbook", name: "Sketchbook", drawn: true },
  sew: { look: "needlework", name: "Needlework", drawn: true },
  print: { look: "print-shop", name: "Print shop", drawn: true },
  build: { look: "handmade", name: "Handmade", drawn: true },
  pour: { look: "gradient-pop", name: "Gradient pop", drawn: false },
  machine: { look: "machined", name: "Machined", drawn: false },
};

/** The style whose look a film has, as far as it can be picked. */
export const styleFor = (look: string | undefined): StyleId | undefined =>
  look ? ((Object.keys(STYLE_LOOK) as HouseStyleId[]).find((s) => STYLE_LOOK[s].look === look) ?? (isMedium(look) ? look : undefined)) : undefined;

/** The engine knows the other media by the names they have here. */
export const lookFor = (style: StyleId) =>
  isHouseStyle(style) ? STYLE_LOOK[style] : style !== "town" && isMedium(style) ? { look: style, name: MEDIUM_BY_ID[style].name, drawn: false } : null;
