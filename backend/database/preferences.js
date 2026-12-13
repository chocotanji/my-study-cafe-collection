import { connectToDatabase } from './connect.js'

let indexPromise

const SESSION_INDEX_NAME = 'sessionId_1_cafeId_1'
const sessionIndexOptions = {
    name: SESSION_INDEX_NAME,
    unique: true,
    partialFilterExpression: { sessionId: { $type: 'string' } }
}

// The anonymous-session index used to cover every document. Signed-in
// profiles have no sessionId, so it treated them all as `sessionId: null`
// and allowed only one user in total to save any given café. Rebuild it as
// a partial index that only applies to the old anonymous documents.
async function ensureSessionIndex(collection) {
    const indexes = await collection.indexes()
    const existing = indexes.find(index => index.name === SESSION_INDEX_NAME)
    if (existing?.partialFilterExpression?.sessionId) return

    if (existing) await collection.dropIndex(SESSION_INDEX_NAME)
    await collection.createIndex({ sessionId: 1, cafeId: 1 }, sessionIndexOptions)
}

export async function getPreferenceCollection(config) {
    const db = await connectToDatabase(config.userInputDatabase)
    const collection = db.collection(config.userInputCollection)

    if (!indexPromise) {
        indexPromise = Promise.all([
            ensureSessionIndex(collection),
            collection.createIndex(
                { userId: 1, cafeId: 1 },
                {
                    unique: true,
                    partialFilterExpression: { userId: { $type: 'string' } }
                }
            )
        ]).catch(error => {
            indexPromise = undefined
            throw error
        })
    }

    await indexPromise
    return collection
}
