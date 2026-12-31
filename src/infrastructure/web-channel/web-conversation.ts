import { z } from "zod";
import { type ReceivedStoredFile, ReceivedStoredFileSchema } from "../../domain/entities/contract/message.ts";
import {
  readWebEvent,
  ReceivedWebDailyLimitSchema,
  type ReceivedWebEvent,
  type SendWebMessage,
  type WebMessageContent,
  type WebMessageContext,
} from "../../domain/entities/contract/web-channel.ts";
import { WebChannelRefused } from "../../domain/exceptions/web-channel/web-channel-refused.ts";
import { WebDailyLimitReached } from "../../domain/exceptions/web-channel/web-daily-limit-reached.ts";
import { WebEventUnreadable } from "../../domain/exceptions/web-channel/web-event-unreadable.ts";
import { readEventStream } from "./event-stream-reader.ts";

const RefusalSchema = z.object({ error: z.string() });

/** The Runtime gives a sign of life every 15 seconds, so after three without one the connection is gone. */
const silenceLimitMs = 45_000;
const firstWaitMs = 1_000;
const longestWaitMs = 30_000;
/** How many times a message is sent before the page is told that it did not go. */
const sendAttempts = 4;

export interface WebConversationConfiguration
{
  /** Where the Runtime is, without a slash at the end. */
  readonly runtimeUrl: string;
  /** Asks your own server for a new access and gives its token. Called again when one expires. */
  readonly access: () => Promise<string>;
  /** The number of the last message that the page already has. Without it, the conversation comes from its start. */
  readonly after?: number;
}

export interface WebTextToSend
{
  readonly text: string;
}
/** An option of the buttons, the list or the card of a message. */
export interface WebChoiceToSend
{
  readonly choice: Readonly<Record<"messageId" | "optionId", string>>;
}
/** An empty emoji takes the reaction back. */
export interface WebReactionToSend
{
  readonly reaction: Readonly<Record<"emoji" | "messageId", string>>;
}
export interface WebFileToSend
{
  /** What `upload` gave. */
  readonly file: Pick<ReceivedStoredFile, "fileId">;
  readonly caption?: string;
}
export interface WebSendOptions
{
  /** What the person has open on the page, for the answer to this message only: an `id` and up to 16 KB of your own. */
  readonly context?: WebMessageContext;
}
export type WebMessageToSend = WebTextToSend | WebChoiceToSend | WebReactionToSend | WebFileToSend;

/** The conversation of one person with the agent, on a page of an app. */
export interface WebConversation
{
  /**
   * What is said, from both sides and in order, and what the agent is doing. It connects again by itself and goes on
   * from the last message, with none lost or repeated, until `close`. Read it in one place only. Throws when the
   * Runtime refuses the page, or sends an event that cannot be read.
   */
  events(): AsyncGenerator<ReceivedWebEvent, void, undefined>;
  /**
   * Sends what the person wrote, picked or reacted with, and tries again by itself without sending it twice. Throws
   * `WebDailyLimitReached`, which says when they may write again, once they sent as many as the agent takes in a day.
   */
  send(message: WebMessageToSend, options?: WebSendOptions): Promise<void>;
  /** Hands over a file, for a message to carry. */
  upload(file: Blob, fileName?: string): Promise<ReceivedStoredFile>;
  download(fileId: string): Promise<Blob>;
  close(): void;
}

function contentOf(message: WebMessageToSend): WebMessageContent
{
  if ("text" in message) return { contentKind: "TEXT", text: message.text };
  if ("choice" in message) return { contentKind: "SELECTION", ...message.choice };
  if ("reaction" in message) return { contentKind: "REACTION", ...message.reaction };
  return {
    contentKind: "FILE",
    fileId: message.file.fileId,
    ...(message.caption === undefined ? {} : { caption: message.caption }),
  };
}

function isWorthTryingAgain(status: number): boolean
{
  return status === 408 || status === 429 || status >= 500;
}

async function refusalOf(response: Response): Promise<WebChannelRefused>
{
  const body: unknown = await response.json().catch(() => null);
  const limit = ReceivedWebDailyLimitSchema.safeParse(body);
  if (limit.success) return new WebDailyLimitReached(response.status, limit.data.error, limit.data.resetsAt);
  const refusal = RefusalSchema.safeParse(body);
  return new WebChannelRefused(response.status, refusal.success ? refusal.data.error : null);
}

/** Waits, or ends at once when the conversation closes. */
function pause(durationMs: number, closed: AbortSignal): Promise<void>
{
  return new Promise((resolve) =>
  {
    const end = () =>
    {
      clearTimeout(timer);
      closed.removeEventListener("abort", end);
      resolve();
    };
    const timer = setTimeout(end, durationMs);
    closed.addEventListener("abort", end, { once: true });
    if (closed.aborted) end();
  });
}

class FetchedWebConversation implements WebConversation
{
  private readonly closing = new AbortController();
  private token: Promise<string> | undefined;
  private last: number;

  constructor(private readonly configuration: WebConversationConfiguration)
  {
    this.last = configuration.after ?? 0;
  }

  async *events(): AsyncGenerator<ReceivedWebEvent, void, undefined>
  {
    const closed = this.closing.signal;
    let waitMs = firstWaitMs;
    while (!closed.aborted)
    {
      const connection = new AbortController();
      const stop = () => connection.abort();
      closed.addEventListener("abort", stop, { once: true });
      let silence = setTimeout(stop, silenceLimitMs);
      const alive = () =>
      {
        clearTimeout(silence);
        silence = setTimeout(stop, silenceLimitMs);
      };
      try
      {
        const response = await this.request("/web/v1/events", {
          headers: { Accept: "text/event-stream", "Last-Event-ID": String(this.last) },
          signal: connection.signal,
        });
        if (response.ok && response.body !== null)
        {
          for await (const { name, id, data } of readEventStream(response.body, alive))
          {
            waitMs = firstWaitMs;
            const event = readWebEvent(name, id, data);
            if (event === undefined) continue;
            if (event.type === "message")
            {
              if (event.number <= this.last) continue;
              this.last = event.number;
            }
            yield event;
          }
        }
        else if (!isWorthTryingAgain(response.status)) throw await refusalOf(response);
      }
      catch (error)
      {
        // Without the network, or without a new access, it waits and tries again.
        if (error instanceof WebChannelRefused || error instanceof WebEventUnreadable) throw error;
      }
      finally
      {
        clearTimeout(silence);
        closed.removeEventListener("abort", stop);
        connection.abort();
      }
      await pause(waitMs, closed);
      waitMs = Math.min(waitMs * 2, longestWaitMs);
    }
  }

  async send(message: WebMessageToSend, { context }: WebSendOptions = {}): Promise<void>
  {
    // Every attempt carries the same id, so the Runtime keeps only one message.
    const sent: SendWebMessage = {
      clientMessageId: crypto.randomUUID(),
      content: contentOf(message),
      ...(context === undefined ? {} : { context }),
    };
    const init = {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(sent),
      signal: this.closing.signal,
    };
    for (let attempt = 1;; attempt += 1)
    {
      const last = attempt === sendAttempts;
      try
      {
        const response = await this.request("/web/v1/messages", init);
        if (response.ok) return;
        const refusal = await refusalOf(response);
        // Hours away, unlike what a busy moment refuses with the same status.
        if (last || refusal instanceof WebDailyLimitReached || !isWorthTryingAgain(response.status))
        {
          throw refusal;
        }
      }
      catch (error)
      {
        if (last || error instanceof WebChannelRefused || this.closing.signal.aborted) throw error;
      }
      await pause(firstWaitMs * 2 ** (attempt - 1), this.closing.signal);
    }
  }

  async upload(file: Blob, fileName?: string): Promise<ReceivedStoredFile>
  {
    const query = fileName === undefined ? "" : `?fileName=${encodeURIComponent(fileName)}`;
    const response = await this.request(`/web/v1/files${query}`, {
      method: "POST",
      headers: { "Content-Type": file.type === "" ? "application/octet-stream" : file.type },
      body: file,
      signal: this.closing.signal,
    });
    if (!response.ok) throw await refusalOf(response);
    return ReceivedStoredFileSchema.parse(await response.json());
  }

  async download(fileId: string): Promise<Blob>
  {
    const response = await this.request(`/web/v1/files/${encodeURIComponent(fileId)}`, {
      signal: this.closing.signal,
    });
    if (!response.ok) throw await refusalOf(response);
    return response.blob();
  }

  close(): void
  {
    this.closing.abort();
  }

  /** Makes a request with the access. When it expired, a new one is asked for, once. */
  private async request(path: string, init: RequestInit): Promise<Response>
  {
    const used = this.access();
    const response = await this.fetch(path, init, await used);
    if (response.status !== 401) return response;
    await response.body?.cancel();
    // Another request may have asked for a new one already.
    if (this.token === used) this.token = undefined;
    return this.fetch(path, init, await this.access());
  }

  private access(): Promise<string>
  {
    if (this.token !== undefined) return this.token;
    const asked = this.configuration.access();
    this.token = asked;
    asked.catch(() =>
    {
      if (this.token === asked) this.token = undefined;
    });
    return asked;
  }

  private fetch(path: string, init: RequestInit, token: string): Promise<Response>
  {
    const headers = new Headers(init.headers);
    // Never in the address, which others keep.
    headers.set("Authorization", `Bearer ${token}`);
    return fetch(`${this.configuration.runtimeUrl}${path}`, {
      ...init,
      headers,
      cache: "no-store",
      credentials: "omit",
    });
  }
}

/** Opens the conversation of a person with the agent, on a page of an app. It runs in a browser. */
export function openWebConversation(configuration: WebConversationConfiguration): WebConversation
{
  return new FetchedWebConversation(configuration);
}
