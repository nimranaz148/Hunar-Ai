/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { AccessLogRow } from '../models/AccessLogRow';
import type { AdminConversationStatusRequest } from '../models/AdminConversationStatusRequest';
import type { AdminStartConversationRequest } from '../models/AdminStartConversationRequest';
import type { BroadcastRequest } from '../models/BroadcastRequest';
import type { BroadcastResponse } from '../models/BroadcastResponse';
import type { ConversationSummary } from '../models/ConversationSummary';
import type { ReportOut } from '../models/ReportOut';
import type { ResolveReportRequest } from '../models/ResolveReportRequest';
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request as __request } from '../core/request';
export class AdminMessagesService {
    /**
     * Admin Conversations
     * Every conversation of both roles. Opening one you are not part of asks for a reason.
     * @returns ConversationSummary Successful Response
     * @throws ApiError
     */
    public static adminConversationsApiV1AdminChatConversationsGet({
        type,
        status,
    }: {
        type?: ('booking' | 'support' | 'announcement' | null),
        status?: ('open' | 'resolved' | 'closed' | null),
    }): CancelablePromise<Array<ConversationSummary>> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/admin/chat/conversations',
            query: {
                'type': type,
                'status': status,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Admin Start
     * @returns ConversationSummary Successful Response
     * @throws ApiError
     */
    public static adminStartApiV1AdminChatConversationsPost({
        requestBody,
    }: {
        requestBody: AdminStartConversationRequest,
    }): CancelablePromise<ConversationSummary> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/admin/chat/conversations',
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Admin Status
     * @returns ConversationSummary Successful Response
     * @throws ApiError
     */
    public static adminStatusApiV1AdminChatConversationsConversationIdPatch({
        conversationId,
        requestBody,
    }: {
        conversationId: string,
        requestBody: AdminConversationStatusRequest,
    }): CancelablePromise<ConversationSummary> {
        return __request(OpenAPI, {
            method: 'PATCH',
            url: '/api/v1/admin/chat/conversations/{conversation_id}',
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
     * Admin Reports
     * @returns ReportOut Successful Response
     * @throws ApiError
     */
    public static adminReportsApiV1AdminChatReportsGet({
        status,
    }: {
        status?: ('open' | 'resolved' | null),
    }): CancelablePromise<Array<ReportOut>> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/admin/chat/reports',
            query: {
                'status': status,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Admin Resolve
     * @returns ReportOut Successful Response
     * @throws ApiError
     */
    public static adminResolveApiV1AdminChatReportsReportIdResolvePost({
        reportId,
        requestBody,
    }: {
        reportId: string,
        requestBody: ResolveReportRequest,
    }): CancelablePromise<ReportOut> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/admin/chat/reports/{report_id}/resolve',
            path: {
                'report_id': reportId,
            },
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Admin Broadcast
     * @returns BroadcastResponse Successful Response
     * @throws ApiError
     */
    public static adminBroadcastApiV1AdminChatBroadcastPost({
        requestBody,
    }: {
        requestBody: BroadcastRequest,
    }): CancelablePromise<BroadcastResponse> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/admin/chat/broadcast',
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Admin Access Log
     * @returns AccessLogRow Successful Response
     * @throws ApiError
     */
    public static adminAccessLogApiV1AdminChatAccessLogGet({
        conversationId,
    }: {
        conversationId?: (string | null),
    }): CancelablePromise<Array<AccessLogRow>> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/admin/chat/access-log',
            query: {
                'conversation_id': conversationId,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
}
