import type { Look } from "../looks";
import { build } from "./build";
import { draw } from "./draw";
import { fur } from "./fur";
import { machine } from "./machine";
import type { Suit } from "./parts";
import { pour } from "./pour";
import { print } from "./print";
import { sew } from "./sew";

const BUILDERS: Record<Look, (light: boolean) => Suit> = { fur, draw, sew, print, build, pour, machine };

export const buildSuit = (look: Look, light = false): Suit => BUILDERS[look](light);
