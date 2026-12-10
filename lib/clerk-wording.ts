import type { ClerkProvider } from "@clerk/nextjs";
import type { ComponentProps } from "react";

type Localization = NonNullable<ComponentProps<typeof ClerkProvider>["localization"]>;

// Lobby says "team" where Clerk says "organization".
export const wording: Localization = {
  createOrganization: {
    title: "Create a team",
    formButtonSubmit: "Create team",
  },
  formFieldLabel__organizationName: "Team name",
  formFieldInputPlaceholder__organizationName: "Team name",
  organizationSwitcher: {
    action__createOrganization: "Create team",
    action__manageOrganization: "Manage team",
  },
};
