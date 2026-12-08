import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  ArrowDownUp,
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Archive,
  BookOpenCheck,
  Check,
  CheckCircle,
  ChevronDown,
  CircleHelp,
  Clock3,
  Coffee,
  Eye,
  EyeOff,
  Filter,
  Heart,
  LogOut,
  MapPin,
  Menu,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserRound,
  Users,
  X,
} from "lucide-react";
import { hasPermission } from "../shared/permissions";
import { apiPost, apiRequest, type CampusRole, type DemoUser, type Listing, type ListingType, type UserActivity } from "./api";

type Page = "home" | "browse" | "about" | "dashboard" | "admin";

function dateDaysAgo(days: number) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

const categories = ["All categories", "Bags", "Electronics", "Keys", "Personal items", "Study materials", "Clothing", "Other"];
const locations = ["All campus locations", "Library", "Student cafeteria", "Sports complex", "Academic Block A", "Engineering labs", "Main entrance", "Other"];

function formatDate(value: string) {
  return new Date(`${value}T12:00:00`).toLocaleDateString("en", { month: "short", day: "numeric" });
}

function scrollToTop() {
  const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
  window.scrollTo({ top: 0, behavior });
}

function pageFromPath(pathname: string): Page {
  if (/^\/listing\/\d+$/.test(pathname)) return "browse";
  if (pathname === "/browse") return "browse";
  if (pathname === "/about") return "about";
  if (pathname === "/dashboard") return "dashboard";
  if (pathname === "/admin") return "admin";
  return "home";
}

function listingIdFromPath(pathname: string) {
  const match = pathname.match(/^\/listing\/(\d+)$/);
  return match ? Number(match[1]) : null;
}

function pathForPage(page: Page) {
  return page === "home" ? "/" : `/${page}`;
}

function App() {
  const [page, setPage] = useState<Page>(() => pageFromPath(window.location.pathname));
  const [listings, setListings] = useState<Listing[]>([]);
  const [categoryOptions, setCategoryOptions] = useState(categories.slice(1));
  const [locationOptions, setLocationOptions] = useState(locations.slice(1));
  const [listingsLoading, setListingsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [user, setUser] = useState<DemoUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [signInOpen, setSignInOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<number | null>(() => listingIdFromPath(window.location.pathname));
  const [reportType, setReportType] = useState<ListingType>("Lost");
  const [reportOpen, setReportOpen] = useState(false);
  const [pendingReport, setPendingReport] = useState<ListingType | null>(null);
  const [pendingClaimId, setPendingClaimId] = useState<number | null>(null);
  const [claimPromptId, setClaimPromptId] = useState<number | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"All" | ListingType>("All");
  const [categoryFilter, setCategoryFilter] = useState("All categories");
  const [locationFilter, setLocationFilter] = useState("All campus locations");
  const [dateFilter, setDateFilter] = useState("Any time");
  const [sortNewest, setSortNewest] = useState(true);
  const [toast, setToast] = useState("");

  async function refreshListings() {
    const result = await apiRequest<{ listings: Listing[]; categories?: string[]; locations?: string[] }>("/api/listings");
    setListings(result.listings);
    if (result.categories) setCategoryOptions(result.categories);
    if (result.locations) setLocationOptions(result.locations);
    setLoadError("");
  }

  async function refreshSession() {
    const result = await apiRequest<{ user: DemoUser | null }>("/api/auth/session");
    setUser(result.user);
    return result.user;
  }

  useEffect(() => {
    const load = async () => {
      const [sessionResult, listingsResult] = await Promise.allSettled([
        refreshSession(),
        refreshListings(),
      ]);
      if (sessionResult.status === "rejected") setUser(null);
      if (listingsResult.status === "rejected") setLoadError("We couldn't load the community board. Check your connection and try again.");
      setAuthLoading(false);
      setListingsLoading(false);
    };
    void load();
    const handlePopState = () => {
      setPage(pageFromPath(window.location.pathname));
      setSelectedId(listingIdFromPath(window.location.pathname));
    };
    const handleFocus = () => {
      void refreshSession().catch(() => notify("We couldn't refresh your sign-in state. Reload the page before using protected actions."));
    };
    window.addEventListener("popstate", handlePopState);
    window.addEventListener("focus", handleFocus);
    return () => {
      window.removeEventListener("popstate", handlePopState);
      window.removeEventListener("focus", handleFocus);
    };
  }, []);

  const selectedListing = listings.find((listing) => listing.id === selectedId);
  const filteredListings = useMemo(() => {
    const now = new Date();
    return listings
      .filter((listing) => typeFilter === "All" || listing.type === typeFilter)
      .filter((listing) => categoryFilter === "All categories" || listing.category === categoryFilter)
      .filter((listing) => locationFilter === "All campus locations" || listing.location.toLowerCase().includes(locationFilter.toLowerCase()))
      .filter((listing) => {
        if (dateFilter === "Any time") return true;
        const days = dateFilter === "Past week" ? 7 : 30;
        const ageInDays = (now.getTime() - new Date(`${listing.date}T12:00:00`).getTime()) / 86400000;
        return ageInDays >= 0 && ageInDays <= days;
      })
      .filter((listing) => `${listing.name} ${listing.category} ${listing.location} ${listing.description}`.toLowerCase().includes(query.toLowerCase()))
      .sort((a, b) => sortNewest ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date));
  }, [categoryFilter, dateFilter, listings, locationFilter, query, sortNewest, typeFilter]);

  function navigate(nextPage: Page) {
    const path = pathForPage(nextPage);
    if (window.location.pathname !== path) window.history.pushState({}, "", path);
    setPage(nextPage);
    setSelectedId(null);
    setMobileMenuOpen(false);
    scrollToTop();
  }

  function openListing(id: number) {
    const path = `/listing/${id}`;
    if (window.location.pathname !== path) window.history.pushState({}, "", path);
    setPage("browse");
    setSelectedId(id);
    setMobileMenuOpen(false);
    scrollToTop();
  }

  function openReport(type: ListingType) {
    if (!user) {
      setPendingReport(type);
      setSignInOpen(true);
      setMobileMenuOpen(false);
      return;
    }
    setReportType(type);
    setReportOpen(true);
    setMobileMenuOpen(false);
  }

  function notify(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(""), 3800);
  }

  async function signIn(accountId: string) {
    try {
      const result = await apiPost<{ user: DemoUser }>("/api/auth/demo", { accountId });
      setUser(result.user);
      setSignInOpen(false);
      notify(`Signed in as ${result.user.role}. Demo account only.`);
      if (pendingReport) {
        setReportType(pendingReport);
        setReportOpen(true);
        setPendingReport(null);
      }
      if (pendingClaimId !== null) {
        setClaimPromptId(pendingClaimId);
        setPendingClaimId(null);
      }
    } catch (error) {
      notify(error instanceof Error ? error.message : "Sign-in failed. Try again.");
    }
  }

  async function signOut() {
    try {
      await apiPost("/api/auth/logout");
      setUser(null);
      if (page === "dashboard" || page === "admin") navigate("home");
      notify("You’re signed out.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Sign-out failed. Try again.");
    }
  }

  async function submitReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const result = await apiPost<{ listing: Listing }>("/api/listings", {
      name: String(data.get("itemName")).trim(),
      category: String(data.get("category")),
      location: String(data.get("location")),
      date: String(data.get("date")),
      description: String(data.get("description")).trim(),
      type: reportType,
      ...(data.get("onBehalfOf") ? { onBehalfOf: String(data.get("onBehalfOf")).trim() } : {}),
    });
    if (!result.listing.hidden) {
      setListings((current) => [result.listing, ...current.filter((listing) => listing.id !== result.listing.id)]);
    }
    setTypeFilter("All");
    setCategoryFilter("All categories");
    setLocationFilter("All campus locations");
    setDateFilter("Any time");
    setQuery("");
    if (result.listing.hidden) {
      navigate("dashboard");
      notify("Your report was submitted and is waiting for admin review.");
    } else {
      openListing(result.listing.id);
    }
  }

  function showBrowse(filter: "All" | ListingType = "All") {
    setTypeFilter(filter);
    navigate("browse");
  }

  return (
    <div className="app-shell">
      <div className="demo-banner">
        <Sparkles size={14} aria-hidden="true" />
        <span>Role-based demo</span>
        <span className="banner-divider">·</span>
        Demo accounts are a prototype convenience, not proof of campus membership.
      </div>
      <header className="site-header">
        <div className="header-inner">
          <button className="wordmark" onClick={() => navigate("home")} aria-label="Sandip University Lost and Found home">
            <span className="brand-symbol"><Search size={19} strokeWidth={2.2} /></span>
            <span className="brand-name">Sandip University <span>| Lost &amp; Found</span></span>
          </button>
          <nav className={`main-nav ${mobileMenuOpen ? "nav-open" : ""}`} aria-label="Main navigation">
            <button className={page === "home" && !selectedListing ? "nav-link active" : "nav-link"} onClick={() => navigate("home")}>Home</button>
            <button className={page === "browse" ? "nav-link active" : "nav-link"} onClick={() => showBrowse()}>Browse items</button>
            <button className={page === "about" ? "nav-link active" : "nav-link"} onClick={() => navigate("about")}>How it works</button>
            {hasPermission(user, "viewOwnActivity") && <button className={page === "dashboard" ? "nav-link active" : "nav-link"} onClick={() => navigate("dashboard")}>My dashboard</button>}
            {hasPermission(user, "viewAdminOverview") && <button className={page === "admin" ? "nav-link active" : "nav-link"} onClick={() => navigate("admin")}>Admin</button>}
            <div className="mobile-nav-actions">
              {user && <span className="mobile-role-label">Signed in as {user.role} · demo</span>}
              <button className="button button-outline" onClick={() => openReport("Lost")}>Report lost</button>
              <button className="button button-primary" onClick={() => openReport("Found")}>Report found <ArrowRight size={16} /></button>
              {!user && <button className="button button-outline" onClick={() => setSignInOpen(true)}>Sign in</button>}
              {user && <button className="button button-outline mobile-signout" onClick={() => void signOut()}><LogOut size={15} /> Sign out</button>}
            </div>
          </nav>
          <div className="header-actions">
            <button className="button button-outline" onClick={() => openReport("Lost")}>Report lost</button>
            <button className="button button-primary" onClick={() => openReport("Found")}>Report found <ArrowRight size={16} /></button>
            {user ? <AccountMenu user={user} onDashboard={() => navigate("dashboard")} onSignOut={signOut} /> : <button className="button button-outline sign-in-button" onClick={() => setSignInOpen(true)} disabled={authLoading}>Sign in</button>}
          </div>
          <button className="menu-toggle" onClick={() => setMobileMenuOpen((open) => !open)} aria-label={mobileMenuOpen ? "Close menu" : "Open menu"} aria-expanded={mobileMenuOpen}>
            {mobileMenuOpen ? <X size={21} /> : <Menu size={21} />}
          </button>
        </div>
      </header>

      <main>
        {loadError ? (
          <div className="container"><div className="empty-state"><div className="empty-illustration"><AlertTriangle size={25} /></div><h2>Board unavailable</h2><p>{loadError}</p><button className="button button-outline" onClick={() => { setLoadError(""); setListingsLoading(true); void refreshListings().catch(() => setLoadError("The community board is still unavailable.")).finally(() => setListingsLoading(false)); }}>Try again</button></div></div>
        ) : listingsLoading ? (
          <div className="container loading-state" role="status">Loading the community board…</div>
        ) : page === "dashboard" ? (
          hasPermission(user, "viewOwnActivity") && user ? <DashboardPage user={user} categories={categoryOptions} locations={locationOptions} onNotify={notify} onRefresh={refreshListings} onReport={openReport} /> : <ForbiddenPage signedIn={Boolean(user)} onSignIn={() => setSignInOpen(true)} onHome={() => navigate("home")} />
        ) : page === "admin" ? (
          hasPermission(user, "viewAdminOverview") ? <AdminPage onNotify={notify} onRefresh={refreshListings} onSessionRefresh={refreshSession} /> : <ForbiddenPage signedIn={Boolean(user)} onSignIn={() => setSignInOpen(true)} onHome={() => navigate("home")} />
        ) : selectedListing ? (
          <DetailView
            listing={selectedListing}
            user={user}
            claimPrompt={claimPromptId === selectedListing.id}
            onClaimPromptHandled={() => setClaimPromptId(null)}
            onRequireSignIn={() => { setPendingClaimId(selectedListing.id); setSignInOpen(true); }}
            onBack={() => navigate("browse")}
            onNotify={notify}
          />
        ) : selectedId !== null ? (
          <section className="container empty-state"><h2>This listing is no longer available</h2><p>It may have been removed or is not part of the current demo board.</p><button className="button button-outline" onClick={() => navigate("browse")}>Back to listings</button></section>
        ) : page === "home" ? (
          <HomePage listings={listings} onBrowse={showBrowse} onReport={openReport} onSelect={openListing} onAbout={() => navigate("about")} />
        ) : page === "browse" ? (
          <BrowsePage
            listings={filteredListings}
            total={listings.length}
            query={query}
            onQuery={setQuery}
            categories={categoryOptions}
            locations={locationOptions}
            typeFilter={typeFilter}
            onType={setTypeFilter}
            categoryFilter={categoryFilter}
            onCategory={setCategoryFilter}
            locationFilter={locationFilter}
            onLocation={setLocationFilter}
            dateFilter={dateFilter}
            onDate={setDateFilter}
            sortNewest={sortNewest}
            onSort={() => setSortNewest((current) => !current)}
            onSelect={openListing}
            onReport={openReport}
          />
        ) : (
          <AboutPage onBrowse={() => showBrowse()} onReport={openReport} />
        )}
      </main>
      <Footer onAbout={() => navigate("about")} onHome={() => navigate("home")} />

      {reportOpen && <ReportModal type={reportType} user={user} categories={categoryOptions} locations={locationOptions} onType={setReportType} onClose={() => setReportOpen(false)} onSubmit={submitReport} />}
      {signInOpen && <SignInModal onClose={() => { setSignInOpen(false); setPendingReport(null); setPendingClaimId(null); }} onSignIn={signIn} />}
      {toast && <div className="toast" role="status"><Check size={17} />{toast}</div>}
    </div>
  );
}

function HomePage({ listings, onBrowse, onReport, onSelect, onAbout }: {
  listings: Listing[];
  onBrowse: (type?: "All" | ListingType) => void;
  onReport: (type: ListingType) => void;
  onSelect: (id: number) => void;
  onAbout: () => void;
}) {
  return (
    <div className="home-page">
      <section className="hero container">
        <div className="hero-copy">
          <div className="eyebrow"><span className="eyebrow-dot" /> A little help goes a long way</div>
          <h1>Lost something?<br /><span>Let’s find its way</span><br />back to you.</h1>
          <p className="hero-description">A friendly campus space to help lost belongings find their people. Search what’s been found or let the community know what you’re looking for.</p>
          <div className="hero-actions">
            <button className="button button-primary button-large" onClick={() => onReport("Lost")}>I lost something <ArrowRight size={17} /></button>
            <button className="button button-light button-large" onClick={() => onReport("Found")}>I found something <ArrowUpRight size={17} /></button>
          </div>
          <div className="hero-assurance"><ShieldCheck size={17} /><span>No phone numbers on public listings</span><span className="assurance-separator">·</span><span>Made for our campus community</span></div>
        </div>
        <div className="hero-art" aria-label="Illustration of belongings waiting to be reunited" role="img">
          <div className="art-sun" />
          <div className="art-note note-top"><span className="note-icon">✦</span><span>Little things<br />find their way</span></div>
          <div className="art-orbit orbit-one" /><div className="art-orbit orbit-two" />
          <div className="art-item item-bag"><span>🎒</span></div>
          <div className="art-item item-book"><span>📒</span></div>
          <div className="art-item item-keys"><span>🔑</span></div>
          <div className="art-item item-bottle"><span>🧴</span></div>
          <div className="art-ground" />
          <div className="art-caption"><span className="caption-dot" /> Campus things, reunited.</div>
          <div className="art-sticker"><Heart size={16} fill="currentColor" /><span>Good things<br />come around</span></div>
        </div>
      </section>

      <section className="how-strip container" aria-label="How it works">
        <div className="how-intro"><span className="section-kicker">EASY AS ONE, TWO, THREE</span><strong>From lost to found,<br />without the fuss.</strong></div>
        <div className="how-step"><span className="step-number">01</span><div><strong>Browse or report</strong><p>Search recent posts, or tell us what went missing.</p></div></div>
        <div className="how-step"><span className="step-number">02</span><div><strong>Check the details</strong><p>Look for a match and keep unique details private.</p></div></div>
        <div className="how-step"><span className="step-number">03</span><div><strong>Meet safely</strong><p>Agree on a public campus spot to return it.</p></div></div>
      </section>

      <section className="recent-section">
        <div className="container">
          <div className="section-heading">
            <div><span className="section-kicker">THE COMMUNITY BOARD <span className="demo-tag">DEMO LISTINGS</span></span><h2>Recently on the lookout</h2><p>A few things looking for their way home.</p></div>
            <button className="text-button" onClick={() => onBrowse()}>See all items <ArrowRight size={16} /></button>
          </div>
          <div className="listing-grid">
            {listings.slice(0, 3).map((listing) => <ListingCard key={listing.id} listing={listing} onClick={() => onSelect(listing.id)} />)}
          </div>
        </div>
      </section>

      <section className="home-bottom container">
        <div className="bottom-card bottom-browse"><div className="bottom-icon"><Search size={19} /></div><div><h3>Looking for a match?</h3><p>Search by what it is, where you last saw it, or when it went missing.</p><button className="text-button" onClick={() => onBrowse("Lost")}>Browse lost items <ArrowRight size={15} /></button></div></div>
        <div className="bottom-card bottom-safe"><div className="bottom-icon"><ShieldCheck size={19} /></div><div><h3>A safer way to reconnect</h3><p>Keep personal details private and share only what helps confirm it’s yours.</p><button className="text-button" onClick={onAbout}>Read our safety tips <ArrowRight size={15} /></button></div></div>
      </section>
    </div>
  );
}

function ListingCard({ listing, onClick }: { listing: Listing; onClick: () => void }) {
  return (
    <article className="listing-card">
      <div className="listing-card-action" role="button" tabIndex={0} onClick={onClick} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onClick(); } }} aria-label={`View ${listing.type.toLowerCase()} ${listing.name}`}>
        <div className={`listing-art ${listing.color}`}><span className="listing-type">{listing.type}</span><span className="listing-emoji" aria-hidden="true">{listing.emoji}</span><span className="art-sparkle sparkle-one">✦</span><span className="art-sparkle sparkle-two">✧</span></div>
        <div className="listing-card-body">
          <div className="listing-title-row"><h3>{listing.name}</h3><ArrowUpRight className="card-arrow" size={17} /></div>
          <div className="listing-meta"><span>{listing.category}</span><span className="meta-dot" /><span>{formatDate(listing.date)}</span><span className="meta-dot" /><span className="card-status"><span className={listing.type === "Lost" ? "status-dot status-lost" : "status-dot status-found"} />{listing.status}</span></div>
          <div className="listing-location"><MapPin size={14} />{listing.location}</div>
        </div>
      </div>
    </article>
  );
}

function BrowsePage(props: {
  listings: Listing[];
  total: number;
  query: string;
  onQuery: (value: string) => void;
  categories: string[];
  locations: string[];
  typeFilter: "All" | ListingType;
  onType: (value: "All" | ListingType) => void;
  categoryFilter: string;
  onCategory: (value: string) => void;
  locationFilter: string;
  onLocation: (value: string) => void;
  dateFilter: string;
  onDate: (value: string) => void;
  sortNewest: boolean;
  onSort: () => void;
  onSelect: (id: number) => void;
  onReport: (type: ListingType) => void;
}) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const lostCount = props.listings.filter((item) => item.type === "Lost").length;
  const foundCount = props.listings.filter((item) => item.type === "Found").length;
  const activeFilters = [props.categoryFilter !== "All categories", props.locationFilter !== "All campus locations", props.dateFilter !== "Any time"].filter(Boolean).length;
  return (
    <section className="browse-page container">
      <div className="page-intro">
        <button className="back-link" onClick={scrollToTop}><ArrowLeft size={15} /> The community board</button>
        <div className="browse-title-row"><div><span className="section-kicker">A LITTLE LOOK AROUND <span className="demo-tag">DEMO LISTINGS</span></span><h1>Find what you’re looking for.</h1><p>Every post is one small step closer to a reunion.</p></div><div className="browse-cta"><span>Have something to share?</span><button className="button button-primary" onClick={() => props.onReport("Lost")}>Post a listing <ArrowRight size={16} /></button></div></div>
      </div>
      <div className="search-bar">
        <Search size={19} aria-hidden="true" />
        <input aria-label="Search listings" placeholder="Try “blue backpack” or “library”..." value={props.query} onChange={(event) => props.onQuery(event.target.value)} />
        {props.query && <button className="clear-search" onClick={() => props.onQuery("")} aria-label="Clear search"><X size={16} /></button>}
      </div>
      <div className="browse-controls">
        <div className="filter-tabs" role="group" aria-label="Filter listings by type">
          {(["All", "Lost", "Found"] as const).map((tab) => <button key={tab} type="button" aria-pressed={props.typeFilter === tab} className={props.typeFilter === tab ? "filter-tab selected" : "filter-tab"} onClick={() => props.onType(tab)}>{tab}<span>{tab === "All" ? props.total : tab === "Lost" ? lostCount : foundCount}</span></button>)}
        </div>
        <div className="filter-actions"><button className={`filter-toggle ${filtersOpen ? "open" : ""}`} aria-expanded={filtersOpen} onClick={() => setFiltersOpen((open) => !open)}><Filter size={15} /> Filters{activeFilters > 0 && <span className="filter-count">{activeFilters}</span>}<ChevronDown size={15} /></button><button className="sort-button" onClick={props.onSort}><ArrowDownUp size={15} /> {props.sortNewest ? "Newest first" : "Oldest first"}</button></div>
      </div>
      {filtersOpen && <div className="filter-panel">
        <label>Category<select value={props.categoryFilter} onChange={(event) => props.onCategory(event.target.value)}><option>All categories</option>{props.categories.map((category) => <option key={category}>{category}</option>)}</select></label>
        <label>Campus location<select value={props.locationFilter} onChange={(event) => props.onLocation(event.target.value)}><option>All campus locations</option>{props.locations.map((location) => <option key={location}>{location}</option>)}</select></label>
        <label>Date posted<select value={props.dateFilter} onChange={(event) => props.onDate(event.target.value)}>{["Any time", "Past week", "Past month"].map((date) => <option key={date}>{date}</option>)}</select></label>
        <button className="reset-filters" onClick={() => { props.onCategory("All categories"); props.onLocation("All campus locations"); props.onDate("Any time"); }}>Reset filters</button>
      </div>}
      <div className="results-caption"><span>{props.listings.length} {props.listings.length === 1 ? "item" : "items"} to explore</span><span>Sample posts for preview only</span></div>
      {props.listings.length > 0 ? <div className="listing-grid browse-grid">{props.listings.map((listing) => <ListingCard key={listing.id} listing={listing} onClick={() => props.onSelect(listing.id)} />)}</div> : <div className="empty-state"><div className="empty-illustration">🔎</div><h2>No matches just yet</h2><p>Try a different search or clear a filter. The right item might still be out there.</p><button className="button button-outline" onClick={() => { props.onQuery(""); props.onType("All"); props.onCategory("All categories"); props.onLocation("All campus locations"); props.onDate("Any time"); }}>Clear all filters</button></div>}
      <div className="browse-help"><CircleHelp size={17} /><span>See something that might be yours? Open the listing and share a detail only the owner would know.</span><button onClick={() => props.onReport("Found")}>Post a found item <ArrowRight size={14} /></button></div>
    </section>
  );
}

function DetailView({ listing, user, claimPrompt, onClaimPromptHandled, onRequireSignIn, onBack, onNotify }: {
  listing: Listing;
  user: DemoUser | null;
  claimPrompt: boolean;
  onClaimPromptHandled: () => void;
  onRequireSignIn: () => void;
  onBack: () => void;
  onNotify: (message: string) => void;
}) {
  const [claimOpen, setClaimOpen] = useState(false);
  const [claimSent, setClaimSent] = useState(false);
  const [claimError, setClaimError] = useState("");
  const [claimLoading, setClaimLoading] = useState(false);
  useEffect(() => {
    if (claimPrompt) {
      setClaimOpen(true);
      onClaimPromptHandled();
    }
  }, [claimPrompt, onClaimPromptHandled]);
  function startClaim() {
    if (!user) {
      onRequireSignIn();
      return;
    }
    setClaimOpen((open) => !open);
  }
  async function submitClaim(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setClaimLoading(true);
    setClaimError("");
    const data = new FormData(event.currentTarget);
    try {
      await apiPost(`/api/listings/${listing.id}/claims`, { distinguishingDetail: String(data.get("claimDetail")).trim() });
      setClaimSent(true);
      onNotify("Your private demo claim was submitted to the poster.");
    } catch (error) {
      setClaimError(error instanceof Error ? error.message : "Claim couldn't be submitted.");
    } finally {
      setClaimLoading(false);
    }
  }
  return (
    <section className="detail-page container">
      <button className="back-link detail-back" onClick={onBack}><ArrowLeft size={15} /> Back to listings</button>
      <div className="detail-layout">
        <div className={`detail-art ${listing.color}`}><span className="detail-type">{listing.type}</span><span className="detail-emoji" aria-hidden="true">{listing.emoji}</span><span className="detail-art-label">Campus community board</span></div>
        <div className="detail-content">
          <div className="detail-eyebrow"><span className={listing.type === "Lost" ? "status-dot status-lost" : "status-dot status-found"} />{listing.status}<span className="meta-dot" />Posted {formatDate(listing.date)} <span className="demo-tag">DEMO</span></div>
          <h1>{listing.name}</h1>
          <span className="category-chip">{listing.category}</span>
          <div className="detail-info"><div><span className="info-icon"><MapPin size={17} /></span><div><span className="info-label">Approximate location</span><strong>{listing.location}</strong></div></div><div><span className="info-icon"><Clock3 size={17} /></span><div><span className="info-label">Date {listing.type === "Lost" ? "last seen" : "found"}</span><strong>{formatDate(listing.date)}</strong></div></div></div>
          <div className="detail-description"><h2>About this item</h2><p>{listing.description}</p></div>
          <div className="privacy-note"><ShieldCheck size={18} /><p><strong>Your privacy comes first.</strong> Personal contact details aren't shown. Verify ownership by sharing a distinguishing detail that isn't in this listing.</p></div>
          {!claimSent ? <button className="button button-primary button-large claim-button" onClick={startClaim}>{listing.type === "Lost" ? "This might be mine" : "I can help return this"} <ArrowRight size={17} /></button> : <div className="claim-success"><span><Check size={17} /></span><div><strong>Thanks for looking out.</strong><p>Your demo claim is visible only to you, the poster, and demo admins. The private message is held in temporary server memory.</p></div></div>}
          {claimOpen && !claimSent && <form className="claim-form" onSubmit={submitClaim}><label htmlFor="claim-detail">Share one detail that helps confirm it’s yours <span>(keep it private)</span></label><textarea id="claim-detail" name="claimDetail" rows={3} minLength={5} maxLength={500} required placeholder="For example, a small mark or a detail not shown in the post." /><p>Don't include passwords, student ID numbers, or financial information.</p>{claimError && <p className="form-error" role="alert">{claimError}</p>}<button className="button button-primary" type="submit" disabled={claimLoading}>{claimLoading ? "Submitting…" : "Submit private demo claim"} <ArrowRight size={15} /></button><span className="demo-form-note">Demo only — nothing is sent outside this temporary server process.</span></form>}
          <div className="detail-footnote"><Eye size={14} /> Listings are community-submitted and haven't been independently verified.</div>
        </div>
      </div>
    </section>
  );
}

function ReportModal({ type, user, categories: categoryChoices, locations: locationChoices, onType, onClose, onSubmit }: {
  type: ListingType;
  user: DemoUser | null;
  categories: string[];
  locations: string[];
  onType: (type: ListingType) => void;
  onClose: () => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => Promise<void>;
}) {
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const firstField = document.querySelector<HTMLElement>(".report-modal input, .report-modal button");
    firstField?.focus();
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
        return;
      }
      if (event.key === "Tab") {
        const focusable = Array.from(document.querySelectorAll<HTMLElement>(".report-modal button:not([disabled]), .report-modal input:not([disabled]), .report-modal select:not([disabled]), .report-modal textarea:not([disabled])"));
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      previousFocus?.focus();
    };
  }, []);
  useEffect(() => {
    if (submitted) document.querySelector<HTMLElement>(".report-success button")?.focus();
  }, [submitted]);
  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setFormError("");
    try {
      await onSubmit(event);
      setSubmitted(true);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "The report could not be submitted.");
    } finally {
      setSubmitting(false);
    }
  }
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="report-modal" role="dialog" aria-modal="true" aria-labelledby="report-title">
        <button className="modal-close" onClick={onClose} aria-label="Close report form"><X size={19} /></button>
        {submitted ? <div className="report-success"><span className="success-icon"><Check size={25} /></span><span className="section-kicker">ALL SET</span><h2 id="report-title">Thanks for helping out.</h2><p>Your demo post is available in this temporary server process only. It isn't durable or shared across server instances.</p><button className="button button-primary" onClick={onClose}>View your demo post <ArrowRight size={16} /></button></div> : <>
          <div className="modal-heading"><span className="section-kicker">HELP A CAMPUS THING FIND ITS WAY</span><h2 id="report-title">Let’s put the word out.</h2><p>A few details help someone recognize it. Keep private details private.</p></div>
          <form className="report-form" onSubmit={handleSubmit}>
            <fieldset className="type-selector"><legend>What are you reporting?</legend><button type="button" aria-pressed={type === "Lost"} className={type === "Lost" ? "type-option chosen" : "type-option"} onClick={() => onType("Lost")}><span className="option-emoji">🔍</span><span><strong>I lost something</strong><small>Help me find it</small></span>{type === "Lost" && <Check size={16} />}</button><button type="button" aria-pressed={type === "Found"} className={type === "Found" ? "type-option chosen" : "type-option"} onClick={() => onType("Found")}><span className="option-emoji">🙌</span><span><strong>I found something</strong><small>Help me return it</small></span>{type === "Found" && <Check size={16} />}</button></fieldset>
            <label htmlFor="item-name">What is it called? <span className="required">*</span><input id="item-name" name="itemName" required maxLength={70} placeholder="e.g. Navy blue backpack" /></label>
            <div className="form-row"><label htmlFor="item-category">Category <span className="required">*</span><select id="item-category" name="category" required>{categoryChoices.map((category) => <option key={category}>{category}</option>)}</select></label><label htmlFor="item-date">{type === "Lost" ? "Date last seen" : "Date found"} <span className="required">*</span><input id="item-date" name="date" type="date" required max={dateDaysAgo(0)} defaultValue={dateDaysAgo(0)} /></label></div>
            <label htmlFor="item-location">Approximate campus location <span className="required">*</span><select id="item-location" name="location" required>{locationChoices.map((location) => <option key={location}>{location}</option>)}</select></label>
            {hasPermission(user, "submitOnBehalf") && <label htmlFor="on-behalf-of">Reporting on behalf of a class or department <span>(optional)</span><input id="on-behalf-of" name="onBehalfOf" maxLength={80} placeholder="e.g. BSc CS — Division A" /></label>}
            <label htmlFor="item-description">A short description <span className="required">*</span><textarea id="item-description" name="description" required minLength={10} maxLength={280} rows={3} placeholder="Share visible details, but keep one identifying detail to yourself." /></label>
            <div className="form-privacy"><ShieldCheck size={16} /><span>Don't add phone numbers, email addresses, student IDs, or a home address. Reports are kept only in temporary demo server memory and aren't durably shared.</span></div>
            {formError && <p className="form-error" role="alert">{formError}</p>}
            <button type="submit" disabled={submitting} className="button button-primary button-large submit-report">{submitting ? "Submitting…" : "Submit demo report"} <ArrowRight size={16} /></button>
          </form>
        </>}
      </section>
    </div>
  );
}

function AboutPage({ onBrowse, onReport }: { onBrowse: () => void; onReport: (type: ListingType) => void }) {
  return (
    <section className="about-page container">
      <div className="about-hero"><span className="section-kicker">GOOD THINGS COME AROUND</span><h1>A small campus kindness<br /><span>can mean a lot.</span></h1><p>Lost &amp; Found is a demo community board for helping belongings make their way back to the people who miss them.</p><button className="button button-primary button-large" onClick={onBrowse}>Explore the board <ArrowRight size={17} /></button><div className="about-doodle">🤝</div></div>
      <div className="about-columns"><div className="about-main"><span className="section-kicker">A FEW THINGS TO KNOW</span><h2>Make a safe, thoughtful return.</h2><div className="safety-list"><article><span className="safety-icon"><Eye size={18} /></span><div><h3>Keep one detail to yourself</h3><p>If you've lost an item, don't share every identifying detail in your post. Ask anyone claiming it to describe a unique mark or feature privately.</p></div></article><article><span className="safety-icon"><MapPin size={18} /></span><div><h3>Choose a public campus spot</h3><p>Arrange handoffs somewhere familiar and busy. Let a friend know if you're meeting someone you don't know.</p></div></article><article><span className="safety-icon"><ShieldCheck size={18} /></span><div><h3>Valuables deserve extra care</h3><p>For valuable items, IDs, or anything sensitive, hand it to campus security or the appropriate university office rather than arranging a private exchange.</p></div></article><article><span className="safety-icon"><Heart size={18} /></span><div><h3>Be kind, and don't overshare</h3><p>Never post passwords, student ID numbers, financial information, home addresses, or your personal phone number.</p></div></article></div></div>
        <aside className="about-aside"><div className="faq-card"><span className="section-kicker">GOOD TO KNOW</span><h3>Is a listing verified?</h3><p>No. Posts are community-submitted and aren't independently verified. Confirm ownership using details not visible in the post.</p><hr /><h3>Can I contact the poster?</h3><p>The demo includes a private claim flow when demo sign-in is enabled. No personal contact details are published; a real campus sign-in service is not configured on this deployment.</p><hr /><h3>Will my report stay here?</h3><p>No. Demo records are stored in temporary server memory, are not shared reliably across serverless instances, and may disappear. A persistent database is needed for production.</p></div><div className="faq-card faq-cta"><Coffee size={22} /><h3>See something out there?</h3><p>Every found item is a chance to make someone's day.</p><button className="text-button" onClick={() => onReport("Found")}>Share a found item <ArrowRight size={15} /></button></div></aside></div>
    </section>
  );
}

function AccountMenu({ user, onDashboard, onSignOut }: { user: DemoUser; onDashboard: () => void; onSignOut: () => void }) {
  return (
    <details className="account-menu">
      <summary aria-label={`Account menu, ${user.role}`}>
        <UserRound size={15} />
        <span>{user.role}</span>
        <ChevronDown size={14} />
      </summary>
      <div className="account-popover">
        <span className="account-name">{user.displayName}</span>
        <span className="role-pill">{user.role} · demo</span>
        <button onClick={onDashboard}><BookOpenCheck size={15} /> My dashboard</button>
        <button onClick={onSignOut}><LogOut size={15} /> Sign out</button>
      </div>
    </details>
  );
}

function SignInModal({ onClose, onSignIn }: { onClose: () => void; onSignIn: (accountId: string) => Promise<void> }) {
  const [busyAccount, setBusyAccount] = useState("");
  const [accounts, setAccounts] = useState<DemoUser[]>([]);
  const [loadingAccounts, setLoadingAccounts] = useState(true);
  const [accountError, setAccountError] = useState("");
  const [signInUnavailable, setSignInUnavailable] = useState(false);
  useEffect(() => {
    apiRequest<{ accounts: DemoUser[]; enabled?: boolean }>("/api/auth/demo-accounts")
      .then((result) => {
        setAccounts(result.accounts);
        setSignInUnavailable(result.enabled === false);
      })
      .catch((error: unknown) => {
        setAccountError(error instanceof Error ? error.message : "Demo accounts are unavailable.");
      })
      .finally(() => setLoadingAccounts(false));
  }, []);
  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.querySelector<HTMLElement>(".signin-modal button")?.focus();
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
      if (event.key === "Tab") {
        const focusable = Array.from(document.querySelectorAll<HTMLElement>(".signin-modal button:not([disabled])"));
        if (event.shiftKey && document.activeElement === focusable[0]) {
          event.preventDefault();
          focusable[focusable.length - 1]?.focus();
        } else if (!event.shiftKey && document.activeElement === focusable[focusable.length - 1]) {
          event.preventDefault();
          focusable[0]?.focus();
        }
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      previousFocus?.focus();
    };
  }, []);
  async function chooseAccount(accountId: string) {
    setBusyAccount(accountId);
    await onSignIn(accountId);
    setBusyAccount("");
  }
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="report-modal signin-modal" role="dialog" aria-modal="true" aria-labelledby="signin-title">
        <button className="modal-close" onClick={onClose} aria-label="Close sign in"><X size={19} /></button>
        <div className="modal-heading"><span className="section-kicker">{signInUnavailable ? "SIGN-IN NOT CONFIGURED" : "DEMO ACCOUNT ACCESS"}</span><h2 id="signin-title">{signInUnavailable ? "Campus sign-in isn’t available yet." : "Choose a demo account."}</h2><p>{signInUnavailable ? "Demo sign-in is disabled on this deployment. A campus-approved identity provider and trusted role provisioning must be configured before users can sign in." : "Each account has one server-assigned demo role. Account selection is only a prototype convenience and does not verify campus membership."}</p></div>
        <div className="demo-account-list">
          {loadingAccounts && <p className="loading-state" role="status">Loading demo accounts…</p>}
          {accountError && <p className="form-error" role="alert">{accountError}</p>}
          {accounts.map((account) => <button key={account.id} className="demo-account" disabled={Boolean(busyAccount)} onClick={() => void chooseAccount(account.id)}>
            <span className="demo-account-icon"><UserRound size={17} /></span><span className="demo-account-copy"><strong>{account.displayName}</strong><small>{account.role === "Teacher" ? "Student features + class reports" : account.role === "Staff" ? "Assigned lost-property desk items" : account.role === "Admin" ? "Moderation and role management" : "Personal reports and claims"}</small></span><span className="role-pill">{account.role}</span>{busyAccount === account.id ? <span className="account-loading">…</span> : <ArrowRight size={16} />}
          </button>)}
        </div>
        {!signInUnavailable && <div className="form-privacy"><ShieldCheck size={16} /><span>Sign-in is enforced by a server-issued, HTTP-only demo session cookie. Demo data and roles are temporary and not suitable for production authorization.</span></div>}
      </section>
    </div>
  );
}

function ForbiddenPage({ signedIn, onSignIn, onHome }: { signedIn: boolean; onSignIn: () => void; onHome: () => void }) {
  return (
    <section className="forbidden-page container">
      <div className="forbidden-icon"><ShieldCheck size={25} /></div>
      <span className="section-kicker">ACCESS RESTRICTED</span>
      <h1>You don’t have permission to view this page.</h1>
      <p>{signedIn ? "This account doesn't have the role needed for this page." : "Sign in with an account that has permission to continue."}</p>
      <div className="forbidden-actions"><button className="button button-outline" onClick={onHome}>Back to the board</button><button className="button button-primary" onClick={onSignIn}>{signedIn ? "Choose another demo account" : "Sign in"}</button></div>
      <p className="demo-form-note">Changing the URL doesn't grant access. Protected data is checked by the server.</p>
    </section>
  );
}

function OwnReportRow({ report, categories: categoryChoices, locations: locationChoices, working, onSave, onStatus, onDelete }: {
  report: Listing;
  categories: string[];
  locations: string[];
  working: boolean;
  onSave: (id: number, body: Record<string, string>) => void;
  onStatus: (id: number, status: string) => void;
  onDelete: (id: number) => void;
}) {
  const [editing, setEditing] = useState(false);
  return <>
    <article className="manage-row own-report-row">
      <span className={`manage-emoji ${report.color}`}>{report.emoji}</span>
      <div className="manage-copy"><strong>{report.name}</strong><span>{report.type} · {report.location} · {formatDate(report.date)}</span>{report.hidden && <small className="pending-review">Hidden pending admin review</small>}</div>
      <span className="status-pill">{report.status}</span>
      <div className="own-report-actions">
        <button className="button button-outline compact-button" disabled={working} onClick={() => setEditing((current) => !current)}>{editing ? "Cancel" : "Edit"}</button>
        {report.status !== "Returned" && <button className="icon-action" aria-label={`Mark ${report.name} returned`} disabled={working} onClick={() => onStatus(report.id, "Returned")}><CheckCircle size={17} /></button>}
        <button className="icon-action danger-action" aria-label={`Delete ${report.name}`} disabled={working} onClick={() => onDelete(report.id)}><Trash2 size={16} /></button>
      </div>
    </article>
    {editing && <form className="own-report-editor" onSubmit={(event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      onSave(report.id, {
        name: String(data.get("name")).trim(),
        category: String(data.get("category")),
        location: String(data.get("location")),
        date: String(data.get("date")),
        description: String(data.get("description")).trim(),
      });
      setEditing(false);
    }}>
      <label htmlFor={`report-name-${report.id}`}>Item name<input id={`report-name-${report.id}`} name="name" maxLength={70} required defaultValue={report.name} /></label>
      <div className="form-row"><label htmlFor={`report-category-${report.id}`}>Category<select id={`report-category-${report.id}`} name="category" defaultValue={report.category}>{categoryChoices.map((category) => <option key={category}>{category}</option>)}</select></label><label htmlFor={`report-location-${report.id}`}>Approximate location<select id={`report-location-${report.id}`} name="location" defaultValue={report.location}>{locationChoices.map((location) => <option key={location}>{location}</option>)}</select></label></div>
      <label htmlFor={`report-date-${report.id}`}>Date last seen / found<input id={`report-date-${report.id}`} name="date" type="date" max={dateDaysAgo(0)} required defaultValue={report.date} /></label>
      <label htmlFor={`report-description-${report.id}`}>Description<textarea id={`report-description-${report.id}`} name="description" rows={3} minLength={10} maxLength={280} required defaultValue={report.description} /></label>
      <button className="button button-primary compact-button" type="submit" disabled={working}>Save report edits</button>
    </form>}
  </>;
}

function DashboardPage({ user, categories: categoryChoices, locations: locationChoices, onNotify, onRefresh, onReport }: {
  user: DemoUser;
  categories: string[];
  locations: string[];
  onNotify: (message: string) => void;
  onRefresh: () => Promise<void>;
  onReport: (type: ListingType) => void;
}) {
  const [activity, setActivity] = useState<UserActivity | null>(null);
  const [assignedItems, setAssignedItems] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [workingId, setWorkingId] = useState<number | null>(null);
  async function loadActivity() {
    try {
      const result = await apiRequest<UserActivity>("/api/activity");
      setActivity(result);
      if (hasPermission(user, "viewAssignedItems")) {
        const assigned = await apiRequest<{ items: Listing[] }>("/api/staff/assigned");
        setAssignedItems(assigned.items);
      }
      setError("");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not load your activity.");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { void loadActivity(); }, [user.id, user.role]);
  async function updateOwnListing(id: number, body: Record<string, string>) {
    setWorkingId(id);
    try {
      if (hasPermission(user, "manageAssignedCustody") && assignedItems.some((item) => item.id === id) && body.status) {
        await apiPost(`/api/staff/items/${id}/status`, { status: body.status });
      } else {
        await apiPost(`/api/listings/${id}`, body, "PATCH");
      }
      await Promise.all([loadActivity(), onRefresh()]);
      onNotify("Your report status has been updated.");
    } catch (requestError) {
      onNotify(requestError instanceof Error ? requestError.message : "The report could not be updated.");
    } finally {
      setWorkingId(null);
    }
  }
  async function deleteOwnListing(id: number) {
    if (!window.confirm("Remove this demo report?")) return;
    setWorkingId(id);
    try {
      await apiPost(`/api/listings/${id}`, undefined, "DELETE");
      await Promise.all([loadActivity(), onRefresh()]);
      onNotify("Your report was removed.");
    } catch (requestError) {
      onNotify(requestError instanceof Error ? requestError.message : "The report could not be removed.");
    } finally {
      setWorkingId(null);
    }
  }
  async function updateCustodyStatus(id: number, status: string) {
    setWorkingId(id);
    try {
      await apiPost(`/api/staff/items/${id}/status`, { status });
      await loadActivity();
      onNotify("Item custody status updated and added to the demo audit log.");
    } catch (requestError) {
      onNotify(requestError instanceof Error ? requestError.message : "The item status could not be updated.");
    } finally {
      setWorkingId(null);
    }
  }
  async function sendClaimMessage(claimId: number, event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    try {
      await apiPost(`/api/claims/${claimId}/messages`, { message: String(data.get("message")).trim() });
      await loadActivity();
      onNotify("Your private demo message was sent.");
    } catch (requestError) {
      onNotify(requestError instanceof Error ? requestError.message : "The private message could not be sent.");
    }
  }
  return (
    <section className="dashboard-page container">
      <div className="dashboard-heading"><div><span className="section-kicker">YOUR CAMPUS SPACE <span className="demo-tag">DEMO</span></span><h1>Hi, {user.displayName.replace("Demo ", "")}.</h1><p>Your signed-in role is <strong>{user.role}</strong>{user.department ? ` · ${user.department}` : ""}. Role changes are managed server-side.</p></div><div className="dashboard-heading-actions"><span className="role-pill role-pill-large">{user.role}</span><button className="button button-primary" onClick={() => onReport("Lost")}>New report <ArrowRight size={15} /></button></div></div>
      {loading ? <div className="loading-state" role="status">Loading your personal activity…</div> : error ? <div className="inline-error" role="alert"><AlertTriangle size={17} />{error}</div> : <>
        <div className="dashboard-stats"><div><span>My reports</span><strong>{activity?.reports.length ?? 0}</strong></div><div><span>My claims</span><strong>{activity?.claims.filter((claim) => claim.mine).length ?? 0}</strong></div><div><span>Awaiting review</span><strong>{activity?.reports.filter((report) => report.hidden).length ?? 0}</strong></div></div>
        <section className="dashboard-panel"><div className="panel-heading"><div><span className="section-kicker">PERSONAL ACTIVITY</span><h2>My reports</h2></div><button className="text-button" onClick={() => onReport("Found")}>Report a found item <ArrowRight size={14} /></button></div>
          {activity?.reports.length ? <div className="manage-list">{activity.reports.map((report) => <OwnReportRow key={report.id} report={report} categories={categoryChoices} locations={locationChoices} working={workingId === report.id} onSave={(id, body) => void updateOwnListing(id, body)} onStatus={(id, status) => void updateOwnListing(id, { status })} onDelete={(id) => void deleteOwnListing(id)} />)}</div> : <div className="dashboard-empty"><p>You haven’t posted a report yet.</p><button className="button button-outline" onClick={() => onReport("Lost")}>Report something lost</button></div>}
        </section>
        {hasPermission(user, "submitOnBehalf") && <section className="dashboard-panel role-work-panel"><div className="panel-heading"><div><span className="section-kicker">TEACHER WORKSPACE</span><h2>Class &amp; department reports</h2></div><BookOpenCheck size={20} /></div><p>Use “New report” to submit on behalf of a class or department. Individual review assignments are not configured in this prototype.</p></section>}
        {hasPermission(user, "viewAssignedItems") && <section className="dashboard-panel role-work-panel"><div className="panel-heading"><div><span className="section-kicker">ASSIGNED TO {user.department?.toUpperCase()}</span><h2>Items in your care</h2></div><Archive size={20} /></div>
          {assignedItems.length ? <div className="manage-list">{assignedItems.map((item) => <article className="manage-row staff-row" key={item.id}><span className={`manage-emoji ${item.color}`}>{item.emoji}</span><div className="manage-copy"><strong>{item.name}</strong><span>{item.location} · {formatDate(item.date)}</span><small>Current status: {item.status}</small></div><label className="visually-hidden" htmlFor={`custody-${item.id}`}>Update {item.name} custody status</label><select id={`custody-${item.id}`} disabled={workingId === item.id} value={item.status} onChange={(event) => void updateCustodyStatus(item.id, event.target.value)}>{Array.from(new Set([item.status, "Received", "Stored", "Returned", "Transferred"])).map((status) => <option key={status}>{status}</option>)}</select></article>)}</div> : <p className="dashboard-empty">No items are currently assigned to this office.</p>}
          <p className="demo-form-note">Staff actions are restricted to this demo office’s assigned items and recorded in the temporary audit log.</p>
        </section>}
        <section className="dashboard-panel"><div className="panel-heading"><div><span className="section-kicker">PRIVATE TO YOU AND THE POSTER</span><h2>My claims &amp; responses</h2></div><ShieldCheck size={20} /></div>
          {activity?.claims.length ? <div className="claim-list">{activity.claims.map((claim) => <article className="claim-row" key={claim.id}><div className="claim-content"><strong>{claim.mine ? `Your claim · ${claim.listingName || "item"}` : `Claim on your report · ${claim.listingName || "item"}`}</strong><span>{claim.status} · {new Date(claim.createdAt).toLocaleDateString()}</span><div className="private-messages">{claim.messages.map((message) => <p key={message.id}><b>{message.senderId === claim.claimantId ? "Claimant" : "Poster"}:</b> {message.body}</p>)}</div><form className="reply-form" onSubmit={(event) => void sendClaimMessage(claim.id, event)}><label className="visually-hidden" htmlFor={`reply-${claim.id}`}>Reply privately to this claim</label><input id={`reply-${claim.id}`} name="message" maxLength={1000} minLength={2} placeholder="Reply privately to this claim…" required /><button className="button button-outline" type="submit">Reply</button></form></div><span className="demo-tag">PRIVATE DEMO</span></article>)}</div> : <p className="dashboard-empty">No claims or responses yet.</p>}
        </section>
      </>}
    </section>
  );
}

type AdminOverview = {
  users: DemoUser[];
  listings: Array<Listing & { ownerId: string; hidden: boolean }>;
  claims: Array<{ id: number; listingId: number; listingName?: string; claimantId: string; distinguishingDetail: string; status: string; createdAt: string; messages: Array<{ id: number; senderId: string; body: string; createdAt: string }> }>;
  audit: Array<{ id: number; actorId: string; actorRole: CampusRole; action: string; targetType: string; targetId: string; createdAt: string }>;
  categories: string[];
  locations: string[];
  moderationSettings: { requireApproval: boolean };
};

function AdminListingRow({ item, categories: categoryChoices, locations: locationChoices, working, onSave, onToggle, onRemove }: {
  item: AdminOverview["listings"][number];
  categories: string[];
  locations: string[];
  working: boolean;
  onSave: (id: number, body: { name: string; description: string; category: string; location: string }) => void;
  onToggle: () => void;
  onRemove: () => void;
}) {
  const [editing, setEditing] = useState(false);
  return <>
    <article className="manage-row admin-listing-row">
      <span className={`manage-emoji ${item.color}`}>{item.emoji}</span>
      <div className="manage-copy"><strong>{item.name}</strong><span>{item.type} · {item.location} · owner {item.ownerId}</span><small>{item.hidden ? "Hidden" : item.status}</small></div>
      <div className="admin-listing-actions">
        <button className="button button-outline compact-button" disabled={working} onClick={() => setEditing((current) => !current)}>{editing ? "Cancel" : "Edit"}</button>
        <button className="button button-outline compact-button" disabled={working} onClick={onToggle}>{item.hidden ? "Restore" : "Hide"}</button>
        <button className="icon-action danger-action" aria-label={`Remove ${item.name}`} disabled={working} onClick={onRemove}><Trash2 size={16} /></button>
      </div>
    </article>
    {editing && <form className="admin-listing-editor" onSubmit={(event) => { event.preventDefault(); const data = new FormData(event.currentTarget); onSave(item.id, { name: String(data.get("name")).trim(), description: String(data.get("description")).trim(), category: String(data.get("category")), location: String(data.get("location")) }); setEditing(false); }}>
      <label>Item name<input name="name" maxLength={70} required defaultValue={item.name} /></label>
      <div className="form-row"><label>Category<select name="category" defaultValue={item.category}>{categoryChoices.map((category) => <option key={category}>{category}</option>)}</select></label><label>Approximate location<select name="location" defaultValue={item.location}>{locationChoices.map((location) => <option key={location}>{location}</option>)}</select></label></div>
      <label>Description<textarea name="description" rows={3} minLength={10} maxLength={280} required defaultValue={item.description} /></label>
      <button className="button button-primary compact-button" type="submit" disabled={working}>Save listing edits</button>
    </form>}
  </>;
}

function AdminPage({ onNotify, onRefresh, onSessionRefresh }: {
  onNotify: (message: string) => void;
  onRefresh: () => Promise<void>;
  onSessionRefresh: () => Promise<DemoUser | null>;
}) {
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [categoriesText, setCategoriesText] = useState("");
  const [locationsText, setLocationsText] = useState("");
  const [requireApproval, setRequireApproval] = useState(false);
  const [working, setWorking] = useState("");
  async function loadOverview() {
    try {
      const result = await apiRequest<AdminOverview>("/api/admin/overview");
      setOverview(result);
      setCategoriesText(result.categories.join(", "));
      setLocationsText(result.locations.join(", "));
      setRequireApproval(result.moderationSettings.requireApproval);
      setError("");
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "Could not load admin overview.");
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => { void loadOverview(); }, []);
  async function adminAction(key: string, action: () => Promise<unknown>) {
    setWorking(key);
    try {
      await action();
      await loadOverview();
      await onRefresh();
      onNotify("Admin change saved to demo state and audit log.");
    } catch (requestError) {
      onNotify(requestError instanceof Error ? requestError.message : "Admin action was rejected.");
    } finally {
      setWorking("");
    }
  }
  async function saveConfig(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await adminAction("config", () => apiPost("/api/admin/config", {
      categories: categoriesText.split(",").map((item) => item.trim()).filter(Boolean),
      locations: locationsText.split(",").map((item) => item.trim()).filter(Boolean),
      requireApproval,
    }, "PATCH"));
  }
  if (loading) return <section className="container dashboard-page"><div className="loading-state" role="status">Loading the admin workspace…</div></section>;
  if (error || !overview) return <section className="container dashboard-page"><div className="inline-error" role="alert"><AlertTriangle size={17} />{error || "Admin workspace unavailable."}</div></section>;
  return (
    <section className="admin-page container">
      <div className="dashboard-heading"><div><span className="section-kicker">RESTRICTED WORKSPACE <span className="demo-tag">ADMIN DEMO</span></span><h1>Administration.</h1><p>User, listing, claim, and settings actions are authorized by server-side role checks.</p></div><span className="role-pill role-pill-large">Admin</span></div>
      <div className="dashboard-stats"><div><span>Demo users</span><strong>{overview.users.length}</strong></div><div><span>Listings</span><strong>{overview.listings.length}</strong></div><div><span>Claims</span><strong>{overview.claims.length}</strong></div><div><span>Audit entries</span><strong>{overview.audit.length}</strong></div></div>
      <section className="dashboard-panel"><div className="panel-heading"><div><span className="section-kicker">ROLE PROVISIONING · DEMO ONLY</span><h2>Manage demo accounts</h2></div><Users size={20} /></div><p className="panel-explainer">Production roles must come from a trusted identity provider or server-managed admin process—not from account self-selection.</p>
        <div className="manage-list">{overview.users.map((account) => <article className="manage-row admin-user-row" key={account.id}><span className="manage-emoji mint"><UserRound size={19} /></span><div className="manage-copy"><strong>{account.displayName}</strong><span>{account.id}{account.department ? ` · ${account.department}` : ""}</span></div><label className="visually-hidden" htmlFor={`role-${account.id}`}>Set role for {account.displayName}</label><select id={`role-${account.id}`} value={account.role} disabled={working === account.id} onChange={(event) => void adminAction(account.id, () => apiPost(`/api/admin/users/${account.id}`, { role: event.target.value }, "PATCH")).then(() => onSessionRefresh()).catch((error: unknown) => onNotify(error instanceof Error ? error.message : "The session role could not be refreshed."))}>{(["Student", "Teacher", "Staff", "Admin"] as CampusRole[]).map((role) => <option key={role}>{role}</option>)}</select></article>)}</div>
      </section>
      <section className="dashboard-panel"><div className="panel-heading"><div><span className="section-kicker">COMMUNITY BOARD</span><h2>Review listings</h2></div><EyeOff size={20} /></div>
        <div className="manage-list">{overview.listings.map((item) => <AdminListingRow key={item.id} item={item} categories={overview.categories} locations={overview.locations} working={working === `listing-${item.id}` || working === `delete-${item.id}`} onSave={(id, body) => void adminAction(`listing-${id}`, () => apiPost(`/api/admin/listings/${id}`, body, "PATCH"))} onToggle={() => void adminAction(`listing-${item.id}`, () => apiPost(`/api/admin/listings/${item.id}`, { action: item.hidden ? "restore" : "hide" }, "PATCH"))} onRemove={() => void adminAction(`delete-${item.id}`, () => apiPost(`/api/listings/${item.id}`, undefined, "DELETE"))} />)}</div>
      </section>
      <section className="dashboard-panel"><div className="panel-heading"><div><span className="section-kicker">CLAIM REVIEW</span><h2>Ownership claims</h2></div><ShieldCheck size={20} /></div>
        {overview.claims.length ? <div className="claim-list">{overview.claims.map((claim) => <article className="claim-row admin-claim-row" key={claim.id}><div><strong>{claim.listingName || "Listing"} · {claim.status}</strong><span>Claimant demo account: {claim.claimantId}</span><p>{claim.distinguishingDetail}</p><div className="private-messages">{claim.messages.map((message) => <p key={message.id}><b>{message.senderId === claim.claimantId ? "Claimant" : "Poster"}:</b> {message.body}</p>)}</div></div><label className="visually-hidden" htmlFor={`claim-${claim.id}`}>Set claim status</label><select id={`claim-${claim.id}`} value={claim.status} disabled={working === `claim-${claim.id}`} onChange={(event) => void adminAction(`claim-${claim.id}`, () => apiPost(`/api/admin/claims/${claim.id}`, { status: event.target.value }, "PATCH"))}>{["Open", "Accepted", "Declined"].map((status) => <option key={status}>{status}</option>)}</select></article>)}</div> : <p className="dashboard-empty">There are no demo claims to review.</p>}
      </section>
      <section className="dashboard-panel"><div className="panel-heading"><div><span className="section-kicker">PORTAL CONTROLS</span><h2>Categories, locations &amp; moderation</h2></div><Filter size={20} /></div>
        <form className="admin-config-form" onSubmit={(event) => void saveConfig(event)}><label>Categories <span>Separate with commas</span><textarea rows={2} value={categoriesText} onChange={(event) => setCategoriesText(event.target.value)} required /></label><label>Campus locations <span>Separate with commas</span><textarea rows={2} value={locationsText} onChange={(event) => setLocationsText(event.target.value)} required /></label><label className="checkbox-setting"><input type="checkbox" checked={requireApproval} onChange={(event) => setRequireApproval(event.target.checked)} /><span>Require admin review before new reports appear publicly</span></label><p className="demo-form-note">Settings apply to this temporary demo server process only.</p><button className="button button-primary" type="submit" disabled={working === "config"}>{working === "config" ? "Saving…" : "Save portal settings"} <ArrowRight size={15} /></button></form>
      </section>
      <section className="dashboard-panel"><div className="panel-heading"><div><span className="section-kicker">ACCOUNTABILITY</span><h2>Recent audit log</h2></div><Eye size={20} /></div>
        {overview.audit.length ? <div className="audit-list">{overview.audit.map((entry) => <div className="audit-row" key={entry.id}><span className="audit-mark"><Check size={14} /></span><div><strong>{entry.action.replace(/_/g, " ")}</strong><span>{entry.actorRole} · {entry.actorId} · {entry.targetType} {entry.targetId}</span></div><time>{new Date(entry.createdAt).toLocaleString()}</time></div>)}</div> : <p className="dashboard-empty">Admin and custody actions will appear here. Passwords and claim details are never written to the audit log.</p>}
      </section>
      <p className="demo-form-note admin-footnote"><AlertTriangle size={14} /> Demo authorization is not production identity verification. Review the deployment and RBAC notes before launch.</p>
    </section>
  );
}

function Footer({ onAbout, onHome }: { onAbout: () => void; onHome: () => void }) {
  return (
    <footer className="site-footer">
      <div className="container footer-main"><div className="footer-brand"><button className="wordmark footer-wordmark" onClick={onHome}><span className="brand-symbol"><Search size={18} /></span><span className="brand-name">Sandip University <span>| Lost &amp; Found</span></span></button><p>A little campus kindness goes a long way.</p></div><div className="footer-links"><span className="section-kicker">HERE TO HELP</span><button onClick={onAbout}>How it works &amp; safety <ArrowRight size={14} /></button><span className="footer-disclaimer">Demo only · Temporary server data</span></div><div className="built-by"><span className="section-kicker">BUILT BY</span><strong>Vedant Kalantre</strong><span>BSc Computer Science — Artificial Intelligence &amp; Machine Learning (AIML) and Virtual Reality (VR)</span><span>Second Year, Division A</span></div></div>
      <div className="container footer-bottom"><span>Sandip University | Lost &amp; Found</span><span>Community-submitted posts are not officially verified.</span></div>
    </footer>
  );
}

export default App;
