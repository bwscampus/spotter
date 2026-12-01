import type { Metadata } from "next";
import { Placeholder } from "@/components/shell/Placeholder";

export const metadata: Metadata = { title: "About" };

export default function AboutPage() {
  return <Placeholder title="About" />;
}
