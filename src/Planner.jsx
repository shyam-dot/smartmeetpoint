import React, { useCallback, useEffect, useRef, useState } from "react";
import "./App.css";
import MapDisplay from "./components/MapDisplay";
import ParticipantList from "./components/ParticipantList";
import PlaceSearch from "./components/PlaceSearch";
import ResultsPanel from "./components/ResultsPanel";
import { Icon, Logo } from "./components/Icons";
import { CATEGORIES, fetchTripIdeas, findMeetingSpots } from "./services/finder";
import { computeRoute, TRAVEL_MODES } from "./services/routes";
import { haversineDistance } from "./utils/math";
import { buildShareText } from "./utils/share";

const MAX_PEOPLE = 10;
const COLORS = ["#1f5fd1", "#1e8a4c", "#e09a00", "#7a45c6", "#00899b", "#c42a82", "#e8661c", "#3e4bb8", "#6b7d12", "#8a5a3c"];
const MODE_ICONS = { drive: "drive", bike: "motorcycle", cycle: "bike", walk: "walk" };
const CATEGORY_ICONS = { none: "pin", cafe: "cafe", restaurant: "restaurant", park: "park", attraction: "attraction", turf: "turf", movies: "movies", arcade: "arcade", mall: "mall", adventure: "adventure" };
const STAGES = { midpoint: "Calculating the exact midpoint…", venues: "Looking for places…", routes: "Checking travel times…" };
const NO_ROUTES = { loading: false, error: null, paths: null, onward: null, onwardError: null };
const NO_IDEAS = { status: "idle", items: [], error: null };

function Workspace() {
  const [participants, setParticipants] = useState([]);
  const [nameInput, setNameInput] = useState("");
  const [destination, setDestination] = useState(null);
  const [pendingDestination, setPendingDestination] = useState(null);
  const [editingDestination, setEditingDestination] = useState(false);
  const [destinationOpen, setDestinationOpen] = useState(true);
  const [mode, setMode] = useState("drive");
  const [category, setCategory] = useState("none");
  const [result, setResult] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [sortBy, setSortBy] = useState("total");
  const [stage, setStage] = useState(null);
  const [error, setError] = useState(null);
  const [routeState, setRouteState] = useState(NO_ROUTES);
  const [tripIdeas, setTripIdeas] = useState(NO_IDEAS);
  const [hoveredVenueId, setHoveredVenueId] = useState(null);
  const [copied, setCopied] = useState(false);

  const nextId = useRef(1);
  const searchId = useRef(0);
  const venueCache = useRef(null);
  const routeCache = useRef(new Map());
  const bodyRef = useRef(null);
  const ideasStatus = useRef("idle"); // "idle" until ideas are requested; reset whenever who/where changes
  const ideasRun = useRef(0);
  const searched = useRef(false); // a search was started (even if it ended in an error), so option changes should re-run it

  const selected = result && result.scored.find((s) => s.venue.id === selectedId);
  const searching = stage !== null;

  // Any change to who/where makes old results wrong, and cancels a search in flight.
  const invalidate = () => {
    searchId.current++;
    searched.current = false;
    venueCache.current = null;
    setResult(null);
    setSelectedId(null);
    setStage(null);
    ideasStatus.current = "idle";
    ideasRun.current++;
    setTripIdeas(NO_IDEAS);
  };

  // Independent of the venue search, so choosing a destination mid-flight can't orphan it.
  const loadTripIdeas = async (center) => {
    const run = ++ideasRun.current;
    ideasStatus.current = "loading";
    setTripIdeas({ status: "loading", items: [], error: null });
    try {
      const items = await fetchTripIdeas(center);
      if (run === ideasRun.current) setTripIdeas({ status: "ready", items, error: null });
    } catch (e) {
      if (run === ideasRun.current) setTripIdeas({ status: "error", items: [], error: e.message });
    }
  };

  const isDuplicate = (place, exceptId) =>
    participants.some((p) => p.id !== exceptId && (p.placeId === place.id || haversineDistance(p.lat, p.lng, place.lat, place.lng) < 0.02));

  const addPlace = (place, fallbackName) => {
    if (participants.length >= MAX_PEOPLE) return setError(`Up to ${MAX_PEOPLE} people per meet-up.`);
    if (isDuplicate(place)) return setError(`${place.name} is already on the list.`);
    const used = participants.map((p) => p.color);
    const color = COLORS.find((c) => !used.includes(c)) || COLORS[participants.length % COLORS.length];
    setParticipants((list) => [
      ...list,
      { id: nextId.current++, name: nameInput.trim() || fallbackName || `Person ${list.length + 1}`, label: place.name, address: place.address, lat: place.lat, lng: place.lng, placeId: place.id, color },
    ]);
    setNameInput("");
    setError(null);
    invalidate();
  };

  const locateMe = () => {
    if (!navigator.geolocation) return setError("This browser can't share your location.");
    navigator.geolocation.getCurrentPosition(
      (pos) => addPlace({ id: `here-${Date.now()}`, name: "Current location", address: "", lat: pos.coords.latitude, lng: pos.coords.longitude }, "Me"),
      (err) => setError(err.code === 1 ? "Location permission was denied. Allow it in your browser, or search for a place instead." : "Couldn't get your location. Try searching for a place instead."),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const updateParticipant = (id, patch) => {
    const moved = patch.lat !== undefined;
    if (moved && isDuplicate({ id: patch.placeId, lat: patch.lat, lng: patch.lng }, id)) return setError("That place is already on the list.");
    setParticipants((list) => list.map((p) => (p.id === id ? { ...p, ...patch } : p)));
    setError(null);
    if (moved) invalidate();
  };

  const removeParticipant = (id) => {
    setParticipants((list) => list.filter((p) => p.id !== id));
    invalidate();
  };

  const runSearch = async (overrides = {}) => {
    const cfg = { participants, destination, mode, category, ...overrides };
    if (cfg.participants.length < 2) return setError("Add at least two people to find a meeting spot.");
    const id = ++searchId.current;
    searched.current = true;
    setError(null);
    setStage("venues");
    try {
      const out = await findMeetingSpots({ ...cfg, reuse: venueCache.current, onStage: (s) => id === searchId.current && setStage(s) });
      if (id !== searchId.current) return;
      venueCache.current = { key: out.key, venues: out.venues, radius: out.radius };
      setResult({ ...out, mode: cfg.mode, category: cfg.category });
      setSelectedId(out.bestTotal.venue.id);
      setStage(null);
      if (cfg.category === "none") {
        ideasStatus.current = "idle";
        ideasRun.current++;
        setTripIdeas(NO_IDEAS);
      } else if (ideasStatus.current === "idle") loadTripIdeas(out.center);
    } catch (e) {
      if (id !== searchId.current) return;
      setResult(null);
      setSelectedId(null);
      setStage(null);
      setError(e.message);
    }
  };

  const changeMode = (m) => {
    setMode(m);
    if (searched.current) runSearch({ mode: m });
  };
  const changeCategory = (c) => {
    setCategory(c);
    if (c === "none") {
      ideasStatus.current = "idle";
      ideasRun.current++;
      setTripIdeas(NO_IDEAS);
    }
    if (searched.current) runSearch({ category: c });
  };

  const selectDestination = (place) => {
    setPendingDestination(place);
    setDestinationOpen(true);
    setError(null);
  };

  const confirmDestination = () => {
    if (!pendingDestination) return;
    if (participants.length < 2) {
      setError("Add at least two people before confirming a destination.");
      return;
    }
    const confirmed = pendingDestination;
    setDestination(confirmed);
    setPendingDestination(null);
    setEditingDestination(false);
    runSearch({ destination: confirmed });
  };

  const clearDestination = () => {
    setDestination(null);
    setPendingDestination(null);
    setEditingDestination(false);
    if (searched.current) runSearch({ destination: null });
    else invalidate();
  };

  // Real route lines (and the onward leg) for whichever venue is selected.
  useEffect(() => {
    if (!result || !selected) return setRouteState(NO_ROUTES);
    const key = [selected.venue.id, result.mode, destination ? destination.id : "", participants.map((p) => `${p.lat},${p.lng}`).join("|")].join("#");
    const cached = routeCache.current.get(key);
    if (cached) return setRouteState({ ...NO_ROUTES, ...cached });
    let alive = true;
    setRouteState({ ...NO_ROUTES, loading: true });
    (async () => {
      try {
        const legsPromise = Promise.all(participants.map((p) => computeRoute(p, selected.venue, result.mode)));
        const onwardPromise = destination ? computeRoute(selected.venue, destination, result.mode, { type: "short" }) : Promise.resolve(null);
        const [legsResult, onwardResult] = await Promise.allSettled([legsPromise, onwardPromise]);
        const legs = legsResult.status === "fulfilled" ? legsResult.value : participants.map(() => null);
        const onward = onwardResult.status === "fulfilled" ? onwardResult.value : null;
        const value = {
          paths: legs.map((l) => (l ? l.path : null)),
          onward,
          error: legsResult.status === "rejected" ? legsResult.reason.message : null,
          onwardError: onwardResult.status === "rejected" ? onwardResult.reason.message : null,
        };
        if (!value.error && !value.onwardError) routeCache.current.set(key, value);
        if (alive) setRouteState({ ...NO_ROUTES, ...value });
      } catch (e) {
        if (alive) setRouteState({ ...NO_ROUTES, error: e.message });
      }
    })();
    return () => {
      alive = false;
    };
    // participants/destination are frozen into `result` (any change invalidates it), so result + selection is enough
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result, selectedId]);

  // Bring the results into view the first time they appear.
  const hadResult = useRef(false);
  useEffect(() => {
    if (result && !hadResult.current) {
      const el = bodyRef.current && bodyRef.current.querySelector(".results");
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    hadResult.current = !!result;
  }, [result]);

  const share = async () => {
    const text = buildShareText({ participants, pick: selected, mode: result.mode, destination, onward: routeState.onward });
    try {
      if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
        await navigator.share({ title: `Meet at ${selected.venue.name}`, text });
        return;
      }
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (e) {
      if (e.name !== "AbortError") setError("Couldn't copy the details. Your browser may be blocking clipboard access.");
    }
  };

  const clearAll = () => {
    setParticipants([]);
    setDestination(null);
    setDestinationOpen(true);
    setNameInput("");
    setError(null);
    routeCache.current.clear();
    invalidate();
  };

  const onError = useCallback((m) => setError(m), []);
  const ideaMarkers = result && tripIdeas.items.length ? tripIdeas.items : [];
  const canSearch = participants.length >= 2 && !searching;

  return (
    <div className="app">
      <aside className="panel">
        <header className="brand">
          <Logo size={30} />
          <div>
            <h1>SmartMeetPoint</h1>
            <p>Fair meeting spots, from real travel times</p>
          </div>
        </header>

        <div className="panel-body" ref={bodyRef}>
          <section className="step" aria-labelledby="h-people">
            <div className="step-head">
              <h2 id="h-people">Who's coming</h2>
              <span className="count">{participants.length} of {MAX_PEOPLE}</span>
            </div>

            {participants.length > 0 && (
              <ParticipantList participants={participants} onUpdate={updateParticipant} onRemove={removeParticipant} onError={onError} />
            )}

            <div className="add-row">
              <input type="text" className="name-input" aria-label="Name (optional)" placeholder="Name (optional)" value={nameInput} maxLength={30} onChange={(e) => setNameInput(e.target.value)} />
              <PlaceSearch label="Add a starting point" placeholder="Search a starting point" onSelect={(p) => addPlace(p)} onError={onError} bias={participants[0] || null} clearOnSelect />
            </div>
            <button type="button" className="btn btn-line btn-block" onClick={locateMe}>
              <Icon name="locate" size={16} /> Use my current location
            </button>
          </section>

          <section className="step" aria-labelledby="h-mode">
            <div className="step-head"><h2 id="h-mode">How are they getting there</h2></div>
            <div className="segmented travel-modes" role="group" aria-labelledby="h-mode">
              {Object.entries(TRAVEL_MODES).map(([key, m]) => (
                <button key={key} type="button" aria-pressed={mode === key} onClick={() => changeMode(key)}>
                  <Icon name={MODE_ICONS[key]} size={18} />
                  <span>{m.label}</span>
                </button>
              ))}
            </div>
            {TRAVEL_MODES[mode].note && <p className="hint">{TRAVEL_MODES[mode].note}</p>}
          </section>

          <details className="step destination" open={destinationOpen} onToggle={(event) => setDestinationOpen(event.currentTarget.open)}>
            <summary><h2>Heading somewhere afterwards? <span className="opt">Optional</span></h2></summary>
            {destination && !editingDestination ? (
              <div className="chip">
                <Icon name="flag" size={16} />
                <span>{destination.name}</span>
                <button type="button" className="btn btn-line btn-sm" onClick={() => setEditingDestination(true)}>Change</button>
                <button type="button" className="icon-btn" onClick={clearDestination} aria-label="Remove final destination">
                  <Icon name="close" size={16} />
                </button>
              </div>
            ) : (
              <>
                <PlaceSearch label="Final destination" placeholder="e.g. a waterfall or beach" onSelect={selectDestination} onError={onError} />
                {pendingDestination && (
                  <div className="destination-confirm">
                    <div className="chip">
                      <Icon name="flag" size={16} />
                      <span>{pendingDestination.name}</span>
                      <button type="button" className="icon-btn" onClick={() => setPendingDestination(null)} aria-label="Remove selected destination">
                        <Icon name="close" size={16} />
                      </button>
                    </div>
                    <button type="button" className="btn btn-primary btn-block" onClick={confirmDestination} disabled={searching}>
                      {searching ? "Finding midpoint and routes…" : "Confirm location"}
                    </button>
                  </div>
                )}
                {destination && editingDestination && <button type="button" className="btn btn-quiet btn-sm" onClick={() => { setPendingDestination(null); setEditingDestination(false); }}>Cancel change</button>}
              </>
            )}
            <p className="hint">Optional. Choose a place, then confirm it to calculate the group midpoint and show the onward route.</p>
          </details>

          <section className="step" aria-labelledby="h-kind">
            <div className="step-head"><h2 id="h-kind">What kind of place</h2></div>
            <div className="segmented categories" role="group" aria-labelledby="h-kind">
              {Object.entries(CATEGORIES).map(([key, c]) => (
                <button key={key} type="button" aria-pressed={category === key} onClick={() => changeCategory(key)}>
                  <Icon name={CATEGORY_ICONS[key]} size={18} />
                  <span>{c.label}</span>
                </button>
              ))}
            </div>
            <p className="hint">{category === "none" && destination ? "With a destination confirmed, None finds a shared meeting point halfway along everyone's route to it." : "Optional. “None” uses the exact group midpoint without searching for a venue."}</p>
          </section>

          {result && selected && (
            <ResultsPanel
              result={result}
              mode={result.mode}
              participants={participants}
              selected={selected}
              directRoutes={result.directRoutes}
              onSelect={setSelectedId}
              onHoverVenue={setHoveredVenueId}
              sortBy={sortBy}
              setSortBy={setSortBy}
              routeState={routeState}
              destination={destination}
              onClearDestination={clearDestination}
              tripIdeas={tripIdeas}
              onPickTrip={(t) => selectDestination({ id: t.id, name: t.name, address: t.address, lat: t.lat, lng: t.lng })}
              onShare={share}
              copied={copied}
            />
          )}

          {participants.length === 0 && !searching && (
            <p className="empty">Add two or more starting points. We look for places near the middle, then check real travel times from everyone to each one.</p>
          )}
        </div>

        <footer className="panel-foot">
          {error && (
            <div className="alert" role="alert">
              <Icon name="alert" size={18} />
              <span>{error}</span>
              <button type="button" className="icon-btn" onClick={() => setError(null)} aria-label="Dismiss message"><Icon name="close" size={16} /></button>
            </div>
          )}
          <div className="foot-actions">
            <button type="button" className="btn btn-primary" onClick={() => runSearch()} disabled={!canSearch}>
              {searching ? (<><span className="spinner" /> {STAGES[stage]}</>) : result ? "Search again" : "Find meeting spot"}
            </button>
            <button type="button" className="btn btn-quiet" onClick={clearAll} disabled={participants.length === 0 && !destination}>Clear</button>
          </div>
          {participants.length === 1 && !searching && <p className="hint center">Add one more person to search.</p>}
        </footer>
      </aside>

      <main className="map-area">
        <MapDisplay
          participants={participants}
          result={result}
          selected={selected || null}
          routes={routeState.paths}
          onward={routeState.onward}
          destination={destination}
          tripIdeas={ideaMarkers}
          onSelectVenue={setSelectedId}
          hoveredVenueId={hoveredVenueId}
          onHoverVenue={setHoveredVenueId}
          status={searching ? STAGES[stage] : routeState.loading ? "Drawing routes…" : null}
        />
      </main>
    </div>
  );
}

export default Workspace;
