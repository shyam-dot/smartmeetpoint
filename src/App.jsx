import React from "react";
import Planner from "./Planner";
import SetupNotice from "./components/SetupNotice";

const KEY = import.meta.env.VITE_GEOAPIFY_API_KEY;

function App() {
  return KEY ? <Planner /> : <SetupNotice />;
}

export default App;
