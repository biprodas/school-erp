"use client";

import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { apiConfig } from "~/config/api-config";
import { api } from "~/lib/api/client";
import { errorMessage } from "~/apis/platform/shared";

export interface QueueBoardTicket {
  /** API path with a one-time ticket, e.g. `/api/platform/queues/board?ticket=…`. */
  url: string;
  expiresIn: number;
}

// ---- Transport ----

export const getQueueBoardTicket = () =>
  api.post<QueueBoardTicket>("/platform/queues/ticket");

/** The ticket path on the API's origin (the base URL may be relative). */
const boardUrl = (path: string): string =>
  new URL(path, new URL(apiConfig.baseUrl, window.location.origin)).toString();

// ---- Hooks ----

/**
 * Opens the Bull Board queue dashboard (platform super-admins) in a new tab.
 * The tab is opened during the click, before the ticket request, so popup
 * blockers allow it; it's pointed at the board once the ticket arrives.
 */
export const useOpenQueueBoard = () => {
  const mutation = useMutation({
    mutationFn: async (tab: Window | null) => {
      const ticket = await getQueueBoardTicket();
      return { tab, url: boardUrl(ticket.url) };
    },
    onSuccess: ({ tab, url }) => {
      if (tab) {
        tab.opener = null;
        tab.location.href = url;
      } else {
        window.open(url, "_blank", "noopener");
      }
    },
    onError: (e, tab) => {
      tab?.close();
      toast.error(errorMessage(e, "Could not open the queue dashboard"));
    },
  });

  return {
    open: () => mutation.mutate(window.open("about:blank", "_blank")),
    isPending: mutation.isPending,
  };
};
