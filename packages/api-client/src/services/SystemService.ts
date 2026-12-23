/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { ClientErrorCreateRequest } from '../models/ClientErrorCreateRequest';
import type { ClientErrorResponse } from '../models/ClientErrorResponse';
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request as __request } from '../core/request';
export class SystemService {
    /**
     * Record client-side application error (v3 Phase 5 Task 98)
     * Record an unhandled client error or frontend crash for pilot telemetry.
     * @returns ClientErrorResponse Successful Response
     * @throws ApiError
     */
    public static logClientErrorApiV1SystemClientErrorsPost({
        requestBody,
    }: {
        requestBody: ClientErrorCreateRequest,
    }): CancelablePromise<ClientErrorResponse> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/system/client-errors',
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                422: `Validation Error`,
            },
        });
    }
}
