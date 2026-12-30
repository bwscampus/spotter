import { Suspense } from "react";
import { ButtonLink } from "@/components/ds/Button";
import { DeadEnd } from "@/components/shell/DeadEnd";
import { APP_NAME } from "@/lib/brand";
import { FRONT_PATH, HOME_PATH } from "@/lib/nav";
import { getViewer } from "@/lib/server/auth";

const home = (href: string) => <ButtonLink href={href}>Home</ButtonLink>;

/** Home for someone signed in; the front page for a visitor. */
async function HomeButton() {
  const viewer = await getViewer();
  return home(viewer.user ? HOME_PATH : FRONT_PATH);
}

/** Any address with nothing behind it, another account's team or game included. */
export default function NotFound() {
  return (
    <>
      <title>{`Page not found · ${APP_NAME}`}</title>
      <DeadEnd title="Page not found" line="The link may be old, or it belongs to another account.">
        <Suspense fallback={home(FRONT_PATH)}>
          <HomeButton />
        </Suspense>
      </DeadEnd>
    </>
  );
}
