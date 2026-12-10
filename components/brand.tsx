import Link from "next/link";
import { IdCard } from "lucide-react";

export function Brand() {
  return (
    <Link className="brand" href="/" aria-label="Lobby home">
      <span className="mark"><IdCard className="ic" aria-hidden /></span>Lobby
    </Link>
  );
}
