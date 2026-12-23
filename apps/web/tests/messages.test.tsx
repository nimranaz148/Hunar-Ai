import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import MessagesPage from "@/app/(dashboard)/messages/page";
import AdminInboxPage from "@/app/(admin)/admin/inbox/page";
import {
  AuthService,
  MessagesService,
  AdminMessagesService,
  ConversationSummary,
  AdminConversationStatusRequest,
  MessageOut,
} from "@/lib/api";

const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => "/messages",
  useRouter: () => ({
    push: mockPush,
  }),
  useSearchParams: () => ({
    get: () => null,
  }),
}));

const mockUser = {
  id: "user-1",
  email: "entrepreneur@hunar.pk",
  name: "Fatima Khan",
  role: "entrepreneur",
  status: "active",
  language: "en",
  created_at: "2026-10-01T00:00:00Z",
};

const mockConversations: ConversationSummary[] = [
  {
    id: "conv-1",
    type: ConversationSummary.type.SUPPORT,
    status: ConversationSummary.status.OPEN,
    title: "Hunar Support",
    participants: [
      { user_id: "user-1", name: "Fatima Khan", role: "entrepreneur" },
      { user_id: "admin-1", name: "Super Admin", role: "super_admin" },
    ],
    last_message: {
      id: 101,
      conversation_id: "conv-1",
      sender_id: "admin-1",
      sender_name: "Super Admin",
      body: "Hello! How can we help today?",
      kind: MessageOut.kind.TEXT,
      created_at: "2026-10-31T10:00:00Z",
    },
    last_message_at: "2026-10-31T10:00:00Z",
    unread_count: 1,
    can_reply: true,
  },
  {
    id: "conv-2",
    type: ConversationSummary.type.BOOKING,
    status: ConversationSummary.status.OPEN,
    title: "Mentorship with Ayesha",
    participants: [
      { user_id: "user-1", name: "Fatima Khan", role: "entrepreneur" },
      { user_id: "mentor-2", name: "Ayesha Mentor", role: "mentor" },
    ],
    last_message: {
      id: 102,
      conversation_id: "conv-2",
      sender_id: "mentor-2",
      sender_name: "Ayesha Mentor",
      body: "Looking forward to our session!",
      kind: MessageOut.kind.TEXT,
      created_at: "2026-10-31T09:00:00Z",
    },
    last_message_at: "2026-10-31T09:00:00Z",
    unread_count: 0,
    can_reply: true,
  },
];

describe("Unified Messages Page (/messages)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.HTMLElement.prototype.scrollIntoView = vi.fn();
    vi.spyOn(AuthService, "getMeApiV1AuthMeGet").mockResolvedValue(mockUser as never);
    vi.spyOn(MessagesService, "listMyConversationsApiV1ConversationsGet").mockResolvedValue(mockConversations);
    vi.spyOn(MessagesService, "getMessagesApiV1ConversationsConversationIdMessagesGet").mockResolvedValue({
      items: [
        {
          id: 101,
          conversation_id: "conv-1",
          sender_id: "admin-1",
          sender_name: "Super Admin",
          body: "Hello! How can we help today?",
          kind: MessageOut.kind.TEXT,
          created_at: "2026-10-31T10:00:00Z",
        },
      ],
      next_before: null,
    });
    vi.spyOn(MessagesService, "markReadApiV1ConversationsConversationIdReadPost").mockResolvedValue(undefined as never);
  });

  it("renders conversations list and inbox header", async () => {
    render(<MessagesPage />);

    await waitFor(() => {
      expect(screen.getAllByText("Hunar Support").length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText("Mentorship with Ayesha")).toBeInTheDocument();
    });
  });

  it("selects conversation and sends a new message", async () => {
    const sendSpy = vi.spyOn(MessagesService, "sendMessageApiV1ConversationsConversationIdMessagesPost").mockResolvedValue({
      id: 103,
      conversation_id: "conv-2",
      sender_id: "user-1",
      sender_name: "Fatima Khan",
      body: "I need help with my payment receipt.",
      kind: MessageOut.kind.TEXT,
      created_at: "2026-10-31T10:05:00Z",
    });

    render(<MessagesPage />);

    await waitFor(() => {
      expect(screen.getByText("Mentorship with Ayesha")).toBeInTheDocument();
    });

    // Click conversation
    fireEvent.click(screen.getByText("Mentorship with Ayesha"));

    await waitFor(() => {
      expect(screen.getByPlaceholderText(/Type your message/i)).toBeInTheDocument();
    });

    const input = screen.getByPlaceholderText(/Type your message/i);
    fireEvent.change(input, { target: { value: "I need help with my payment receipt." } });

    const sendBtn = screen.getByRole("button", { name: /send/i });
    fireEvent.click(sendBtn);

    await waitFor(() => {
      expect(sendSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          conversationId: "conv-2",
          requestBody: { body: "I need help with my payment receipt." },
        })
      );
    });
  });
});

describe("Admin Inbox Page (/admin/inbox)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.HTMLElement.prototype.scrollIntoView = vi.fn();
    vi.spyOn(AuthService, "getMeApiV1AuthMeGet").mockResolvedValue({
      id: "admin-1",
      email: "admin@hunar.pk",
      name: "Super Admin",
      role: "super_admin",
      status: "active",
      language: "en",
      created_at: "2026-10-01T00:00:00Z",
    } as never);

    vi.spyOn(AdminMessagesService, "adminConversationsApiV1AdminChatConversationsGet").mockResolvedValue([
      {
        id: "support-conv-1",
        type: ConversationSummary.type.SUPPORT,
        status: ConversationSummary.status.OPEN,
        title: "Support - User Fatima",
        participants: [
          { user_id: "user-1", name: "Fatima Khan", role: "entrepreneur" },
        ],
        last_message: {
          id: 50,
          conversation_id: "support-conv-1",
          sender_id: "user-1",
          sender_name: "Fatima Khan",
          body: "Need help with onboarding.",
          kind: MessageOut.kind.TEXT,
          created_at: "2026-10-31T08:00:00Z",
        },
        last_message_at: "2026-10-31T08:00:00Z",
        unread_count: 1,
        can_reply: true,
      },
    ]);

    vi.spyOn(MessagesService, "getMessagesApiV1ConversationsConversationIdMessagesGet").mockResolvedValue({
      items: [
        {
          id: 50,
          conversation_id: "support-conv-1",
          sender_id: "user-1",
          sender_name: "Fatima Khan",
          body: "Need help with onboarding.",
          kind: MessageOut.kind.TEXT,
          created_at: "2026-10-31T08:00:00Z",
        },
      ],
      next_before: null,
    });
  });

  it("renders support ticket and resolves ticket", async () => {
    const statusSpy = vi.spyOn(AdminMessagesService, "adminStatusApiV1AdminChatConversationsConversationIdPatch").mockResolvedValue({
      id: "support-conv-1",
      type: ConversationSummary.type.SUPPORT,
      status: ConversationSummary.status.RESOLVED,
      title: "Support - User Fatima",
      can_reply: true,
    } as never);

    render(<AdminInboxPage />);

    await waitFor(() => {
      expect(screen.getByText("Support - User Fatima")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Support - User Fatima"));

    await waitFor(() => {
      expect(screen.getByText("Mark Resolved")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByText("Mark Resolved"));

    await waitFor(() => {
      expect(statusSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          conversationId: "support-conv-1",
          requestBody: { status: AdminConversationStatusRequest.status.RESOLVED },
        })
      );
    });
  });
});
