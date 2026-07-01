import { useEffect, useState } from "react";
import { Bell, BellOff } from "lucide-react";
import { getPushKey, postPushSubscription } from "../api.js";
import { hasPushSubscription, pushSupported, subscribeToPush } from "../push.js";
import { Button } from "@/components/ui/button";

// T8: one-tap push opt-in in the top bar. Renders nothing when the browser
// can't push or the server has no VAPID keys — an affordance that can't work
// shouldn't exist. Notification.permission "denied" shows a disabled state
// rather than vanishing, so the user knows where the setting lives.
type BellState = "hidden" | "off" | "working" | "on" | "denied";

export function NotifyBell() {
  const [state, setState] = useState<BellState>("hidden");
  const [key, setKey] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!pushSupported()) return;
      try {
        const serverKey = await getPushKey();
        if (cancelled || !serverKey) return;
        setKey(serverKey);
        if (Notification.permission === "denied") return setState("denied");
        setState((await hasPushSubscription()) ? "on" : "off");
      } catch {
        // Server unreachable → the sync banner already tells that story.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (state === "hidden") return null;

  async function enable() {
    if (!key) return;
    setState("working");
    try {
      const subscription = await subscribeToPush(key);
      if (!subscription) return setState("denied"); // user said no in the prompt
      await postPushSubscription(subscription);
      setState("on");
    } catch {
      setState("off"); // tap again to retry
    }
  }

  if (state === "on") {
    return (
      <span
        className="inline-flex size-8 items-center justify-center text-primary"
        title="Notifications on"
        role="status"
      >
        <Bell className="size-4" aria-hidden="true" />
      </span>
    );
  }

  return (
    <Button
      variant="outline"
      size="icon"
      className="rounded-full"
      onClick={() => void enable()}
      disabled={state === "working" || state === "denied"}
      title={
        state === "denied"
          ? "Notifications blocked — allow them in your browser settings"
          : "Get a push for high-confidence action emails + a daily digest"
      }
      aria-label="Enable notifications"
    >
      <BellOff aria-hidden="true" />
    </Button>
  );
}
