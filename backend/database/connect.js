import { MongoClient } from 'mongodb'
import { getConfig } from '../config/environment.js'

let mongoClient
let clientConnection

// Returns the shared MongoClient without waiting for it to connect. The
// driver connects automatically on the first operation, so this is safe to
// call at module load time without a top-level await (which the Netlify
// Functions bundler cannot compile).
//
// The driver permanently closes a client after a failed connection attempt,
// so a closed client is discarded and the next call creates a fresh one. This
// keeps a single network blip from breaking every request until a cold start.
export function getClient() {
    if (!mongoClient) {
        const { mongodbUri } = getConfig()
        const client = new MongoClient(mongodbUri, {
            serverSelectionTimeoutMS: 5000
        })
        client.once('topologyClosed', () => {
            if (mongoClient === client) {
                mongoClient = undefined
                clientConnection = undefined
            }
        })
        mongoClient = client
    }

    return mongoClient
}

// Proxies that always forward to the current client, for libraries such as
// Better Auth that keep a reference to a client or database for their whole
// lifetime.
function forwardTo(getTarget) {
    return new Proxy({}, {
        get(_, property) {
            const target = getTarget()
            const value = target[property]
            return typeof value === 'function' ? value.bind(target) : value
        }
    })
}

export function getLiveClient() {
    return forwardTo(getClient)
}

export function getLiveDatabase(databaseName) {
    return forwardTo(() => getClient().db(databaseName))
}

export function connectToClient() {
    if (clientConnection) return clientConnection

    const client = getClient()
    const connection = client.connect().catch(error => {
        if (clientConnection === connection) clientConnection = undefined
        throw error
    })
    clientConnection = connection

    return connection
}

export async function connectToDatabase(databaseName) {
    if (!databaseName) {
        throw new Error('A MongoDB database name is required')
    }

    const client = await connectToClient()
    return client.db(databaseName)
}
