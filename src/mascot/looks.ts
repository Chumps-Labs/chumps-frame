import { HOUSE_STYLES, STYLE_BY_ID, type HouseStyleId } from "@/presets/styles";

/** What the mascot can be made of: its own blue fur, or one of the house styles. */
export type Look = "fur" | HouseStyleId;

export const LOOKS: Look[] = ["fur", ...HOUSE_STYLES.map((style) => style.id)];

export const lookName = (look: Look) => (look === "fur" ? "blue fur" : STYLE_BY_ID[look].name);

export const nextLook = (look: Look) => LOOKS[(LOOKS.indexOf(look) + 1) % LOOKS.length];
