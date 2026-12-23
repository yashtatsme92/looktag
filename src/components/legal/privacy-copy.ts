/** Neutral retention line used when Privacy placeholders are hidden. */
export const PRIVACY_RETENTION_HIDDEN = "for as long as needed to run the service, then deleted.";

/** Required visitor-cookie disclosure. Shown in both placeholder flag states. */
export const PRIVACY_VISITOR_COOKIE_RETENTION =
  "lt_piece_visitor: set only if you allow analytics. It holds a random, signed ID so we count each piece view once per person per day. It expires after 30 days and isn't renewed. We store a scrambled version of the ID for 30 days, then delete it. The view, save and click totals we show creators don't identify anyone and are kept for up to 25 months.";

export const PRIVACY_PLACEHOLDER_TOKENS = [
  "[PUBLISH DATE]",
  "[LEGAL NAME]",
  "[POSTAL ADDRESS]",
  "[verify]",
  "[RETENTION]",
  "[MINIMUM AGE]",
] as const;

export type PrivacyCopyInput = {
  hidden: boolean;
  impressumOn: boolean;
};

export type PrivacyLegalCopy = {
  showLastUpdated: boolean;
  legalName: string;
  showPostalAddress: boolean;
  postalAddress: string;
  processorWhere: string;
  retentionSuffix: string;
  backups: string;
  emails: string;
  childrenAge: boolean;
  minimumAge: string;
  changesDateAbove: boolean;
  contactLegalName: string;
  showContactPostalAddress: boolean;
  showImpressumNote: boolean;
};

/** Copy for the variable legal-detail spans on /privacy. */
export function privacyLegalCopy({ hidden, impressumOn }: PrivacyCopyInput): PrivacyLegalCopy {
  if (!hidden) {
    return {
      showLastUpdated: true,
      legalName: "[LEGAL NAME]",
      showPostalAddress: true,
      postalAddress: "[POSTAL ADDRESS]",
      processorWhere: "[verify]",
      retentionSuffix: "[RETENTION]",
      backups: "[RETENTION]",
      emails: "[RETENTION]",
      childrenAge: true,
      minimumAge: "[MINIMUM AGE]",
      changesDateAbove: true,
      contactLegalName: "[LEGAL NAME]",
      showContactPostalAddress: true,
      showImpressumNote: true,
    };
  }
  return {
    showLastUpdated: false,
    legalName: "Looktag",
    showPostalAddress: false,
    postalAddress: "",
    processorWhere: "",
    retentionSuffix: "",
    backups: PRIVACY_RETENTION_HIDDEN,
    emails: PRIVACY_RETENTION_HIDDEN,
    childrenAge: false,
    minimumAge: "Looktag isn't meant for children.",
    changesDateAbove: false,
    contactLegalName: "Looktag",
    showContactPostalAddress: false,
    showImpressumNote: impressumOn,
  };
}

/** Flattened legal-detail text, used by tests to scan for bracketed placeholders. */
export function privacyLegalPlainText(input: PrivacyCopyInput): string {
  const copy = privacyLegalCopy(input);
  return [
    copy.showLastUpdated ? "Last updated: [PUBLISH DATE]" : "",
    `is run by ${copy.legalName}`,
    copy.showPostalAddress ? copy.postalAddress : "",
    copy.processorWhere,
    copy.processorWhere,
    copy.retentionSuffix,
    copy.retentionSuffix,
    copy.retentionSuffix,
    copy.backups,
    copy.emails,
    copy.minimumAge,
    copy.contactLegalName,
    copy.showContactPostalAddress ? "[POSTAL ADDRESS]" : "",
    copy.showImpressumNote ? "The Impressum has our full legal details" : "",
    PRIVACY_VISITOR_COOKIE_RETENTION,
  ].join("\n");
}
