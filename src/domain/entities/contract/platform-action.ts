import { z } from "zod";
import { RunsSchema } from "./platform-capability.ts";
import { ActionSchema } from "./request.ts";

/** An action that the platform offers in its MCP servers. One that does not say it is free needs an OK. */
export const PlatformActionSchema = ActionSchema.extend({
  /** The kinds of run that may use it; the silent notes of a group only when it names them. */
  runs: RunsSchema,
}).readonly();
export type PlatformAction = z.infer<typeof PlatformActionSchema>;

/** All the actions of a platform. They take the place of the ones that it declared before. */
export const PutPlatformActionsSchema = z.strictObject({
  actions: z.array(PlatformActionSchema).refine(
    (actions) => new Set(actions.map(({ name }) => name)).size === actions.length,
    "An action is declared once.",
  ),
});
export type PutPlatformActions = z.output<typeof PutPlatformActionsSchema>;
export type PutPlatformActionsInput = z.input<typeof PutPlatformActionsSchema>;
