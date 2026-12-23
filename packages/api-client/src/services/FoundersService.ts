/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { FounderStatsResponse } from '../models/FounderStatsResponse';
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request as __request } from '../core/request';
export class FoundersService {
    /**
     * Get entrepreneur founder record (v3 Phase 6 Task 100)
     * Retrieve verified founder record for the authenticated entrepreneur.
     * @returns FounderStatsResponse Successful Response
     * @throws ApiError
     */
    public static getMyFounderRecordApiV1FoundersMeRecordGet(): CancelablePromise<FounderStatsResponse> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/founders/me/record',
        });
    }
    /**
     * Get entrepreneur founder record for booked mentor (v3 Phase 6 Task 100)
     * Retrieve verified founder record for an entrepreneur if booked or super_admin.
     * @returns FounderStatsResponse Successful Response
     * @throws ApiError
     */
    public static getEntrepreneurFounderRecordApiV1FoundersEntrepreneurIdRecordGet({
        entrepreneurId,
    }: {
        entrepreneurId: string,
    }): CancelablePromise<FounderStatsResponse> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/founders/{entrepreneur_id}/record',
            path: {
                'entrepreneur_id': entrepreneurId,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
}
