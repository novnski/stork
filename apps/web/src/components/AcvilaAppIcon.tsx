// The production icon, as GitHub shows the Acvila app, whatever this build's channel.
import appIconUrl from "../../../../assets/prod/acvila-black-web-apple-touch-180.png";

export function AcvilaAppIcon(props: { readonly className?: string }) {
  return <img src={appIconUrl} alt="" className={props.className} />;
}
