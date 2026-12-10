import React from "react";
import { Logo } from "./Icons";

function SetupNotice() {
  return (
    <main className="setup">
      <div className="setup-card">
        <Logo size={36} />
        <h1>Add your Geoapify API key</h1>
        <p>SmartMeetPoint uses Geoapify for address search, nearby places and travel times. The map uses OpenFreeMap and does not need a map API key. Create a Geoapify key, then put it in a <code>.env</code> file in the project root:</p>
        <pre>VITE_GEOAPIFY_API_KEY=your_key_here</pre>
        <p>Restart <code>npm run dev</code> afterwards. The README explains how to get the key and lock it to your site.</p>
      </div>
    </main>
  );
}

export default SetupNotice;
