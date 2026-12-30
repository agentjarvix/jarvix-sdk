import { z } from "zod";
import { fitsBytes, RouteBodySchema } from "./bounded-json.ts";
import { NameSchema } from "./values.ts";

const anySite = "https://application.invalid";

/** Whether a browser on any site would call this path there, exactly as it is written. */
function staysOnItsSite(path: string): boolean
{
  const url = URL.parse(path, anySite);
  return url !== null && url.origin === anySite && `${url.pathname}${url.search}` === path
    && !path.includes("//");
}

/** One of the application's own routes: `/agents/1`, with no site, no `..` and no `//`. */
export const RoutePathSchema = z.string().max(2_000).refine(staysOnItsSite, "Not the path of a route");

const changesSize = "The changes are too large.";
const actionFields = {
  route: z.strictObject({ method: z.enum(["POST", "PUT", "PATCH", "DELETE"]), path: RoutePathSchema }),
  /**
   * What the page sends to the route, as it is. The version of what changes goes here too, for the route to refuse an
   * old proposal, or one that was already accepted.
   */
  body: RouteBodySchema.optional(),
};
const changeFields = {
  /** What changes, as the person knows it. */
  label: NameSchema,
  /** Ready to be shown, and empty when there was nothing or nothing stays. */
  before: z.string(),
  after: z.string(),
};

/**
 * Something that an application's own tool proposes to the person, who does it with a button of the page, by their own
 * session. The tool returns it as `action` in its structured content. The Runtime takes it to the page as it came, does
 * not carry it out, and no model writes any of it. The tool makes the changes from the same data as the body.
 */
export const ProposedActionSchema = z.strictObject({
  ...actionFields,
  changes: z.array(z.strictObject(changeFields)).min(1).max(50).refine(fitsBytes, changesSize),
});
export type ProposedAction = z.infer<typeof ProposedActionSchema>;

/** The page calls only the routes that it lists itself: this says how an action is written, not that it is allowed. */
export const ReceivedProposedActionSchema = z.object({
  ...actionFields,
  route: z.object(actionFields.route.shape),
  changes: z.array(z.object(changeFields)).min(1),
});
export type ReceivedProposedAction = z.infer<typeof ReceivedProposedActionSchema>;
