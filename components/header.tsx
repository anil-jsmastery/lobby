"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { OrganizationSwitcher, UserButton } from "@clerk/nextjs";
import { BookOpen, CreditCard, HardDrive, IdCard } from "lucide-react";
import { Brand } from "./brand";
import { teamSwitcherAppearance, userButtonAppearance } from "@/lib/clerk-appearance";
import { CREATE_TEAM, HOME } from "@/lib/clerk-urls";

const NAV = [
  { href: "/drive", label: "Drive", Icon: HardDrive },
  { href: "/desk", label: "Front desk", Icon: IdCard },
  { href: "/logbook", label: "Logbook", Icon: BookOpen },
  { href: "/plan", label: "Plan", Icon: CreditCard },
];

export function Header() {
  const pathname = usePathname();
  return (
    <header className="topbar">
      <Brand />
      <nav className="topnav" aria-label="Main">
        {NAV.map(({ href, label, Icon }) => (
          <Link key={href} href={href} aria-current={pathname.startsWith(href) ? "page" : undefined}>
            <Icon className="ic" aria-hidden />{label}
          </Link>
        ))}
      </nav>
      <div className="hright">
        <OrganizationSwitcher
          hidePersonal
          createOrganizationMode="navigation"
          createOrganizationUrl={CREATE_TEAM}
          afterCreateOrganizationUrl={HOME}
          afterSelectOrganizationUrl={HOME}
          afterLeaveOrganizationUrl={HOME}
          appearance={teamSwitcherAppearance}
        />
        <UserButton appearance={userButtonAppearance} />
      </div>
    </header>
  );
}
