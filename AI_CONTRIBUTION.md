# AI Contribution Statement

## 1. Tools Used

ChatGPT

## 2. Prompts and Assistance

We asked ChatGPT to organize our workthrough for the stock lookup app with React, Express, and DynamoDB Local. We used it to compare finance data sources and connect the JavaScript yahoo-finance2 package to Express. It also provided code examples for displaying related news and saving and removing favorites.

I shared my code and terminal output when I ran into errors. ChatGPT helped me troubleshoot DynamoDB startup and configure Docker Compose. My partner contributed the login and per-user favorites changes. After those changes were merged, I used ChatGPT to plan a two-account test.

## 3. What It Got Wrong

The initial Docker setup did not handle ownership of the database volume, so DynamoDB could not open its SQLite file on my machine. The first startup configuration also let Express connect before DynamoDB was ready. Both problems showed up in the logs. I used those logs to work through the fixes with ChatGPT and tested the corrected Compose startup.

## 4. Reflection

This project helped me understand how a request moves from React through Vite to Express, and when Express calls Yahoo Finance or DynamoDB. I learned how to tell a data value supplied by Yahoo Finance, like trailing P/E, from one the application calculates, like net income growth or PEG.

Testing with two accounts helped me check that saving or removing a ticker for one user did not affect the other user. I also learned why a container being up does not mean the service inside it is ready. Since I used some AI-generated code examples in parts of the project, I reviewed the request flow and database keys so I could explain the choices.
