import type { Metadata } from "next";
import { HomeSample } from "./HomeSample";

export const metadata: Metadata = { title: "Sample Home: StatCast styleguide" };

export default function SampleHomePage() {
  return <HomeSample />;
}
