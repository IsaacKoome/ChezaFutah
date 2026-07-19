"use client";

import dynamic from "next/dynamic";

const GameV2 = dynamic(() => import("./v2/GameV2"), {
  ssr: false,
  loading: () => (
    <main className="v2-loading">
      <div className="v2-loading__mark">CF</div>
      <p>Preparing Kanjo Grounds</p>
      <span>LOADING MATCH ENGINE</span>
    </main>
  ),
});

export default function Home() {
  return <GameV2 />;
}
