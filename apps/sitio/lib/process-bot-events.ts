export const PROCESS_BOT_EVENT = "process-bot:ask";

export interface ProcessBotAskDetail {
  question: string;
}

/**
 * Sends a question to the ProcessBot chat widget from anywhere on the page
 * (e.g. the compact step guide next to it) without lifting state up.
 * Mirrors the pattern used by lib/demo-tab-events.ts for the services grid.
 */
export function askProcessBot(question: string) {
  window.dispatchEvent(
    new CustomEvent<ProcessBotAskDetail>(PROCESS_BOT_EVENT, { detail: { question } }),
  );
  document.getElementById("proceso-bot")?.scrollIntoView({ behavior: "smooth", block: "center" });
}
