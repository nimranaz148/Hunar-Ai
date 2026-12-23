/* generated using openapi-typescript-codegen -- do not edit */
/* istanbul ignore file */
/* tslint:disable */
/* eslint-disable */
import type { MessageOut } from './MessageOut';
import type { ParticipantInfo } from './ParticipantInfo';
export type ConversationSummary = {
    id: string;
    type: ConversationSummary.type;
    status: ConversationSummary.status;
    title: string;
    booking_id?: (string | null);
    participants?: Array<ParticipantInfo>;
    last_message?: (MessageOut | null);
    last_message_at?: (string | null);
    unread_count?: number;
    /**
     * False for announcements, closed chats and read-only bookings.
     */
    can_reply: boolean;
    /**
     * Plain line shown above the thread, e.g. why contacts are hidden.
     */
    notice?: (string | null);
};
export namespace ConversationSummary {
    export enum type {
        BOOKING = 'booking',
        SUPPORT = 'support',
        ANNOUNCEMENT = 'announcement',
    }
    export enum status {
        OPEN = 'open',
        RESOLVED = 'resolved',
        CLOSED = 'closed',
    }
}

