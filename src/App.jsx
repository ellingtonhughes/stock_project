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
  const [isLoadingFavorites, setIsLoadingFavorites] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [selectedIndustry, setSelectedIndustry] = useState("");

  useEffect(() => {
    async function loadFavorites() {
      try {
        const response = await fetch("/api/favorites");
        if (!response.ok) {
          throw new Error(`Favorites request failed: ${response.status}`);
        }
  
        setFavorites(await response.json());
      } catch (error) {
        console.error("Couldn't load favorites:", error);
      } finally {
        setIsLoadingFavorites(false);
      }
    }
  
    loadFavorites();
    //don't rerun everytime state changes and load upon mounting
  }, []);


  async function handleSearch(event) {
    //prevent the page from reloading
    event.preventDefault();

    const symbol = ticker.trim();
    if (!symbol || isSearching) return;

    setIsSearching(true);
    setStock(null);

    try {
      const response = await fetch(`/api/stocks/${encodeURIComponent(symbol)}`);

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
    setIsSaving(true);
  
    try {
      const response = await fetch("/api/favorites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ticker: stockToSave.ticker }),
      });
  
      if (!response.ok) {
        throw new Error(`Favorite save failed: ${response.status}`);
      }
  
      const savedStock = await response.json();
      setFavorites((currentFavorites) => [
        ...currentFavorites.filter((favorite) => favorite.ticker !== savedStock.ticker),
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
        { method: "DELETE" }
      );
  
      if (!response.ok) {
        throw new Error(`Favorite removal failed: ${response.status}`);
      }
  
      setFavorites((currentFavorites) =>
        currentFavorites.filter((favorite) => favorite.ticker !== tickerToRemove)
      );
    } catch (error) {
      console.error("Couldn't remove favorite:", error);
      window.alert("Couldn't remove this stock. Please try again.");
    } finally {
      setIsSaving(false);
    }
  }

  const isFavorite = stock && favorites.some(
    (favorite) => favorite.ticker === stock.ticker
  );

  const industries = [...new Set(favorites.map((favorite) => favorite.industry))].sort();

  const visibleFavorites = selectedIndustry
    ? favorites.filter((favorite) => favorite.industry === selectedIndustry)
    : favorites;

  return (
    <main>
      <h1>Stock Lookup</h1>

      <form onSubmit={handleSearch}>
        <label htmlFor="ticker">Ticker symbol</label>{" "}
        <input
          id="ticker"
          value={ticker}
          onChange={(event) => setTicker(event.target.value)}
          placeholder="Enter a ticker"
        />{" "}
        <button type="submit" disabled={!ticker.trim() || isSearching}>
          {isSearching ? "Searching…" : "Search"}
        </button>
      </form>

      {stock && (
        <section>
          <h2>{stock.companyName} ({stock.ticker})</h2>
          <p>Industry: {stock.industry}</p>
          <p>Year-over-year net income growth: {stock.growthRate}%</p>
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

        <aside>
            <h2>Favorites</h2>
            <label htmlFor="industry">Industry</label>{" "}
            <select
              id="industry"
              value={selectedIndustry}
              onChange={(event) => setSelectedIndustry(event.target.value)}
            >
              <option value="">All Industries</option>
              {industries.map((industry) => (
                <option key={industry} value={industry}>
                  {industry}
                </option>
              ))}
            </select>
            {favorites.length === 0 && <p>No favorites yet.</p>}

            <ul>
                {visibleFavorites.map((favorite) => (
                <li key={favorite.ticker}>
                    <strong>{favorite.ticker} — {favorite.companyName}</strong>
                    <div>{favorite.industry}</div>
                    <div>
                        Growth: {favorite.growthRate}% · P/E: {favorite.peRatio} · PEG: {favorite.pegRatio}
                    </div>
                </li>
                ))}
            </ul>
        </aside> 
    </main>
  );
}