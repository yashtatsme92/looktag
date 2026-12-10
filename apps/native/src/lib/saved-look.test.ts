import { savedLookEntries, savedLookTitle } from "./saved-look";

describe("saved look title", () => {
  it("falls back to Untitled look when the title is empty", () => {
    expect(savedLookTitle("Sunday Coat")).toBe("Sunday Coat");
    expect(savedLookTitle("  Sunday Coat  ")).toBe("Sunday Coat");
    expect(savedLookTitle("")).toBe("Untitled look");
    expect(savedLookTitle("   ")).toBe("Untitled look");
    expect(savedLookTitle(null)).toBe("Untitled look");
    expect(savedLookTitle(undefined)).toBe("Untitled look");
  });

  it("uses a cover only when the look already has one", () => {
    const rows = savedLookEntries(
      [{ lookId: "coat" }, { lookId: "blank" }, { lookId: "missing" }],
      [
        { id: "coat", title: "Sunday Coat", imageSrc: "/looks/sunday-coat.webp" },
        { id: "blank", title: "  ", imageSrc: "  " },
      ],
      "https://thelooktag.com",
    );
    expect(rows).toEqual([
      {
        lookId: "coat",
        title: "Sunday Coat",
        imageUrl: "https://thelooktag.com/looks/sunday-coat.webp",
      },
      { lookId: "blank", title: "Untitled look", imageUrl: null },
      { lookId: "missing", title: "Untitled look", imageUrl: null },
    ]);
  });
});
