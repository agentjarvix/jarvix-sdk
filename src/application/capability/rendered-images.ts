import type { RequestContext } from "@mastra/core/request-context";
import { z } from "zod";

/** The images this run rendered, in the order they were numbered; only successful renders are here. */
export const richReplyRendersKey = "runtime.images.renders";

export const RenderedImageSchema = z.strictObject({
  imageNumber: z.int().positive(),
  mediaId: z.string().min(1),
});
export type RenderedImage = z.infer<typeof RenderedImageSchema>;

const RenderedImagesSchema = z.array(RenderedImageSchema).readonly();

/** Why the images the model named cannot be sent. */
export interface RenderedImageRefusal
{
  readonly refused: string;
}

/** The run's successful renders, in number order. */
export function renderedImages(requestContext: RequestContext | undefined): readonly RenderedImage[]
{
  const value: unknown = requestContext?.get(richReplyRendersKey);
  return value === undefined ? [] : RenderedImagesSchema.parse(value);
}

/**
 * The stored images the model named by number, in the order it named them; a refusal naming each number this run did
 * not render successfully.
 */
export function resolveRenderedImages(
  requestContext: RequestContext | undefined,
  numbers: readonly number[],
): readonly string[] | RenderedImageRefusal
{
  const rendered = renderedImages(requestContext);
  const unknown = numbers.filter((number) => !rendered.some((image) => image.imageNumber === number));
  if (unknown.length > 0)
  {
    const known = rendered.map((image) => image.imageNumber);
    return {
      refused: `Image ${unknown.join(", ")} was not rendered in this run${
        known.length === 0 ? "; no image was rendered" : `; the rendered images are ${known.join(", ")}`
      }. Nothing was sent.`,
    };
  }
  if (new Set(numbers).size !== numbers.length) return { refused: "Name each image once. Nothing was sent." };
  return numbers.map((number) =>
  {
    const image = rendered.find((entry) => entry.imageNumber === number);
    if (image === undefined) throw new Error("A resolved image is unavailable");
    return image.mediaId;
  });
}
