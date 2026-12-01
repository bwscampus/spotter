import type { Metadata } from "next";
import { Placeholder } from "@/components/shell/Placeholder";

export const metadata: Metadata = { title: "Home" };

export default function HomePage() {
  return <Placeholder title="Home" />;
}
