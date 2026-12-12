import type {
  ErrorRequestHandler,
  Request,
  RequestHandler,
} from "express";

export interface ApiError extends Error {
  statusCode?: number;
  code?: string;
}

export const notFoundHandler: RequestHandler = (req, res) => {
  res.status(404).json({
    success: false,
    code: "ROUTE_NOT_FOUND",
    message: `Route ${req.method} ${req.originalUrl} was not found`,
  });
};

export const errorHandler: ErrorRequestHandler = (error, req, res, _next) => {
  const apiError = error as ApiError;
  const statusCode =
    typeof apiError.statusCode === "number"
      ? apiError.statusCode
      : 500;
  const code =
    statusCode >= 500
      ? "INTERNAL_SERVER_ERROR"
      : apiError.code ?? "REQUEST_FAILED";

  if (statusCode >= 500) {
    console.error(
      JSON.stringify({
        level: "error",
        requestId: (req as Request & { requestId?: string }).requestId,
        code,
        message: apiError.message,
      }),
    );
  }

  res.status(statusCode).json({
    success: false,
    code,
    message:
      statusCode >= 500
        ? "An unexpected server error occurred"
        : apiError.message,
  });
};
