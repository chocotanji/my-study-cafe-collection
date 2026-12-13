import { connectToDatabase } from './connect.js'

let indexPromise

export async function getPreferenceCollection(config) {
    const db = await connectToDatabase(config.userInputDatabase)
    const collection = db.collection(config.userInputCollection)

    if (!indexPromise) {
        indexPromise = Promise.all([
            collection.createIndex(
                { sessionId: 1, cafeId: 1 },
                { unique: true }
            ),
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
