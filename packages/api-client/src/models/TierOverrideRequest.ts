/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
/**
 * Payload for Super Admin manual tier override (Task 101).
 */
export type TierOverrideRequest = {
    /**
     * Target tier status
     */
    tier: TierOverrideRequest.tier;
    /**
     * Audit reason for manual override
     */
    reason: string;
};
export namespace TierOverrideRequest {
    /**
     * Target tier status
     */
    export enum tier {
        NONE = 'none',
        RISING = 'rising',
        TRUSTED = 'trusted',
        TOP = 'top',
        DEMO = 'demo',
    }
}

