const AppError = require('../utils/AppError');

/**
 * Validates req.body, req.query, and/or req.params using Zod schemas.
 */
function validate({ body, query, params } = {}) {
  return function zodValidationMiddleware(req, _res, next) {
    try {
      if (params) {
        req.params = params.parse(req.params);
      }
      if (query) {
        req.query = query.parse(req.query);
      }
      if (body) {
        req.body = body.parse(req.body);
      }
      return next();
    } catch (err) {
      if (err && err.name === 'ZodError') {
        const issues = err.errors.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message
        }));
        return next(new AppError('Validation failed.', 400, 'VALIDATION_ERROR', issues));
      }
      return next(err);
    }
  };
}

module.exports = validate;
