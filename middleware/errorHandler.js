const fs = require('fs');
const path = require('path');
const {
    getSafeRequestLogUrl,
    redactLogMessage
} = require('./safeRequestLog');

const ERROR_PAGE_PATHS = Object.freeze({
    400: path.resolve(__dirname, '../public/errors/400.html'),
    401: path.resolve(__dirname, '../public/errors/401.html'),
    403: path.resolve(__dirname, '../public/errors/403.html'),
    404: path.resolve(__dirname, '../public/errors/404.html'),
    429: path.resolve(__dirname, '../public/errors/429.html'),
    500: path.resolve(__dirname, '../public/errors/500.html')
});

function sendErrorPage(res, statusCode) {
    const errorPage = ERROR_PAGE_PATHS[statusCode] || ERROR_PAGE_PATHS[500];

    if (!fs.existsSync(errorPage)) {
        return res
            .status(statusCode)
            .send(`Error ${statusCode}`);
    }

    return res
        .status(statusCode)
        .sendFile(errorPage);
}

function errorHandler(err, req, res, next) {
    const { url, sensitiveSegments } = getSafeRequestLogUrl(req);
    const safeErrorMessage = redactLogMessage(err.message, sensitiveSegments);

    console.error('Cryptiva error:', {
        method: req.method,
        url,
        status: err.status || err.statusCode || 500,
        message: safeErrorMessage
    });

    const statusCode =
        Number(err.status || err.statusCode) >= 400 &&
        Number(err.status || err.statusCode) < 600
            ? Number(err.status || err.statusCode)
            : 500;

    return sendErrorPage(res, statusCode);
}

function notFoundHandler(req, res) {
    if (
        req.path?.startsWith('/api/') ||
        req.get?.('Accept')?.includes('application/json')
    ) {
        return res.status(404).json({ error: 'Not found.' });
    }
    return sendErrorPage(res, 404);
}

module.exports = {
    errorHandler,
    notFoundHandler,
    sendErrorPage
};
