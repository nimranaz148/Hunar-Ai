import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, act } from "@testing-library/react";
import SessionRoomPage from "@/app/(dashboard)/sessions/[bookingId]/page";
import { BookingsService, AuthService, MessagesService } from "@/lib/api";

// A fake Agora client: records event handlers so the test can play the other participant.
type Handler = (...args: unknown[]) => void;
const handlers: Record<string, Handler> = {};
const fakeClient = {
  uid: 111,
  remoteUsers: [] as unknown[],
  on: (event: string, fn: Handler) => {
    handlers[event] = fn;
  },
  enableAudioVolumeIndicator: vi.fn(),
  join: vi.fn().mockResolvedValue(111),
  publish: vi.fn().mockResolvedValue(undefined),
  subscribe: vi.fn().mockResolvedValue(undefined),
  leave: vi.fn().mockResolvedValue(undefined),
};

vi.mock("agora-rtc-sdk-ng", () => ({
  default: {
    createClient: () => fakeClient,
    createMicrophoneAudioTrack: vi.fn().mockResolvedValue({ close: vi.fn(), setEnabled: vi.fn() }),
  },
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/sessions/booking-9",
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => ({ get: () => null }),
  useParams: () => ({ bookingId: "booking-9" }),
}));

const booking = {
  id: "booking-9",
  service_title: "Pricing review",
  mentor_name: "Ayesha Siddiqua",
  entrepreneur_name: "Fatima Ali",
  status: "accepted",
  verified_minutes: 0,
  delivered: false,
  no_show: false,
};

function mockRoom(token: { token: string; app_id: string }) {
  vi.spyOn(AuthService, "getMeApiV1AuthMeGet").mockResolvedValue({
    id: "ent-1",
    role: "entrepreneur",
  } as never);
  vi.spyOn(BookingsService, "getBookingDetailsApiV1BookingsBookingIdGet").mockResolvedValue(
    booking as never
  );
  vi.spyOn(BookingsService, "getBookingRoomTokenApiV1BookingsBookingIdRoomTokenPost").mockResolvedValue({
    ...token,
    channel_name: "hunar-room-booking-9",
    uid: 111,
  } as never);
  vi.spyOn(BookingsService, "postRoomPresenceApiV1BookingsBookingIdRoomPresencePost").mockResolvedValue(
    {} as never
  );
  vi.spyOn(BookingsService, "getBookingRoomStatusApiV1BookingsBookingIdRoomStatusGet").mockResolvedValue(
    {} as never
  );
  vi.spyOn(MessagesService, "listMyConversationsApiV1ConversationsGet").mockResolvedValue([]);
}

describe("Session room shows the other participant only as Agora reports them", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    for (const k of Object.keys(handlers)) delete handlers[k];
    fakeClient.remoteUsers = [];
  });

  it("waits, then shows connected, speaking and left from Agora events", async () => {
    mockRoom({ token: "007realtoken", app_id: "real-app-id" });
    render(<SessionRoomPage />);

    const status = await screen.findByTestId("remote-status");
    await waitFor(() => expect(status).toHaveTextContent("Waiting for Ayesha Siddiqua to join"));
    expect(status).not.toHaveTextContent("Connected");

    await act(async () => handlers["user-joined"]?.({ uid: 222 }));
    expect(screen.getByTestId("remote-status")).toHaveTextContent(/^Connected$/);

    await act(async () => handlers["volume-indicator"]?.([{ uid: 222, level: 40 }]));
    expect(screen.getByTestId("remote-status")).toHaveTextContent("Connected — speaking");

    // Our own voice must not count as the other person speaking.
    await act(async () => handlers["volume-indicator"]?.([{ uid: 111, level: 80 }]));
    expect(screen.getByTestId("remote-status")).toHaveTextContent(/^Connected$/);

    await act(async () => handlers["user-left"]?.({ uid: 222 }));
    expect(screen.getByTestId("remote-status")).toHaveTextContent("Left the room");
  });

  it("says live audio is not configured in demo mode instead of faking a connection", async () => {
    mockRoom({ token: "mock-agora-rtc-token", app_id: "mock-agora-app-id" });
    render(<SessionRoomPage />);

    const status = await screen.findByTestId("remote-status");
    await waitFor(() => expect(status).toHaveTextContent("live audio is not configured"));
    expect(status).not.toHaveTextContent("Connected");
  });
});
