import { useEffect, useRef } from "react";
import { useToast } from "@/components/ui/use-toast";

const REMINDER_KEY = "km-daily-task-reminder-at";
const TWO_HOURS = 2 * 60 * 60 * 1000;

/**
 * Reminds the team every 2 hours while the dashboard is open and daily posts
 * are still pending. The last reminder time is kept in localStorage so a page
 * reload does not restart the 2-hour clock.
 */
export default function TaskReminder({ pending }) {
  const { toast } = useToast();
  const pendingRef = useRef(pending);
  pendingRef.current = pending;

  useEffect(() => {
    const stored = Number(localStorage.getItem(REMINDER_KEY));
    const last = stored || Date.now();
    if (!stored) localStorage.setItem(REMINDER_KEY, String(last));

    let interval;

    const remind = () => {
      localStorage.setItem(REMINDER_KEY, String(Date.now()));
      const count = pendingRef.current;
      if (count <= 0) return;

      const message = `${count} daily post${count === 1 ? "" : "s"} still to tick off.`;
      toast({ title: "⏰ Daily posts reminder", description: message, duration: 15000 });

      if ("Notification" in window && Notification.permission === "granted") {
        try {
          new Notification("Daily posts still pending", { body: message, tag: "daily-posts" });
        } catch (_) {}
      }
    };

    const timeout = setTimeout(() => {
      remind();
      interval = setInterval(remind, TWO_HOURS);
    }, Math.max(0, last + TWO_HOURS - Date.now()));

    return () => {
      clearTimeout(timeout);
      if (interval) clearInterval(interval);
    };
  }, []);

  return null;
}
