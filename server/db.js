
const {
  DynamoDBClient,
  CreateTableCommand,
  DescribeTableCommand,
  UpdateTableCommand,
  waitUntilTableExists,
} = require("@aws-sdk/client-dynamodb");

const {
  DynamoDBDocumentClient,
  PutCommand,
  ScanCommand,
  QueryCommand,
  DeleteCommand,
} = require("@aws-sdk/lib-dynamodb");

const favoritesTable = "StockFavorites";
const usersTable = "StockUsers";
const userFavoritesTable = "UserStockFavorites";

const userIndustryIndex = {
  IndexName: "user-industry-index",
  KeySchema: [
    { AttributeName: "userId", KeyType: "HASH" },
    { AttributeName: "industry", KeyType: "RANGE" },
  ],
  Projection: { ProjectionType: "ALL" },
};

const client = new DynamoDBClient({
  endpoint:
    process.env.DYNAMODB_ENDPOINT ||
    "http://127.0.0.1:8002",
  region: "us-east-1",
  credentials: {
    accessKeyId: "local",
    secretAccessKey: "local",
  },
});

const db = DynamoDBDocumentClient.from(client);

// Create a table if it doesn't already exist
async function createTableIfMissing(params) {
  console.log(`[DB] Starting table setup: ${params.TableName}`);

  try {
    await client.send(new CreateTableCommand(params));
    console.log(`[DB] CreateTable completed: ${params.TableName}`);
  } catch (error) {
    if (error.name !== "ResourceInUseException") {
      console.error(
        `[DB] CreateTable failed: ${params.TableName}`,
        error
      );
      throw error;
    }

    console.log(`[DB] Table already exists: ${params.TableName}`);
  }

  console.log(`[DB] Waiting for table: ${params.TableName}`);

  await waitUntilTableExists(
    { client, maxWaitTime: 30 },
    { TableName: params.TableName }
  );

  console.log(`[DB] Table is ready: ${params.TableName}`);
}

// Existing shared favorites table
async function ensureFavoritesTable() {
  await createTableIfMissing({
    TableName: favoritesTable,
    AttributeDefinitions: [
      {
        AttributeName: "ticker",
        AttributeType: "S",
      },
    ],
    KeySchema: [
      {
        AttributeName: "ticker",
        KeyType: "HASH",
      },
    ],
    BillingMode: "PAY_PER_REQUEST",
  });
}

// User accounts and individual user favorites
async function ensureAuthTables() {
  // User accounts
  await createTableIfMissing({
    TableName: usersTable,
    AttributeDefinitions: [
      {
        AttributeName: "userId",
        AttributeType: "S",
      },
      {
        AttributeName: "email",
        AttributeType: "S",
      },
    ],
    KeySchema: [
      {
        AttributeName: "userId",
        KeyType: "HASH",
      },
    ],
    GlobalSecondaryIndexes: [
      {
        IndexName: "email-index",
        KeySchema: [
          {
            AttributeName: "email",
            KeyType: "HASH",
          },
        ],
        Projection: {
          ProjectionType: "ALL",
        },
      },
    ],
    BillingMode: "PAY_PER_REQUEST",
  });

  // Favorites are stored separately for each user
  await createTableIfMissing({
    TableName: userFavoritesTable,
    AttributeDefinitions: [
      {
        AttributeName: "userId",
        AttributeType: "S",
      },
      {
        AttributeName: "ticker",
        AttributeType: "S",
      },
      { AttributeName: "industry", AttributeType: "S" },
    ],
    KeySchema: [
      {
        AttributeName: "userId",
        KeyType: "HASH",
      },
      {
        AttributeName: "ticker",
        KeyType: "RANGE",
      },
    ],
    GlobalSecondaryIndexes: [userIndustryIndex],
    BillingMode: "PAY_PER_REQUEST",
  });

  await ensureUserIndustryIndex();
}

async function ensureUserIndustryIndex() {
  const tableParams = { TableName: userFavoritesTable };
  const deadline = Date.now() + 30_000;
  let creationRequested = false;

  while (Date.now() < deadline) {
    const { Table } = await client.send(new DescribeTableCommand(tableParams));
    const index = Table.GlobalSecondaryIndexes?.find(
      (entry) => entry.IndexName === userIndustryIndex.IndexName
    );

    if (index?.IndexStatus === "ACTIVE") return;

    if (!index && !creationRequested && Table.TableStatus === "ACTIVE") {
      try {
        await client.send(new UpdateTableCommand({
          ...tableParams,
          AttributeDefinitions: [
            { AttributeName: "userId", AttributeType: "S" },
            { AttributeName: "industry", AttributeType: "S" },
          ],
          GlobalSecondaryIndexUpdates: [{ Create: userIndustryIndex }],
        }));
        creationRequested = true;
      } catch (error) {
        if (error.name !== "ResourceInUseException") throw error;
      }
    }

    await new Promise((resolve) => setTimeout(resolve, 1_000));
  }

  throw new Error(`DynamoDB index ${userIndustryIndex.IndexName} did not become active.`);
}

// Create a user account
async function createUser(user) {
  await db.send(
    new PutCommand({
      TableName: usersTable,
      Item: user,
      ConditionExpression: "attribute_not_exists(userId)",
    })
  );
}

// Find a user by email
async function findUserByEmail(email) {
  const result = await db.send(
    new QueryCommand({
      TableName: usersTable,
      IndexName: "email-index",
      KeyConditionExpression: "email = :email",
      ExpressionAttributeValues: {
        ":email": email,
      },
    })
  );

  return result.Items?.[0] ?? null;
}

// Save a favorite for a specific user
async function saveUserFavorite(userId, stock) {
  await db.send(
    new PutCommand({
      TableName: userFavoritesTable,
      Item: {
        userId,
        ...stock,
      },
    })
  );
}

// Get favorites for one user, with an optional industry lookup.
async function listUserFavorites(userId, industry) {
  const params = {
    TableName: userFavoritesTable,
    KeyConditionExpression: "userId = :userId",
    ExpressionAttributeValues: { ":userId": userId },
  };

  if (industry !== undefined) {
    params.IndexName = userIndustryIndex.IndexName;
    params.KeyConditionExpression += " AND #industry = :industry";
    params.ExpressionAttributeNames = { "#industry": "industry" };
    params.ExpressionAttributeValues[":industry"] = industry;
  } else {
    params.ConsistentRead = true;
  }

  const favorites = [];
  let nextKey;

  do {
    const page = await db.send(new QueryCommand({
      ...params,
      ExclusiveStartKey: nextKey,
    }));

    favorites.push(...(page.Items ?? []));
    nextKey = page.LastEvaluatedKey;
  } while (nextKey);

  return favorites;
}

// Delete a favorite belonging to a specific user
async function deleteUserFavorite(userId, ticker) {
  await db.send(
    new DeleteCommand({
      TableName: userFavoritesTable,
      Key: {
        userId,
        ticker,
      },
    })
  );
}

// Legacy shared-favorites functions
async function saveFavorite(stock) {
  await db.send(
    new PutCommand({
      TableName: favoritesTable,
      Item: stock,
    })
  );
}

async function listFavorites() {
  const favorites = [];
  let nextKey;

  do {
    const page = await db.send(
      new ScanCommand({
        TableName: favoritesTable,
        ConsistentRead: true,
        ExclusiveStartKey: nextKey,
      })
    );

    favorites.push(...(page.Items ?? []));
    nextKey = page.LastEvaluatedKey;
  } while (nextKey);

  return favorites;
}

async function deleteFavorite(ticker) {
  await db.send(
    new DeleteCommand({
      TableName: favoritesTable,
      Key: {
        ticker,
      },
    })
  );
}

module.exports = {
  ensureFavoritesTable,
  ensureAuthTables,
  createUser,
  findUserByEmail,
  saveUserFavorite,
  listUserFavorites,
  deleteUserFavorite,
  saveFavorite,
  listFavorites,
  deleteFavorite,
};
