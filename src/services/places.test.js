import { fetchSuggestions, findPlaceByText, searchNearby } from "./places";

const okJson = (body) => Promise.resolve({ ok: true, json: () => Promise.resolve(body) });
afterEach(() => delete global.fetch);

test("autocomplete maps results to places and biases toward a point", async () => {
  global.fetch = vi.fn(() =>
    okJson({ results: [{ place_id: "p1", name: "Adyar", address_line1: "Adyar", address_line2: "Chennai, Tamil Nadu", formatted: "Adyar, Chennai", lat: 13, lon: 80.25, categories: ["administrative"] }, { name: "no coords" }] })
  );
  const s = await fetchSuggestions("adyar", { lat: 13, lng: 80 });
  expect(s).toHaveLength(1);
  expect(s[0]).toMatchObject({ main: "Adyar", secondary: "Chennai, Tamil Nadu" });
  expect(s[0].place).toMatchObject({ id: "p1", lat: 13, lng: 80.25 });
  expect(global.fetch.mock.calls[0][0]).toContain("bias=proximity%3A80%2C13");
});

test("findPlaceByText returns the first hit, or null", async () => {
  global.fetch = vi.fn(() => okJson({ results: [{ place_id: "p1", name: "X", lat: 1, lon: 2, formatted: "X" }] }));
  expect((await findPlaceByText("x")).id).toBe("p1");
  global.fetch = vi.fn(() => okJson({ results: [] }));
  expect(await findPlaceByText("zzz")).toBeNull();
});

test("nearby search uses circle filter + proximity bias, drops unnamed and duplicate places", async () => {
  global.fetch = vi.fn(() =>
    okJson({
      features: [
        { properties: { name: "Brew Room", place_id: "a", lat: 1, lon: 2, categories: ["catering.cafe", "catering.cafe.coffee_shop"], formatted: "Brew Room, Rd" } },
        { properties: { place_id: "b", lat: 1, lon: 2, categories: ["catering.cafe"] } },
        { properties: { name: "brew room", place_id: "c", lat: 1.1, lon: 2.1, categories: ["catering.cafe"] } },
        { properties: { name: "Leaf", place_id: "d", lat: 1.2, lon: 2.2, categories: ["catering.cafe"] } },
      ],
    })
  );
  const out = await searchNearby({ center: { lat: 13, lng: 80 }, radius: 2500, categories: ["catering.cafe"], max: 12 });
  expect(out.map((p) => p.name)).toEqual(["Brew Room", "Leaf"]);
  expect(out[0].typeLabel).toBe("Coffee shop");
  const url = global.fetch.mock.calls[0][0];
  expect(url).toContain("categories=catering.cafe");
  expect(decodeURIComponent(url)).toContain("filter=circle:80,13,2500");
});
