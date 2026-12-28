import ipaddr from "ipaddr.js";
import { lookup } from "node:dns/promises";
import http, { type IncomingMessage, type RequestOptions } from "node:http";
import https from "node:https";
import { privateAddress, publicAddress } from "./public-address.ts";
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
  /**
   * The only URLs that may use HTTP and a private address, each one whole: scheme, host, port, path and query. None
   * when it is missing.
   */
  readonly internalUrls?: readonly string[];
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
  internal: boolean,
  signal: AbortSignal,
): Promise<IncomingMessage>
{
  const plain = internal && url.protocol === "http:";
  if ((url.protocol !== "https:" && !plain) || url.username !== "" || url.password !== "")
  {
    throw new WebhookSendError("BLOCKED");
  }
  const hostname = url.hostname.replace(/^\[|\]$/gu, "");
  const addresses = ipaddr.isValid(hostname)
    ? [{ address: hostname }]
    : await lookup(hostname, { all: true });
  if (signal.aborted) throw new WebhookSendError("TIMEOUT");
  const allowed = (candidate: string): boolean =>
    publicAddress(candidate) || (internal && privateAddress(candidate));
  const address = addresses[0]?.address;
  if (address === undefined || addresses.some((candidate) => !allowed(candidate.address)))
  {
    throw new WebhookSendError("BLOCKED");
  }
  return new Promise((resolve, reject) =>
  {
    const options: RequestOptions = {
      hostname: address,
      port: url.port || (plain ? 80 : 443),
      path: `${url.pathname}${url.search}`,
      method: "POST",
      headers: {
        ...headers,
        host: url.host,
        "content-type": "application/json",
        "content-length": Buffer.byteLength(body),
      },
      signal,
      agent: false,
    };
    const request = plain
      ? http.request(options, resolve)
      : https.request({ ...options, servername: hostname }, resolve);
    request.on("error", reject);
    request.end(body);
  });
}

/**
 * One attempt to deliver a notice: signed, only through HTTPS to a public address unless its URL is one of the internal
 * ones, in at most 15 seconds and without following redirects. Only an answer of 200 to 299 delivers it.
 */
export async function sendWebhook(
  { url, id, body, secrets, internalUrls = [] }: WebhookToSend,
): Promise<WebhookDelivery>
{
  const internal = new Set(internalUrls.map((internalUrl) => new URL(internalUrl).href));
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
    const target = new URL(url);
    const response = await Promise.race([
      post(target, headers, body, internal.has(target.href), controller.signal),
      timeout,
    ]);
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
