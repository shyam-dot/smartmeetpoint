import { buildShareText, directionsUrl } from "./share";

const venue = { id: "pid", name: "Filter Kaapi", address: "12 Main Rd, Chennai", lat: 13.05, lng: 80.2, url: "" };
const pick = { venue, times: [900, 1800], distances: [4200, 12000], longestSec: 1800, fairness: 67 };
const people = [{ name: "Asha", lat: 13, lng: 80 }, { name: "Ravi", lat: 13.1, lng: 80.3 }];

test("share text lists the venue, a maps link and everyone's real times", () => {
  const t = buildShareText({ participants: people, pick, mode: "drive", destination: null, onward: null });
  expect(t).toContain("Let's meet at Filter Kaapi");
  expect(t).toContain("query=13.05,80.2");
  expect(t).toContain("- Asha: 15 min, 4.2 km");
  expect(t).toContain("- Ravi: 30 min, 12 km");
  expect(t).toContain("Longest trip 30 min");
});

test("share text mentions the final destination", () => {
  const t = buildShareText({ participants: people, pick, mode: "walk", destination: { name: "Tada Falls" }, onward: { durationSec: 3600 } });
  expect(t).toContain("Then on to Tada Falls: 1 h walking");
});

test("directions link uses the right travel mode", () => {
  expect(directionsUrl(people[0], venue, "cycle")).toContain("travelmode=bicycling");
  expect(directionsUrl(people[0], venue, "bike")).toContain("travelmode=two-wheeler");
  expect(directionsUrl(people[0], venue, "drive")).toContain("travelmode=driving");
});

test("shared onward directions start at the same meetup venue and end at the chosen destination", () => {
  const destination = { name: "Express Avenue Mall", lat: 13.058, lng: 80.264 };
  const url = directionsUrl(venue, destination, "drive");
  expect(url).toContain("origin=13.05,80.2");
  expect(url).toContain("destination=13.058,80.264");
  expect(url).toContain("travelmode=driving");
});
