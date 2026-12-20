// Data access layer: every MongoDB query for players and reviews.
const { ObjectId } = require('mongodb');

// Converts a URL id into an ObjectId, or null if it is malformed.
function toObjectId(id) {
    return typeof id === 'string' && /^[0-9a-f]{24}$/i.test(id) ? new ObjectId(id) : null;
}

// Builds the filter for one review of one player, or null if an id is malformed.
function reviewFilter(playerId, reviewId) {
    const playerObjectId = toObjectId(playerId);
    const _id = toObjectId(reviewId);
    return playerObjectId && _id ? { _id, playerId: playerObjectId } : null;
}

// Builds a regex that ignores accents and case and escapes special characters.
function toDiacriticRegex(text) {
    return text
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        .replace(/[aáàäâ]/gi, '[aáàäâ]')
        .replace(/[eéèëê]/gi, '[eéèëê]')
        .replace(/[iíìïî]/gi, '[iíìïî]')
        .replace(/[oóòöô]/gi, '[oóòöô]')
        .replace(/[uúùüû]/gi, '[uúùüû]')
        .replace(/[nñ]/gi, '[nñ]');
}

// Creates the store object with all player and review operations.
function createStore(db) {
    const players = db.collection('players');
    const reviews = db.collection('reviews');

    return {
        // --- Players ---------------------------------------------------------

        // Returns one page of players filtered by name and position, keeping creation order.
        async getPlayersPage({ search = '', position = '', page = 1, pageSize }) {
            // Builds the MongoDB filter from the received values
            const filter = {};
            if (search) {
                filter.player_name = { $regex: toDiacriticRegex(search), $options: 'i' };
            }
            if (position) {
                filter.position = position;
            }

            // Counts results and calculates the page range
            const totalItems = await players.countDocuments(filter);
            const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
            const currentPage = Math.min(Math.max(1, page), totalPages);

            // Fetches only the players of that page
            const pagePlayers = await players
                .find(filter)
                .sort({ _id: 1 })
                .skip((currentPage - 1) * pageSize)
                .limit(pageSize)
                .toArray();

            return { players: pagePlayers, currentPage, totalPages };
        },

        // Finds one player by id, or returns null.
        async getPlayer(id) {
            const _id = toObjectId(id);
            return _id ? players.findOne({ _id }) : null;
        },

        // Returns the id and name of every player.
        async getPlayerNames() {
            return players.find({}, { projection: { player_name: 1 } }).toArray();
        },

        // Inserts a player and returns its id as text.
        async addPlayer(player) {
            const { insertedId } = await players.insertOne({ ...player });
            return String(insertedId);
        },

        // Overwrites a player and returns false if it does not exist.
        async updatePlayer(id, player) {
            const _id = toObjectId(id);
            if (!_id) return false;
            const { matchedCount } = await players.updateOne({ _id }, { $set: player });
            return matchedCount > 0;
        },

        // Deletes a player and all its reviews, returning the deleted player or null.
        async deletePlayer(id) {
            const _id = toObjectId(id);
            if (!_id) return null;
            const player = await players.findOneAndDelete({ _id });
            if (player) {
                await reviews.deleteMany({ playerId: _id });
            }
            return player;
        },

        // --- Reviews -----------------------------------------------------------

        // Returns a player's reviews, newest first.
        async getReviews(playerId) {
            const _id = toObjectId(playerId);
            return _id
                ? reviews.find({ playerId: _id }).sort({ review_date: -1, _id: -1 }).toArray()
                : [];
        },

        // Finds one review of one player.
        async getReview(playerId, reviewId) {
            const filter = reviewFilter(playerId, reviewId);
            return filter ? reviews.findOne(filter) : null;
        },

        // Inserts a review for a player and returns its id as text.
        async addReview(playerId, review) {
            const { insertedId } = await reviews.insertOne({ ...review, playerId: toObjectId(playerId) });
            return String(insertedId);
        },

        // Overwrites a review and returns false if it does not exist.
        async updateReview(playerId, reviewId, review) {
            const filter = reviewFilter(playerId, reviewId);
            if (!filter) return false;
            const { matchedCount } = await reviews.updateOne(filter, { $set: review });
            return matchedCount > 0;
        },

        // Deletes a review and returns false if it does not exist.
        async deleteReview(playerId, reviewId) {
            const filter = reviewFilter(playerId, reviewId);
            if (!filter) return false;
            const { deletedCount } = await reviews.deleteOne(filter);
            return deletedCount > 0;
        },

        // --- Demo data -----------------------------------------------------------

        // Deletes every player and review before loading the demo data.
        async deleteAll() {
            await reviews.deleteMany({});
            await players.deleteMany({});
        }
    };
}

module.exports = { createStore };
