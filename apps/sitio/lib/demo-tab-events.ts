/**
 * Tiny window-level event bus that lets the Services cards tell the
 * ServiceDemosSection which tab to open, without lifting state up into a
 * shared context. Both components already live on the same page, so a
 * CustomEvent is the simplest thing that works.
 */
export const DEMO_TAB_EVENT = "yellowdata:select-demo-tab";

export function selectDemoTab(tabId: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<string>(DEMO_TAB_EVENT, { detail: tabId }));
  document.getElementById("demos")?.scrollIntoView({ behavior: "smooth", block: "start" });
}
