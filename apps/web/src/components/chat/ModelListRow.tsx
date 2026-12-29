import type { ProviderDriverKind, ProviderInstanceId } from "@novnski/contracts/providerInstance";
import { T, useGT } from "gt-react";
import { memo } from "react";
import { CheckIcon, StarIcon } from "@novnski/icons";
import { getDisplayModelName } from "./providerIconUtils";
import { ComboboxItem } from "../ui/combobox";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Kbd } from "../ui/kbd";
import { cn } from "~/lib/utils";
import { modelPickerModelKey } from "./modelPickerKeys";
import { ProviderInstanceIcon } from "./ProviderInstanceIcon";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";

export const ModelListRow = memo(function ModelListRow(props: {
  index: number;
  slug: string;
  name: string;
  showProvider?: boolean | undefined;
  subProvider?: string | undefined;
  instanceId: ProviderInstanceId;
  driverKind: ProviderDriverKind;
  providerDisplayName: string;
  providerAccentColor?: string | undefined;
  acpRegistryAgentId?: string | undefined;
  acpRegistryIconUrl?: string | undefined;
  isFavorite: boolean;
  /** In Favorites every row is starred, so the star shows only on hover. */
  favoriteStarOnHover?: boolean;
  isSelected: boolean;
  /** Marks this instance apart from another of the same provider. */
  showInstanceBadge: boolean;
  providerBadgeText?: string | undefined;
  showNewBadge?: boolean;
  unavailable?: boolean;
  jumpLabel?: string | null;
  disabledReason?: string | null;
  onToggleFavorite: (instanceId: ProviderInstanceId, slug: string) => void;
}) {
  const gt = useGT();
  const model = {
    slug: props.slug,
    name: props.name,
    subProvider: props.subProvider,
  };

  const byline = props.showProvider
    ? [props.providerDisplayName, props.subProvider].filter(Boolean).join(" · ")
    : props.subProvider;
  const starAlwaysVisible = props.isFavorite && !props.favoriteStarOnHover;

  const row = (
    <ComboboxItem
      hideIndicator
      selectedFill={props.isSelected}
      index={props.index}
      value={modelPickerModelKey(props.instanceId, props.slug)}
      disabled={Boolean(props.disabledReason)}
      className={cn(
        "group relative w-full !min-w-0 max-w-full cursor-pointer",
        props.disabledReason &&
          "data-disabled:pointer-events-auto data-disabled:cursor-not-allowed",
      )}
    >
      {props.isSelected ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-1.5 start-0 w-0.5 rounded-e-full bg-primary"
        />
      ) : null}
      <ProviderInstanceIcon
        driverKind={props.driverKind}
        displayName={props.providerDisplayName}
        accentColor={props.providerAccentColor}
        acpRegistryAgentId={props.acpRegistryAgentId}
        acpRegistryIconUrl={props.acpRegistryIconUrl}
        showBadge={props.showInstanceBadge}
        badgeText={props.providerBadgeText}
        className="h-4"
        size="compact"
        iconClassName="size-4"
        indicatorBackground="var(--popover)"
      />
      <div className={cn("flex min-w-0 flex-1 flex-col gap-0.5 text-left", byline && "py-0.5")}>
        <div className="flex min-w-0 items-center gap-1.5">
          <div
            className={cn(
              "min-w-0 text-sm leading-snug",
              props.showProvider ? "whitespace-normal [overflow-wrap:anywhere]" : "truncate",
              props.isSelected ? "font-medium" : "font-normal",
            )}
            // Names the row in full on hover only when it is cut off.
            onPointerEnter={(event) => {
              const name = event.currentTarget;
              name.title = name.scrollWidth > name.clientWidth ? getDisplayModelName(model) : "";
            }}
          >
            {getDisplayModelName(model)}
            {/* The logo is decorative, so name the provider for screen readers. */}
            {props.showProvider ? null : (
              <span className="sr-only">, {props.providerDisplayName}</span>
            )}
          </div>
          {props.showNewBadge ? (
            <span
              className="shrink-0 rounded border border-update/35 bg-update/15 px-0.5 py-px text-3xs font-bold uppercase leading-none tracking-wide text-update-foreground"
              aria-label={gt`New model`}
            >
              {gt({ context: "badge on a newly added model" })`New`}
            </span>
          ) : null}
          {props.unavailable ? (
            <Badge variant="outline" size="sm">
              <T context="badge on a model that cannot be selected">Unavailable</T>
            </Badge>
          ) : null}
        </div>
        {byline ? (
          <span
            className="min-w-0 truncate text-xs leading-tight text-muted-foreground/80"
            onPointerEnter={(event) => {
              const label = event.currentTarget;
              label.title = label.scrollWidth > label.clientWidth ? byline : "";
            }}
          >
            {byline}
          </span>
        ) : null}
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <span
          className={cn(
            "flex shrink-0 items-center justify-center",
            !starAlwaysVisible &&
              "w-0 overflow-hidden opacity-0 group-hover:w-6 group-hover:opacity-100 group-data-highlighted:w-6 group-data-highlighted:opacity-100 in-focus-visible:w-6 in-focus-visible:opacity-100 pointer-coarse:w-6 pointer-coarse:opacity-100",
          )}
        >
          <SharedTooltipTrigger
            render={
              <Button
                size="icon-xs"
                variant="ghost-muted"
                onClick={(event) => {
                  event.stopPropagation();
                  props.onToggleFavorite(props.instanceId, props.slug);
                }}
                onKeyDown={(event) => {
                  if (event.key !== "Escape") event.stopPropagation();
                }}
                disabled={Boolean(props.disabledReason)}
                aria-label={props.isFavorite ? gt`Remove from favorites` : gt`Add to favorites`}
              >
                <StarIcon
                  className={cn(
                    "size-3.5 sm:size-3",
                    props.isFavorite && "fill-current text-warning",
                  )}
                />
              </Button>
            }
            label={props.isFavorite ? gt`Remove from favorites` : gt`Add to favorites`}
            align="center"
          />
        </span>
        {props.isSelected ? (
          <CheckIcon className="size-3.5 shrink-0 text-foreground" aria-hidden="true" />
        ) : null}
        {props.jumpLabel ? <Kbd>{props.jumpLabel}</Kbd> : null}
      </div>
    </ComboboxItem>
  );

  if (!props.disabledReason) {
    return row;
  }

  return (
    <SharedTooltipTrigger
      render={row}
      label={props.disabledReason}
      side="left"
      align="center"
      disabled={false}
    />
  );
});
