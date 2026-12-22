/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { Body_extract_screenshot_metrics_api_v1_businesses__business_id__metrics_extract_post } from '../models/Body_extract_screenshot_metrics_api_v1_businesses__business_id__metrics_extract_post';
import type { MetricsChartsResponse } from '../models/MetricsChartsResponse';
import type { MetricsExtractionResult } from '../models/MetricsExtractionResult';
import type { MetricsProgressResponse } from '../models/MetricsProgressResponse';
import type { MetricsSnapshotCreate } from '../models/MetricsSnapshotCreate';
import type { MetricsSnapshotResponse } from '../models/MetricsSnapshotResponse';
import type { PaginatedResponse_MetricsSnapshotResponse_ } from '../models/PaginatedResponse_MetricsSnapshotResponse_';
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request as __request } from '../core/request';
export class MetricsService {
    /**
     * Log performance metrics snapshot (F-015, v3 P8)
     * Record manual or screenshot metrics snapshot (Instagram/Facebook, engagement, conversions, revenue).
     * @returns MetricsSnapshotResponse Successful Response
     * @throws ApiError
     */
    public static logMetricsSnapshotApiV1BusinessesBusinessIdMetricsPost({
        businessId,
        requestBody,
    }: {
        businessId: string,
        requestBody: MetricsSnapshotCreate,
    }): CancelablePromise<MetricsSnapshotResponse> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/businesses/{business_id}/metrics',
            path: {
                'business_id': businessId,
            },
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * List metrics snapshots for a business (F-015)
     * Retrieve historical metrics snapshots with optional date range and platform filters.
     * @returns PaginatedResponse_MetricsSnapshotResponse_ Successful Response
     * @throws ApiError
     */
    public static listBusinessMetricsApiV1BusinessesBusinessIdMetricsGet({
        businessId,
        page = 1,
        pageSize = 20,
        platform,
        startDate,
        endDate,
    }: {
        businessId: string,
        /**
         * Page number
         */
        page?: number,
        /**
         * Items per page
         */
        pageSize?: number,
        /**
         * Filter by platform
         */
        platform?: (string | null),
        /**
         * Filter by period start
         */
        startDate?: (string | null),
        /**
         * Filter by period end
         */
        endDate?: (string | null),
    }): CancelablePromise<PaginatedResponse_MetricsSnapshotResponse_> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/businesses/{business_id}/metrics',
            path: {
                'business_id': businessId,
            },
            query: {
                'page': page,
                'page_size': pageSize,
                'platform': platform,
                'start_date': startDate,
                'end_date': endDate,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Extract metrics from Insights screenshot with vision model (v3 P8 Task 109)
     * Upload Instagram/Facebook Insights screenshot, strip metadata, and extract numbers with field confidences.
     * @returns MetricsExtractionResult Successful Response
     * @throws ApiError
     */
    public static extractScreenshotMetricsApiV1BusinessesBusinessIdMetricsExtractPost({
        businessId,
        formData,
    }: {
        businessId: string,
        formData: Body_extract_screenshot_metrics_api_v1_businesses__business_id__metrics_extract_post,
    }): CancelablePromise<MetricsExtractionResult> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/businesses/{business_id}/metrics/extract',
            path: {
                'business_id': businessId,
            },
            formData: formData,
            mediaType: 'multipart/form-data',
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Delete uploaded screenshot reference from metrics snapshot (v3 P8 Task 108)
     * Allow entrepreneur to delete their screenshot reference for privacy.
     * @returns MetricsSnapshotResponse Successful Response
     * @throws ApiError
     */
    public static deleteMetricScreenshotApiV1BusinessesBusinessIdMetricsSnapshotIdScreenshotDelete({
        businessId,
        snapshotId,
    }: {
        businessId: string,
        snapshotId: string,
    }): CancelablePromise<MetricsSnapshotResponse> {
        return __request(OpenAPI, {
            method: 'DELETE',
            url: '/api/v1/businesses/{business_id}/metrics/{snapshot_id}/screenshot',
            path: {
                'business_id': businessId,
                'snapshot_id': snapshotId,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Get 3-day coaching progress indicator (PRD §10 W-004)
     * Check how many days of metrics have been logged toward the 3-day Weekly Coach threshold.
     * @returns MetricsProgressResponse Successful Response
     * @throws ApiError
     */
    public static getCoachingProgressApiV1BusinessesBusinessIdMetricsProgressGet({
        businessId,
    }: {
        businessId: string,
    }): CancelablePromise<MetricsProgressResponse> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/businesses/{business_id}/metrics/progress',
            path: {
                'business_id': businessId,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Get aggregated performance charts data (F-016)
     * Retrieve timeseries timeline, channel comparison, and summary metrics for visualization.
     * @returns MetricsChartsResponse Successful Response
     * @throws ApiError
     */
    public static getMetricsChartsApiV1BusinessesBusinessIdMetricsChartsGet({
        businessId,
        days,
        platform,
    }: {
        businessId: string,
        /**
         * Number of past days to aggregate (e.g. 7, 14, 30)
         */
        days?: (number | null),
        /**
         * Filter by platform (instagram, facebook, or all)
         */
        platform?: (string | null),
    }): CancelablePromise<MetricsChartsResponse> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/businesses/{business_id}/metrics/charts',
            path: {
                'business_id': businessId,
            },
            query: {
                'days': days,
                'platform': platform,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Get single metrics snapshot detail (F-015)
     * Retrieve specific metrics snapshot details.
     * @returns MetricsSnapshotResponse Successful Response
     * @throws ApiError
     */
    public static getSingleMetricSnapshotApiV1BusinessesBusinessIdMetricsSnapshotIdGet({
        businessId,
        snapshotId,
    }: {
        businessId: string,
        snapshotId: string,
    }): CancelablePromise<MetricsSnapshotResponse> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/businesses/{business_id}/metrics/{snapshot_id}',
            path: {
                'business_id': businessId,
                'snapshot_id': snapshotId,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
}
