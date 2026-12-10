"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, ChevronDown, CreditCard, HardDrive, IdCard, Users } from "lucide-react";
import { TEAM, USER } from "@/lib/fake/data";
import { toast } from "@/lib/fake/store";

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
      <Link className="brand" href="/" aria-label="Lobby home">
        <span className="mark"><IdCard className="ic" aria-hidden /></span>Lobby
      </Link>
      <nav className="topnav" aria-label="Main">
        {NAV.map(({ href, label, Icon }) => (
          <Link key={href} href={href} aria-current={pathname.startsWith(href) ? "page" : undefined}>
            <Icon className="ic" aria-hidden />{label}
          </Link>
        ))}
      </nav>
      <div className="hright">
        <button className="team" aria-label="Switch team space" onClick={() => toast("Switch team spaces here (Clerk organizations).")}>
          <Users className="ic" aria-hidden /><span>{TEAM.name}</span><ChevronDown className="ic" aria-hidden />
        </button>
        <span className="avatar" title="Signed in">{USER.initials}</span>
      </div>
    </header>
  );
}
