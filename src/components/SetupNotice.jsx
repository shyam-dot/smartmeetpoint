import React from "react";
import { Logo } from "./Icons";

function SetupNotice({ problem }) {
  return (
    <main className="setup">
      <div className="setup-card">
        <Logo size={36} />
        <h1>{problem ? "Google Maps couldn't start" : "Add your Google Maps API key"}</h1>
        {problem ? (
          <p>{problem}</p>
        ) : (
          <>
            <p>SmartMeetPoint uses separate Google Maps, Places and Routes keys. Add them to <code>.env</code> in the project root:</p>
            <pre>{"VITE_GOOGLE_MAPS_API_KEY=your_maps_js_key\nPLACES_API_KEY=your_places_key\nROUTES_API_KEY=your_routes_key"}</pre>
            <p>Run the app with <code>npx vercel dev</code> so the Places and Routes server endpoints are available.</p>
          </>
        )}
      </div>
    </main>
  );
}

export default SetupNotice;
