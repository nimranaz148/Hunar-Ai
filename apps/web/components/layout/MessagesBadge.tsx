"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { MessageSquare } from "lucide-react";
import { MessagesService } from "@/lib/api";

export function MessagesBadge() {
  const [unreadCount, setUnreadCount] = useState<number>(0);

  useEffect(() => {
    let ignore = false;

    const fetchUnread = () => {
      MessagesService.unreadCountApiV1ConversationsUnreadCountGet()
        .then((res) => {
          if (!ignore && res && typeof res.count === "number") {
            setUnreadCount(res.count);
          }
        })
        .catch(() => {
          // Silently ignore if unauthenticated or network error
        });
    };

    fetchUnread();
    // Poll every 30 seconds for new messages
    const interval = setInterval(fetchUnread, 30000);

    return () => {
      ignore = true;
      clearInterval(interval);
    };
  }, []);

  return (
    <Link
      href="/messages"
      data-testid="messages-badge-link"
      aria-label={
        unreadCount > 0
          ? `${unreadCount} unread messages`
          : "Messages inbox"
      }
      className="relative inline-flex h-[var(--control-md)] w-[var(--control-md)] cursor-pointer items-center justify-center rounded-[var(--radius-md)] border-2 border-[var(--color-ink)] text-[var(--color-ink)] transition-colors hover:bg-[var(--color-marigold)]"
      title="Messages"
    >
      <MessageSquare className="w-5 h-5" />
      {unreadCount > 0 && (
        <span
          data-testid="messages-unread-badge"
          className="absolute -right-1.5 -top-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[var(--color-violet)] px-1 text-[10px] font-bold leading-none text-white"
        >
          {unreadCount > 99 ? "99+" : unreadCount}
        </span>
      )}
    </Link>
  );
}
