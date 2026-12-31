import { once } from "node:events";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { json } from "node:stream/consumers";
import { ReceivedOutboxEventSchema as PublishedOutboxEventSchema } from "published-sdk/contract";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  ChannelSchema,
  type Message,
  MessageSchema,
  type ProposedAction,
  ProposedActionSchema,
  ReceivedMessageSchema,
  SendWebMessageSchema,
  WebActivitySchema,
  WebConversationStateSchema,
  WebOriginsSchema,
} from "../src/domain/entities/contract/index.ts";
import {
  openWebConversation,
  type ReceivedWebEvent,
  WebChannelRefused,
  type WebConversation,
  WebDailyLimitReached,
  WebEventUnreadable,
} from "../src/infrastructure/web-channel/index.ts";

const messageId = "0199a000-0000-7000-8000-000000000070";
const file = { fileId: "0199a000-0000-7000-8000-000000000071", contentType: "image/png", byteSize: 3 };
const choices = [{ id: "YES", label: "Yes" }, { id: "NO", label: "No" }];
const base: Message = {
  groupId: null,
  messageId,
  occurredAt: "2026-12-30T12:00:00Z",
  person: {
    personId: "0199a000-0000-7000-8000-000000000072",
    externalPersonId: "ana",
    name: "Ana",
    address: { channel: "WEB", address: "0199a000-0000-7000-8000-000000000072" },
  },
  direction: "OUTBOUND",
  content: { contentKind: "TEXT", text: "Hello" },
};
const contents = [
  { contentKind: "BUTTONS", text: "Friday?", footer: "Or write it", choices },
  {
    contentKind: "LIST",
    title: "Options",
    description: "Which day?",
    openingLabel: "See options",
    sections: [{ title: "Days", rows: [{ id: "1", label: "Monday", description: "At 9" }] }],
  },
  { contentKind: "CARD", image: file, text: "This one?", choices },
  { contentKind: "POLL", question: "Which days?", options: ["Monday", "Friday"], selectionCount: 2 },
  { contentKind: "SELECTION", messageId, optionId: "YES", label: "Yes" },
  { contentKind: "REACTION", messageId, emoji: "" },
];

const proposed: ProposedAction = {
  route: { method: "PATCH", path: "/api/agents/1" },
  body: { hours: { start: "09:00", end: "18:00" }, version: 4 },
  changes: [{ label: "Hours", before: "8h to 17h", after: "9h to 18h" }],
};

describe("the messages of a conversation", () =>
{
  it.each(contents)("carries a $contentKind as it is", (content) =>
  {
    const message = { ...base, content };
    expect(MessageSchema.parse(message)).toEqual(message);
    expect(ReceivedMessageSchema.parse(message)).toEqual(message);
    expect(ReceivedMessageSchema.parse({ ...message, content: { ...content, addedLater: true } })).toEqual(
      message,
    );
    expect(MessageSchema.safeParse({ ...message, content: { ...content, addedLater: true } }).success).toBe(
      false,
    );
  });

  it("names each option once, and asks for no more options than there are", () =>
  {
    const twice = [choices[0], choices[0]];
    const row = { id: "1", label: "Monday" };
    for (
      const content of [
        { contentKind: "BUTTONS", text: "Friday?", choices: twice },
        { contentKind: "CARD", image: file, text: "This one?", choices: twice },
        {
          contentKind: "LIST",
          title: "Options",
          description: "Which day?",
          openingLabel: "See",
          sections: [{ title: "A", rows: [row] }, { title: "B", rows: [row] }],
        },
        { contentKind: "POLL", question: "Which?", options: ["Monday"], selectionCount: 2 },
      ]
    ) expect(MessageSchema.safeParse({ ...base, content }).success).toBe(false);
  });

  it("carries with a text what an app's tool proposed, and only the text when it cannot be read whole", () =>
  {
    const message = { ...base, content: { contentKind: "TEXT", text: "Shall I?", action: proposed } };
    expect(MessageSchema.parse(message)).toEqual(message);
    const readWith = (action: unknown) =>
      ReceivedMessageSchema.parse({ ...message, content: { ...message.content, action } }).content;
    expect(readWith({ ...proposed, addedLater: true })).toEqual(message.content);
    for (
      const unreadable of [
        { ...proposed, route: { method: "ADDED_LATER", path: "/agents/1" } },
        { ...proposed, route: { method: "POST", path: "https://other.example.com" } },
        { ...proposed, changes: [{ label: "Hours" }] },
      ]
    ) expect(readWith(unreadable)).toEqual({ contentKind: "TEXT", text: "Shall I?" });
  });

  it("proposes only a route of the app itself, and shows what changes", () =>
  {
    const accepts = (changes: object) => ProposedActionSchema.safeParse({ ...proposed, ...changes }).success;
    const goesTo = (path: string) => accepts({ route: { method: "POST", path } });
    expect(goesTo("/api/agents/1/off?reason=holiday")).toBe(true);
    for (
      const elsewhere of [
        "",
        "agents/1",
        "//other.example.com",
        "/\\other.example.com",
        "/\t/other.example.com",
        "https://other.example.com/agents/1",
        "/agents/../accounts/1",
        "/agents/%2e%2E/accounts/1",
        "/agents//1",
        "/agents/1#top",
      ]
    ) expect(goesTo(elsewhere)).toBe(false);
    expect(accepts({ route: { method: "GET", path: "/agents/1" } })).toBe(false);
    expect(accepts({ body: undefined })).toBe(true);
    expect(accepts({ body: { text: "a".repeat(17_000) } })).toBe(false);
    expect(accepts({ changes: [] })).toBe(false);
    expect(accepts({ changes: [{ label: "Hours", before: "", after: "a".repeat(17_000) }] })).toBe(false);
    expect(accepts({ contextId: "1" })).toBe(false);
  });

  it("reads a kind and a channel added later as unknown", () =>
  {
    const read = ReceivedMessageSchema.parse({
      ...base,
      person: { ...base.person, address: { channel: "ADDED_LATER", address: "x" } },
      content: { contentKind: "ADDED_LATER", other: 1 },
    });
    expect(read.content).toEqual({ contentKind: "UNKNOWN" });
    expect(read.person?.address.channel).toBe("UNKNOWN");
    expect(ChannelSchema.options).toEqual(["WHATSAPP", "WEB"]);
  });

  it("is still read by an app on the published version, which knows neither the kinds nor the channel", () =>
  {
    const text = { contentKind: "TEXT", text: "Hello" };
    const whatsApp = { channel: "WHATSAPP", address: "+5511000000001" };
    const eventWith = (content: unknown, address: unknown): object => ({
      id: messageId,
      externalTenantId: "clinic-1",
      createdAt: base.occurredAt,
      workId: messageId,
      externalRequestId: null,
      sequence: 1,
      event: "MESSAGE_AFTER_CLOSE",
      payload: { message: { ...base, person: { ...base.person, address }, content } },
    });
    // It ignores the agent, which it does not know.
    expect(PublishedOutboxEventSchema.parse({ ...eventWith(text, whatsApp), externalAgentId: "reception" }))
      .toEqual(eventWith(text, whatsApp));
    for (const content of contents)
    {
      expect(PublishedOutboxEventSchema.parse(eventWith(content, whatsApp)))
        .toEqual(eventWith({ contentKind: "UNKNOWN" }, whatsApp));
    }
    expect(PublishedOutboxEventSchema.parse(eventWith({ ...text, action: proposed }, whatsApp)))
      .toEqual(eventWith(text, whatsApp));
    expect(PublishedOutboxEventSchema.parse(eventWith(text, base.person?.address)))
      .toEqual(eventWith(text, { ...base.person?.address, channel: "UNKNOWN" }));
  });

  it("takes the context of a page with an id, of up to 16 KB", () =>
  {
    const accepts = (context: unknown) =>
      SendWebMessageSchema.safeParse({
        clientMessageId: crypto.randomUUID(),
        content: { contentKind: "TEXT", text: "Hi" },
        context,
      }).success;
    expect(accepts(undefined)).toBe(true);
    expect(accepts({ id: "1", anything: [{ of: "the app" }] })).toBe(true);
    // Measured in bytes, and not in characters.
    expect(accepts({ id: "1", text: "é".repeat(8_000) })).toBe(true);
    for (
      const wrong of [
        {},
        { id: "" },
        { id: "a".repeat(65) },
        { id: 1 },
        [],
        "1",
        { id: "1", text: "é".repeat(8_200) },
      ]
    ) expect(accepts(wrong)).toBe(false);
  });

  it("takes only the origins of sites, each once", () =>
  {
    const accepts = (...origins: string[]) => WebOriginsSchema.safeParse({ origins }).success;
    expect(accepts()).toBe(true);
    expect(accepts("https://app.example.com", "http://localhost:3000")).toBe(true);
    for (
      const wrong of ["*", "null", "https://app.example.com/", "https://app.example.com/a", "app.example.com"]
    )
    {
      expect(accepts(wrong)).toBe(false);
    }
    expect(accepts("https://app.example.com", "https://app.example.com")).toBe(false);
  });

  it("says what the agent does, or that it stopped", () =>
  {
    for (const text of ["Reading your site", null])
    {
      expect(WebActivitySchema.parse({ text })).toEqual({ text });
    }
    expect(WebActivitySchema.safeParse({ text: "" }).success).toBe(false);
  });

  it("says who has the conversation, and since when only while the team has it", () =>
  {
    const since = "2026-12-30T12:00:00.000Z";
    for (const state of [{ withTeam: true, since }, { withTeam: false, since: null }])
    {
      expect(WebConversationStateSchema.parse(state)).toEqual(state);
    }
    for (const wrong of [{ withTeam: true, since: null }, { withTeam: false, since }, { withTeam: true }])
    {
      expect(WebConversationStateSchema.safeParse(wrong).success).toBe(false);
    }
  });
});

type Answer = (request: IncomingMessage, response: ServerResponse) => void | Promise<void>;

describe("a conversation on a page", () =>
{
  let server: Server | undefined;
  let conversation: WebConversation | undefined;
  afterEach(async () =>
  {
    conversation?.close();
    server?.closeAllConnections();
    if (server !== undefined) await new Promise((resolve) => server?.close(resolve));
    server = undefined;
  });

  /** A Runtime that gives each request the next of these answers, and the last one from then on. */
  async function open(answers: readonly Answer[], access = () => Promise.resolve("first"), after?: number)
  {
    const requests: IncomingMessage[] = [];
    server = createServer((request, response) =>
    {
      const answer = answers[Math.min(requests.length, answers.length - 1)];
      requests.push(request);
      void answer?.(request, response);
    }).listen(0, "127.0.0.1");
    await once(server, "listening");
    const address = server.address();
    if (address === null || typeof address === "string") throw new Error("Missing TCP address");
    conversation = openWebConversation({
      runtimeUrl: `http://127.0.0.1:${String(address.port)}`,
      access,
      ...(after === undefined ? {} : { after }),
    });
    return { conversation, requests };
  }
  const told = (number: number) =>
    `id: ${String(number)}\nevent: message\ndata: ${JSON.stringify({ ...base, addedLater: true })}\n\n`;
  /** Sends these pieces and, unless it stays open, ends. */
  const stream =
    (pieces: readonly (string | Buffer)[], staysOpen = false): Answer => async (_request, response) =>
    {
      response.writeHead(200, { "Content-Type": "text/event-stream" });
      for (const piece of pieces)
      {
        response.write(piece);
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
      if (!staysOpen) response.destroy();
    };
  const refuse = (status: number, error = "refused"): Answer => (_request, response) =>
  {
    response.writeHead(status, { "Content-Type": "application/json" }).end(JSON.stringify({ error }));
  };

  async function read(from: WebConversation, count: number): Promise<readonly ReceivedWebEvent[]>
  {
    const events: ReceivedWebEvent[] = [];
    for await (const event of from.events())
    {
      events.push(event);
      if (events.length === count) break;
    }
    return events;
  }
  const numbers = (events: readonly ReceivedWebEvent[]) =>
    events.map((event) => event.type === "message" ? event.number : event.type);

  it("goes on from the last message when the connection drops, with nothing repeated", async () =>
  {
    const { conversation, requests } = await open(
      [
        stream([told(3), told(4), told(5).slice(0, -1)]),
        stream([told(4), told(5), told(6)], true),
      ],
      undefined,
      2,
    );
    expect(numbers(await read(conversation, 4))).toEqual([3, 4, 5, 6]);
    expect(requests.map(({ headers }) => headers["last-event-id"])).toEqual(["2", "4"]);
    expect(requests.map(({ url }) => url)).toEqual(["/web/v1/events", "/web/v1/events"]);
    expect(requests[0]?.headers.authorization).toBe("Bearer first");
  });

  it("ignores an event and a field added later, and signs of life", async () =>
  {
    const { conversation } = await open([stream([
      ": alive\n\n",
      "event: notes\nid: 9\ndata: {\"any\":1}\n\n",
      "event: added-later\ndata: not even json\n\n",
      "event: activity\ndata: {\"text\":\"Reading your site\",\"more\":1}\n\n",
      "event: conversation\ndata: {\"withTeam\":true,\"since\":\"2026-12-30T12:00:00.000Z\",\"more\":1}\n\n",
      told(1),
    ], true)]);
    const events = await read(conversation, 3);
    expect(events).toEqual([
      { type: "activity", text: "Reading your site" },
      { type: "conversation", withTeam: true, since: "2026-12-30T12:00:00.000Z" },
      { type: "message", number: 1, message: base },
    ]);
  });

  it("ignores the parts and fields added later to a message, and goes on after a kind that it does not know", async () =>
  {
    const arrived = (number: number, message: unknown) =>
      `id: ${String(number)}\nevent: message\ndata: ${JSON.stringify(message)}\n\n`;
    const text = { contentKind: "TEXT", text: "Hello" };
    const buttons = { contentKind: "BUTTONS", text: "Friday?", choices };
    const parts = [{ type: "ADDED_LATER", values: { name: "Clinic" } }];
    const { conversation, requests } = await open([stream([
      arrived(1, { ...base, content: { ...text, parts }, context: { page: "agent" } }),
      arrived(2, {
        ...base,
        content: { ...buttons, parts, choices: choices.map((choice) => ({ ...choice, icon: "check" })) },
      }),
      arrived(3, { ...base, content: { contentKind: "ADDED_LATER", parts } }),
      arrived(4, { ...base, content: text }),
    ], true)]);
    expect(await read(conversation, 4)).toEqual([
      { type: "message", number: 1, message: { ...base, content: text } },
      { type: "message", number: 2, message: { ...base, content: buttons } },
      { type: "message", number: 3, message: { ...base, content: { contentKind: "UNKNOWN" } } },
      { type: "message", number: 4, message: { ...base, content: text } },
    ]);
    expect(requests).toHaveLength(1);
  });

  it("reads an event cut anywhere, with either end of line", async () =>
  {
    const text = JSON.stringify({ text: "Lendo a página…" });
    const bytes = Buffer.from(`event: activity\r\ndata: ${text}\r\n\r\n`);
    const { conversation } = await open([stream([...bytes].map((byte) => Buffer.from([byte])), true)]);
    expect(await read(conversation, 1)).toEqual([{ type: "activity", text: "Lendo a página…" }]);
  });

  it("asks for a new access when one expires, once for the requests that wait for it", async () =>
  {
    const access = vi.fn().mockResolvedValueOnce("first").mockResolvedValue("second");
    const { conversation } = await open([(request, response) =>
    {
      response.writeHead(request.headers.authorization === "Bearer second" ? 202 : 401).end();
    }], access);
    await Promise.all([conversation.send({ text: "One" }), conversation.send({ text: "Two" })]);
    expect(access).toHaveBeenCalledTimes(2);
  });

  it("stops when the Runtime refuses the page", async () =>
  {
    const { conversation, requests } = await open([refuse(403, "access_of_another")]);
    await expect(read(conversation, 1)).rejects.toMatchObject({ status: 403, code: "access_of_another" });
    await expect(conversation.send({ text: "Hello" })).rejects.toBeInstanceOf(WebChannelRefused);
    expect(requests).toHaveLength(2);
  });

  it.each([
    ["no JSON", "id: 7\nevent: message\ndata: {\"messageId\":\n\n", "message 7"],
    ["another message", "id: 7\nevent: message\ndata: {}\n\n", "message 7"],
    ["no number", told(1).replace("id: 1", "id: x"), "message x"],
    ["another activity", "event: activity\ndata: {}\n\n", "activity"],
    ["another conversation", "event: conversation\ndata: {}\n\n", "conversation"],
  ])("ends at an event with %s, and does not ask for it again", async (_what, unreadable, named) =>
  {
    const { conversation, requests } = await open([stream([told(1), unreadable, told(8)], true)]);
    const events = conversation.events();
    expect((await events.next()).value).toMatchObject({ number: 1 });
    const failed = await events.next().catch((error: unknown) => error);
    expect(failed).toBeInstanceOf(WebEventUnreadable);
    expect(String(failed)).toContain(`(${named})`);
    expect(await events.next()).toEqual({ done: true, value: undefined });
    // Longer than the first wait before it connects again.
    await new Promise((resolve) => setTimeout(resolve, 1_200));
    expect(requests).toHaveLength(1);
  });

  it("sends again with the same id what may not have arrived", async () =>
  {
    const sent: unknown[] = [];
    const keep = (then: Answer): Answer => async (request, response) =>
    {
      sent.push(await json(request));
      await then(request, response);
    };
    const { conversation } = await open([
      keep((_request, response) => void response.destroy()),
      keep(refuse(503)),
      keep(refuse(202)),
    ]);
    await conversation.send({ text: "Hello" });
    expect(sent).toHaveLength(3);
    expect(new Set(sent.map((message) => SendWebMessageSchema.parse(message).clientMessageId)).size).toBe(1);
  });

  it("sends with a message what is open on the page, and nothing when the page does not say", async () =>
  {
    const sent: unknown[] = [];
    const { conversation } = await open([async (request, response) =>
    {
      sent.push(SendWebMessageSchema.parse(await json(request)).context);
      response.writeHead(202).end();
    }]);
    const context = { id: "1", page: "/agents/1", fields: [{ name: "name", value: "Ana", required: true }] };
    await conversation.send({ text: "Fill it in" }, { context });
    await conversation.send({ text: "Thanks" });
    expect(sent).toEqual([context, undefined]);
  });

  it("says when the person may write again after the messages of a day, without insisting", async () =>
  {
    const resetsAt = "2026-12-31T15:00:00Z";
    const { conversation, requests } = await open([(_request, response) =>
    {
      response.writeHead(429, { "Retry-After": "3600" }).end(
        JSON.stringify({ error: "daily_limit", resetsAt }),
      );
    }]);
    const refusal = await conversation.send({ text: "One more" }).catch((error: unknown) => error);
    expect(refusal).toBeInstanceOf(WebDailyLimitReached);
    expect(refusal).toBeInstanceOf(WebChannelRefused);
    expect(refusal).toMatchObject({ status: 429, code: "daily_limit", resetsAt });
    expect(requests).toHaveLength(1);
  });

  it("sends each kind of message as the contract has it, and hands files over", async () =>
  {
    const sent: unknown[] = [];
    const { conversation, requests } = await open([async (request, response) =>
    {
      if (request.url?.startsWith("/web/v1/files?") === true) response.end(JSON.stringify(file));
      else if (request.method === "GET") response.end("png");
      else
      {
        sent.push(SendWebMessageSchema.parse(await json(request)).content);
        response.writeHead(202).end();
      }
    }]);
    await conversation.send({ choice: { messageId, optionId: "YES" } });
    await conversation.send({ reaction: { messageId, emoji: "👍" } });
    const stored = await conversation.upload(new Blob(["png"], { type: "image/png" }), "a b.png");
    expect(stored).toEqual(file);
    await conversation.send({ file: stored, caption: "Look" });
    expect(await (await conversation.download(file.fileId)).text()).toBe("png");
    expect(sent).toEqual([
      { contentKind: "SELECTION", messageId, optionId: "YES" },
      { contentKind: "REACTION", messageId, emoji: "👍" },
      { contentKind: "FILE", fileId: file.fileId, caption: "Look" },
    ]);
    expect(requests.map(({ url }) => url)).toContain("/web/v1/files?fileName=a%20b.png");
  });

  it("ends when the page closes it", async () =>
  {
    const { conversation } = await open([stream([told(1)], true)]);
    const events = conversation.events();
    expect((await events.next()).done).toBe(false);
    const next = events.next();
    conversation.close();
    expect(await next).toEqual({ done: true, value: undefined });
  });
});
