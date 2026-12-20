// Express server entry point: configures views, static files, routes, errors and startup.
const express = require('express');
const mustacheExpress = require('mustache-express');
const path = require('node:path');

const { connectDB } = require('./db');
const { createStore } = require('./store');
const { loadDemoData } = require('./load_data');
const { UPLOADS_DIR } = require('./utils/images');
const { categoryLinks, renderError } = require('./utils/viewHelpers');
const createRouter = require('./router');

const PORT = process.env.PORT || 3000;
const app = express();

// True for fetch or /api/ requests, which expect JSON answers.
const isApiRequest = (req) => req.path.startsWith('/api/') ||
    (req.get('accept') || '').includes('application/json');

// Sets Mustache as view engine for .html files, with partials in views/partials.
const ROOT_DIR = path.join(__dirname, '..');
app.engine('html', mustacheExpress(path.join(ROOT_DIR, 'views', 'partials'), '.html'));
app.set('view engine', 'html');
app.set('views', path.join(ROOT_DIR, 'views'));

// Default header values so every page shows the same search and categories.
app.locals.categories = categoryLinks();
app.locals.allUrl = '/';

// Serves public files and uploads, and parses form and JSON bodies.
app.use(express.static(path.join(ROOT_DIR, 'public')));
app.use('/uploads', express.static(UPLOADS_DIR));
app.use(express.urlencoded({ extended: false }));
app.use(express.json());

// Connects to MongoDB, loads demo data and starts the server.
(async () => {
    try {
        // Prepares the database and the demo data
        const db = await connectDB();
        const store = createStore(db);
        await loadDemoData(store);

        // Mounts all application routes
        app.use(createRouter(store));

        // Unknown URLs: JSON 404 for API requests, error page for the rest
        app.use((req, res) => {
            if (isApiRequest(req)) {
                return res.status(404).json({ error: 'Recurso no encontrado.' });
            }
            return renderError(res, {
                status: 404,
                title: 'Página no encontrada',
                message: 'La página que buscas no existe.'
            });
        });

        // Unexpected errors: JSON 400/500 for API requests, error page for the rest
        app.use((err, req, res, next) => {
            console.error(err);
            if (res.headersSent) return next(err);
            if (isApiRequest(req)) {
                if (err.type === 'entity.parse.failed') {
                    return res.status(400).json({ error: 'El cuerpo JSON de la petición no es válido.' });
                }
                return res.status(500).json({ error: 'Ha ocurrido un error inesperado en el servidor.' });
            }
            return renderError(res, {
                status: 500,
                title: 'Error del servidor',
                message: 'Ha ocurrido un error inesperado. Inténtalo de nuevo más tarde.'
            });
        });

        // Starts listening for requests
        app.listen(PORT, () => {
            console.log(`LEAGUES MARKET listening on http://localhost:${PORT}`);
        });
    } catch (err) {
        console.error('Failed to start server:', err);
        process.exit(1);
    }
})();
