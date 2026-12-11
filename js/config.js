// Settings for this tool's extras, all in one place. Same shape in every free BY5 tool.
// - analytics: anonymous usage stats sent to PostHog (see js/track.js). The key below is PostHog's
//   public client-side project key, which is meant to sit in front-end code. Set key to '' to turn
//   stats off everywhere, or change host/key to send them to another PostHog project.
// - ads: an empty, hidden sponsor slot below results. Set enabled: true only once an ad or sponsor
//   card is ready to drop into <aside id="sponsor-slot"> (and update privacy.html and the Play
//   Data safety form first). No ad network code is loaded today.
// - onboarding: the three steps on the first-run "How it works" card.

export const CONFIG = {
  app: 'move-out-checklist',
  appName: "Move-Out Clean Checklist",
  version: '1.1.0',
  url: 'https://wheelereli94-blip.github.io/move-out-checklist/',
  analytics: {
    host: 'https://us.i.posthog.com',
    key: 'phc_vw5Kr6upsKuYpKASdLhazjaT5trsWjWCBMFCuCWiPPxC',
  },
  ads: { enabled: false },
  onboarding: {
    steps: [
      "Pick your home type and the rooms you are cleaning.",
      "Check off each task and add photos as date-stamped proof.",
      "Share or save your move-out report. Optional: add a free Gemini key in Settings for AI tips from your photos.",
    ],
    keyNote: "Optional: the checklist works without one.",
    buttonClass: 'btn ghost',
  },
};
