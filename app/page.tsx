"use client";

import dynamic from "next/dynamic";

const GameV3 = dynamic(() => import("./v3/GameV3"), {
  ssr: false,
  loading: () => (
    <main className="v2-loading">
      <div className="v2-loading__mark">CF</div>
      <p>Preparing Kanjo Grounds</p>
      <span>LOADING V3 PLAYER RIGS</span>
    </main>
  ),
});

export default function Home() {
  return <GameV3 />;
}
