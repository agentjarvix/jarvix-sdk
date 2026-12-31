import { WebChannelRefused } from "./web-channel-refused.ts";

/** The person sent the agent as many messages as they may in 24 hours. This one was not kept. */
export class WebDailyLimitReached extends WebChannelRefused
{
  /** `resetsAt` is when they may write again, in UTC. */
  constructor(status: number, code: string, readonly resetsAt: string)
  {
    super(status, code);
  }
}
