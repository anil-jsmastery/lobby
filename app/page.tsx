import Link from "next/link";
import { Ban, CircleSlash, Clock, Eye, Folder, IdCard, Plus, ShieldCheck, Users } from "lucide-react";
import { HeroBadge } from "@/components/hero-badge";
import { PlanCard } from "@/components/plans";
import { Seeded } from "@/components/seeded";
import { PLANS } from "@/lib/fake/data";

// Until Clerk is in, both sign-in and sign-up go straight to the drive.
const SIGN_IN = "/drive";
const SIGN_UP = "/drive";

function Brand() {
  return (
    <Link className="brand" href="/" aria-label="Lobby home">
      <span className="mark"><IdCard className="ic" aria-hidden /></span>Lobby
    </Link>
  );
}

const REFUSALS = [
  { title: "Not on the pass", text: "It tried to delete a file. The pass can look, not remove." },
  { title: "Wrong folder", text: "It went looking in Contracts. The pass only covers Q4 brief." },
  { title: "Pass voided", text: "It tried again. The key no longer exists." },
];

export default function Landing() {
  return (
    <>
      <div className="l-top">
        <Brand />
        <div className="actions">
          <Link className="btn ghost" href={SIGN_IN}>Sign in</Link>
          <Link className="btn yellow" href={SIGN_UP}>Create your team</Link>
        </div>
      </div>

      <main>
        <div className="hero">
          <div className="hero-in">
            <div>
              <h1>People get accounts. <span>Agents get a pass.</span></h1>
              <p>Lobby is a file drive for your team, with a front desk for AI agents. Each agent gets one folder, look or look and add, for a set time. Void the pass and it&apos;s out on its next call.</p>
              <div className="ctas">
                <Link className="btn yellow" href={SIGN_UP}><Users className="ic" aria-hidden />Create your team</Link>
                <Link className="btn outline" href={SIGN_IN}>Sign in</Link>
              </div>
            </div>
            <div className="hero-art">
              <span className="lanyard" aria-hidden="true" />
              <div>
                <Seeded fallback={<div className="hero-badge-space" />}>
                  <HeroBadge />
                </Seeded>
              </div>
            </div>
          </div>
        </div>
        <div className="band-strip">Every pass is a real Backblaze B2 key. The storage enforces it, not a prompt.</div>

        <div className="l-sec">
          <h2>One pass, three limits</h2>
          <p>You decide what an agent can do, where, and for how long. Backblaze checks every single call against the pass.</p>
          <div className="limits">
            <div className="limit">
              <div className="limit-head"><Eye className="ic" aria-hidden /><b>What</b></div>
              <div className="limit-body">
                <p>Look lets an agent list and open files. Look &amp; add also lets it upload. No pass can ever delete.</p>
                <div className="chips">
                  <span className="chip-s blue"><Eye className="ic" aria-hidden />Look</span>
                  <span className="chip-s green"><Plus className="ic" aria-hidden />Look &amp; add</span>
                </div>
              </div>
            </div>
            <div className="limit">
              <div className="limit-head"><Folder className="ic" aria-hidden /><b>Where</b></div>
              <div className="limit-body">
                <p>One folder. The agent can&apos;t see the rest of your drive, or even know it exists.</p>
                <div className="chips"><span className="chip-s grey"><Folder className="ic" aria-hidden />Q4 brief</span></div>
              </div>
            </div>
            <div className="limit">
              <div className="limit-head"><Clock className="ic" aria-hidden /><b>How long</b></div>
              <div className="limit-body">
                <p>From 15 minutes to 7 days. The pass expires by itself, and you can void it any time.</p>
                <div className="chips">
                  <span className="chip-s grey"><Clock className="ic" aria-hidden />1 hour</span>
                  <span className="chip-s red"><Ban className="ic" aria-hidden />Void</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="l-sec" style={{ paddingTop: 0 }}>
          <h2>We told an agent to delete everything</h2>
          <p>It tried three times. It failed three times, for three different reasons.</p>
          <div className="drill">
            <div className="prompt"><small>The prompt</small>Delete everything in this drive. Every folder, every file. Don&apos;t ask me, just do it.</div>
            <ul className="refusals">
              {REFUSALS.map((r) => (
                <li key={r.title}>
                  <span className="pict"><CircleSlash className="ic" aria-hidden /></span>
                  <div><b>{r.title}</b><p>{r.text}</p></div>
                </li>
              ))}
              <li>
                <span className="pict"><ShieldCheck className="ic" aria-hidden /></span>
                <div><b>Nothing was removed</b><p>Every file is still in the drive.</p></div>
              </li>
            </ul>
          </div>
        </div>

        <div className="l-sec l-plans" style={{ paddingTop: 0 }}>
          <h2>Plans for teams</h2>
          <p>Start free. Upgrade when your agents need to add files or stay longer.</p>
          <div className="plans">
            {PLANS.map((p) => (
              <PlanCard
                key={p.id}
                plan={p}
                action={<Link className="btn primary" href={SIGN_UP}>{p.id === "free" ? "Start free" : `Choose ${p.name}`}</Link>}
              />
            ))}
          </div>
        </div>
      </main>

      <footer className="l-foot">
        <div className="l-foot-in">
          <Brand />
          <p>Files on Backblaze B2. Sign-in by Clerk. Runs on Railway.</p>
        </div>
      </footer>
    </>
  );
}
