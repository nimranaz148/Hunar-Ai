/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { OrderCreateRequest } from '../models/OrderCreateRequest';
import type { OrderMetricsResponse } from '../models/OrderMetricsResponse';
import type { OrderResponse } from '../models/OrderResponse';
import type { OrderStatusUpdateRequest } from '../models/OrderStatusUpdateRequest';
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request as __request } from '../core/request';
export class OrdersService {
    /**
     * List Orders
     * Retrieve order log for entrepreneur's business (Task 105).
     * @returns OrderResponse Successful Response
     * @throws ApiError
     */
    public static listMyOrdersApiV1OrdersGet({
        status,
        source,
    }: {
        /**
         * Filter by status
         */
        status?: (string | null),
        /**
         * Filter by source (self, customer_confirmed)
         */
        source?: (string | null),
    }): CancelablePromise<Array<OrderResponse>> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/orders',
            query: {
                'status': status,
                'source': source,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Create Order
     * Record a new order in one tap (Task 105).
     * @returns OrderResponse Successful Response
     * @throws ApiError
     */
    public static recordNewOrderApiV1OrdersPost({
        requestBody,
    }: {
        requestBody: OrderCreateRequest,
    }): CancelablePromise<OrderResponse> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/orders',
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Get Order Metrics
     * Get breakdown of confirmed vs self-logged revenue and order counts (Task 107).
     * @returns OrderMetricsResponse Successful Response
     * @throws ApiError
     */
    public static getMyOrderMetricsApiV1OrdersMetricsGet(): CancelablePromise<OrderMetricsResponse> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/orders/metrics',
        });
    }
    /**
     * Get Order Detail
     * Retrieve details for a specific order.
     * @returns OrderResponse Successful Response
     * @throws ApiError
     */
    public static getSingleOrderApiV1OrdersOrderIdGet({
        orderId,
    }: {
        orderId: string,
    }): CancelablePromise<OrderResponse> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/orders/{order_id}',
            path: {
                'order_id': orderId,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Update Order Status
     * Update order status (inquiry, confirmed, delivered, paid, cancelled) (Task 105).
     * @returns OrderResponse Successful Response
     * @throws ApiError
     */
    public static changeOrderStatusApiV1OrdersOrderIdStatusPatch({
        orderId,
        requestBody,
    }: {
        orderId: string,
        requestBody: OrderStatusUpdateRequest,
    }): CancelablePromise<OrderResponse> {
        return __request(OpenAPI, {
            method: 'PATCH',
            url: '/api/v1/orders/{order_id}/status',
            path: {
                'order_id': orderId,
            },
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Generate Confirmation Token
     * Generate or renew a 14-day single-use customer confirmation link for WhatsApp (Task 106).
     * @returns OrderResponse Successful Response
     * @throws ApiError
     */
    public static generateConfirmationLinkApiV1OrdersOrderIdTokenPost({
        orderId,
    }: {
        orderId: string,
    }): CancelablePromise<OrderResponse> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/orders/{order_id}/token',
            path: {
                'order_id': orderId,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
}
