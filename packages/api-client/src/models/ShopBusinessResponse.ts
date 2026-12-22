/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { ShopProductResponse } from './ShopProductResponse';
/**
 * Public business shop profile (Task 103).
 */
export type ShopBusinessResponse = {
    id: string;
    name: string;
    slug: string;
    niche: string;
    city: string;
    tagline?: (string | null);
    target_customer?: (string | null);
    whatsapp_phone?: (string | null);
    whatsapp_link: string;
    show_whatsapp_phone: boolean;
    shop_opt_in_search: boolean;
    products?: Array<ShopProductResponse>;
};

