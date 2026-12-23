/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
/**
 * Payload for logging room join or leave presence (v3 Phase 4).
 */
export type PresenceActionRequest = {
    /**
     * 'join' when user enters the room; 'leave' when user exits
     */
    action: string;
    /**
     * Presence event source: 'client' or 'webhook'
     */
    source?: string;
};

