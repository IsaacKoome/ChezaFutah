"use client";

import dynamic from "next/dynamic";

const GameV2 = dynamic(() => import("./GameV2"), {
  ssr: false,
  loading: () => (
    <main className="v2-loading">
      <div className="v2-loading__mark">V2</div>
      <p>Preparing Kanjo Grounds</p>
      <span>LOADING MATCH ENGINE</span>
    </main>
  ),
});

export default function VersionTwoPage() {
  return <GameV2 />;
}
