import { redirect } from "next/navigation";
import { stepHref } from "@/components/setup/SetupFrame";

/** /setup is the first step. */
export default function Setup() {
  redirect(stepHref("about"));
}
