import { msg, useGT, useMessages } from "gt-react";

import {
  WorkspaceBreadcrumb,
  WorkspaceBreadcrumbItem,
  WorkspaceBreadcrumbSeparator,
} from "../WorkspaceBreadcrumb";
import { useNavigate } from "@tanstack/react-router";
import { Button } from "../ui/button";
import { settingsNavGroups, SETTINGS_NAV_LABELS, SETTINGS_SECTION_LABELS } from "./settingsSearch";
import { useHasSecretProvidersEnvironment } from "./useAvailableSettingsSearchItems";
import { useSettingsSectionPrefetch } from "./useSettingsSectionPrefetch";

const SETTINGS_LABEL = msg("Settings");

const SETTINGS_BREADCRUMB_LABELS: Readonly<Record<string, string>> = {
  ...SETTINGS_SECTION_LABELS,
  "/settings/diagnostics": msg("Diagnostics"),
  "/settings/open-source-licenses": msg("Open source licenses"),
};

function settingsBreadcrumbLabel(pathname: string): string | null {
  const normalizedPathname = pathname.replace(/\/+$/, "") || "/";
  return SETTINGS_BREADCRUMB_LABELS[normalizedPathname] ?? null;
}

export function SettingsBreadcrumb({ pathname }: { pathname: string }) {
  const gt = useGT();
  const m = useMessages();
  const sectionLabel = settingsBreadcrumbLabel(pathname);
  const navigate = useNavigate();
  const preload = useSettingsSectionPrefetch();
  const group = settingsNavGroups(useHasSecretProvidersEnvironment()).find(({ paths }) =>
    paths.some((path) => path === pathname),
  );
  if (group && group.paths.length > 1) {
    return (
      <nav aria-label={m(group.heading)} className="flex min-w-0 flex-wrap items-center gap-1 py-2">
        {group.paths.map((to) => (
          <Button
            key={to}
            size="sm-pill"
            variant={to === pathname ? "secondary" : "ghost-muted"}
            aria-current={to === pathname ? "page" : undefined}
            onFocus={() => preload(to)}
            onPointerEnter={() => preload(to)}
            onClick={() =>
              void navigate({ to, hash: "", replace: true, hashScrollIntoView: false })
            }
          >
            {m(SETTINGS_NAV_LABELS[to])}
          </Button>
        ))}
      </nav>
    );
  }

  return (
    <WorkspaceBreadcrumb ariaLabel={gt`Settings breadcrumb`}>
      {sectionLabel ? (
        <>
          <WorkspaceBreadcrumbItem>{m(SETTINGS_LABEL)}</WorkspaceBreadcrumbItem>
          <WorkspaceBreadcrumbSeparator />
        </>
      ) : null}
      <WorkspaceBreadcrumbItem current className="truncate">
        {m(sectionLabel ?? SETTINGS_LABEL)}
      </WorkspaceBreadcrumbItem>
    </WorkspaceBreadcrumb>
  );
}
