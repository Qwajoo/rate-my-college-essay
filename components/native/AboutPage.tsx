// /about/ keeps the shared reading layout: ultramarine title band, document
// sections on white paper, closing contact line — the PolicyDocument shell
// with the about page's own content.
import { PolicyDocument } from "./PolicyPage";
import type { NativeRouteProps } from "./registry";

export default function AboutPage(props: NativeRouteProps) {
  return <PolicyDocument {...props} />;
}
