# Stock Lookup

An application for looking up U.S. stocks by ticker, comparing valuation metrics, and saving favorites by industry.

## Project Guidelines

- Look up a stock- Enter a ticker to see the company name, industry, year-over-year net income growth, trailing P/E, PEG, and related news. An unknown ticker shows a popup.
- Manage personal favorites- Register or sign in to save and remove stocks. Favorites persist after a refresh and belong to the signed-in account.
- Filter favorites by industry- Select an industry to query DynamoDB for matching favorites, or choose All Industries to see the full list.

## Team Responsibilities

- Ellington Hughes led application implementation and stock lookup and wrote the application code with help from Shanterrian Walker.
- Shanterrian Walker contributed the login and per-user favorites changes and took responsibility for testing favorites, persistence, and industry filtering, including setup from a fresh clone.

## Screenshot


![Stock Lookup search result and Favorites sidebar](docs/screenshot.png)


## Demo

The [testing walkthrough](#testing) covers stock search, related news, account-specific favorites, and filtering by industry.


![Stock Lookup demo showing search, favorites, and industry filtering](docs/demo.gif)


## Paper Prototype

[View the paper prototype (PDF)](docs/paper-prototype.pdf). It shows the search form, stock results, invalid-ticker popup, and Favorites sidebar with the industry filter.

## Getting Started

Start Docker Desktop with Docker Compose available. Clone the repo, enter the project folder, and start the stack:

```bash
git clone https://github.com/ellingtonhughes/stock_project.git
cd stock_project
docker compose up --build
```

Open [Stock Lookup](http://localhost:3000). Create an account to start saving favorites. Open [DynamoDB Admin](http://localhost:8001) to inspect the local tables if you kept the default Admin port mapping. An internet connection is required for Yahoo Finance lookups.

Vite proxies `/api` requests to Express at `http://api:3001` inside Compose. Express and DynamoDB Admin connect to `http://dynamodb:8000`. Compose prepares the database volume permissions and waits for DynamoDB's health check before starting the API. The frontend starts after the API passes its health check.

## Project Structure

| File | Purpose |
| --- | --- |
| `src/App.jsx` | Stock search, related news, authentication, and the Favorites sidebar |
| `vite.config.js` | Proxy for frontend API requests |
| `server/server.js` | Express routes, login sessions, Yahoo Finance integration, and metric calculations |
| `server/db.js` | DynamoDB table and index setup, user lookups, and favorites reads and writes |
| `compose.yaml` | Frontend, API, DynamoDB Local, volume initialization, and DynamoDB Admin |

## API Endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/health` | Check that Express is running |
| POST | `/api/auth/register` | Create an account and start a session |
| POST | `/api/auth/login` | Sign in |
| GET | `/api/auth/me` | Check the current session |
| POST | `/api/auth/logout` | End the current session |
| GET | `/api/stocks/:ticker` | Look up company information and metrics |
| GET | `/api/stocks/:ticker/news` | Get related headlines for a ticker |
| GET | `/api/favorites` | Load the signed-in user's favorites, optionally with `?industry=Technology` |
| POST | `/api/favorites` | Save a stock with a JSON body such as `{"ticker":"AAPL"}` |
| DELETE | `/api/favorites/:ticker` | Remove a stock from the signed-in user's favorites |

## Stock Data and Favorites

The Express backend uses the JavaScript package `yahoo-finance2` to retrieve company information, trailing P/E, annual financial reports, and headlines. It calculates net income growth from the latest two annual reports as `(current - previous) / previous × 100`. PEG is trailing P/E divided by the growth percentage number. For a growth rate of 20%, the divisor is 20.

`StockUsers` stores account records. `UserStockFavorites` stores favorites using `userId` as the partition key and `ticker` as the sort key. For All Industries, the API queries that table by the user ID from the session. For a single industry, it queries the `user-industry-index` global secondary index, which uses `userId` as the partition key and `industry` as the sort key. React uses the full list for the dropdown choices and displays the matching records returned by DynamoDB.

## Testing

1. Register or sign in. Search for `AAPL` and check the company, industry, metrics, and related news. Enter an invalid ticker and check for the error popup.
2. Save `AAPL` and a stock in another industry, such as `JPM`. Refresh and confirm both are still in Favorites.
3. Select each industry, then select All Industries. Check the browser's Network tab for `GET /api/favorites?industry=...` when an industry is selected.
4. Sign in with a second account in a private window. Confirm that the first account's favorites are absent. Save and remove the same ticker in the second account, then refresh the first window and confirm its copy is still saved.
5. In DynamoDB Admin, check that `UserStockFavorites` lists `user-industry-index`.

## Troubleshooting

Check the service status and logs from the project root:

```bash
docker compose ps
docker compose logs --tail=60 dynamodb-init dynamodb api
```

The `dynamodb-init` service exits with code 0 after setting the volume permissions. If the API stalls, check that the DynamoDB health check passes and that the API reaches its listening message. If the Admin page is unavailable, run `docker compose port dynamodb-admin 8001` to see its host port.

## Stopping the Project

Press **Ctrl+C** in the Compose terminal, then run `docker compose down` from the project root. The named volume retains accounts and saved favorites.

## Technologies Used

React, Vite, Node.js, Express, `yahoo-finance2`, AWS SDK for JavaScript v3, DynamoDB Local, DynamoDB Admin, Docker Compose, and GitHub.

## AI Contribution

See [AI_CONTRIBUTION.md](AI_CONTRIBUTION.md) for how AI was used, what needed correction, and what we learned.
