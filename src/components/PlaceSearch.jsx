import React, { useEffect, useId, useRef, useState } from "react";
import { fetchSuggestions, findPlaceByText, newSessionToken, placeFromPrediction } from "../services/places";
import { Icon } from "./Icons";

// Places (New) autocomplete. Calls onSelect(place) with a resolved { id, name, address, lat, lng }.
function PlaceSearch({ label, placeholder, onSelect, onError, initialText = "", clearOnSelect = false, autoFocus = false }) {
  const uid = useId();
  const [text, setText] = useState(initialText);
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [busy, setBusy] = useState(false);
  const token = useRef(null);
  const reqId = useRef(0);
  const touched = useRef(false); // search only after the person types, not when we set the text ourselves
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  useEffect(() => {
    if (!touched.current) return undefined;
    const q = text.trim();
    const id = ++reqId.current;
    if (q.length < 2) {
      setItems([]);
      setBusy(false);
      return undefined;
    }
    setBusy(true);
    const timer = setTimeout(async () => {
      try {
        token.current = token.current || (await newSessionToken());
        const found = await fetchSuggestions(q, token.current);
        if (id === reqId.current) {
          setItems(found);
          setActive(-1);
          setOpen(true);
        }
      } catch (e) {
        if (id === reqId.current) {
          setItems([]);
          onErrorRef.current?.(e.message);
        }
      } finally {
        if (id === reqId.current) setBusy(false);
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [text]);

  const finish = (place) => {
    reqId.current++;
    token.current = null; // a selection ends the billing session
    touched.current = false;
    setItems([]);
    setOpen(false);
    setText(clearOnSelect ? "" : place.name);
    onSelect(place);
  };

  const run = async (fn) => {
    reqId.current++;
    setBusy(true);
    try {
      const place = await fn();
      if (place) finish(place);
      else onErrorRef.current?.(`No place found for "${text.trim()}". Try a fuller name or address.`);
    } catch (e) {
      onErrorRef.current?.(e.message);
    } finally {
      setBusy(false);
    }
  };

  const choose = (item) => run(() => placeFromPrediction(item.prediction, token.current));

  const onKeyDown = (e) => {
    if (e.key === "ArrowDown" && items.length) {
      e.preventDefault();
      setOpen(true);
      setActive((a) => (a + 1) % items.length);
    } else if (e.key === "ArrowUp" && items.length) {
      e.preventDefault();
      setActive((a) => (a <= 0 ? items.length - 1 : a - 1));
    } else if (e.key === "Escape") {
      setOpen(false);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (items.length) choose(items[active >= 0 ? active : 0]);
      else if (text.trim().length >= 2) run(() => findPlaceByText(text.trim()));
    }
  };

  const showList = open && text.trim().length >= 2 && !busy;

  return (
    <div className="place-search">
      <label className="sr-only" htmlFor={`${uid}-input`}>{label}</label>
      <div className="input-wrap">
        <Icon name="search" size={16} />
        <input
          id={`${uid}-input`}
          type="text"
          role="combobox"
          aria-expanded={showList && items.length > 0}
          aria-controls={`${uid}-list`}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${uid}-opt-${active}` : undefined}
          autoComplete="off"
          autoFocus={autoFocus}
          placeholder={placeholder}
          value={text}
          onChange={(e) => {
            touched.current = true;
            setText(e.target.value);
            setOpen(true);
          }}
          onFocus={() => items.length && setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
        />
        {busy && <span className="spinner spinner-sm" role="status" aria-label="Searching" />}
      </div>
      {showList && (
        <ul id={`${uid}-list`} className="suggestions" role="listbox" aria-label={`${label} suggestions`}>
          {items.length === 0 && <li className="suggestion-empty">No matches. Try a fuller name or address.</li>}
          {items.map((s, i) => (
            <li
              key={s.key}
              id={`${uid}-opt-${i}`}
              role="option"
              aria-selected={i === active}
              className={i === active ? "active" : ""}
              onMouseDown={(e) => {
                e.preventDefault(); // keep focus so blur doesn't close the list before the click lands
                choose(s);
              }}
            >
              <Icon name="pin" size={16} />
              <span>
                <span className="s-main">{s.main}</span>
                {s.secondary && <span className="s-sub">{s.secondary}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default PlaceSearch;
