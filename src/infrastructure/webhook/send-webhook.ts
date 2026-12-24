import ipaddr from "ipaddr.js";
import { lookup } from "node:dns/promises";
import type { IncomingMessage } from "node:http";
import https from "node:https";
import { publicAddress } from "./public-address.ts";
import { signWebhook } from "./webhook-signature.ts";

const timeoutMs = 15_000;

export type WebhookFailure = "BLOCKED" | "NETWORK_ERROR" | "TIMEOUT" | "HTTP_ERROR";

export interface WebhookToSend
{
  readonly url: string;
  /** The event's id, the same in every attempt. */
  readonly id: string;
  /** The event as JSON text. */
  readonly body: string;
  readonly secrets: readonly string[];
}

export interface WebhookDelivery
{
  /** Null when it was delivered. */
  readonly failure: WebhookFailure | null;
  /** What the receiver answered; null when it did not answer. */
  readonly status: number | null;
}

class WebhookSendError extends Error
{
  constructor(readonly failure: WebhookFailure)
  {
    super(failure);
  }
}

/** Connects to the address that was checked, so that a second DNS answer cannot change it. */
async function post(
  url: URL,
  headers: Readonly<Record<string, string>>,
  body: string,
  signal: AbortSignal,
): Promise<IncomingMessage>
{
  if (url.protocol !== "https:" || url.username !== "" || url.password !== "")
  {
    throw new WebhookSendError("BLOCKED");
  }
  const hostname = url.hostname.replace(/^\[|\]$/gu, "");
  const addresses = ipaddr.isValid(hostname)
    ? [{ address: hostname }]
    : await lookup(hostname, { all: true });
  if (signal.aborted) throw new WebhookSendError("TIMEOUT");
  const address = addresses[0]?.address;
  if (address === undefined || addresses.some((candidate) => !publicAddress(candidate.address)))
  {
    throw new WebhookSendError("BLOCKED");
  }
  return new Promise((resolve, reject) =>
  {
    const request = https.request({
      hostname: address,
      port: url.port || 443,
      path: `${url.pathname}${url.search}`,
      method: "POST",
      headers: {
        ...headers,
        host: url.host,
        "content-type": "application/json",
        "content-length": Buffer.byteLength(body),
      },
      servername: hostname,
      signal,
      agent: false,
    }, resolve);
    request.on("error", reject);
    request.end(body);
  });
}

/**
 * One attempt to deliver a notice: signed, only through HTTPS to a public address, in at most 15 seconds and without
 * following redirects. Only an answer of 200 to 299 delivers it.
 */
export async function sendWebhook({ url, id, body, secrets }: WebhookToSend): Promise<WebhookDelivery>
{
  const headers = signWebhook({ id, body, secrets, sentAt: new Date() });
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_resolve, reject) =>
  {
    timer = setTimeout(() =>
    {
      controller.abort();
      reject(new WebhookSendError("TIMEOUT"));
    }, timeoutMs);
  });
  try
  {
    const response = await Promise.race([post(new URL(url), headers, body, controller.signal), timeout]);
    const status = response.statusCode ?? 0;
    response.destroy();
    return { failure: status >= 200 && status < 300 ? null : "HTTP_ERROR", status };
  }
  catch (error)
  {
    return {
      failure: controller.signal.aborted
        ? "TIMEOUT"
        : error instanceof WebhookSendError
        ? error.failure
        : "NETWORK_ERROR",
      status: null,
    };
  }
  finally
  {
    clearTimeout(timer);
  }
}
