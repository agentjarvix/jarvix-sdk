/** One event of a stream of Server-Sent Events. */
export interface StreamedEvent
{
  readonly name: string;
  /** Empty when the event has none. */
  readonly id: string;
  readonly data: string;
}

/** Reads the events of a response, whatever the pieces that the network brings them in. `alive` is called at each piece. */
export async function* readEventStream(
  body: ReadableStream<Uint8Array>,
  alive: () => void,
): AsyncGenerator<StreamedEvent, void, undefined>
{
  const decoder = new TextDecoder();
  const reader = body.getReader();
  let rest = "";
  let name = "";
  let id = "";
  let data: string[] = [];
  try
  {
    for (;;)
    {
      const { done, value } = await reader.read();
      // An event without its blank line did not arrive whole, so it is not one.
      if (done) return;
      alive();
      const lines = (rest + decoder.decode(value, { stream: true })).split("\n");
      rest = lines.pop() ?? "";
      for (const ended of lines)
      {
        const line = ended.endsWith("\r") ? ended.slice(0, -1) : ended;
        if (line === "")
        {
          if (data.length > 0) yield { name: name === "" ? "message" : name, id, data: data.join("\n") };
          [name, id, data] = ["", "", []];
          continue;
        }
        const colon = line.indexOf(":");
        const field = colon === -1 ? line : line.slice(0, colon);
        const content = colon === -1 ? "" : line.slice(colon + 1).replace(/^ /u, "");
        if (field === "event") name = content;
        else if (field === "id") id = content;
        else if (field === "data") data.push(content);
      }
    }
  }
  finally
  {
    await reader.cancel().catch(() => undefined);
  }
}
