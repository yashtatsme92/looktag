import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/app-shell";
import { LookEditor } from "@/components/looks/look-editor";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { track } from "@/lib/analytics/runtime";
import { isUnauthorized } from "@/lib/looks/api";
import { chromeLayout } from "@/lib/pwa/use-wide-layout";
import { funnelUserState, recordLookCreated } from "@/lib/looks/funnel";
import { useLooksStore } from "@/lib/looks/store";
import { syncLookGallery, type GalleryDraft } from "@/lib/looks/gallery-client";
import { CREATE_DRAFT_KEY, persistCreateDraft } from "@/lib/looks/create-draft";
import { IG_IMPORT_KEY } from "@/lib/looks/ig-import";
import { emptyLook, type Look } from "@/lib/looks/types";
import { userMessage } from "@/lib/errors/user-message";
import { useUsernamePicker } from "@/components/looks/username-picker";

export const Route = createFileRoute("/create")({ component: CreateLook });

const DRAFT_KEY = CREATE_DRAFT_KEY;

function loadDraft(): Look | null {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Look>;
    if (!parsed || typeof parsed !== "object" || typeof parsed.id !== "string") return null;
    return {
      ...emptyLook(),
      ...parsed,
      id: parsed.id,
      tags: Array.isArray(parsed.tags) ? parsed.tags : [],
    };
  } catch {
    return null;
  }
}

function saveDraft(look: Look) {
  return persistCreateDraft(look);
}

function clearDraft() {
  try {
    sessionStorage.removeItem(DRAFT_KEY);
    sessionStorage.removeItem(IG_IMPORT_KEY);
  } catch {
    // private mode
  }
}

const PLACEHOLDER_LOOK: Look = {
  id: "create-draft",
  userId: "",
  title: "",
  caption: "",
  creator: "You",
  imageSrc: "",
  createdAt: 0,
  updatedAt: 0,
  tags: [],
};

function CreateLook() {
  const navigate = useNavigate();
  const router = useRouter();
  const addLook = useLooksStore((s) => s.addLook);
  const upsertLookLocal = useLooksStore((s) => s.upsertLookLocal);
  const { user, isPending } = useCurrentUserState();
  const [look, setLook] = useState<Look>(PLACEHOLDER_LOOK);
  const [draftReady, setDraftReady] = useState(false);
  const galleryRef = useRef<GalleryDraft | null>(null);
  const { requestUsername, usernamePicker } = useUsernamePicker();

  useLayoutEffect(() => {
    setLook(loadDraft() ?? emptyLook({ creator: "You" }));
    setDraftReady(true);
  }, []);

  useEffect(() => {
    track("create_started");
  }, []);

  useEffect(() => {
    if (!draftReady || look.id === "create-draft") return;
    saveDraft(look);
  }, [draftReady, look]);

  useEffect(() => {
    if (!user) return;
    setLook((current) => ({
      ...current,
      userId: user.id,
      creator:
        current.creator.trim() && current.creator !== "You"
          ? current.creator
          : user.displayName?.trim() || current.creator,
    }));
  }, [user?.id, user?.displayName]);

  return (
    <AppShell title="Create" largeTitle>
      {usernamePicker}
      {draftReady ? (
      <LookEditor
        key={look.id}
        look={look}
        mode="create"
        onChange={setLook}
        galleryRef={galleryRef}
        saveLabel={
          user ? "Publish look" : isPending ? "Checking account…" : "Sign in to publish"
        }
        beforeSave={async () => {
          if (isPending && !user) {
            toast.message("Still checking your account. Try again in a moment.");
            return false;
          }
          if (!user) return true;
          const username = await requestUsername(user.displayName || "Creator");
          return Boolean(username);
        }}
        showCreatorField={!user}
        onReset={() => {
          clearDraft();
          setLook(emptyLook({ creator: user?.displayName?.trim() || "You", userId: user?.id ?? "" }));
        }}
        onCancel={() => {
          if (router.history.canGoBack()) router.history.back();
          else void navigate({ to: "/", replace: true });
        }}
        onSave={async () => {
          if (isPending && !user) {
            toast.message("Still checking your account. Try again in a moment.");
            return;
          }
          if (!user) {
            saveDraft(look);
            return;
          }
          try {
            const saved = await addLook({ ...look, userId: user.id, updatedAt: Date.now() });
            const draft = galleryRef.current;
            if (draft?.dirty) {
              const withPhotos = await syncLookGallery(saved.id, draft.slides);
              upsertLookLocal(withPhotos);
            }
            recordLookCreated({
              chrome: chromeLayout(),
              lookId: saved.id,
              offerCount: saved.tags.reduce((sum, tag) => sum + (tag.offers?.length ?? 0), 0),
              pinCount: saved.tags.length,
              userState: funnelUserState(user.id),
            });
            clearDraft();
            toast.success("Look published");
            await navigate({ to: "/looks/$lookId", params: { lookId: saved.id } });
          } catch (error) {
            if (isUnauthorized(error)) {
              saveDraft(look);
              toast.error("Sign in to publish a look.");
              await navigate({ to: "/login", search: { next: "/create" } });
              return;
            }
            toast.error(userMessage(error, "Could not save the look."));
          }
        }}
      />
      ) : null}
    </AppShell>
  );
}
