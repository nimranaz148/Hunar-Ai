/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { BlockedUser } from '../models/BlockedUser';
import type { BlockRequest } from '../models/BlockRequest';
import type { ChatUnreadCountResponse } from '../models/ChatUnreadCountResponse';
import type { ConversationSummary } from '../models/ConversationSummary';
import type { DataRequest } from '../models/DataRequest';
import type { DataRequestResponse } from '../models/DataRequestResponse';
import type { MessageOut } from '../models/MessageOut';
import type { MessagePage } from '../models/MessagePage';
import type { ReportOut } from '../models/ReportOut';
import type { ReportRequest } from '../models/ReportRequest';
import type { SendMessageRequest } from '../models/SendMessageRequest';
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request as __request } from '../core/request';
export class MessagesService {
    /**
     * List My Conversations
     * Her conversations, newest first, with unread counts.
     * @returns ConversationSummary Successful Response
     * @throws ApiError
     */
    public static listMyConversationsApiV1ConversationsGet(): CancelablePromise<Array<ConversationSummary>> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/conversations',
        });
    }
    /**
     * Unread Count
     * @returns ChatUnreadCountResponse Successful Response
     * @throws ApiError
     */
    public static unreadCountApiV1ConversationsUnreadCountGet(): CancelablePromise<ChatUnreadCountResponse> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/conversations/unread-count',
        });
    }
    /**
     * Contact Support
     * Open (or reopen) her support chat with the Hunar team.
     * @returns ConversationSummary Successful Response
     * @throws ApiError
     */
    public static contactSupportApiV1ConversationsSupportPost(): CancelablePromise<ConversationSummary> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/conversations/support',
        });
    }
    /**
     * Booking Conversation
     * The chat for one accepted booking. Only its mentor and mentee can open it.
     * @returns ConversationSummary Successful Response
     * @throws ApiError
     */
    public static bookingConversationApiV1BookingsBookingIdConversationPost({
        bookingId,
    }: {
        bookingId: string,
    }): CancelablePromise<ConversationSummary> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/bookings/{booking_id}/conversation',
            path: {
                'booking_id': bookingId,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Get Conversation
     * @returns ConversationSummary Successful Response
     * @throws ApiError
     */
    public static getConversationApiV1ConversationsConversationIdGet({
        conversationId,
    }: {
        conversationId: string,
    }): CancelablePromise<ConversationSummary> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/conversations/{conversation_id}',
            path: {
                'conversation_id': conversationId,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Get Messages
     * @returns MessagePage Successful Response
     * @throws ApiError
     */
    public static getMessagesApiV1ConversationsConversationIdMessagesGet({
        conversationId,
        before,
        limit = 50,
        reason,
    }: {
        conversationId: string,
        /**
         * Load messages older than this id.
         */
        before?: (number | null),
        limit?: number,
        /**
         * Admins only, for a conversation they are not part of. The read is logged.
         */
        reason?: (string | null),
    }): CancelablePromise<MessagePage> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/conversations/{conversation_id}/messages',
            path: {
                'conversation_id': conversationId,
            },
            query: {
                'before': before,
                'limit': limit,
                'reason': reason,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Send Message
     * 20 messages a minute; contacts are masked in booking chats until payment.
     * @returns MessageOut Successful Response
     * @throws ApiError
     */
    public static sendMessageApiV1ConversationsConversationIdMessagesPost({
        conversationId,
        requestBody,
    }: {
        conversationId: string,
        requestBody: SendMessageRequest,
    }): CancelablePromise<MessageOut> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/conversations/{conversation_id}/messages',
            path: {
                'conversation_id': conversationId,
            },
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Mark Read
     * @returns void
     * @throws ApiError
     */
    public static markReadApiV1ConversationsConversationIdReadPost({
        conversationId,
    }: {
        conversationId: string,
    }): CancelablePromise<void> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/conversations/{conversation_id}/read',
            path: {
                'conversation_id': conversationId,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Stream
     * Server-sent events: one `data:` frame per new message (send with POST).
     * @returns any Successful Response
     * @throws ApiError
     */
    public static streamApiV1ConversationsConversationIdStreamGet({
        conversationId,
    }: {
        conversationId: string,
    }): CancelablePromise<any> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/conversations/{conversation_id}/stream',
            path: {
                'conversation_id': conversationId,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * List Blocks
     * @returns BlockedUser Successful Response
     * @throws ApiError
     */
    public static listBlocksApiV1BlocksGet(): CancelablePromise<Array<BlockedUser>> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/blocks',
        });
    }
    /**
     * Block
     * Ends messaging between the two of them in every shared conversation.
     * @returns void
     * @throws ApiError
     */
    public static blockApiV1BlocksPost({
        requestBody,
    }: {
        requestBody: BlockRequest,
    }): CancelablePromise<void> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/blocks',
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Unblock
     * @returns void
     * @throws ApiError
     */
    public static unblockApiV1BlocksUserIdDelete({
        userId,
    }: {
        userId: string,
    }): CancelablePromise<void> {
        return __request(OpenAPI, {
            method: 'DELETE',
            url: '/api/v1/blocks/{user_id}',
            path: {
                'user_id': userId,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Report
     * @returns ReportOut Successful Response
     * @throws ApiError
     */
    public static reportApiV1ReportsPost({
        requestBody,
    }: {
        requestBody: ReportRequest,
    }): CancelablePromise<ReportOut> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/reports',
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Data Request
     * Ask Hunar to delete or export her account data.
     * @returns DataRequestResponse Successful Response
     * @throws ApiError
     */
    public static dataRequestApiV1AccountDataRequestPost({
        requestBody,
    }: {
        requestBody: DataRequest,
    }): CancelablePromise<DataRequestResponse> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/account/data-request',
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                422: `Validation Error`,
            },
        });
    }
}
