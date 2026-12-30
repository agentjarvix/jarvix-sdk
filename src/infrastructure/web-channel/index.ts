export {
  type ReceivedWebActivityEvent,
  type ReceivedWebConversationEvent,
  type ReceivedWebEvent,
  type ReceivedWebMessageEvent,
} from "../../domain/entities/contract/web-channel.ts";
export { WebChannelRefused } from "../../domain/exceptions/web-channel/web-channel-refused.ts";
export { WebEventUnreadable } from "../../domain/exceptions/web-channel/web-event-unreadable.ts";
export {
  openWebConversation,
  type WebChoiceToSend,
  type WebConversation,
  type WebConversationConfiguration,
  type WebFileToSend,
  type WebMessageToSend,
  type WebReactionToSend,
  type WebTextToSend,
} from "./web-conversation.ts";
