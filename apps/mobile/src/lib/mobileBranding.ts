export type MobileStageLabel = "Dev";

export function resolveMobileStageLabel(appVariant: unknown): MobileStageLabel | null {
  // oxlint-disable-next-line acvila/no-untranslated-copy -- release channel names
  if (appVariant === "development") return "Dev";
  return null;
}
