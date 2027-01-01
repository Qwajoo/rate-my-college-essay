// /about/ reuses the shared policy-document shell (ultramarine title band,
// white paper sections) with about-page content: who runs the grader, what
// the engine does and does not do, and the coaching-only disclosure the
// owner requires on this page.
import { PolicyDocument } from "./PolicyPage";
import type { NativeRouteProps } from "./registry";

export default function AboutPage({ route, content, config }: NativeRouteProps) {
  return <PolicyDocument route={route} content={content} config={config} />;
}
