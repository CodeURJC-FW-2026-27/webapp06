// Connects to MongoDB and returns the database instance.
const { MongoClient } = require('mongodb');

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017';
const MONGO_DB  = process.env.MONGO_DB  || 'leaguesmarket';

let client;
let db;

// Opens the connection once and returns the database.
async function connectDB() {
    if (db) return db; // Already connected
    client = new MongoClient(MONGO_URI);
    await client.connect();
    db = client.db(MONGO_DB);
    console.log(`Connected to MongoDB – database "${MONGO_DB}"`);
    return db;
}

module.exports = { connectDB };
