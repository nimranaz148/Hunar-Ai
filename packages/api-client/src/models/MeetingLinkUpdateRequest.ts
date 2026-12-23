/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
/**
 * Payload for mentor updating meeting link and/or phone fallback (Hunar v3 Phase 3).
 */
export type MeetingLinkUpdateRequest = {
    /**
     * Google Meet, Zoom, or WhatsApp call link
     */
    meeting_url?: (string | null);
    /**
     * Direct phone or WhatsApp number fallback
     */
    phone_contact?: (string | null);
};

