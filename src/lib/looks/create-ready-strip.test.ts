import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const read = (path: string) => readFileSync(path, "utf8");

describe("create Ready step actions", () => {
  const ready = read("src/components/looks/phone-create.tsx");
  const css = read("src/styles.css");

  it("puts Save draft and Publish side by side in one row", () => {
    assert.match(ready, /<div className="create-ready-actions">[\s\S]*create-btn-draft[\s\S]*Save draft[\s\S]*create-btn-primary[\s\S]*<\/div>/);
    assert.match(css, /\.create-ready-actions\s*\{[^}]*grid-auto-columns:\s*minmax\(0,\s*1fr\);[^}]*gap:\s*0\.75rem;/);
    assert.match(css, /\.create-ready-actions > \.create-btn-draft,\s*\.create-ready-actions > \.create-btn-primary\s*\{[^}]*flex:\s*1 1 0;/);
  });

  it("draws Save draft as an outlined ghost", () => {
    assert.match(
      css,
      /\.create-ready-actions \.create-btn-draft\s*\{[^}]*border:\s*1px solid rgb\(17 17 17 \/ 16%\);[^}]*background:\s*#ffffff;[^}]*color:\s*#111111;/,
    );
  });

  it("moves Edit crop into the Ready top bar on phone and keeps it quiet on desktop", () => {
    const start = ready.indexOf("function ReadyStep");
    const block = ready.slice(start, ready.indexOf("function CropStep"));
    assert.match(block, /<span className="create-ready-bar-crop">\{editCrop\}<\/span>/);
    assert.doesNotMatch(block, /<span className="w-14" \/>/);
    assert.match(block, /<div className="create-ready-crop-desktop">\{editCrop\}<\/div>/);
    assert.match(css, /\.create-ready-crop-desktop\s*\{\s*display:\s*none;\s*\}/);
    assert.match(css, /@media \(min-width: 1024px\) \{[\s\S]*\.create-ready-bar-crop \{\s*display:\s*none;/);
  });

  it("shows Save draft for new looks and unpublished drafts only", () => {
    assert.match(ready, /const showDraft = !editing \|\| unpublishedDraft;/);
    const edit = read("src/routes/looks.$lookId_.edit.tsx");
    assert.match(edit, /unpublishedDraft=\{Boolean\(unpublishedOwnerUserId\)\}/);
  });
});

describe("create Details photo strip", () => {
  const strip = read("src/components/looks/photo-strip.tsx");
  const editor = read("src/components/looks/look-editor.tsx");
  const css = read("src/styles.css");

  it("selects the cover explicitly and hides the extra actions for it", () => {
    assert.match(strip, /onClick=\{\(\) => setSelected\(COVER\)\}/);
    assert.match(strip, /const coverSelected = extras\.length === 0 \|\| selected === COVER;/);
  });

  it("hides the reorder arrows when there is only one extra photo", () => {
    assert.match(strip, /const showArrows = extras\.length > 1;/);
    assert.match(strip, /\{showArrows \? \(/);
  });

  it("renders the Set as cover sheet as a fixed modal above the sticky dock", () => {
    assert.match(strip, /createPortal\(/);
    assert.match(css, /\.photo-cover-scrim\s*\{[^}]*position:\s*fixed;[^}]*z-index:\s*80;/);
  });

  it("opens the photo picker from a label for iOS Safari", () => {
    assert.match(strip, /<label className="photo-strip-add" htmlFor=\{inputId\}>/);
    assert.doesNotMatch(strip, /inputRef\.current\?\.click\(\)/);
  });

  it("stays on Details after Set as cover when the look has no pins", () => {
    assert.match(editor, /if \(pins === "move" && next\.tags\.length > 0\) setPhoneStep\("pins"\);/);
    assert.match(editor, /if \(pins === "move" && current\.tags\.length > 0\) setPhoneStep\("pins"\);/);
    assert.doesNotMatch(editor, /if \(pins === "move"\) setPhoneStep\("pins"\);/);
  });

  it("merges finished extra uploads onto the latest photo list", () => {
    assert.match(editor, /const current = extrasRef\.current;/);
    assert.match(editor, /rememberExtras\(\[\.\.\.current, \.\.\.added\.slice\(0, free\)\]\);/);
    assert.doesNotMatch(editor, /rememberExtras\(\[\.\.\.extras, \.\.\.added\]\);/);
  });
});
