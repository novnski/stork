export interface AcvilaIconPath {
  readonly d: string;
  readonly fill?: "currentColor" | "none";
  readonly fillRule?: "evenodd" | "nonzero";
  readonly clipRule?: "evenodd" | "nonzero";
  readonly stroke?: "currentColor" | "none";
  readonly strokeWidth?: number;
  readonly strokeLinecap?: "round" | "butt" | "square";
  readonly strokeLinejoin?: "round" | "miter" | "bevel";
  readonly opacity?: number;
}

export interface AcvilaIconDefinition {
  readonly paths: ReadonlyArray<AcvilaIconPath>;
  readonly filledPaths?: ReadonlyArray<AcvilaIconPath>;
}
