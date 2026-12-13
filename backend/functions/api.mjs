import serverless from 'serverless-http'

// Netlify does not set NETLIFY inside deployed functions, so detect the
// function runtime directly. Without this the app thinks it runs locally:
// photo uploads are disabled, the auth base URL falls back to localhost and
// the local dev server tries to start inside the function.
if (!process.env.NETLIFY && (process.env.AWS_LAMBDA_FUNCTION_NAME || globalThis.Netlify || process.env.NETLIFY_DEV)) {
    process.env.NETLIFY = 'true'
}

// Netlify Functions (v2) entry point. Using the modern `(Request) => Response`
// signature makes Netlify bundle this function as an ES module, which Better
// Auth requires (it cannot be loaded with require()). The Express app is run
// through serverless-http by translating the Web Request into the Lambda
// HTTP API event shape it understands. Bodies are passed as raw bytes in both
// directions so photo uploads and downloads are not corrupted.
let expressHandlerPromise

// Netlify does not expose the site name or deploy URLs as environment
// variables inside the function, so they are copied from the per-request
// context before the app (and Better Auth's list of allowed hosts) loads.
function seedSiteEnvironment(context) {
    const siteName = context?.site?.name
    const siteUrl = context?.site?.url
    const deployId = context?.deploy?.id

    if (siteName && !process.env.SITE_NAME) process.env.SITE_NAME = siteName
    if (siteUrl && !process.env.URL) process.env.URL = siteUrl
    if (siteName && deployId && !process.env.DEPLOY_URL) {
        process.env.DEPLOY_URL = `https://${deployId}--${siteName}.netlify.app`
    }
}

function getExpressHandler(context) {
    if (!expressHandlerPromise) {
        seedSiteEnvironment(context)
        expressHandlerPromise = import('../app.js')
            .then(({ app }) => serverless(app, { binary: true }))
            .catch(error => {
                expressHandlerPromise = undefined
                throw error
            })
    }

    return expressHandlerPromise
}

export default async function handler(request, context) {
    const expressHandler = await getExpressHandler(context)
    const url = new URL(request.url)
    const headers = {}
    request.headers.forEach((value, key) => {
        if (key !== 'cookie') headers[key] = value
    })
    const cookieHeader = request.headers.get('cookie')
    const body = request.method === 'GET' || request.method === 'HEAD'
        ? ''
        : Buffer.from(await request.arrayBuffer()).toString('base64')

    const result = await expressHandler({
        version: '2.0',
        rawPath: url.pathname,
        rawQueryString: url.search.slice(1),
        headers,
        cookies: cookieHeader ? cookieHeader.split(/;\s*/) : undefined,
        requestContext: {
            http: {
                method: request.method,
                path: url.pathname,
                sourceIp: context?.ip ?? ''
            }
        },
        body,
        isBase64Encoded: true
    }, {})

    const responseHeaders = new Headers()
    for (const [key, value] of Object.entries(result.headers ?? {})) {
        if (key.toLowerCase() !== 'set-cookie') responseHeaders.set(key, String(value))
    }
    for (const cookie of result.cookies ?? []) {
        responseHeaders.append('set-cookie', cookie)
    }

    const status = result.statusCode ?? 200
    const hasBody = request.method !== 'HEAD' && ![204, 304].includes(status)
    const responseBody = hasBody && result.body
        ? Buffer.from(result.body, result.isBase64Encoded ? 'base64' : 'utf8')
        : null

    return new Response(responseBody, { status, headers: responseHeaders })
}

export const config = {
    path: '/api/*'
}

if (!process.env.NETLIFY) {
    async function startLocalServer() {
        try {
            const [{ default: express }, { app }, { getConfig }, { connectToDatabase }] = await Promise.all([
                import('express'),
                import('../app.js'),
                import('../config/environment.js'),
                import('../database/connect.js')
            ])
            app.use(express.static('frontend'))
            const config = getConfig()
            await connectToDatabase(config.cafeDatabase)
            const server = app.listen(config.port, () => {
                console.log(`API running at http://localhost:${config.port}`)
            })

            server.on('error', error => {
                console.error(`Unable to start the API server: ${error.message}`)
                process.exitCode = 1
            })
        } catch (error) {
            console.error(`Unable to connect to MongoDB: ${error.message}`)
            process.exitCode = 1
        }
    }

    startLocalServer()
}
