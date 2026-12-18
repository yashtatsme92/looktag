export type LookVisibilityAction = "publish" | "unpublish";

export type LookVisibilityCopy = {
  title: string;
  body: string;
  confirm: string;
  pending: string;
  success: string;
  error: string;
};

/** Copy for the You-tab publish and unpublish confirmation. */
export function lookVisibilityCopy(action: LookVisibilityAction): LookVisibilityCopy {
  if (action === "publish") {
    return {
      title: "Publish look?",
      body: "This look will become publicly visible on your profile and Looktag.",
      confirm: "Publish",
      pending: "Publishing...",
      success: "Look published",
      error: "Could not publish this look.",
    };
  }
  return {
    title: "Unpublish look?",
    body: 'This look will be hidden from public pages and moved back to "Not published" in your You tab.',
    confirm: "Unpublish",
    pending: "Unpublishing...",
    success: "Look unpublished",
    error: "Could not unpublish this look.",
  };
}
