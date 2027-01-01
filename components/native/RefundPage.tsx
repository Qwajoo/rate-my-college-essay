// /refund/ — the refund and cancellation policy, rendered as a policy
// document.
import { PolicyDocument } from "./PolicyPage";
import type { PageContent } from "@/lib/content";
import type { Route, SiteConfig } from "@/lib/site-config";

export default function RefundPage({
  route,
  content,
  config,
}: {
  route: Route;
  content: PageContent;
  config: SiteConfig;
}) {
  return <PolicyDocument route={route} content={content} config={config} />;
}
