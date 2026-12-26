import { ACVILA_MARK_PATH } from "@novnski/shared/acvilaMark";
import type { SVGProps } from "react";

export function AcvilaWordmark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...props} viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
      <path d={ACVILA_MARK_PATH} fillRule="evenodd" fill="currentColor" />
    </svg>
  );
}
