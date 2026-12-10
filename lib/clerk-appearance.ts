import type { ClerkProvider } from "@clerk/nextjs";
import type { ComponentProps } from "react";

type Appearance = NonNullable<ComponentProps<typeof ClerkProvider>["appearance"]>;

// The prototype's colors and type, so Clerk's pages and menus look like Lobby.
const GRAPHITE = "#23272d";
const GRAPHITE_2 = "#31363e";
const LINE = "#d5d9d3";

export const appearance: Appearance = {
  variables: {
    colorPrimary: GRAPHITE,
    colorPrimaryForeground: "#ffffff",
    colorForeground: "#1b1e22",
    colorMutedForeground: "#5d646c",
    colorBackground: "#ffffff",
    colorInput: "#ffffff",
    colorInputForeground: "#1b1e22",
    colorBorder: LINE,
    colorDanger: "#d3362d",
    colorSuccess: "#127548",
    colorRing: "#ffcc00",
    fontFamily: "var(--font-overpass), system-ui, sans-serif",
    fontFamilyButtons: "var(--font-overpass), system-ui, sans-serif",
    fontFamilyMono: "var(--font-overpass-mono), ui-monospace, monospace",
    fontSize: "0.9375rem",
    borderRadius: "6px",
  },
  elements: {
    cardBox: { borderRadius: 12, border: `1px solid ${LINE}`, boxShadow: `0 2px 0 ${LINE}` },
    headerTitle: { fontWeight: 800, fontSize: 24, letterSpacing: "-0.01em" },
    formButtonPrimary: {
      border: `2px solid ${GRAPHITE}`,
      boxShadow: "none",
      fontWeight: 700,
      "&:hover": { backgroundColor: GRAPHITE_2 },
    },
    socialButtonsBlockButton: { border: `2px solid ${GRAPHITE}`, boxShadow: "none", fontWeight: 700 },
  },
};

/** The header's team switcher, styled like the prototype's `.team` button. */
export const teamSwitcherAppearance: Appearance = {
  elements: {
    rootBox: { display: "flex" },
    organizationSwitcherTrigger: {
      backgroundColor: GRAPHITE_2,
      color: "#ffffff",
      borderRadius: 6,
      padding: "8px 12px",
      fontWeight: 600,
      gap: 8,
      "&:hover, &:focus": { backgroundColor: "#3d434c", color: "#ffffff" },
    },
    organizationPreviewMainIdentifier: {
      color: "#ffffff",
      fontWeight: 600,
      fontSize: 16,
      "@media (max-width: 960px)": { display: "none" },
    },
    organizationSwitcherTriggerIcon: { color: "#ffffff" },
  },
};

/** The header's account menu, styled like the prototype's avatar. */
export const userButtonAppearance: Appearance = {
  elements: {
    avatarBox: { width: 34, height: 34 },
  },
};
