/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { Body_upload_photo_for_product_api_v1_shop_products__product_id__photo_post } from '../models/Body_upload_photo_for_product_api_v1_shop_products__product_id__photo_post';
import type { ProductPhotoUploadResponse } from '../models/ProductPhotoUploadResponse';
import type { ShopSettingsResponse } from '../models/ShopSettingsResponse';
import type { ShopSettingsUpdateRequest } from '../models/ShopSettingsUpdateRequest';
import type { CancelablePromise } from '../core/CancelablePromise';
import { OpenAPI } from '../core/OpenAPI';
import { request as __request } from '../core/request';
export class ShopSettingsService {
    /**
     * Get Own Shop Settings
     * Retrieve entrepreneur's shop slug and WhatsApp settings.
     * @returns ShopSettingsResponse Successful Response
     * @throws ApiError
     */
    public static getMyShopSettingsApiV1ShopSettingsMeGet(): CancelablePromise<ShopSettingsResponse> {
        return __request(OpenAPI, {
            method: 'GET',
            url: '/api/v1/shop/settings/me',
        });
    }
    /**
     * Update Own Shop Settings
     * Configure slug, WhatsApp phone, search visibility, and tagline (Task 103).
     * @returns ShopSettingsResponse Successful Response
     * @throws ApiError
     */
    public static updateMyShopSettingsApiV1ShopSettingsMePatch({
        requestBody,
    }: {
        requestBody: ShopSettingsUpdateRequest,
    }): CancelablePromise<ShopSettingsResponse> {
        return __request(OpenAPI, {
            method: 'PATCH',
            url: '/api/v1/shop/settings/me',
            body: requestBody,
            mediaType: 'application/json',
            errors: {
                422: `Validation Error`,
            },
        });
    }
    /**
     * Upload Product Photo
     * Upload photo for a business product with image type & 5MB size limits (Task 104).
     * @returns ProductPhotoUploadResponse Successful Response
     * @throws ApiError
     */
    public static uploadPhotoForProductApiV1ShopProductsProductIdPhotoPost({
        productId,
        formData,
    }: {
        productId: string,
        formData: Body_upload_photo_for_product_api_v1_shop_products__product_id__photo_post,
    }): CancelablePromise<ProductPhotoUploadResponse> {
        return __request(OpenAPI, {
            method: 'POST',
            url: '/api/v1/shop/products/{product_id}/photo',
            path: {
                'product_id': productId,
            },
            formData: formData,
            mediaType: 'multipart/form-data',
            errors: {
                422: `Validation Error`,
            },
        });
    }
}
