// Loads the demo data (players, reviews and images) on every server start.
const fs = require('node:fs/promises');
const path = require('node:path');
const { UPLOADS_DIR } = require('./utils/images');

const DATA_DIR = path.join(__dirname, '..', 'data');

// Empties the database and uploads, then loads data.json and copies the demo images.
async function loadDemoData(store) {
    // Reads the demo players from the JSON file
    const players = JSON.parse(await fs.readFile(path.join(DATA_DIR, 'data.json'), 'utf8'));

    // Clears the database and inserts every player with its reviews
    await store.deleteAll();
    let reviewCount = 0;
    for (const { reviews = [], ...player } of players) {
        const playerId = await store.addPlayer(player);
        for (const review of reviews) {
            await store.addReview(playerId, review);
            reviewCount++;
        }
    }

    // Empties uploads and copies the demo images into it
    await fs.rm(UPLOADS_DIR, { recursive: true, force: true });
    await fs.cp(path.join(DATA_DIR, 'images'), UPLOADS_DIR, { recursive: true });

    console.log(`Demo data loaded: ${players.length} players and ${reviewCount} reviews.`);
}

module.exports = { loadDemoData };
