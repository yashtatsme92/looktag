import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AdminGate } from "@/components/admin/admin-gate";
import { BrowseBar, BrowsePager, useScrollPicked } from "@/components/admin/browse-bar";
import { AppShell } from "@/components/layout/app-shell";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import {
  browseShops,
  shopNote,
  shopPinCounts,
  SHOP_FILTERS,
  SHOP_SORTS,
  suggestShops,
  type ShopFilter,
  type ShopSort,
} from "@/lib/admin/browse";
import { SEARCH_ENGINES, useCatalogStore, type SearchEngineId } from "@/lib/looks/catalog";
import { SEARCH_REGIONS, resolveRegion } from "@/lib/looks/region";
import { useLooksStore } from "@/lib/looks/store";
import { useSettingsStore } from "@/lib/settings/store";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/admin_/shops")({ component: AdminShopsPage });

function AdminShopsPage() {
  return (
    <AdminGate>
      <ShopsAdmin />
    </AdminGate>
  );
}

function ShopsAdmin() {
  const retailers = useCatalogStore((s) => s.retailers);
  const localEngine = useCatalogStore((s) => s.searchEngine);
  const localCountry = useCatalogStore((s) => s.searchCountry);
  const studioEngine = useSettingsStore((s) => s.searchEngine);
  const studioCountry = useSettingsStore((s) => s.searchCountry);
  const studioHydrated = useSettingsStore((s) => s.hydrated);
  const searchEngine = studioHydrated ? studioEngine : localEngine;
  const searchCountry = studioHydrated ? studioCountry : localCountry;
  const braveApiKey = useCatalogStore((s) => s.braveApiKey);
  const googleApiKey = useCatalogStore((s) => s.googleApiKey);
  const googleCx = useCatalogStore((s) => s.googleCx);
  const setSearchEngine = useCatalogStore((s) => s.setSearchEngine);
  const setSearchCountry = useCatalogStore((s) => s.setSearchCountry);
  const setBraveApiKey = useCatalogStore((s) => s.setBraveApiKey);
  const setGoogleApiKey = useCatalogStore((s) => s.setGoogleApiKey);
  const setGoogleCx = useCatalogStore((s) => s.setGoogleCx);
  const setRetailerEnabled = useCatalogStore((s) => s.setRetailerEnabled);
  const addRetailer = useCatalogStore((s) => s.addRetailer);
  const removeRetailer = useCatalogStore((s) => s.removeRetailer);
  const looks = useLooksStore((s) => s.looks);
  const [name, setName] = useState("");
  const [domains, setDomains] = useState("");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<ShopSort>("awesome");
  const [filter, setFilter] = useState<ShopFilter>("all");
  const [page, setPage] = useState(1);
  const [picked, setPicked] = useState<string | null>(null);

  const shops = useMemo(() => {
    const pins = shopPinCounts(looks);
    return retailers.map((retailer) => ({
      ...retailer,
      pins: pins.get(retailer.id) ?? 0,
    }));
  }, [retailers, looks]);

  const list = browseShops(shops, query, sort, page, filter);
  const suggested = suggestShops(shops, query);
  const enabledCount = retailers.filter((retailer) => retailer.enabled).length;
  useScrollPicked(picked, list.page);

  function resetPage() {
    setPage(1);
  }

  function handleAdd() {
    const result = addRetailer(name, domains);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    setName("");
    setDomains("");
    toast.success("Shop added");
  }

  function pickShop(id: string) {
    const shop = shops.find((item) => item.id === id);
    if (!shop) return;
    setQuery(shop.name);
    setFilter("all");
    setPage(1);
    setPicked(id);
  }

  return (
    <AppShell title="Shops" backTo="/admin">
      <div className="ops-stage">
        <h1 className="ops-title">Shops</h1>
        <p className="ops-lead">
          Search, sort, and page as the catalog grows. Hide a retailer and it drops out of new pins.
        </p>

        <section className="ops-block">
          <div className="ops-title-row">
            <h2 className="ops-section">Catalog</h2>
            <p className="ops-row-note">{enabledCount} on</p>
          </div>
          <BrowseBar
            id="shops"
            query={query}
            onQuery={(value) => {
              setQuery(value);
              setPicked(null);
              resetPage();
            }}
            placeholder="Name or domain"
            sort={sort}
            onSort={(id) => {
              setSort(id as ShopSort);
              resetPage();
            }}
            sorts={SHOP_SORTS}
            filter={filter}
            onFilter={(id) => {
              setFilter(id as ShopFilter);
              resetPage();
            }}
            filters={SHOP_FILTERS}
            suggestions={suggested.map((shop) => ({
              id: shop.id,
              title: shop.name,
              note: shopNote(shop),
            }))}
            onPick={pickShop}
            total={list.total}
            noun="shops"
          />
          {list.total === 0 ? (
            <p className="ops-lead">No shops match.</p>
          ) : (
            <>
              <ul className="ops-switch-list">
                {list.items.map((retailer) => (
                  <li
                    key={retailer.id}
                    data-picked={picked === retailer.id ? "true" : undefined}
                    className={cn("ops-row ops-switch-row", picked === retailer.id && "ops-card-picked")}
                  >
                    <div>
                      <span className="ops-row-title">{retailer.name}</span>
                      <span className="ops-row-note">{retailer.domains.join(" · ")}</span>
                    </div>
                    <p className="ops-row-note">
                      {retailer.pins > 0
                        ? `${retailer.pins} ${retailer.pins === 1 ? "pin" : "pins"}`
                        : retailer.enabled
                          ? ""
                          : "Off"}
                    </p>
                    {retailer.custom ? (
                      <button
                        type="button"
                        className="house-ghost"
                        onClick={() => removeRetailer(retailer.id)}
                      >
                        <Trash2 className="size-4" />
                        <span className="sr-only">Remove {retailer.name}</span>
                      </button>
                    ) : null}
                    <Switch
                      checked={retailer.enabled}
                      onCheckedChange={(checked) => setRetailerEnabled(retailer.id, checked)}
                      aria-label={`${retailer.enabled ? "Hide" : "Show"} ${retailer.name}`}
                    />
                  </li>
                ))}
              </ul>
              <BrowsePager
                page={list.page}
                pages={list.pages}
                from={list.from}
                to={list.to}
                total={list.total}
                onPage={setPage}
                noun="shops"
              />
            </>
          )}

          <div className="ops-form">
            <p className="ops-kicker">Add a shop</p>
            <div className="ops-field">
              <Label htmlFor="shop-name">Name</Label>
              <Input
                id="shop-name"
                value={name}
                placeholder="Weekday"
                autoComplete="off"
                onChange={(event) => setName(event.target.value)}
              />
            </div>
            <div className="ops-field">
              <Label htmlFor="shop-domains">Domains</Label>
              <Input
                id="shop-domains"
                value={domains}
                placeholder="weekday.com, weekday.de"
                autoComplete="off"
                onChange={(event) => setDomains(event.target.value)}
              />
            </div>
            <button type="button" className="house-primary" onClick={handleAdd}>
              <Plus className="size-4" />
              Add shop
            </button>
          </div>
        </section>

        <section className="ops-block">
          <h2 className="ops-section">Search engine</h2>
          <p className="ops-lead">Used when you tap Search item. Only shops that are on are searched.</p>
          <RadioGroup
            value={searchEngine}
            onValueChange={(value) => setSearchEngine(value as SearchEngineId)}
            className="ops-choice-grid"
          >
            {SEARCH_ENGINES.map((engine) => (
              <label key={engine.id} className={cn("ops-choice-card", searchEngine === engine.id && "is-on")}>
                <RadioGroupItem value={engine.id} className="mt-1" />
                <span className="min-w-0">
                  <span className="ops-row-title">{engine.name}</span>
                  <span className="ops-row-note">{engine.hint}</span>
                </span>
              </label>
            ))}
          </RadioGroup>

          {searchEngine === "brave" ? (
            <div className="ops-field">
              <Label htmlFor="brave-key">Brave API key</Label>
              <Input
                id="brave-key"
                type="password"
                value={braveApiKey}
                autoComplete="off"
                placeholder="BSA..."
                onChange={(event) => setBraveApiKey(event.target.value)}
              />
            </div>
          ) : null}

          {searchEngine === "google" ? (
            <div className="ops-form">
              <div className="ops-field">
                <Label htmlFor="google-key">Google API key</Label>
                <Input
                  id="google-key"
                  type="password"
                  value={googleApiKey}
                  autoComplete="off"
                  onChange={(event) => setGoogleApiKey(event.target.value)}
                />
              </div>
              <div className="ops-field">
                <Label htmlFor="google-cx">Search engine ID (cx)</Label>
                <Input
                  id="google-cx"
                  value={googleCx}
                  autoComplete="off"
                  onChange={(event) => setGoogleCx(event.target.value)}
                />
              </div>
            </div>
          ) : null}

          <div className="ops-field">
            <Label htmlFor="search-country">Shop region</Label>
            <select
              id="search-country"
              value={resolveRegion(searchCountry).id}
              className="ops-select"
              onChange={(event) => setSearchCountry(event.target.value)}
            >
              {SEARCH_REGIONS.map((region) => (
                <option key={region.id} value={region.id}>
                  {region.name} · {region.id} · {region.currency}
                </option>
              ))}
            </select>
            <p className="ops-row-note">
              New pins open the {resolveRegion(searchCountry).name} storefront — Zalando.
              {resolveRegion(searchCountry).id === "GB" ? "co.uk" : resolveRegion(searchCountry).id.toLowerCase()}, Zara /
              {resolveRegion(searchCountry).id.toLowerCase()}/, COS /en-{resolveRegion(searchCountry).id.toLowerCase()}/.
            </p>
          </div>
        </section>
      </div>
    </AppShell>
  );
}
