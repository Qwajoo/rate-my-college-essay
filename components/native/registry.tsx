import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import HomePage from "./HomePage";
import ContactPage from "./ContactPage";
import CookiesPage from "./CookiesPage";
import PricingPage from "./PricingPage";
import PrivacyPage from "./PrivacyPage";
import RefundPage from "./RefundPage";
import TermsPage from "./TermsPage";
import AboutPage from "./AboutPage";
import { makeToolPage } from "./ToolPage";

// AUTO-COMPOSED by the per-route native authoring pass — entries are
// merged per route from each accepted patch; hand edits are overwritten.
// An unregistered route renders the deterministic composition.

export type NativeRouteProps = {
  route: Route;
  content: PageContent;
  config: SiteConfig;
};

export const nativeRoutes: Record<string, ComponentType<NativeRouteProps>> = {
  "/": HomePage,
  "/contact/": ContactPage,
  "/cookies/": CookiesPage,
  "/pricing/": PricingPage,
  "/privacy/": PrivacyPage,
  "/refund/": RefundPage,
  "/terms/": TermsPage,
  "/about/": AboutPage,
  "/common-app-essay-grader/": makeToolPage({ typeId: "common-app" }),
  "/uc-piq-grader/": makeToolPage({ typeId: "uc-piq" }),
  "/supplemental-essay-grader/": makeToolPage({ typeId: "supplemental" }),
  "/college-essay-hook-rater/": makeToolPage({ typeId: "hook" }),
  "/college-essay-topic-rater/": makeToolPage({ typeId: "topic" }),
  "/transfer-essay-grader/": makeToolPage({ typeId: "transfer" }),
};

