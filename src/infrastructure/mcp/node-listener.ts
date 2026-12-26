import { toNodeHandler } from "@modelcontextprotocol/node";
import type { IncomingMessage, ServerResponse } from "node:http";

type McpFetchHandler = Parameters<typeof toNodeHandler>[0];

/**
 * A request listener of `node:http` for an MCP handler. `toNodeHandler` takes a request whose `method` and `url` are
 * absent or a string, and Node's `IncomingMessage` has them as a string or undefined, which `exactOptionalPropertyTypes`
 * refuses: the request is passed on as what the adapter reads from it. The service has read its caller's access before.
 */
export function mcpRequestListener(
  handler: McpFetchHandler,
  options?: Parameters<typeof toNodeHandler>[1],
): (request: IncomingMessage, response: ServerResponse) => Promise<void>
{
  const adapt = toNodeHandler(handler, options);
  return (request, response) =>
    adapt(
      {
        headers: request.headers,
        ...(request.method === undefined ? {} : { method: request.method }),
        ...(request.url === undefined ? {} : { url: request.url }),
        [Symbol.asyncIterator]: () => request[Symbol.asyncIterator](),
      },
      response,
    );
}
