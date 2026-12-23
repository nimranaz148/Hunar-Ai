/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
/**
 * Feedback item returned to clients and admin.
 */
export type FeedbackResponse = {
    id: string;
    user_id: string;
    user_name: string;
    booking_id?: (string | null);
    context: string;
    rating?: (number | null);
    text?: (string | null);
    created_at: string;
};

