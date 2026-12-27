import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/app-shell";
import { Skeleton } from "@/components/ds";
import { LookEditor } from "@/components/looks/look-editor";
import { Button } from "@/components/ui/button";
import { useCurrentUserState } from "@/lib/auth/use-current-user";
import { isUnauthorized } from "@/lib/looks/api";
import { getMyUnpublishedLook, publishMyLook } from "@/lib/claims/owner-api";
import { leaveEditMode } from "@/lib/nav/back";
import { ownsLook, type Look } from "@/lib/looks/types";
import { useLook, useLooksStore } from "@/lib/looks/store";
import { syncLookGallery, type GalleryDraft } from "@/lib/looks/gallery-client";
import { userMessage } from "@/lib/errors/user-message";

export const Route = createFileRoute("/looks/$lookId_/edit")({ component: EditLook });

function EditLook() {
  const { lookId } = Route.useParams();
  const stored = useLook(lookId);
  const hydrated = useLooksStore((s) => s.hydrated);
  const replaceLook = useLooksStore((s) => s.replaceLook);
  const upsertLookLocal = useLooksStore((s) => s.upsertLookLocal);
  const galleryRef = useRef<GalleryDraft | null>(null);
  const { user, isPending } = useCurrentUserState();
  const navigate = useNavigate();
  const router = useRouter();
  const [look, setLook] = useState<Look | null>(null);
  const [ownerLookLoaded, setOwnerLookLoaded] = useState(false);
  const [unpublishedOwnerUserId, setUnpublishedOwnerUserId] = useState<string | null>(null);
  const lookPath = `/looks/${lookId}`;

  function leaveLook() {
    const mode = leaveEditMode(typeof window === "undefined" ? null : window.history.state, lookId);
    if (mode === "back") {
      router.history.back();
      return;
    }
    if (unpublishedOwnerUserId) {
      void navigate({ to: "/login", search: { pane: "drafts" }, replace: true });
      return;
    }
    void navigate({ to: "/looks/$lookId", params: { lookId }, replace: true });
  }

  useEffect(() => {
    if (stored && (!look || look.id !== stored.id)) {
      setLook(stored);
    }
  }, [stored, look]);

  useEffect(() => {
    if (!user || (unpublishedOwnerUserId && unpublishedOwnerUserId !== user.id)) {
      if (unpublishedOwnerUserId) {
        setLook(null);
        setUnpublishedOwnerUserId(null);
        setOwnerLookLoaded(false);
      }
      return;
    }
    if (!hydrated || stored || ownerLookLoaded) return;
    let active = true;
    void getMyUnpublishedLook({ data: lookId })
      .then((ownedLook) => {
        if (active && ownedLook) {
          setLook(ownedLook);
          setUnpublishedOwnerUserId(user.id);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setOwnerLookLoaded(true);
      });
    return () => {
      active = false;
    };
  }, [hydrated, lookId, ownerLookLoaded, stored, unpublishedOwnerUserId, user]);

  if (
    isPending ||
    !hydrated ||
    (stored && !look) ||
    (user && !stored && !ownerLookLoaded) ||
    (unpublishedOwnerUserId && user?.id !== unpublishedOwnerUserId)
  ) {
    return (
      <AppShell title="Edit" backTo={lookPath} onBack={leaveLook}>
        <Skeleton className="h-80 rounded-xl" />
      </AppShell>
    );
  }

  if (!user) {
    return (
      <AppShell title="Edit" backTo={lookPath} onBack={leaveLook}>
        <h1 className="font-display text-4xl">Sign in to edit</h1>
        <p className="mt-3 text-muted-foreground">Only the creator can change a look.</p>
        <Button asChild className="mt-6">
          <Link to="/login" search={{ next: `/looks/${lookId}/edit` }}>
            Sign in
          </Link>
        </Button>
      </AppShell>
    );
  }

  if (!look) {
    return (
      <AppShell title="Edit" backTo="/">
        <h1 className="font-display text-4xl">Look not found</h1>
        <p className="mt-3 text-muted-foreground">It may have been deleted.</p>
        <Button asChild className="mt-6">
          <Link to="/">Back to looks</Link>
        </Button>
      </AppShell>
    );
  }

  if (!ownsLook(look, user.id)) {
    return (
      <AppShell title="Edit" backTo={lookPath} onBack={leaveLook}>
        <h1 className="font-display text-4xl">This look is not yours</h1>
        <p className="mt-3 text-muted-foreground">
          You can shop it, or publish a new look under your account.
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Button type="button" variant="outline" onClick={leaveLook}>
            View look
          </Button>
          <Button asChild>
            <Link to="/create">New look</Link>
          </Button>
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell title="Edit" backTo={unpublishedOwnerUserId ? "/login?pane=drafts" : lookPath} onBack={leaveLook} header="hidden">
      <LookEditor
        look={look}
        mode="edit"
        onChange={setLook}
        galleryRef={galleryRef}
        saveLabel="Save changes"
        unpublishedDraft={Boolean(unpublishedOwnerUserId)}
        onPublishDraft={
          unpublishedOwnerUserId
            ? async () => {
                try {
                  await replaceLook({ ...look, userId: user.id, updatedAt: Date.now() });
                  const draft = galleryRef.current;
                  if (draft?.dirty) {
                    const withPhotos = await syncLookGallery(look.id, draft.slides);
                    upsertLookLocal(withPhotos);
                  }
                  const published = await publishMyLook({ data: look.id });
                  upsertLookLocal(published);
                  toast.success("Look published");
                  void navigate({ to: "/looks/$lookId", params: { lookId }, replace: true });
                } catch (error) {
                  if (isUnauthorized(error)) {
                    toast.error("Sign in to edit this look.");
                    return;
                  }
                  toast.error(userMessage(error, "Could not publish this look."));
                }
              }
            : undefined
        }
        onCancel={leaveLook}
        onSave={async () => {
          try {
            await replaceLook({ ...look, userId: user.id, updatedAt: Date.now() });
            const draft = galleryRef.current;
            if (draft?.dirty) {
              const withPhotos = await syncLookGallery(look.id, draft.slides);
              upsertLookLocal(withPhotos);
            }
            toast.success("Look updated");
            if (!unpublishedOwnerUserId) leaveLook();
          } catch (error) {
            if (isUnauthorized(error)) {
              toast.error("Sign in to edit this look.");
              return;
            }
            toast.error(userMessage(error, "Could not save the look."));
          }
        }}
      />
    </AppShell>
  );
}
