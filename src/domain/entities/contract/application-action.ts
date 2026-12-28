import { z } from "zod";
import { RunsSchema } from "./application-capability.ts";
import { ActionSchema } from "./request.ts";

/** An action that the application offers in its MCP servers. One that does not say it is free needs an OK. */
export const ApplicationActionSchema = ActionSchema.extend({
  /** The kinds of run that may use it; the silent notes of a group only when it names them. */
  runs: RunsSchema,
}).readonly();
export type ApplicationAction = z.infer<typeof ApplicationActionSchema>;

/** All the actions of an application. They take the place of the ones that it declared before. */
export const PutApplicationActionsSchema = z.strictObject({
  actions: z.array(ApplicationActionSchema).refine(
    (actions) => new Set(actions.map(({ name }) => name)).size === actions.length,
    "An action is declared once.",
  ),
});
export type PutApplicationActions = z.output<typeof PutApplicationActionsSchema>;
export type PutApplicationActionsInput = z.input<typeof PutApplicationActionsSchema>;
