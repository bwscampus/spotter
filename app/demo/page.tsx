import type { Metadata } from "next";
import { SitePage } from "@/components/layout/Page";
import { DemoPage } from "@/components/site/DemoPage";
import { getViewerId } from "@/lib/auth/viewer";
import { APP_NAME } from "@/lib/brand";

export const metadata: Metadata = {
  title: "Demo",
  description: `Try the ${APP_NAME} live board on two made-up teams: tap a player or say a name.`,
};

/** /demo (design: W-Demo): the board on the whole page. No account, nothing saved. */
export default async function Demo() {
  return (
    <SitePage active="demo" signedIn={(await getViewerId()) !== null}>
      <DemoPage />
    </SitePage>
  );
}
