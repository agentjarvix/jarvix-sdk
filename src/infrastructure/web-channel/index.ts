export {
  type ReceivedWebActivityEvent,
  type ReceivedWebConversationEvent,
  type ReceivedWebEvent,
  type ReceivedWebMessageEvent,
  type WebMessageContext,
} from "../../domain/entities/contract/web-channel.ts";
export { WebChannelRefused } from "../../domain/exceptions/web-channel/web-channel-refused.ts";
export { WebDailyLimitReached } from "../../domain/exceptions/web-channel/web-daily-limit-reached.ts";
export { WebEventUnreadable } from "../../domain/exceptions/web-channel/web-event-unreadable.ts";
export {
  openWebConversation,
  type WebChoiceToSend,
  type WebConversation,
  type WebConversationConfiguration,
  type WebFileToSend,
  type WebMessageToSend,
  type WebReactionToSend,
  type WebSendOptions,
  type WebTextToSend,
} from "./web-conversation.ts";
