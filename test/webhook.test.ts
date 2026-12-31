import { randomBytes } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { outboxEventHeaders, OutboxEventNameSchema } from "../src/domain/entities/contract/index.ts";
import {
  EventEnvelopeSchema,
  nextWebhookAttempt,
  readWebhookSecrets,
  ReceivedTeamUnansweredNoticeSchema,
  signWebhook,
  TeamUnansweredNoticeSchema,
  verifyWebhook,
  webhookHeaders,
  WebhookRefused,
  WebhookSecretInvalid,
} from "../src/infrastructure/webhook/index.ts";
import { publicAddress } from "../src/infrastructure/webhook/public-address.ts";
import events from "./fixtures/contract-0.4.0/events.json" with { type: "json" };

const ReceivedEnvelopeSchema = z.object(EventEnvelopeSchema.shape);

function secretOf(bytes: number): string
{
  return `whsec_${randomBytes(bytes).toString("base64")}`;
}

const id = "0199a000-0000-7000-8000-000000000107";
const body = JSON.stringify({ id, text: "Amanhã às 9" });
const oldSecret = secretOf(32);
const newSecret = secretOf(32);

function signed(secrets: readonly string[], sentAt = new Date()): Readonly<Record<string, string>>
{
  return signWebhook({ id, body, secrets, sentAt });
}

afterEach(() =>
{
  vi.useRealTimers();
});

describe("The envelope of a notice", () =>
{
  it("holds the common fields of every event of the Runtime", () =>
  {
    for (const event of events) expect(ReceivedEnvelopeSchema.safeParse(event).error).toBeUndefined();
    expect(outboxEventHeaders).toEqual(webhookHeaders);
  });

  it("carries an event of a service, with or without order", () =>
  {
    const event = {
      id,
      event: "REMINDER_DUE",
      externalTenantId: "home-7",
      externalAgentId: "reception",
      sequence: null,
      createdAt: "2026-12-24T12:00:00Z",
      payload: { title: "Water the plants" },
    };
    expect(EventEnvelopeSchema.parse(event)).toEqual(event);
    const { externalAgentId: _agent, ...ofTheTenant } = event;
    expect(EventEnvelopeSchema.parse(ofTheTenant)).toEqual(ofTheTenant);
    expect(EventEnvelopeSchema.safeParse({ ...event, sequence: 3 }).success).toBe(true);
    expect(EventEnvelopeSchema.safeParse({ ...event, createdAt: "2026-12-24T09:00:00-03:00" }).success)
      .toBe(false);
  });
});

describe("The notice of questions that wait for the team", () =>
{
  const notice = {
    id,
    event: "TEAM_UNANSWERED",
    externalTenantId: "pata-limpa",
    externalAgentId: "bia",
    sequence: null,
    createdAt: "2026-12-31T12:00:00Z",
    payload: { nobodyToAsk: 1, nobodyAnswered: 2, canAskSomeone: true },
  };
  const withText = {
    ...notice,
    payload: { ...notice.payload, question: "Does the bath include the nails?" },
  };

  it("has only how many wait, and no app is told that it exists", () =>
  {
    expect(TeamUnansweredNoticeSchema.parse(notice)).toEqual(notice);
    expect(TeamUnansweredNoticeSchema.safeParse(withText).success).toBe(false);
    expect(TeamUnansweredNoticeSchema.safeParse({ ...notice, sequence: 1 }).success).toBe(false);
    expect(OutboxEventNameSchema.options).not.toContain(notice.event);
  });

  it("is read without what a newer Runtime adds to it", () =>
  {
    expect(ReceivedTeamUnansweredNoticeSchema.parse({ ...withText, more: 1 })).toEqual(notice);
    expect(ReceivedTeamUnansweredNoticeSchema.safeParse({ ...notice, payload: {} }).success).toBe(false);
  });
});

describe("The signature of a notice", () =>
{
  it("follows the example that Standard Webhooks publishes", () =>
  {
    const headers = signWebhook({
      id: "msg_p5jXN8AQM9LWM0D4loKWxJek",
      body: "{\"test\": 2432232314}",
      secrets: ["whsec_MfKQ9r8GKYqrTwjUPD8ILPZIo2LaLaSw"],
      sentAt: new Date(1614265330_000),
    });
    expect(headers).toEqual({
      "webhook-id": "msg_p5jXN8AQM9LWM0D4loKWxJek",
      "webhook-timestamp": "1614265330",
      "webhook-signature": "v1,g0hM9SsE+OTPJTGt/tmIKtSyZlE3uFJELVlNIOLJ1OE=",
    });
  });

  it("is accepted with the old and with the new secret while it is being changed", () =>
  {
    const headers = signed([newSecret, oldSecret]);
    expect(verifyWebhook({ headers, body, secret: oldSecret })).toEqual(JSON.parse(body));
    expect(verifyWebhook({ headers, body, secret: newSecret })).toEqual(JSON.parse(body));
  });

  it("refuses another secret, a changed body and a changed id", () =>
  {
    const headers = signed([newSecret]);
    for (
      const notice of [
        { headers, body, secret: oldSecret },
        { headers, body: `${body} `, secret: newSecret },
        { headers: { ...headers, "webhook-id": "another" }, body, secret: newSecret },
        { headers: {}, body, secret: newSecret },
      ]
    )
    {
      expect(() => verifyWebhook(notice)).toThrow(WebhookRefused);
    }
  });

  it("refuses a notice sent more than five minutes ago", () =>
  {
    const sentAt = (minutes: number): Date => new Date(Date.now() - minutes * 60_000);
    const read = (minutes: number): unknown =>
      verifyWebhook({ headers: signed([newSecret], sentAt(minutes)), body, secret: newSecret });
    expect(read(4)).toEqual(JSON.parse(body));
    expect(() => read(6)).toThrow(WebhookRefused);
  });

  it("refuses an authentic body that is not JSON", () =>
  {
    const text = "not json";
    const headers = signWebhook({ id, body: text, secrets: [newSecret], sentAt: new Date() });
    expect(() => verifyWebhook({ headers, body: text, secret: newSecret })).toThrow(WebhookRefused);
  });
});

describe("The secrets of a receiver", () =>
{
  it("are one, or two separated by a space with the newest first", () =>
  {
    expect(readWebhookSecrets(`${newSecret}\n`)).toEqual([newSecret]);
    expect(readWebhookSecrets(`${newSecret} ${oldSecret}`)).toEqual([newSecret, oldSecret]);
  });

  it.each([
    ["empty", ""],
    ["three", [oldSecret, newSecret, secretOf(32)].join(" ")],
    ["shorter than 24 bytes", secretOf(23)],
    ["longer than 64 bytes", secretOf(65)],
    ["not base64", "whsec_a-secret-with-other-characters"],
    ["one good and one short", `${newSecret} ${secretOf(8)}`],
  ])("are refused when read: %s", (_name, value) =>
  {
    expect(() => readWebhookSecrets(value)).toThrow(WebhookSecretInvalid);
  });

  it("are refused when signing and checking too, and never appear in the error", () =>
  {
    const short = secretOf(12);
    for (
      const use of [
        () => readWebhookSecrets(short),
        () => signed([short]),
        () => signed([]),
        () => verifyWebhook({ headers: signed([newSecret]), body, secret: short }),
      ]
    )
    {
      expect(use).toThrow(WebhookSecretInvalid);
      expect(use).not.toThrow(short.slice("whsec_".length));
    }
  });
});

describe("The next attempt", () =>
{
  it("comes later each time, and ends after eight attempts in about 28 hours", () =>
  {
    const start = new Date("2026-12-24T12:00:00Z");
    const elapsed: number[] = [];
    let attempts = 1;
    for (let at = nextWebhookAttempt(attempts, start); at !== null; at = nextWebhookAttempt(attempts, at))
    {
      elapsed.push((at.getTime() - start.getTime()) / 1000);
      attempts += 1;
    }
    expect(elapsed).toEqual([5, 305, 2_105, 9_305, 27_305, 63_305, 99_305]);
    expect(attempts).toBe(8);
  });

  it("follows an attempt that failed", () =>
  {
    expect(() => nextWebhookAttempt(0, new Date())).toThrow(RangeError);
  });
});

describe("The address of a receiver", () =>
{
  it.each([
    "127.0.0.1",
    "10.1.2.3",
    "100.64.0.1",
    "169.254.169.254",
    "172.16.0.1",
    "192.168.1.1",
    "0.0.0.0",
    "::1",
    "::ffff:127.0.0.1",
    "::ffff:10.0.0.1",
    "64:ff9b::a00:1",
    "fc00::1",
    "fe80::1",
    "2001:db8::1",
  ])("rejects non-public %s", (address) =>
  {
    expect(publicAddress(address)).toBe(false);
  });

  it.each(["8.8.8.8", "2606:4700:4700::1111"])("accepts public %s", (address) =>
  {
    expect(publicAddress(address)).toBe(true);
  });
});
