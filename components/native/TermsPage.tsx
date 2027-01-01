// /terms/ — terms of use and the acceptable use policy, rendered as a policy
// document.
import { PolicyDocument } from "./PolicyPage";
import type { PageContent } from "@/lib/content";
import type { Route, SiteConfig } from "@/lib/site-config";

export default function TermsPage({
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
