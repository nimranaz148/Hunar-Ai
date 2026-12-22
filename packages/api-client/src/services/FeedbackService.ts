/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { FeedbackCreateRequest } from '../models/FeedbackCreateRequest';
import type { FeedbackResponse } from '../models/FeedbackResponse';
import type { PaginatedResponse_FeedbackResponse_ } from '../models/PaginatedResponse_FeedbackResponse_';
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request as __request } from '../core/request';
export class FeedbackService {
    /**
     * Submit user feedback (v3 Phase 5 Task 97)
     * Submit post-session, Day 7, or general feedback.
     * @returns FeedbackResponse Successful Response
     * @throws ApiError
     */
    public static submitFeedbackApiV1FeedbackPost({
        requestBody,
    }: {
        requestBody: FeedbackCreateRequest,
    }): CancelablePromise<FeedbackResponse> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/feedback',
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * List feedback entries (v3 Phase 5 Task 97)
     * List feedback entries. Super admins view all; regular users view own.
     * @returns PaginatedResponse_FeedbackResponse_ Successful Response
     * @throws ApiError
     */
    public static getFeedbackListApiV1FeedbackGet({
        context,
        minRating,
        page = 1,
        pageSize = 20,
    }: {
        /**
         * Filter by context
         */
        context?: (string | null),
        /**
         * Filter by minimum rating
         */
        minRating?: (number | null),
        /**
         * Page number
         */
        page?: number,
        /**
         * Items per page
         */
        pageSize?: number,
    }): CancelablePromise<PaginatedResponse_FeedbackResponse_> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/feedback',
            query: {
                'context': context,
                'min_rating': minRating,
                'page': page,
                'page_size': pageSize,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
}
