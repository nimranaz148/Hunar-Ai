/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
/**
 * Credentials and join window information for an Agora RTC mentoring room (v3 Phase 4).
 */
export type RoomTokenResponse = {
    token: string;
    channel_name: string;
    uid: number;
    app_id: string;
    expires_at: string;
    join_window_start: string;
    join_window_end: string;
};

