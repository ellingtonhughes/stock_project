import { useEffect, useState } from "react";

function StockNews({ ticker }) {
  const [articles, setArticles] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    async function loadNews() {
      try {
        const response = await fetch(
          `/api/stocks/${encodeURIComponent(ticker)}/news`,
          { signal: controller.signal }
        );

        if (!response.ok) {
          throw new Error(`News request failed: ${response.status}`);
        }

        const results = await response.json();
        if (!controller.signal.aborted) setArticles(results);
      } catch {
        if (!controller.signal.aborted) setLoadFailed(true);
      }
    }

    loadNews();
    return () => controller.abort();
  }, [ticker]);

  return (
    <section>
      <h3>Related News</h3>

      {loadFailed && <p>Couldn't load related news right now.</p>}
      {!loadFailed && articles === null && <p>Loading headlines…</p>}
      {articles?.length === 0 && <p>No related headlines found.</p>}

      {articles?.length > 0 && (
        <ul>
          {articles.map((article) => (
            <li key={article.id}>
              <a href={article.link} target="_blank" rel="noopener noreferrer">
                {article.title}
              </a>{" "}
              <span>({article.publisher})</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function App() {
  const [ticker, setTicker] = useState("");
  const [stock, setStock] = useState(null);
  const [isSearching, setIsSearching] = useState(false);

  const [favorites, setFavorites] = useState([]);
  const [isLoadingFavorites, setIsLoadingFavorites] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [selectedIndustry, setSelectedIndustry] = useState("");
  const [industryResult, setIndustryResult] = useState(null);

  // Authentication state
  const [user, setUser] = useState(null);
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  const [authMode, setAuthMode] = useState("login");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authMessage, setAuthMessage] = useState("");
  const [isAuthSubmitting, setIsAuthSubmitting] = useState(false);

  // Check whether the browser already has a login session
  useEffect(() => {
    async function checkSession() {
      try {
        const response = await fetch("/api/auth/me", {
          credentials: "include",
        });

        if (response.ok) {
          const data = await response.json();
          setUser(data.user);
        }
      } catch (error) {
        console.error("Couldn't check login session:", error);
      } finally {
        setIsCheckingSession(false);
      }
    }

    checkSession();
  }, []);

  // Load the complete list for the dropdown and the favorite button.
  useEffect(() => {
    if (isCheckingSession || !user) return;

    const controller = new AbortController();

    async function loadFavorites() {
      setIsLoadingFavorites(true);

      try {
        const response = await fetch("/api/favorites", {
          credentials: "include",
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error(`Favorites request failed: ${response.status}`);
        }

        const items = await response.json();
        if (!controller.signal.aborted) setFavorites(items);
      } catch (error) {
        if (!controller.signal.aborted) console.error("Couldn't load favorites:", error);
      } finally {
        if (!controller.signal.aborted) setIsLoadingFavorites(false);
      }
    }

    loadFavorites();
    return () => controller.abort();
  }, [user, isCheckingSession]);

  async function handleAuthSubmit(event) {
    event.preventDefault();

    if (isAuthSubmitting) return;

    setIsAuthSubmitting(true);
    setAuthMessage("");

    const endpoint =
      authMode === "register"
        ? "/api/auth/register"
        : "/api/auth/login";

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: authEmail,
          password: authPassword,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setAuthMessage(data.message || "Authentication failed.");
        return;
      }

      setUser(data.user);
      setAuthPassword("");
      setAuthMessage("");
    } catch (error) {
      console.error("Authentication error:", error);
      setAuthMessage("Couldn't connect to the server. Please try again.");
    } finally {
      setIsAuthSubmitting(false);
    }
  }

  async function handleLogout() {
    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "include",
      });

      if (!response.ok) {
        throw new Error("Logout failed");
      }

      setUser(null);
      setFavorites([]);
      setStock(null);
      setSelectedIndustry("");
      setIndustryResult(null);
      setIsLoadingFavorites(false);
      setAuthMessage("");
    } catch (error) {
      console.error("Couldn't log out:", error);
      window.alert("Couldn't log out. Please try again.");
    }
  }

  async function handleSearch(event) {
    //prevent the page from reloading
    event.preventDefault();

    const symbol = ticker.trim().toUpperCase();

    if (!symbol || isSearching) return;

    setIsSearching(true);
    setStock(null);

    try {
      const response = await fetch(
        `/api/stocks/${encodeURIComponent(symbol)}`
      );

      if (response.status === 404) {
        const { message } = await response.json();
        window.alert(`${message} Check the symbol and try again.`);
        return;
      }

      if (!response.ok) {
        throw new Error("Stock lookup failed");
      }

      setStock(await response.json());
    } catch {
      window.alert("Couldn't look up the stock. Please try again.");
    } finally {
      setIsSearching(false);
    }
  }

  async function addFavorite(stockToSave) {
    if (!user) {
      setAuthMessage("Please log in to save favorites.");
      return;
    }

    setIsSaving(true);

    try {
      const response = await fetch("/api/favorites", {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ticker: stockToSave.ticker,
        }),
      });

      if (response.status === 401) {
        setUser(null);
        setFavorites([]);
        setSelectedIndustry("");
        setIndustryResult(null);
        setIsLoadingFavorites(false);
        setAuthMessage("Your session expired. Please log in again.");
        return;
      }

      if (!response.ok) {
        throw new Error(`Favorite save failed: ${response.status}`);
      }

      const savedStock = await response.json();

      setFavorites((currentFavorites) => [
        ...currentFavorites.filter(
          (favorite) => favorite.ticker !== savedStock.ticker
        ),
        savedStock,
      ]);
    } catch (error) {
      console.error("Couldn't save favorite:", error);
      window.alert("Couldn't save this stock. Please try again.");
    } finally {
      setIsSaving(false);
    }
  }

  
  async function removeFavorite(tickerToRemove) {
    setIsSaving(true);
  
    try {
      const response = await fetch(
   `/api/favorites/${encodeURIComponent(tickerToRemove)}`,
  {
    method: "DELETE",
    credentials: "include",
  }
);
  
      if (!response.ok) {
        throw new Error(`Favorite removal failed: ${response.status}`);
      }
  
      setFavorites((currentFavorites) =>
        currentFavorites.filter((favorite) => favorite.ticker !== tickerToRemove)
      );

      setSelectedIndustry((industry) =>
        favorites.some((favorite) =>
          favorite.ticker !== tickerToRemove && favorite.industry === industry
        ) ? industry : ""
      );
    } catch (error) {
      console.error("Couldn't remove favorite:", error);
      window.alert("Couldn't remove this stock. Please try again.");
    } finally {
      setIsSaving(false);
    }
  }

  const isFavorite =
    stock &&
    favorites.some((favorite) => favorite.ticker === stock.ticker);

  const industries = [
    ...new Set(favorites.map((favorite) => favorite.industry)),
  ].sort();

  const activeIndustry = industries.includes(selectedIndustry) ? selectedIndustry : "";

  // Query DynamoDB again after the selection or the saved list changes.
  useEffect(() => {
    if (!user || !activeIndustry) return;

    const controller = new AbortController();

    async function loadIndustryFavorites() {
      try {
        const query = new URLSearchParams({ industry: activeIndustry });
        const response = await fetch(`/api/favorites?${query}`, {
          credentials: "include",
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error(`Industry request failed: ${response.status}`);
        }

        const items = await response.json();
        if (!controller.signal.aborted) {
          setIndustryResult({ user, industry: activeIndustry, favorites, items });
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          console.error("Couldn't filter favorites:", error);
          setIndustryResult({ user, industry: activeIndustry, favorites, failed: true });
        }
      }
    }

    loadIndustryFavorites();
    return () => controller.abort();
  }, [user, activeIndustry, favorites]);

  const currentIndustryResult =
    industryResult?.user === user &&
    industryResult?.industry === activeIndustry &&
    industryResult?.favorites === favorites
      ? industryResult
      : null;
  const visibleFavorites = activeIndustry ? currentIndustryResult?.items ?? [] : favorites;

  return (
    <main>
      <h1>Stock Lookup</h1>

      {/* Login and registration */}
      <section>
        {isCheckingSession ? (
          <p>Checking login session...</p>
        ) : user ? (
          <>
            <p>
              Logged in as <strong>{user.email}</strong>
            </p>

            <button type="button" onClick={handleLogout} disabled={isSaving}>
              Log Out
            </button>
          </>
        ) : (
          <>
            <h2>
              {authMode === "login" ? "Log In" : "Create Account"}
            </h2>

            <form onSubmit={handleAuthSubmit}>
              <div>
                <label htmlFor="auth-email">Email</label>{" "}
                <input
                  id="auth-email"
                  type="email"
                  value={authEmail}
                  onChange={(event) =>
                    setAuthEmail(event.target.value)
                  }
                  required
                  autoComplete="email"
                />
              </div>

              <div>
                <label htmlFor="auth-password">Password</label>{" "}
                <input
                  id="auth-password"
                  type="password"
                  value={authPassword}
                  onChange={(event) =>
                    setAuthPassword(event.target.value)
                  }
                  required
                  minLength={authMode === "register" ? 8 : undefined}
                  autoComplete={
                    authMode === "register"
                      ? "new-password"
                      : "current-password"
                  }
                />
              </div>

              <button
                type="submit"
                disabled={isAuthSubmitting}
              >
                {isAuthSubmitting
                  ? "Please wait..."
                  : authMode === "login"
                    ? "Log In"
                    : "Register"}
              </button>
            </form>

            <p>
              {authMode === "login"
                ? "Don't have an account?"
                : "Already have an account?"}{" "}
              <button
                type="button"
                onClick={() => {
                  setAuthMode(
                    authMode === "login" ? "register" : "login"
                  );
                  setAuthMessage("");
                }}
              >
                {authMode === "login"
                  ? "Register"
                  : "Log In"}
              </button>
            </p>

            {authMessage && <p>{authMessage}</p>}
          </>
        )}
      </section>

      {/* Stock search */}
      <form onSubmit={handleSearch}>
        <label htmlFor="ticker">Ticker symbol</label>{" "}
        <input
          id="ticker"
          value={ticker}
          onChange={(event) => setTicker(event.target.value)}
          placeholder="Enter a ticker"
        />{" "}
        <button
          type="submit"
          disabled={!ticker.trim() || isSearching}
        >
          {isSearching ? "Searching..." : "Search"}
        </button>
      </form>

      {stock && (
        <section>
          <h2>
            {stock.companyName} ({stock.ticker})
          </h2>

          <p>Industry: {stock.industry}</p>
          <p>
            Year-over-year net income growth: {stock.growthRate}%
          </p>
          <p>P/E ratio: {stock.peRatio}</p>
          <p>PEG ratio: {stock.pegRatio}</p>

          <button
            type="button"
            onClick={() => {
              if (isFavorite) {
                removeFavorite(stock.ticker);
              } else {
                addFavorite(stock);
              }
            }}
            disabled={isLoadingFavorites || isSaving}
          >
            {isFavorite ? "Remove from Favorites" : "Add to Favorites"}
          </button>
          <StockNews key={stock.ticker} ticker={stock.ticker} />
        </section>
      )}

      {/* Favorites */}
      <aside>
        <h2>Favorites</h2>

        {!user ? (
          <p>Log in to view and save your favorites.</p>
        ) : isLoadingFavorites ? (
          <p>Loading favorites...</p>
        ) : (
          <>
            <label htmlFor="industry">Industry</label>{" "}
            <select
              id="industry"
              value={activeIndustry}
              onChange={(event) => {
                setIndustryResult(null);
                setSelectedIndustry(event.target.value);
              }}
            >
              <option value="">All Industries</option>

              {industries.map((industry) => (
                <option key={industry} value={industry}>
                  {industry}
                </option>
              ))}
            </select>

            {activeIndustry && !currentIndustryResult && (
              <p>Loading industry favorites...</p>
            )}
            {activeIndustry && currentIndustryResult?.failed && (
              <p>Couldn't load favorites for this industry.</p>
            )}
            {activeIndustry && currentIndustryResult?.items?.length === 0 && (
              <p>No favorites in this industry.</p>
            )}
            {!activeIndustry && favorites.length === 0 && (
              <p>No favorites yet.</p>
            )}

            <ul>
              {visibleFavorites.map((favorite) => (
                <li key={favorite.ticker}>
                  <strong>
                    {favorite.ticker} — {favorite.companyName}
                  </strong>

                  <div>{favorite.industry}</div>

                  <div>
                    Growth: {favorite.growthRate}% · P/E:{" "}
                    {favorite.peRatio} · PEG: {favorite.pegRatio}
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </aside>
    </main>
  );
}
