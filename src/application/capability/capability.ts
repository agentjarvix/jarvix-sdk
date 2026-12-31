/**
 * What a capability's entry module exports, and what the Runtime hands it:
 *
 * - each part is built once, from the host that the Runtime passes to the package;
 * - its Mastra tools join a run only where they belong, by the kind of run and conversation;
 * - its Mastra workflows are registered at boot, so a restart resumes them;
 * - the due timers of one person or group are decided by it together;
 * - one capability may read the audio, photos and PDFs that people send.
 */

import type { LanguageModelV3, SharedV3ProviderOptions } from "@ai-sdk/provider";
import type { ToolsInput } from "@mastra/core/agent";
import type { Classifier } from "@mastra/core/classifier";
import type { ModelRouterLanguageModel } from "@mastra/core/llm";
import type { InputProcessorOrWorkflow, OutputProcessorOrWorkflow } from "@mastra/core/processors";
import type { RequestContext } from "@mastra/core/request-context";
import type { AnyWorkflow } from "@mastra/core/workflows";
import type { z } from "zod";
import type {
  Participant,
  ParticipantAnswer,
  PersonReference,
} from "../../domain/entities/contract/index.ts";

export type Json = string | number | boolean | null | readonly Json[] | JsonObject;
export interface JsonObject
{
  readonly [key: string]: Json;
}

/**
 * The run that asks for the capability's parts: the turn of a conversation, a run of a work, a composition that
 * answers no input, such as a Follow-up's, or the silent capture of what a group says, such as "the coffee is over".
 */
export interface CapabilityRun
{
  readonly kind: "CONVERSATION" | "WORK" | "COMPOSITION" | "CAPTURE";
  readonly scope: "PRIVATE" | "GROUP";
  /** The person's own direct conversation. */
  readonly ownConversation: boolean;
  /** A known person talking in a group. */
  readonly identifiedSpeaker: boolean;
  readonly agentId: string;
  /** Who is speaking, or for whom the work is; null for someone the Runtime did not identify. */
  readonly personId: string | null;
  /** The id that the app gave to that person; null when it gave none, and when there is nobody. */
  readonly externalPersonId: string | null;
  /** Whose what this run creates is, such as an image it renders. */
  readonly owner: CapabilityDataOwner;
  /** The capability whose tool opened the work of this run; null for any other work, and when there is none. */
  readonly workCapability: string | null;
  /**
   * What woke the work: the same in every run of one wake, also one that is retried or that goes on after its steps
   * ended, and another one when something new wakes the work. Null outside a work.
   */
  readonly wakeId: string | null;
  /** The conversation's. */
  readonly locale: string;
  /** The person's, or the operational one for a group or a person without one. */
  readonly timeZone: string;
  /** For whom this run may schedule a timer; null when the conversation has no one. */
  readonly timerBinding: CapabilityTimerBinding | null;
  /** The platform's, then the agent's, then the request's settings, field by field; the capability checks them. */
  readonly settings: JsonObject;
  /** Mastra's, with the selection and the work under the same keys the Runtime's base uses. */
  readonly requestContext: RequestContext;
}

/** One person, or the whole of one group. */
export interface TimerAudience
{
  readonly personId: string | null;
  readonly ownerGroupId: string | null;
}

/** For whom a timer is, where it is delivered and the run that schedules it. */
export interface CapabilityTimerBinding extends TimerAudience
{
  /** The group's own conversation, where a timer for the whole group is delivered; null otherwise. */
  readonly conversationId: string | null;
  readonly work: CapabilityWorkState | null;
  readonly operationId: string;
}
/** The work of the run at one state, so that something scheduled for that state is scheduled once. */
export interface CapabilityWorkState
{
  readonly workId: string;
  readonly revision: string;
}

/** Something to do at a set time: a row of the Runtime's timer table, checked every minute. */
export interface CapabilityTimerRequest
{
  readonly dueAt: string;
  readonly workId: string | null;
  /** For whom it is; both null only for a timer of the work alone. */
  readonly personId: string | null;
  readonly ownerGroupId: string | null;
  readonly conversationId: string | null;
  /** The record it came from, such as the message that asked for it. */
  readonly sourceId: string | null;
  readonly context: string;
  /** The capability's own; `requested: false` is what `unrequestedDeliveries` counts. */
  readonly settings: JsonObject;
  /** PARTICIPANT_REPLY cancels it when the participant in `sourceId` answers the work, as their reply is stored. */
  readonly cancelOn: readonly "PARTICIPANT_REPLY"[];
  /** The same key twice keeps the first timer. */
  readonly idempotencyKey: string;
}

/** A due timer of this capability, as the base's sweep hands it over. */
export interface DueTimer extends CapabilityTimerRequest
{
  readonly timerId: string;
  readonly attempts: number;
  readonly createdAt: string;
}

/**
 * What became of a due timer: DELIVERED with the conversation it was answered in, DROPPED with its reason, DEFERRED
 * when the conversation is busy or the timer was cancelled meanwhile, or RETRY when the delivery failed. The base's
 * sweep tries a DEFERRED one again at its next pass, and a RETRY one after a wait that grows from 1 to 15 minutes, both
 * until the end of the due day. A DEFERRED one with `until` is due again at that instant, and its due day becomes that
 * one. WAKE_WORK is for a timer of a work alone: it wakes that work, whose model decides what to do, such as writing
 * again to someone who did not answer.
 */
export type TimerDelivery = TimerDelivered | TimerDropped | TimerDeferred | TimerRetry | TimerWakesWork;
export interface TimerResult
{
  readonly timerId: string;
  readonly delivery: TimerDelivery;
}
export interface TimerDelivered
{
  readonly kind: "DELIVERED";
  readonly conversationId: string;
}
export interface TimerDropped
{
  readonly kind: "DROPPED";
  readonly reason: "NO_DIRECT_CONVERSATION" | "DAILY_LIMIT" | "NOT_RELEVANT";
}
export interface TimerDeferred
{
  readonly kind: "DEFERRED";
  /** Such as the next day, when the number's limit for the day is over. */
  readonly until?: string;
}
export interface TimerRetry
{
  readonly kind: "RETRY";
}
export interface TimerWakesWork
{
  readonly kind: "WAKE_WORK";
}

/** A message that a work is about to send to one of its participants. */
export interface CapabilitySend
{
  readonly workId: string;
  readonly participantId: string;
  /** The messages the participant got from this work since they last wrote: 0 before the first one. */
  readonly unanswered: number;
  /** The same for a send that is repeated after a crash. */
  readonly operationId: string;
  /** Whether it is the notice of a capability; absent for the messages of the work itself. */
  readonly notice?: boolean;
}

/** Someone the work talks with, without their address; who only decides an OK is not one. */
export interface CapabilityParticipant extends Pick<Participant, "status" | "outcome">
{
  readonly participantId: string;
  /** The owner of what a capability keeps about them, which goes with them when they are erased. */
  readonly personId: string;
  /** How the model names them, such as P1. */
  readonly reference: string;
  readonly name: string | null;
  readonly answer: ParticipantAnswer | null;
}

/** A text the capability kept, for one participant. */
export interface ParticipantNotice
{
  readonly workId: string;
  readonly participantId: string;
  readonly text: string;
  /** Fixed for the participant and the notice, so that a retry never sends it twice. */
  readonly operationId: string;
}

/**
 * What became of a notice. UNCONFIRMED may have been sent and is never sent again; NOT_SENT surely was not; REFUSED is
 * a check of the base, such as a number that is not on the channel; DEFERRED is the number's limit for the day.
 */
export type NoticeDelivery = NoticeSent | NoticeNotSent | NoticeRefused | NoticeDeferred;
export interface NoticeSent
{
  readonly status: "SENT" | "UNCONFIRMED";
  readonly conversationId: string;
}
export interface NoticeNotSent
{
  readonly status: "NOT_SENT";
}
export interface NoticeRefused
{
  readonly status: "REFUSED";
  readonly reason: string;
}
export interface NoticeDeferred
{
  readonly status: "DEFERRED";
  readonly retryAt: string;
}

/** A message that a participant wrote to the work, which a capability may keep as the evidence of what they said. */
export interface ParticipantMessage
{
  readonly messageId: string;
  readonly participantId: string;
}

/** The people of a work, what they wrote to it and a notice to them. */
export interface CapabilityParticipants
{
  /** In the order of their references. */
  list(workId: string, requestContext: RequestContext): Promise<readonly CapabilityParticipant[]>;
  /** What the participants wrote to the work, oldest first; an audio only once it was read. */
  replies(workId: string, requestContext: RequestContext): Promise<readonly ParticipantMessage[]>;
  /** With every check of a message to a participant, except how many people the work talks with at the same time. */
  sendNotice(
    notice: ParticipantNotice,
    requestContext: RequestContext,
    signal: AbortSignal,
  ): Promise<NoticeDelivery>;
}

/** Someone whom the person of a conversation can have written to there, as the Runtime knows them. */
export interface ReachableContact
{
  readonly contactId: string;
  /** The person by the app's id, or by the Runtime's when it gave none: whom TALKED_WITH says that talked. */
  readonly personReference: string;
  readonly name: string;
  /** The goal of the work that they take part in; null for a member of one of the person's groups. */
  readonly workGoal: string | null;
}

/** Whom the person of a turn names: a card that they sent, a number that they wrote or someone whom `find` gave. */
export type NamedRecipient = NamedByCard | NamedByPhone | NamedByContact;
export interface NamedByCard
{
  readonly by: "CARD";
  /** Its position among the contact cards that the turn's messages carry or quote, from 0. */
  readonly position: number;
}
export interface NamedByPhone
{
  readonly by: "PHONE";
  /** In international format, such as +550000000001. */
  readonly phone: string;
}
export interface NamedByContact
{
  readonly by: "CONTACT";
  readonly contactId: string;
}

/** What someone in a conversation asked the Runtime to settle with another person. */
export interface WorkForRecipient
{
  readonly recipient: NamedRecipient;
  /** The objective of the work, with everything that the person said for it. */
  readonly goal: string;
}

/**
 * NAME_UNKNOWN: whoever asks has to say their own name first, because the Runtime writes in their name. UNREGISTERED:
 * the number is not on the channel. INDETERMINATE: the recipient is not one reachable person. WORK_LIMIT: the person
 * has as much open work as one may have. NOT_ALLOWED: the agent's settings do not let whoever asks have someone
 * written to, or not this recipient.
 */
export interface RecipientRefused
{
  readonly status: "REFUSED";
  readonly reason: "NAME_UNKNOWN" | "UNREGISTERED" | "INDETERMINATE" | "WORK_LIMIT" | "NOT_ALLOWED";
  readonly recipientName: string | null;
  /** What the model reads, to know what to ask the person. */
  readonly detail: string;
}
export interface WorkForRecipientOpened
{
  readonly status: "OPENED";
  readonly recipientName: string | null;
}

/** Someone new for the work of the run, such as a provider that it found. */
export interface NewParticipant
{
  /** The card's reference as the work shows it, a number in international format or someone whom `find` gave. */
  readonly contact: CardReference | ContactPhone | FoundContact;
  /** How whoever named them calls them; it never takes the place of a name that the Runtime has. */
  readonly name: string | null;
  /** The app's own id for them, exactly as its tool gave it; null when no tool did. */
  readonly externalPersonId: string | null;
}
export interface CardReference
{
  readonly cardReference: string;
}
export interface ContactPhone
{
  readonly phone: string;
}
export interface FoundContact
{
  readonly contactId: string;
}
export interface ParticipantAdded extends Pick<CapabilityParticipant, "participantId" | "reference">
{
  readonly status: "ADDED";
}

/**
 * Brings someone new into what the Runtime does, only for a capability whose manifest says `opensWork`: without one
 * that is on, nobody in a conversation can have another person written to.
 */
export interface CapabilityRecipients
{
  /**
   * Whom the person of the turn, or the one the run works for, can reach in that conversation by this name, never
   * someone of another person. Nobody for a work that no one wrote about.
   */
  find(name: string, requestContext: RequestContext): Promise<readonly ReachableContact[]>;
  /**
   * In a turn of a conversation: opens a work of this capability with that one participant, whose updates go to the
   * conversation. It opens together with the turn's reply, so a turn that runs again never writes to them twice.
   */
  openWork(
    work: WorkForRecipient,
    requestContext: RequestContext,
    signal: AbortSignal,
  ): Promise<WorkForRecipientOpened | RecipientRefused>;
  /** In a run of a work: its new participant, or the one they already are. Nothing is sent to them yet. */
  addParticipant(
    participant: NewParticipant,
    requestContext: RequestContext,
  ): Promise<ParticipantAdded | RecipientRefused>;
}

/** The conversation of the turn, to be passed to the tenant's team. */
export interface ConversationHandover
{
  /** What the team needs to know to go on, for whoever answers and for the app. */
  readonly summary: string;
  /** Who may answer, in the order to try them. */
  readonly answerers: readonly PersonReference[];
  /**
   * The app's rule lets the summary go out at any hour; otherwise it waits for the agent's hours. It comes
   * from the capability's settings, never from the model.
   */
  readonly validOutsideHours: boolean;
}
export type HandoverResult = ConversationPassed | HandoverRefused;
export interface ConversationPassed
{
  readonly status: "PASSED";
  /** Who receives the summary; null when the Runtime does not know their name. */
  readonly answererName: string | null;
  /** When the agent's hours open and the summary goes out, for the reply to say; null when it goes out now. */
  readonly sendsAt: string | null;
}
/** NO_ANSWERER: none of them can be reached on the channel, so the conversation stays with the Runtime. */
export interface HandoverRefused
{
  readonly status: "REFUSED";
  readonly reason: "NO_ANSWERER";
  /** What the model reads, to know what to tell the person. */
  readonly detail: string;
}

/** A conversation that the tenant's team has, where the Runtime stays quiet. */
export interface ConversationWithTeam
{
  readonly conversationId: string;
  /** The person's or the group's; null when the Runtime does not know it. */
  readonly name: string | null;
}

/** The conversations of the agent and the team, in a turn of a conversation. */
export interface CapabilityConversations
{
  /**
   * Passes this conversation to the team, together with the turn's reply, and sends the summary to the first answerer
   * who is on the channel. A turn that runs again passes it once and writes to them once.
   */
  handOver(
    handover: ConversationHandover,
    requestContext: RequestContext,
    signal: AbortSignal,
  ): Promise<HandoverResult>;
  /** Every conversation of the agent that the team has. The capability shows it only to whom the app named. */
  withTeam(requestContext: RequestContext): Promise<readonly ConversationWithTeam[]>;
  /**
   * The Runtime answers there again from the next message on; false when the team did not have it. The capability lets
   * only whom the app named do it.
   */
  giveBack(conversationId: string, requestContext: RequestContext): Promise<boolean>;
}

/** What someone who received a notice wrote, with what the Runtime read from its files. */
export interface ParticipantReply
{
  readonly workId: string;
  readonly participantId: string;
  readonly messageId: string;
  readonly text: string;
  /** The last message they got from this work, which is the one they answer. */
  readonly lastMessage: string;
}

/** WAKE_WORK leaves the reply to the work's model; ANSWERED records it without waking the work. */
export type ParticipantReplyResult = ReplyWakesWork | ReplyAnswers;
export interface ReplyWakesWork
{
  readonly action: "WAKE_WORK";
}
export interface ReplyAnswers
{
  readonly action: "ANSWERED";
  readonly answer: ParticipantAnswer;
  /**
   * What the base does, in the same transaction, when nobody who received the notice is left without an answer. Null
   * while the notice still has to go out to someone.
   */
  readonly whenEveryoneAnswered: EveryoneAnswered | null;
}
export type EveryoneAnswered = EveryoneAnsweredCloses | EveryoneAnsweredWakes;
export interface EveryoneAnsweredCloses
{
  readonly action: "CLOSE_WORK";
  /** The summary of the work, which ends as RESOLVED. */
  readonly summary: string;
}
export interface EveryoneAnsweredWakes
{
  readonly action: "WAKE_WORK";
}

/**
 * The audio, images and PDFs that a person sends, read as text. What cannot be read, a PDF without text
 * included, throws MediaInferenceError: the Runtime marks that file as unread and goes on. Any other error passes
 * through.
 */
export interface CapabilityMediaReading
{
  transcribe(
    chunks: AsyncIterable<Uint8Array>,
    signal: AbortSignal,
    context: TranscriptionContext,
  ): Promise<string>;
  describe(chunks: AsyncIterable<Uint8Array>, contentType: string, signal: AbortSignal): Promise<string>;
  /** The PDF as text, through Docling. */
  convertPdf(chunks: AsyncIterable<Uint8Array>, signal: AbortSignal): Promise<string>;
}

/** What the conversation gives a transcription: its locale and its recent texts, oldest first. */
export interface TranscriptionContext
{
  readonly locale: string;
  readonly texts: readonly string[];
}

/** One model of an alias, with the options its provider reads. */
export interface CapabilityModel
{
  readonly model:
    | LanguageModelV3
    | Pick<
      ModelRouterLanguageModel,
      "specificationVersion" | "provider" | "modelId" | "supportedUrls" | "doGenerate" | "doStream"
    >;
  /** Keyed by provider, so either model specification reads only its own entry. */
  readonly providerOptions:
    & NonNullable<Parameters<ModelRouterLanguageModel["doStream"]>[0]["providerOptions"]>
    & SharedV3ProviderOptions;
}

/** The models of an alias in the order they are tried: the main one, then each reserve. */
export type CapabilityModels = readonly [CapabilityModel, ...CapabilityModel[]];

/** What a call sends to a model of Cloudflare Workers AI. */
export interface WorkersAiRequest
{
  readonly contentType: string;
  /** Sent as it is read, so a whole file never has to be in memory. */
  readonly body: AsyncIterable<Uint8Array>;
  readonly signal: AbortSignal;
}

/**
 * The model that the platform chose for an alias, run by Cloudflare Workers AI. The Runtime makes the call: it has the
 * key, and it records what the model used for the run's agent.
 */
export interface WorkersAiModel
{
  /**
   * The JSON that the model answered, for the capability to check. Throws MediaInferenceError when Workers AI could not
   * be reached, refused the call or gave no JSON, and the signal's reason once it is aborted.
   */
  run(request: WorkersAiRequest): Promise<unknown>;
}

export type WorkersAi = (alias: string, requestContext: RequestContext) => Promise<WorkersAiModel>;

/**
 * The searches of the month. The server has a cap for everybody, and each customer has a maximum of its own within it, so
 * each call says whose run is searching.
 */
export interface TavilyQuota
{
  /** One search of the run's customer, or null when none is left for it in this month. */
  reserve(cap: number, requestContext: RequestContext): Promise<TavilyQuotaReservation | null>;
  /** Tavily said that the month's credit ended: nothing else is reserved in it, for anybody. */
  exhaust(reservation: TavilyQuotaReservation): Promise<void>;
}

/** The receipt of one search. */
export interface TavilyQuotaReservation
{
  /** The month that it counts in, which a refusal of Tavily ends. */
  readonly month: string;
  /** Whether the search is past the free ones, and so has a cost. */
  readonly paid: boolean;
}

/** A page to read, and what whoever asks already has of it. */
export interface DrawnPageRequest
{
  readonly address: string;
  /** How many characters the simple reading gave, so that the log says whether the browser gave more. */
  readonly charactersBefore: number;
}

/** The words of a public page as a real browser drew it. */
export interface DrawnPage
{
  readonly status: "DRAWN";
  readonly text: string;
}

/**
 * Why no page came: no browser was free, its time passed, the service is down, or the browser or the site refused the
 * page.
 */
export interface DrawnPageMissing
{
  readonly status: "BUSY" | "TIMEOUT" | "DOWN" | "REFUSED";
}

/**
 * Reads a public page with a real browser, for a page whose content only a script draws. It takes some seconds, within
 * the time that a page of a conversation has. A missing page is an answer and not an error: the capability goes on with
 * what it has. It rejects only when the signal is aborted.
 */
export type ReadDrawnPage = (
  page: DrawnPageRequest,
  requestContext: RequestContext,
  signal?: AbortSignal,
) => Promise<DrawnPage | DrawnPageMissing>;

/** The most that a work of the specialist may take, and how many a person may ask for: the capability's own settings. */
export interface SpecialistLimits
{
  /** How many a person may have given in the last 24 hours. One that ended because the account was busy does not count. */
  readonly perPersonInDay: number;
  /** How many of a person's works may end because the account was busy, in these minutes, before the next one waits. */
  readonly busyInWindow: number;
  readonly busyWindowMinutes: number;
  /** How many works of the whole tenant may run at the same time. The others wait in the line. */
  readonly atOnceInTenant: number;
  readonly timeLimitSeconds: number;
}

/** A file that a search of the run found: the search and the number that the file had there. */
export interface FoundFile
{
  readonly searchId: string;
  readonly number: number;
}

/** What the work of the run asks the specialist for: everything that it has to know, as it sees nothing else. */
export interface SpecialistTask
{
  readonly task: string;
  readonly files: readonly FoundFile[];
  /**
   * Documents of the Knowledge Base whose files it needs, such as an empty form, each by the key of the document or of
   * one of its passages. Only those that the agent may read.
   */
  readonly documents?: readonly string[];
}

/** The work now waits for the specialist, whose result wakes it. The same work given again is the same one. */
export interface SpecialistTaskGiven
{
  readonly status: "GIVEN";
  /** Whether others are ahead of it, so that it takes longer. */
  readonly inLine: boolean;
}

/**
 * DAY_LIMIT: the person had as many as a day allows. ACCOUNT_BUSY: too many of theirs just ended because the account was
 * busy. NO_PERSON: nobody asked for this work. ALREADY_ANSWERED: this work had its result, and a change is another work.
 * FILE: a file cannot be used. UNAVAILABLE: the specialist cannot take work now.
 */
export interface SpecialistRefusal
{
  readonly status: "REFUSED";
  readonly reason: "DAY_LIMIT" | "ACCOUNT_BUSY" | "NO_PERSON" | "ALREADY_ANSWERED" | "FILE" | "UNAVAILABLE";
  /** When the person may ask again, when that is known. */
  readonly until: string | null;
  /** What the model reads, to know what to do or to tell. */
  readonly detail: string;
}

/** Who asks, and why they could not have a work given now; null when they could. */
export interface SpecialistStanding
{
  readonly asker: "OWNER" | "TEAM" | "ANYONE";
  readonly refusal: SpecialistRefusal | null;
}

/** The computer that writes and runs code for a work, one for each. The Runtime counts, limits and gives the work. */
export interface CapabilitySpecialist
{
  /** In a turn, before any work is opened, or in a run of a work. It changes nothing. */
  standing(limits: SpecialistLimits, requestContext: RequestContext): Promise<SpecialistStanding>;
  /** Only in a run of a work, which then ends. */
  give(
    task: SpecialistTask,
    limits: SpecialistLimits,
    requestContext: RequestContext,
    signal: AbortSignal,
  ): Promise<SpecialistTaskGiven | SpecialistRefusal>;
}

/** The timers of this capability and agent; any other is neither seen nor changed. */
export interface CapabilityTimers
{
  schedule(timer: CapabilityTimerRequest, requestContext: RequestContext): Promise<ScheduledTimer>;
  /** Only a pending timer; one that already ended is left as it is, and false says so. */
  cancel(timerId: string, requestContext: RequestContext): Promise<boolean>;
  /** Every timer of a work, whatever its status. */
  list(workId: string, requestContext: RequestContext): Promise<readonly CapabilityTimer[]>;
  /** The pending timers of an audience, the earliest due first. */
  listPending(
    audience: TimerAudience,
    limit: number,
    requestContext: RequestContext,
  ): Promise<readonly CapabilityTimer[]>;
  /** When each unrequested timer was delivered to an audience since an instant. */
  unrequestedDeliveries(
    audience: TimerAudience,
    since: string,
    requestContext: RequestContext,
  ): Promise<readonly string[]>;
}
export interface CapabilityTimer extends DueTimer
{
  readonly status: "PENDING" | "DELIVERED" | "DROPPED" | "CANCELLED";
}
/** The timer kept under the key: the one asked for, or the one that was already there. */
export interface ScheduledTimer
{
  readonly timer: CapabilityTimer;
  readonly created: boolean;
}

/**
 * One due timer that becomes a message. The base runs the conversation's model, saves its decision and the message
 * together and sends once, even after a crash.
 */
export interface TimerComposition<Answer>
{
  readonly timer: DueTimer;
  /** What the model is told about the timer; the base adds the work as it is now, when the timer has one. */
  readonly context: JsonObject;
  /** The format the model answers in. */
  readonly answer: z.ZodType<Answer>;
  /**
   * The message in the answer, or null when it is no longer worth sending. It runs before anything is saved, so what
   * it schedules, such as the next reminder, is kept with a message that a crash left unsent.
   */
  message(answer: Answer): Promise<ComposedMessage | null>;
}
export interface ComposedMessage
{
  readonly text: string;
  readonly locale?: string;
}

/** Composes and delivers; a failure throws, and the capability answers RETRY for that timer. */
export interface CapabilityDelivery
{
  deliver<Answer>(
    composition: TimerComposition<Answer>,
    run: CapabilityRun,
    signal: AbortSignal,
  ): Promise<TimerDelivery>;
}

/** Its own data, in the Runtime's one shared table, under the run's agent. */
export interface CapabilityDataStore
{
  read(key: string, owner: CapabilityDataOwner, requestContext: RequestContext): Promise<Json | null>;
  write(key: string, owner: CapabilityDataOwner, data: Json, requestContext: RequestContext): Promise<void>;
  remove(key: string, owner: CapabilityDataOwner, requestContext: RequestContext): Promise<void>;
}

/**
 * Stores a file the Runtime will send, such as a rendered image, and returns the id its message refers to. The file is
 * kept under its owner, and only that owner's messages show it: the image of one work never goes out in another, and
 * one rendered for a person of the work never goes to someone else.
 */
export interface CapabilityMediaStore
{
  store(
    bytes: Uint8Array,
    contentType: string,
    owner: CapabilityDataOwner,
    requestContext: RequestContext,
  ): Promise<StoredMedia>;
}
export interface StoredMedia
{
  readonly mediaId: string;
}

/**
 * What the Runtime hands a capability when it builds it. The capability is built once for every agent, so each call takes the run's
 * `requestContext`, and `runAgent` says whom it is for.
 */
export interface CapabilityHost
{
  readonly name: string;
  /** The models of one of the aliases the manifest declares, filled by the platform. */
  models(alias: string, requestContext: RequestContext): Promise<CapabilityModels>;
  /** The model of the `decision` alias, which picks one of fixed answers; the manifest declares the alias. */
  classifier(requestContext: RequestContext): Promise<Classifier>;
  /** Only for a CORE capability: a COMMUNITY one never sends a call of its own to the platform's account. */
  readonly workersAi: WorkersAi;
  /** Only for a CORE capability: a COMMUNITY one never spends the server's count. */
  readonly tavilyQuota: TavilyQuota;
  /** Missing or null for a COMMUNITY capability, as a page takes time of the server's browsers, or when it has none. */
  readonly readDrawnPage?: ReadDrawnPage | null;
  /**
   * Missing or null for a COMMUNITY capability, as it spends the platform's account and machines, or when the server has
   * no specialist.
   */
  readonly specialist?: CapabilitySpecialist | null;
  readonly timers: CapabilityTimers;
  readonly participants: CapabilityParticipants;
  readonly recipients: CapabilityRecipients;
  readonly conversation: CapabilityConversations;
  readonly delivery: CapabilityDelivery;
  readonly data: CapabilityDataStore;
  readonly media: CapabilityMediaStore;
  /**
   * The deployment's own values for this capability: `JARVIX_RUNTIME_CAPABILITY_<NAME>_DOCLING_URL` comes as
   * `DOCLING_URL`.
   */
  readonly environment: Readonly<Record<string, string | undefined>>;
}

export type CapabilityDataOwner = WorkOwner | ConversationOwner | PersonOwner;
export interface WorkOwner
{
  readonly workId: string;
  readonly personId?: string;
}
export interface ConversationOwner
{
  readonly conversationId: string;
}
export interface PersonOwner
{
  readonly personId: string;
}

/** The parts of one capability. Every part is optional; one made only of instructions has no entry module. */
export interface RuntimeCapability
{
  /** Its tools for this run, or none. */
  tools?(run: CapabilityRun): ToolsInput | Promise<ToolsInput>;
  inputProcessors?(run: CapabilityRun): readonly InputProcessorOrWorkflow[];
  outputProcessors?(run: CapabilityRun): readonly OutputProcessorOrWorkflow[];
  /** Registered in Mastra at boot, whether or not any agent has it on, so a restart resumes their runs. */
  readonly workflows?: Readonly<Record<string, AnyWorkflow>>;
  /** The due timers this capability scheduled for one person or group, decided together: one result for each. */
  deliverTimers?(
    timers: readonly DueTimer[],
    run: CapabilityRun,
    signal: AbortSignal,
  ): Promise<readonly TimerResult[]>;
  /**
   * Asked before the work is left waiting: null lets it wait, and a reason is returned to the model instead.
   */
  beforeWait?(run: CapabilityRun): Promise<string | null>;
  /** Asked before the work writes to a participant: null lets it, and a reason is returned to the model instead. */
  beforeSend?(send: CapabilitySend, run: CapabilityRun): Promise<string | null>;
  /**
   * What someone who received this capability's notice wrote, asked after their files were read and before the work
   * wakes. An error, or an answer that takes too long, wakes the work.
   */
  onParticipantReply?(
    reply: ParticipantReply,
    run: CapabilityRun,
    signal: AbortSignal,
  ): Promise<ParticipantReplyResult>;
  /**
   * What the model sees of this capability in the turn, such as the scheduled Follow-ups. The base puts it in the
   * turn's state, after the instructions.
   */
  context?(run: CapabilityRun): Promise<JsonObject>;
  /**
   * Present only in the capability that reads what the person sends; without it the Runtime says it reads only text.
   */
  mediaReading?(run: CapabilityRun): CapabilityMediaReading;
  /**
   * A fact the app sent, such as "João's payment is overdue", for a capability woken by APP_FACT.
   * START_WORK has the Runtime open work for it with the request's own people and settings.
   */
  onFact?(fact: CapabilityFact, run: CapabilityRun): Promise<FactResult>;
}

export interface CapabilityFact
{
  readonly requestId: string;
  readonly fact: string;
  readonly people: readonly FactPerson[];
}
export interface FactPerson
{
  readonly personId: string;
  readonly name: string | null;
}
export type FactResult = FactIgnored | FactStartsWork;
export interface FactIgnored
{
  readonly action: "IGNORE";
}
export interface FactStartsWork
{
  readonly action: "START_WORK";
  readonly goal: string;
}

/** The entry module's default export. */
export type CapabilityFactory = (host: CapabilityHost) => RuntimeCapability;

/** Only types the factory, so that an entry reads `export default defineCapability((host) => ({ ... }))`. */
export function defineCapability(factory: CapabilityFactory): CapabilityFactory
{
  return factory;
}
