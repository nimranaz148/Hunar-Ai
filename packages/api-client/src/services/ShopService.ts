/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { CustomerConfirmRequest } from '../models/CustomerConfirmRequest';
import type { CustomerConfirmResponse } from '../models/CustomerConfirmResponse';
import type { ShopBusinessResponse } from '../models/ShopBusinessResponse';
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request as __request } from '../core/request';
export class ShopService {
    /**
     * Get Public Shop Page
     * Retrieve public shop details and products with WhatsApp order links (Task 103).
     * @returns ShopBusinessResponse Successful Response
     * @throws ApiError
     */
    public static getPublicShopApiV1ShopSlugGet({
        slug,
    }: {
        slug: string,
    }): CancelablePromise<ShopBusinessResponse> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/shop/{slug}',
            path: {
                'slug': slug,
            },
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Customer Order Confirmation
     * Single-use link for customers to confirm receiving an order and optionally rate it (Task 106).
     * @returns CustomerConfirmResponse Successful Response
     * @throws ApiError
     */
    public static confirmOrderByCustomerApiV1ShopConfirmTokenPost({
        token,
        requestBody,
    }: {
        token: string,
        requestBody: CustomerConfirmRequest,
    }): CancelablePromise<CustomerConfirmResponse> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/shop/confirm/{token}',
            path: {
                'token': token,
            },
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                422: `Validation Error`,
            },
        });
    }
}
