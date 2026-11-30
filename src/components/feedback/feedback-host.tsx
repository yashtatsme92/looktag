import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { useKeyboardDock } from "@/components/looks/use-keyboard-dock";
import { surfaceFrom } from "@/lib/analytics/context";
import { track } from "@/lib/analytics/runtime";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import {
  FEEDBACK_MAX,
  FEEDBACK_MIN,
  FEEDBACK_OPEN_MS,
  FEEDBACK_TYPES,
  type FeedbackType,
} from "@/lib/feedback/message";
import { useFeedback } from "@/lib/feedback/store";
import { isStandaloneDisplay } from "@/lib/pwa/display";
import { useChromeLayout } from "@/lib/pwa/use-wide-layout";

const TYPE_LABEL: Record<FeedbackType, string> = {
  idea: "Idea",
  problem: "Problem",
  other: "Other",
};

type Phase = "idle" | "sending" | "success" | "error";

export function FeedbackHost() {
  const open = useFeedback((s) => s.open);
  const source = useFeedback((s) => s.source);
  const hide = useFeedback((s) => s.hide);
  const chrome = useChromeLayout();
  const { user, isPending } = useCurrentUserState();
  const [type, setType] = useState<FeedbackType>("idea");
  const [message, setMessage] = useState("");
  const [replyEmail, setReplyEmail] = useState("");
  const [company, setCompany] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState("");
  const [offline, setOffline] = useState(false);
  const openedAt = useRef(0);
  const opener = useRef<HTMLElement | null>(null);
  const wasOpen = useRef(false);
  const phaseRef = useRef<Phase>("idle");
  const privacyId = useId();
  const ideaRef = useRef<HTMLButtonElement>(null);
  const openerArmed = useRef(false);
  const guest = !isPending && !user;
  const locked = phase === "sending";
  const shell = chrome === "desktop" ? "modal" : "sheet";
  const ready = message.trim().length >= FEEDBACK_MIN;
  phaseRef.current = phase;
  useKeyboardDock();
  if (!open) openerArmed.current = false;
  if (typeof document !== "undefined" && open && !openerArmed.current) {
    const active = document.activeElement;
    if (active instanceof HTMLElement && active !== document.body && !active.closest("[data-feedback-shell]")) {
      opener.current = active;
    }
    openerArmed.current = true;
  }

  useEffect(() => {
    const sync = () => setOffline(typeof navigator !== "undefined" && navigator.onLine === false);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  useEffect(() => {
    if (open && !wasOpen.current) {
      openedAt.current = Date.now();
      track("feedback_opened", { type, source });
    }
    wasOpen.current = open;
  }, [open, source, type]);

  useEffect(() => {
    if (!open) return;
    const pin = () => {
      const node = ideaRef.current;
      if (!node || document.activeElement !== node) return;
      const scroller = node.closest(".feedback-scroll");
      if (scroller instanceof HTMLElement && scroller.scrollTop > 0) scroller.scrollTop = 0;
    };
    const frame = window.requestAnimationFrame(pin);
    const soon = window.setTimeout(pin, 50);
    const settled = window.setTimeout(pin, 550);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(soon);
      window.clearTimeout(settled);
    };
  }, [open]);

  useEffect(() => {
    if (!open || phase !== "success") return;
    const timer = window.setTimeout(() => {
      closeAfterSuccess();
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [open, phase]);

  function resetDraft() {
    setType("idea");
    setMessage("");
    setReplyEmail("");
    setCompany("");
    setError("");
    setPhase("idle");
  }

  function closeAfterSuccess() {
    resetDraft();
    hide();
    opener.current?.focus({ preventScroll: true });
  }

  function dismiss() {
    if (phaseRef.current === "sending") return;
    if (phaseRef.current === "success") {
      closeAfterSuccess();
      return;
    }
    setError("");
    phaseRef.current = "idle";
    setPhase("idle");
    hide();
    opener.current?.focus({ preventScroll: true });
  }

  function onOpenChange(next: boolean) {
    if (!next && phaseRef.current === "idle") dismiss();
  }

  function showResult(next: Phase) {
    phaseRef.current = next;
    setPhase(next);
  }

  async function onSend() {
    if (phaseRef.current === "sending" || offline || !ready || isPending) return;
    const opened = openedAt.current;
    const honey = company.trim();
    const waited = Date.now() - opened >= FEEDBACK_OPEN_MS;
    phaseRef.current = "sending";
    setPhase("sending");
    setError("");
    try {
      const response = await fetch("/api/v1/feedback", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          type,
          message,
          replyEmail: guest ? replyEmail : "",
          company,
          pageUrl: `${location.pathname}${location.search}`,
          surface: surfaceFrom({ width: window.innerWidth, standalone: isStandaloneDisplay() }),
          viewport: `${window.innerWidth}x${window.innerHeight}`,
          locale: navigator.language,
          openedAt: opened,
        }),
      });
      if (response.status === 429) {
        showResult("error");
        setError("You've sent a lot today. Try again later.");
        return;
      }
      if (!response.ok) {
        showResult("error");
        setError("Couldn't send. Try again.");
        return;
      }
      if (!honey && waited) {
        try {
          track("feedback_sent", { type, source });
        } catch {
          /* analytics must not block the thanks state */
        }
      }
      showResult("success");
    } catch {
      showResult("error");
      setError(navigator.onLine === false ? "You're offline" : "Couldn't send. Try again.");
    }
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange} dismissible={false} repositionInputs={false}>
      <DrawerContent
        className="account-sheet-modal feedback-sheet"
        data-feedback-shell={shell}
        data-kb-root=""
        aria-describedby={phase === "success" ? undefined : privacyId}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          opener.current?.focus({ preventScroll: true });
        }}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          ideaRef.current?.focus({ preventScroll: true });
        }}
        onPointerDownOutside={(event) => {
          event.preventDefault();
        }}
        onEscapeKeyDown={(event) => {
          event.preventDefault();
          if (phaseRef.current !== "sending") dismiss();
        }}
      >
        <DrawerHeader>
          <DrawerTitle>Send feedback</DrawerTitle>
        </DrawerHeader>
        <div className="feedback-scroll">
          {phase === "success" ? (
            <p className="feedback-thanks" role="status">
              Thanks, we read every message.
            </p>
          ) : (
            <>
              <div className="feedback-types" role="radiogroup" aria-label="Feedback type">
                {FEEDBACK_TYPES.map((value) => (
                  <button
                    key={value}
                    ref={value === "idea" ? ideaRef : undefined}
                    type="button"
                    role="radio"
                    aria-checked={type === value}
                    disabled={locked}
                    onClick={() => setType(value)}
                  >
                    {TYPE_LABEL[value]}
                  </button>
                ))}
              </div>
              <textarea
                className="feedback-message"
                aria-label="Message"
                placeholder="What's on your mind?"
                maxLength={FEEDBACK_MAX}
                value={message}
                disabled={locked}
                onChange={(event) => setMessage(event.target.value)}
              />
              {guest ? (
                <label className="feedback-email-label">
                  Email (if you'd like a reply)
                  <input
                    className="feedback-email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    value={replyEmail}
                    disabled={locked}
                    onChange={(event) => setReplyEmail(event.target.value)}
                  />
                </label>
              ) : null}
              <input
                className="feedback-honey"
                name="company"
                tabIndex={-1}
                aria-hidden="true"
                autoComplete="off"
                value={company}
                onChange={(event) => setCompany(event.target.value)}
              />
              <p id={privacyId} className="feedback-privacy">
                We'll use this to improve Looktag. We include the page and device type, and your username if you're signed in.{" "}
                <a href="/privacy">Privacy</a>
              </p>
              {offline ? (
                <p className="feedback-error" role="status">
                  You're offline
                </p>
              ) : error ? (
                <p className="feedback-error" role="alert">
                  {error}
                </p>
              ) : null}
            </>
          )}
        </div>
        <div className="feedback-actions" data-kb-dock="">
          {phase === "success" ? (
            <button type="button" className="feedback-send" onClick={closeAfterSuccess}>
              Done
            </button>
          ) : (
            <>
              <button
                type="button"
                className="feedback-send"
                disabled={locked || offline || !ready || isPending}
                aria-busy={locked || undefined}
                onClick={() => void onSend()}
              >
                {locked ? <span className="feedback-spinner" aria-hidden="true" /> : null}
                Send
              </button>
              <button type="button" className="feedback-cancel" disabled={locked} onClick={dismiss}>
                Cancel
              </button>
            </>
          )}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
