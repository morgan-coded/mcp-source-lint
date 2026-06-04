/** The rule registry. v1 ships the two deterministic, differentiated rules. */
import type { Rule } from "../core/types.js";
import { noConsoleOnStdio } from "./noConsoleOnStdio.js";
import { requireToolInputSchema } from "./requireToolInputSchema.js";

export const RULES: Rule[] = [noConsoleOnStdio, requireToolInputSchema];

export { noConsoleOnStdio, requireToolInputSchema };
