import { createApiClient, type TokenStore } from "./client";

const look = {
  id: "seed-sunday-coat",
  userId: "editorial",
  title: "Sunday Coat",
  caption: "Camel wool.",
  creator: "Maya Chen",
  imageSrc: "/looks/sunday-coat.webp",
  createdAt: 1,
  updatedAt: 1,
  tags: [],
};

const house = {
  id: "label-atelier",
  name: "Atelier",
  handle: "atelier",
  bio: "Independent fashion house.",
  city: "Paris",
  moods: [],
  scouted: true,
  status: "approved" as const,
  createdAt: 1,
  website: "",
  coverSrc: "/houses/atelier.webp",
};

const houseDetail = {
  label: house,
  looks: 1,
  pins: 0,
  compared: 0,
  collectionCount: 0,
  score: 12,
  collection: [look],
  collections: [],
  lines: [],
  styles: [],
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function memoryStore(initial: string | null = null): TokenStore & { current: () => string | null } {
  let token = initial;
  return {
    current: () => token,
    async get() {
      return token;
    },
    async set(value) {
      token = value;
    },
  };
}

describe("api client", () => {
  it("parses a successful looks response", async () => {
    const fetchImpl = jest.fn(async () => jsonResponse([look]));
    const client = createApiClient({
      baseUrl: "https://thelooktag.com",
      fetchImpl: fetchImpl as unknown as typeof fetch,
      tokenStore: memoryStore(),
    });
    const looks = await client.listLooks();
    expect(looks).toEqual([look]);
    expect(fetchImpl).toHaveBeenCalledWith("https://thelooktag.com/api/v1/looks", expect.any(Object));
  });

  it("lists Houses and loads a House by id", async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValueOnce(jsonResponse([house]))
      .mockResolvedValueOnce(jsonResponse(houseDetail));
    const client = createApiClient({
      baseUrl: "https://thelooktag.com",
      fetchImpl: fetchImpl as unknown as typeof fetch,
      tokenStore: memoryStore(),
    });

    await expect(client.listHouses()).resolves.toEqual([house]);
    await expect(client.getHouse("label-atelier")).resolves.toEqual(houseDetail);
    expect(fetchImpl).toHaveBeenNthCalledWith(1, "https://thelooktag.com/api/v1/houses", expect.any(Object));
    expect(fetchImpl).toHaveBeenNthCalledWith(2, "https://thelooktag.com/api/v1/houses/label-atelier", expect.any(Object));
  });

  it("follows and unfollows a House with authenticated requests", async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValueOnce(jsonResponse({ labelId: house.id, following: true, createdAt: "2026-01-01T00:00:00.000Z" }))
      .mockResolvedValueOnce(jsonResponse({ labelId: house.id, following: false }));
    const client = createApiClient({
      baseUrl: "https://thelooktag.com",
      fetchImpl: fetchImpl as unknown as typeof fetch,
      tokenStore: memoryStore("session-token"),
    });

    await expect(client.followHouse(house.id)).resolves.toMatchObject({ following: true });
    await expect(client.unfollowHouse(house.id)).resolves.toEqual({ labelId: house.id, following: false });
    expect(fetchImpl).toHaveBeenNthCalledWith(
      1,
      `https://thelooktag.com/api/v1/me/follows/houses/${house.id}`,
      expect.objectContaining({ method: "PUT" }),
    );
    expect(new Headers(fetchImpl.mock.calls[0]?.[1]?.headers).get("authorization")).toBe(["Bearer", "session-token"].join(" "));
    expect(fetchImpl).toHaveBeenNthCalledWith(
      2,
      `https://thelooktag.com/api/v1/me/follows/houses/${house.id}`,
      expect.objectContaining({ method: "DELETE" }),
    );
  });

  it("rejects a body that fails the shared schema", async () => {
    const fetchImpl = jest.fn(async () => jsonResponse({ looks: [] }));
    const client = createApiClient({
      baseUrl: "https://thelooktag.com/",
      fetchImpl: fetchImpl as unknown as typeof fetch,
      tokenStore: memoryStore("kept"),
    });
    await expect(client.listLooks()).rejects.toThrow("Unexpected response");
    expect(client).toBeTruthy();
  });

  it("clears the token on 401", async () => {
    const store = memoryStore("session-token");
    const fetchImpl = jest.fn(async () => jsonResponse({ error: "Unauthorized" }, 401));
    const client = createApiClient({
      baseUrl: "https://thelooktag.com",
      fetchImpl: fetchImpl as unknown as typeof fetch,
      tokenStore: store,
    });
    await expect(client.me()).rejects.toMatchObject({ status: 401 });
    expect(store.current()).toBeNull();
  });

  it("sends Authorization Bearer when a token is stored", async () => {
    let authorization: string | null = null;
    const fetchImpl = jest.fn(async (_url: string, init?: RequestInit) => {
      authorization = new Headers(init?.headers).get("authorization");
      return jsonResponse({ user: { id: "u1", email: "a@b.co", emailVerified: true } });
    });
    const client = createApiClient({
      baseUrl: "https://thelooktag.com",
      fetchImpl: fetchImpl as unknown as typeof fetch,
      tokenStore: memoryStore("abc123"),
    });
    await client.me();
    expect(authorization).toBe("Bearer abc123");
  });

  it("omits Authorization when signed out", async () => {
    let authorization: string | null = "unset";
    const fetchImpl = jest.fn(async (_url: string, init?: RequestInit) => {
      authorization = new Headers(init?.headers).get("authorization");
      return jsonResponse([look]);
    });
    const client = createApiClient({
      baseUrl: "https://thelooktag.com",
      fetchImpl: fetchImpl as unknown as typeof fetch,
      tokenStore: memoryStore(null),
    });
    await client.listLooks();
    expect(authorization).toBeNull();
  });

  it("reads the username gate from /api/v1/me", async () => {
    const fetchImpl = jest.fn(async () =>
      jsonResponse({ user: { id: "u1", email: "a@b.co", emailVerified: false }, username: null, needsUsername: true }),
    );
    const client = createApiClient({
      baseUrl: "https://thelooktag.com",
      fetchImpl: fetchImpl as unknown as typeof fetch,
      tokenStore: memoryStore("t"),
    });
    const me = await client.me();
    expect(me.needsUsername).toBe(true);
    expect(me.username).toBeNull();
  });

  it("posts the chosen username and surfaces a taken error", async () => {
    const fetchImpl = jest
      .fn()
      .mockResolvedValueOnce(jsonResponse({ username: "nadia" }))
      .mockResolvedValueOnce(jsonResponse({ error: "That one's taken" }, 409));
    const client = createApiClient({
      baseUrl: "https://thelooktag.com",
      fetchImpl: fetchImpl as unknown as typeof fetch,
      tokenStore: memoryStore("t"),
    });
    await expect(client.setUsername("nadia")).resolves.toEqual({ username: "nadia" });
    expect(fetchImpl).toHaveBeenCalledWith(
      "https://thelooktag.com/api/v1/me/username",
      expect.objectContaining({ method: "POST", body: JSON.stringify({ username: "nadia" }) }),
    );
    await expect(client.setUsername("nadia")).rejects.toThrow("That one's taken");
  });

  it("creates, uploads, and deletes a look with bearer auth", async () => {
    const created = { ...look, id: "look-coat", title: "Owner Coat", caption: "Wool", userId: "u1" };
    const uploaded = { ...created, imageSrc: "/looks/owner-coat.jpg" };
    const fetchImpl = jest
      .fn()
      .mockResolvedValueOnce(jsonResponse(created))
      .mockResolvedValueOnce(jsonResponse(uploaded))
      .mockResolvedValueOnce(jsonResponse({ id: "look-coat" }))
      .mockResolvedValueOnce(jsonResponse({ error: "You can only delete your own looks." }, 403));
    const client = createApiClient({
      baseUrl: "https://thelooktag.com",
      fetchImpl: fetchImpl as unknown as typeof fetch,
      tokenStore: memoryStore("abc123"),
    });
    const photo = "data:image/jpeg;base64,abcd";
    await expect(
      client.createLook({ title: "Owner Coat", caption: "Wool", imageSrc: photo, tags: [] }),
    ).resolves.toMatchObject({ id: "look-coat", title: "Owner Coat" });
    expect(fetchImpl).toHaveBeenCalledWith(
      "https://thelooktag.com/api/v1/looks",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ title: "Owner Coat", caption: "Wool", imageSrc: photo, tags: [] }),
      }),
    );
    const createHeaders = new Headers((fetchImpl.mock.calls[0]?.[1] as RequestInit).headers);
    expect(createHeaders.get("authorization")).toBe("Bearer abc123");

    await expect(client.uploadLookImage("look-coat", { imageSrc: photo })).resolves.toMatchObject({
      id: "look-coat",
      imageSrc: "/looks/owner-coat.jpg",
    });
    expect(fetchImpl).toHaveBeenCalledWith(
      "https://thelooktag.com/api/v1/looks/look-coat/image",
      expect.objectContaining({ method: "POST", body: JSON.stringify({ imageSrc: photo }) }),
    );

    await expect(client.deleteLook("look-coat")).resolves.toEqual({ id: "look-coat" });
    expect(fetchImpl).toHaveBeenCalledWith(
      "https://thelooktag.com/api/v1/looks/look-coat",
      expect.objectContaining({ method: "DELETE" }),
    );
    await expect(client.deleteLook("look-coat")).rejects.toThrow("You can only delete your own looks.");
  });

  it("deletes the signed-in account", async () => {
    const fetchImpl = jest.fn(async () => jsonResponse({ deleted: true }));
    const client = createApiClient({
      baseUrl: "https://thelooktag.com",
      fetchImpl: fetchImpl as unknown as typeof fetch,
      tokenStore: memoryStore("abc123"),
    });
    await expect(client.deleteAccount()).resolves.toEqual({ deleted: true });
    expect(fetchImpl).toHaveBeenCalledWith(
      "https://thelooktag.com/api/v1/me",
      expect.objectContaining({ method: "DELETE" }),
    );
  });
});
