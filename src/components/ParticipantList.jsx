import React, { useState } from "react";
import PlaceSearch from "./PlaceSearch";
import { Icon } from "./Icons";

function ParticipantList({ participants, onUpdate, onRemove, onError }) {
  const [editingId, setEditingId] = useState(null);
  const [name, setName] = useState("");
  const [place, setPlace] = useState(null);

  const startEdit = (p) => {
    setEditingId(p.id);
    setName(p.name);
    setPlace(null);
  };

  const save = (p) => {
    const patch = { name: name.trim() || p.name };
    if (place) Object.assign(patch, { label: place.name, address: place.address, lat: place.lat, lng: place.lng, placeId: place.id });
    onUpdate(p.id, patch);
    setEditingId(null);
  };

  return (
    <ul className="participants">
      {participants.map((p) => (
        <li key={p.id} className={`participant ${editingId === p.id ? "editing" : ""}`}>
          <span className="avatar" style={{ "--c": p.color }} aria-hidden="true">{p.name.charAt(0).toUpperCase()}</span>
          {editingId === p.id ? (
            <div className="edit-form">
              <input
                type="text"
                aria-label="Name"
                value={name}
                maxLength={30}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && save(p)}
                autoFocus
              />
              <PlaceSearch label="Starting point" placeholder="Change starting point" initialText={p.label} onSelect={setPlace} onError={onError} bias={{ lat: p.lat, lng: p.lng }} />
              <div className="edit-actions">
                <button type="button" className="btn btn-ink btn-sm" onClick={() => save(p)}>Save</button>
                <button type="button" className="btn btn-quiet btn-sm" onClick={() => setEditingId(null)}>Cancel</button>
              </div>
            </div>
          ) : (
            <>
              <div className="participant-text">
                <span className="participant-name">{p.name}</span>
                <span className="participant-place">{p.label}</span>
              </div>
              <button type="button" className="icon-btn" onClick={() => startEdit(p)} aria-label={`Edit ${p.name}`}>
                <Icon name="edit" size={16} />
              </button>
              <button type="button" className="icon-btn" onClick={() => onRemove(p.id)} aria-label={`Remove ${p.name}`}>
                <Icon name="close" size={16} />
              </button>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

export default ParticipantList;
